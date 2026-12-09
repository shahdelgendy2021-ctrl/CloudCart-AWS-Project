const { GetCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');
const { SendMessageCommand } = require('@aws-sdk/client-sqs');
const { randomUUID } = require('node:crypto');
const { ddb, sqs } = require('../lib/aws');
const { response, userId } = require('../lib/http');
exports.handler = async (event) => {
  const customerId = userId(event);
  if (!customerId) return response(401, { message: 'Sign in required' });
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return response(400, { message: 'Invalid JSON body' }); }
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length || items.length > 20) return response(400, { message: 'Cart must contain 1–20 items' });
  if (!['SANDBOX_APPROVED', 'SANDBOX_DECLINED'].includes(body.paymentResult)) return response(400, { message: 'Use the payment sandbox result only' });
  if (body.paymentResult === 'SANDBOX_DECLINED') return response(402, { message: 'Sandbox payment declined. No charge was made.' });
  try {
    let total = 0;
    const verifiedItems = [];
    for (const item of items) {
      if (!item.productId || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 10) return response(400, { message: 'Invalid cart item' });
      const found = await ddb.send(new GetCommand({ TableName: process.env.PRODUCTS_TABLE, Key: { productId: item.productId } }));
      if (!found.Item || found.Item.active === false) return response(400, { message: `Product unavailable: ${item.productId}` });
      const line = found.Item.price * item.quantity;
      total += line;
      verifiedItems.push({ productId: found.Item.productId, name: found.Item.name, unitPrice: found.Item.price, quantity: item.quantity, lineTotal: line });
    }
    if (!Number.isFinite(total) || total <= 0) return response(400, { message: 'Invalid order total' });
    const orderId = randomUUID();
    const order = { userId: customerId, orderId, items: verifiedItems, total: Number(total.toFixed(2)), currency: 'EGP', status: 'QUEUED', payment: 'SANDBOX_APPROVED', createdAt: new Date().toISOString() };
    await ddb.send(new PutCommand({ TableName: process.env.ORDERS_TABLE, Item: order, ConditionExpression: 'attribute_not_exists(orderId)' }));
    await sqs.send(new SendMessageCommand({ QueueUrl: process.env.ORDER_QUEUE_URL, MessageBody: JSON.stringify({ userId: customerId, orderId }) }));
    return response(201, { order });
  } catch (error) { console.error('create-order failed', error); return response(500, { message: 'Could not create order' }); }
};
