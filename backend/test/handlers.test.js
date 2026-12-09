const test = require('node:test');
const assert = require('node:assert/strict');
const aws = require('../src/lib/aws');

process.env.PRODUCTS_TABLE = 'products';
process.env.ORDERS_TABLE = 'orders';
process.env.ORDER_QUEUE_URL = 'https://sqs.example/queue';
process.env.PROCESSING_DELAY_MS = '0';

const createOrder = require('../src/handlers/create-order').handler;
const listOrders = require('../src/handlers/list-orders').handler;
const listProducts = require('../src/handlers/list-products').handler;
const adminCreate = require('../src/handlers/admin-create-product').handler;
const worker = require('../src/handlers/order-worker').handler;

const PRODUCTS = {
  'p-1': { productId: 'p-1', name: 'Backpack', category: 'Bags', price: 850, active: true },
  'p-2': { productId: 'p-2', name: 'Watch', category: 'Accessories', price: 1750.5, active: true },
  'p-off': { productId: 'p-off', name: 'Retired', category: 'Bags', price: 10, active: false },
};

// Replace the shared SDK clients with in-memory fakes and record every command sent.
function stub({ ddb = () => ({}), sqs = () => ({}) } = {}) {
  const calls = { ddb: [], sqs: [] };
  aws.ddb.send = async (cmd) => { calls.ddb.push(cmd); return ddb(cmd); };
  aws.sqs.send = async (cmd) => { calls.sqs.push(cmd); return sqs(cmd); };
  return calls;
}
const authed = (body, extraClaims = {}) => ({ body: JSON.stringify(body), requestContext: { authorizer: { claims: { sub: 'user-1', ...extraClaims } } } });
const batchGet = (cmd) => ({ Responses: { products: cmd.input.RequestItems.products.Keys.map((k) => PRODUCTS[k.productId]).filter(Boolean) } });
const json = (r) => JSON.parse(r.body);

test('create-order rejects anonymous callers', async () => {
  stub();
  const r = await createOrder({ body: '{}' });
  assert.equal(r.statusCode, 401);
});

test('create-order validates cart and payment sandbox input', async () => {
  const calls = stub();
  assert.equal((await createOrder(authed({ items: [], paymentResult: 'SANDBOX_APPROVED' }))).statusCode, 400);
  assert.equal((await createOrder(authed({ items: [{ productId: 'p-1', quantity: 1 }], paymentResult: 'CARD' }))).statusCode, 400);
  assert.equal((await createOrder(authed({ items: [{ productId: 'p-1', quantity: 0 }], paymentResult: 'SANDBOX_APPROVED' }))).statusCode, 400);
  assert.equal((await createOrder(authed({ items: [{ productId: 'p-1', quantity: 6 }, { productId: 'p-1', quantity: 6 }], paymentResult: 'SANDBOX_APPROVED' }))).statusCode, 400);
  assert.equal((await createOrder({ body: '{bad', requestContext: { authorizer: { claims: { sub: 'u' } } } })).statusCode, 400);
  assert.equal(calls.ddb.length, 0, 'no database calls for invalid input');
});

test('create-order returns 402 for a declined sandbox payment without writing', async () => {
  const calls = stub();
  const r = await createOrder(authed({ items: [{ productId: 'p-1', quantity: 1 }], paymentResult: 'SANDBOX_DECLINED' }));
  assert.equal(r.statusCode, 402);
  assert.equal(calls.ddb.length + calls.sqs.length, 0);
});

test('create-order prices from the database, merges duplicates, saves and enqueues', async () => {
  const calls = stub({ ddb: (cmd) => (cmd.constructor.name === 'BatchGetCommand' ? batchGet(cmd) : {}) });
  const r = await createOrder(authed({
    items: [{ productId: 'p-1', quantity: 1, price: 1 }, { productId: 'p-2', quantity: 2 }, { productId: 'p-1', quantity: 1 }],
    paymentResult: 'SANDBOX_APPROVED',
  }));
  assert.equal(r.statusCode, 201);
  const { order } = json(r);
  assert.equal(order.total, 850 * 2 + 1750.5 * 2);
  assert.equal(order.status, 'QUEUED');
  assert.equal(order.userId, 'user-1');
  assert.equal(order.items.length, 2);
  const put = calls.ddb.find((c) => c.constructor.name === 'PutCommand');
  assert.equal(put.input.TableName, 'orders');
  assert.deepEqual(JSON.parse(calls.sqs[0].input.MessageBody), { userId: 'user-1', orderId: order.orderId });
});

test('create-order rejects unknown or inactive products', async () => {
  stub({ ddb: (cmd) => (cmd.constructor.name === 'BatchGetCommand' ? batchGet(cmd) : {}) });
  assert.equal((await createOrder(authed({ items: [{ productId: 'nope', quantity: 1 }], paymentResult: 'SANDBOX_APPROVED' }))).statusCode, 400);
  assert.equal((await createOrder(authed({ items: [{ productId: 'p-off', quantity: 1 }], paymentResult: 'SANDBOX_APPROVED' }))).statusCode, 400);
});

test('create-order marks the order FAILED and returns 503 if SQS is unavailable', async () => {
  const calls = stub({
    ddb: (cmd) => (cmd.constructor.name === 'BatchGetCommand' ? batchGet(cmd) : {}),
    sqs: () => { throw new Error('SQS down'); },
  });
  const r = await createOrder(authed({ items: [{ productId: 'p-1', quantity: 1 }], paymentResult: 'SANDBOX_APPROVED' }));
  assert.equal(r.statusCode, 503);
  const update = calls.ddb.find((c) => c.constructor.name === 'UpdateCommand');
  assert.equal(update.input.ExpressionAttributeValues[':failed'], 'FAILED');
});

test('list-orders queries only the caller partition and sorts newest first', async () => {
  const calls = stub({ ddb: () => ({ Items: [{ orderId: 'a', createdAt: '2026-01-01' }, { orderId: 'b', createdAt: '2026-02-01' }] }) });
  const r = await listOrders(authed({}));
  assert.equal(r.statusCode, 200);
  assert.deepEqual(json(r).orders.map((o) => o.orderId), ['b', 'a']);
  assert.equal(calls.ddb[0].input.ExpressionAttributeValues[':u'], 'user-1');
  assert.equal((await listOrders({})).statusCode, 401);
});

test('list-products paginates, sorts and hides inactive products via filter', async () => {
  let page = 0;
  const calls = stub({ ddb: () => (page++ === 0 ? { Items: [PRODUCTS['p-2']], LastEvaluatedKey: { productId: 'p-2' } } : { Items: [PRODUCTS['p-1']] }) });
  const r = await listProducts({});
  assert.equal(r.statusCode, 200);
  assert.deepEqual(json(r).products.map((p) => p.productId), ['p-2', 'p-1']);
  assert.equal(calls.ddb.length, 2);
  assert.match(calls.ddb[0].input.FilterExpression, /active/);
});

test('list-products returns 500 when DynamoDB fails', async () => {
  stub({ ddb: () => { throw new Error('boom'); } });
  assert.equal((await listProducts({})).statusCode, 500);
});

test('admin-create-product enforces the Admins group and validates input', async () => {
  const calls = stub();
  assert.equal((await adminCreate({ body: '{}' })).statusCode, 401);
  assert.equal((await adminCreate(authed({ name: 'Mug', price: 100 }))).statusCode, 403);
  assert.equal((await adminCreate(authed({ name: 'Mug', price: -1 }, { 'cognito:groups': 'Admins' }))).statusCode, 400);
  assert.equal((await adminCreate(authed({ name: 'Mug', price: 5, imageUrl: 'javascript:alert(1)' }, { 'cognito:groups': 'Admins' }))).statusCode, 400);
  assert.equal(calls.ddb.length, 0);
  const r = await adminCreate(authed({ name: ' Mug ', price: 99.999, category: 'Home' }, { 'cognito:groups': '[Admins, Staff]' }));
  assert.equal(r.statusCode, 201);
  assert.equal(json(r).product.name, 'Mug');
  assert.equal(json(r).product.price, 100);
  assert.equal(calls.ddb.length, 1);
});

test('order-worker moves QUEUED -> PROCESSING -> CONFIRMED', async () => {
  const calls = stub();
  const r = await worker({ Records: [{ messageId: 'm1', body: JSON.stringify({ userId: 'user-1', orderId: 'o1' }) }] });
  assert.deepEqual(r, { batchItemFailures: [] });
  assert.deepEqual(calls.ddb.map((c) => c.input.ExpressionAttributeValues[':to']), ['PROCESSING', 'CONFIRMED']);
});

test('order-worker skips duplicates and reports only genuinely failed records', async () => {
  stub({
    ddb: (cmd) => {
      const id = cmd.input.Key.orderId;
      if (id === 'done') { const e = new Error('cond'); e.name = 'ConditionalCheckFailedException'; throw e; }
      if (id === 'broken') throw new Error('throttled');
      return {};
    },
  });
  const r = await worker({ Records: [
    { messageId: 'dup', body: JSON.stringify({ userId: 'u', orderId: 'done' }) },
    { messageId: 'bad', body: JSON.stringify({ userId: 'u', orderId: 'broken' }) },
    { messageId: 'junk', body: 'not json' },
    { messageId: 'ok', body: JSON.stringify({ userId: 'u', orderId: 'fine' }) },
  ] });
  assert.deepEqual(r.batchItemFailures.map((f) => f.itemIdentifier), ['bad', 'junk']);
});
