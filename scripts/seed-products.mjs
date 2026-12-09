// Seed the Products table with backend/sample-products.json.
// Usage: PRODUCTS_TABLE=<ProductsTableName output> AWS_REGION=us-east-1 node scripts/seed-products.mjs
// Uses your local AWS credentials (aws configure / SSO). Re-running is safe: items are overwritten by productId.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(root, 'backend', 'package.json'));
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, BatchWriteCommand } = require('@aws-sdk/lib-dynamodb');

const table = process.env.PRODUCTS_TABLE;
if (!table) throw new Error('Set PRODUCTS_TABLE to the ProductsTableName stack output (run `npm --prefix backend install` first).');
const file = process.env.PRODUCTS_FILE || join(root, 'backend', 'sample-products.json');
const products = JSON.parse(await readFile(file, 'utf8'));

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
for (let i = 0; i < products.length; i += 25) {
  let pending = { [table]: products.slice(i, i + 25).map((Item) => ({ PutRequest: { Item: { active: true, ...Item } } })) };
  for (let attempt = 0; pending[table]?.length; attempt++) {
    if (attempt > 5) throw new Error('DynamoDB kept returning unprocessed items; try again later.');
    if (attempt) await new Promise((r) => setTimeout(r, 200 * 2 ** attempt));
    const result = await ddb.send(new BatchWriteCommand({ RequestItems: pending }));
    pending = result.UnprocessedItems || {};
  }
}
console.log(`Seeded ${products.length} products into ${table}.`);
