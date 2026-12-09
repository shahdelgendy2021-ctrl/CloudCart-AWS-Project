const { ScanCommand } = require('@aws-sdk/lib-dynamodb');
const { ddb } = require('../lib/aws');
const { response } = require('../lib/http');

const MAX_PRODUCTS = 200;

exports.handler = async () => {
  try {
    const products = [];
    let ExclusiveStartKey;
    do {
      const result = await ddb.send(new ScanCommand({
        TableName: process.env.PRODUCTS_TABLE,
        FilterExpression: 'attribute_not_exists(active) OR active = :true',
        ExpressionAttributeValues: { ':true': true },
        ExclusiveStartKey,
      }));
      products.push(...(result.Items || []));
      ExclusiveStartKey = result.LastEvaluatedKey;
    } while (ExclusiveStartKey && products.length < MAX_PRODUCTS);
    products.sort((a, b) => String(a.category).localeCompare(String(b.category)) || String(a.name).localeCompare(String(b.name)));
    return response(200, { products: products.slice(0, MAX_PRODUCTS) });
  } catch (error) {
    console.error('list-products failed', error);
    return response(500, { message: 'Unable to load products' });
  }
};
