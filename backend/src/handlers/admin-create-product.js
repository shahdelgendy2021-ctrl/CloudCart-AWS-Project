const { PutCommand } = require('@aws-sdk/lib-dynamodb');
const { randomUUID } = require('node:crypto');
const { ddb } = require('../lib/aws');
const { response, userId } = require('../lib/http');
exports.handler = async (event) => {
  if (!userId(event)) return response(401, { message: 'Sign in required' });
  const claims = event.requestContext?.authorizer?.claims || {};
  const groups = String(claims['cognito:groups'] || '').split(',');
  if (!groups.includes('Admins')) return response(403, { message: 'Admin access required' });
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return response(400, { message: 'Invalid JSON body' }); }
  const name = String(body.name || '').trim();
  const category = String(body.category || 'General').trim();
  const price = Number(body.price);
  if (name.length < 2 || name.length > 100 || !Number.isFinite(price) || price <= 0 || price > 1000000) return response(400, { message: 'Provide a valid name and price' });
  const product = { productId: randomUUID(), name, category, price: Number(price.toFixed(2)), description: String(body.description || '').slice(0, 500), imageUrl: String(body.imageUrl || ''), active: true };
  try { await ddb.send(new PutCommand({ TableName: process.env.PRODUCTS_TABLE, Item: product })); return response(201, { product }); }
  catch (error) { console.error('admin-create-product failed', error); return response(500, { message: 'Unable to create product' }); }
};
