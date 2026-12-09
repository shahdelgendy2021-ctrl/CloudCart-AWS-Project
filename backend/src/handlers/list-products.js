const { ScanCommand } = require('@aws-sdk/lib-dynamodb');
const { ddb } = require('../lib/aws');
const { response } = require('../lib/http');
exports.handler = async () => {
  try {
    const result = await ddb.send(new ScanCommand({ TableName: process.env.PRODUCTS_TABLE, Limit: 100 }));
    return response(200, { products: result.Items || [] });
  } catch (error) { console.error('list-products failed', error); return response(500, { message: 'Unable to load products' }); }
};
