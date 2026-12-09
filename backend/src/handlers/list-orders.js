const { QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { ddb } = require('../lib/aws');
const { response, userId } = require('../lib/http');
exports.handler = async (event) => {
  const customerId = userId(event);
  if (!customerId) return response(401, { message: 'Sign in required' });
  try {
    const result = await ddb.send(new QueryCommand({ TableName: process.env.ORDERS_TABLE, KeyConditionExpression: 'userId = :u', ExpressionAttributeValues: { ':u': customerId }, ScanIndexForward: false, Limit: 50 }));
    return response(200, { orders: result.Items || [] });
  } catch (error) { console.error('list-orders failed', error); return response(500, { message: 'Unable to load orders' }); }
};
