const { QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { ddb } = require('../lib/aws');
const { response, userId } = require('../lib/http');

exports.handler = async (event) => {
  const customerId = userId(event);
  if (!customerId) return response(401, { message: 'Sign in required' });
  try {
    // The partition key is the caller's Cognito subject, so users can only ever see their own orders.
    const items = [];
    let ExclusiveStartKey;
    do {
      const result = await ddb.send(new QueryCommand({
        TableName: process.env.ORDERS_TABLE,
        KeyConditionExpression: 'userId = :u',
        ExpressionAttributeValues: { ':u': customerId },
        ExclusiveStartKey,
      }));
      items.push(...(result.Items || []));
      ExclusiveStartKey = result.LastEvaluatedKey;
    } while (ExclusiveStartKey && items.length < 500);
    // orderId is a random UUID, so sort newest-first by timestamp and return the latest 50.
    const orders = items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 50);
    return response(200, { orders });
  } catch (error) {
    console.error('list-orders failed', error);
    return response(500, { message: 'Unable to load orders' });
  }
};
