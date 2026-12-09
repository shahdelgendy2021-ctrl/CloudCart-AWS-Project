const { PutCommand } = require('@aws-sdk/lib-dynamodb');
const { randomUUID } = require('node:crypto');
const { ddb } = require('../lib/aws');
const { response, userId, groups, parseBody } = require('../lib/http');

exports.handler = async (event) => {
  if (!userId(event)) return response(401, { message: 'Sign in required' });
  if (!groups(event).includes('Admins')) return response(403, { message: 'Admin access required' });
  const body = parseBody(event);
  if (!body) return response(400, { message: 'Invalid JSON body' });

  const name = String(body.name || '').trim();
  const category = String(body.category || 'General').trim().slice(0, 40) || 'General';
  const price = Number(body.price);
  const imageUrl = String(body.imageUrl || '').trim();
  if (name.length < 2 || name.length > 100 || !Number.isFinite(price) || price <= 0 || price > 1000000) {
    return response(400, { message: 'Provide a valid name (2–100 characters) and price (0–1,000,000)' });
  }
  if (imageUrl && !/^https:\/\//i.test(imageUrl)) return response(400, { message: 'Image URL must start with https://' });

  const product = {
    productId: randomUUID(),
    name,
    category,
    price: Number(price.toFixed(2)),
    description: String(body.description || '').trim().slice(0, 500),
    imageUrl,
    active: true,
    createdAt: new Date().toISOString(),
  };
  try {
    await ddb.send(new PutCommand({ TableName: process.env.PRODUCTS_TABLE, Item: product }));
    return response(201, { product });
  } catch (error) {
    console.error('admin-create-product failed', error);
    return response(500, { message: 'Unable to create product' });
  }
};
