const { UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { ddb } = require('../lib/aws');
exports.handler = async (event) => {
  const failures = [];
  for (const record of event.Records || []) {
    try {
      const { userId, orderId } = JSON.parse(record.body);
      await ddb.send(new UpdateCommand({ TableName: process.env.ORDERS_TABLE, Key: { userId, orderId }, UpdateExpression: 'SET #s = :status, processedAt = :now', ExpressionAttributeNames: { '#s': 'status' }, ExpressionAttributeValues: { ':status': 'CONFIRMED', ':now': new Date().toISOString() }, ConditionExpression: 'attribute_exists(orderId)' }));
    } catch (error) { console.error('order worker record failed', error); failures.push({ itemIdentifier: record.messageId }); }
  }
  return { batchItemFailures: failures };
};
