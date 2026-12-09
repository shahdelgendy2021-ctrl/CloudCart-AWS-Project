const { UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { ddb } = require('../lib/aws');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Move an order forward only from the expected previous state, so SQS redeliveries are harmless.
const transition = (userId, orderId, from, to, timestampField) => ddb.send(new UpdateCommand({
  TableName: process.env.ORDERS_TABLE,
  Key: { userId, orderId },
  UpdateExpression: `SET #s = :to, ${timestampField} = :now`,
  ConditionExpression: 'attribute_exists(orderId) AND #s IN (:from, :to)',
  ExpressionAttributeNames: { '#s': 'status' },
  ExpressionAttributeValues: { ':from': from, ':to': to, ':now': new Date().toISOString() },
}));

const isConditionFailure = (error) => error?.name === 'ConditionalCheckFailedException';

exports.handler = async (event) => {
  const failures = [];
  const delay = Number(process.env.PROCESSING_DELAY_MS || 0);
  for (const record of event.Records || []) {
    try {
      const { userId, orderId } = JSON.parse(record.body);
      if (!userId || !orderId) throw new Error('Message missing userId/orderId');
      try {
        await transition(userId, orderId, 'QUEUED', 'PROCESSING', 'processingAt');
      } catch (error) {
        // Already CONFIRMED (duplicate delivery) or order missing: nothing more to do.
        if (isConditionFailure(error)) { console.warn(JSON.stringify({ event: 'order_skipped', orderId })); continue; }
        throw error;
      }
      // Simulated fulfilment work (stock reservation, notification, etc.).
      if (delay > 0) await sleep(delay);
      await transition(userId, orderId, 'PROCESSING', 'CONFIRMED', 'processedAt');
      console.log(JSON.stringify({ event: 'order_confirmed', orderId }));
    } catch (error) {
      console.error('order worker record failed', record.messageId, error);
      failures.push({ itemIdentifier: record.messageId });
    }
  }
  return { batchItemFailures: failures };
};
