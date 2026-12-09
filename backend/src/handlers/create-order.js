const { BatchGetCommand, PutCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { SendMessageCommand } = require('@aws-sdk/client-sqs');
const { randomUUID } = require('node:crypto');
const { ddb, sqs } = require('../lib/aws');
const { response, userId, parseBody } = require('../lib/http');

const MAX_LINES = 20;
const MAX_QTY = 10;

exports.handler = async (event) => {
  const customerId = userId(event);
  if (!customerId) return response(401, { message: 'Sign in required' });
  const body = parseBody(event);
  if (!body) return response(400, { message: 'Invalid JSON body' });

  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length || items.length > MAX_LINES) return response(400, { message: `Cart must contain 1–${MAX_LINES} items` });
  if (!['SANDBOX_APPROVED', 'SANDBOX_DECLINED'].includes(body.paymentResult)) return response(400, { message: 'Use the payment sandbox result only' });

  // Validate and merge duplicate lines before touching the database.
  const quantities = new Map();
  for (const item of items) {
    const id = item?.productId;
    if (typeof id !== 'string' || !id || id.length > 64 || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_QTY) {
      return response(400, { message: 'Invalid cart item' });
    }
    quantities.set(id, (quantities.get(id) || 0) + item.quantity);
  }
  for (const qty of quantities.values()) if (qty > MAX_QTY) return response(400, { message: `Maximum ${MAX_QTY} of each product per order` });

  if (body.paymentResult === 'SANDBOX_DECLINED') return response(402, { message: 'Sandbox payment declined. No charge was made.' });

  try {
    // Prices always come from the database, never from the client.
    const found = await ddb.send(new BatchGetCommand({
      RequestItems: { [process.env.PRODUCTS_TABLE]: { Keys: [...quantities.keys()].map((productId) => ({ productId })) } },
    }));
    const byId = new Map((found.Responses?.[process.env.PRODUCTS_TABLE] || []).map((p) => [p.productId, p]));

    let total = 0;
    const verifiedItems = [];
    for (const [productId, quantity] of quantities) {
      const product = byId.get(productId);
      if (!product || product.active === false) return response(400, { message: `Product unavailable: ${productId}` });
      const lineTotal = Number((product.price * quantity).toFixed(2));
      total += lineTotal;
      verifiedItems.push({ productId, name: product.name, unitPrice: product.price, quantity, lineTotal });
    }
    if (!Number.isFinite(total) || total <= 0) return response(400, { message: 'Invalid order total' });

    const orderId = randomUUID();
    const order = {
      userId: customerId,
      orderId,
      items: verifiedItems,
      total: Number(total.toFixed(2)),
      currency: 'EGP',
      status: 'QUEUED',
      payment: 'SANDBOX_APPROVED',
      createdAt: new Date().toISOString(),
    };
    await ddb.send(new PutCommand({ TableName: process.env.ORDERS_TABLE, Item: order, ConditionExpression: 'attribute_not_exists(orderId)' }));
    try {
      await sqs.send(new SendMessageCommand({ QueueUrl: process.env.ORDER_QUEUE_URL, MessageBody: JSON.stringify({ userId: customerId, orderId }) }));
    } catch (error) {
      // Do not leave a QUEUED order that will never be processed.
      console.error('create-order enqueue failed', error);
      await ddb.send(new UpdateCommand({
        TableName: process.env.ORDERS_TABLE,
        Key: { userId: customerId, orderId },
        UpdateExpression: 'SET #s = :failed',
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: { ':failed': 'FAILED' },
      })).catch((e) => console.error('create-order could not mark order failed', e));
      return response(503, { message: 'Order could not be queued. Please try again.' });
    }
    console.log(JSON.stringify({ event: 'order_created', orderId, lines: verifiedItems.length, total: order.total }));
    return response(201, { order });
  } catch (error) {
    console.error('create-order failed', error);
    return response(500, { message: 'Could not create order' });
  }
};
