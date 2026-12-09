const test = require('node:test');
const assert = require('node:assert/strict');
const { response, userId } = require('../src/lib/http');
test('response serializes JSON and sets CORS headers', () => { const r = response(200, { ok: true }); assert.equal(r.statusCode, 200); assert.deepEqual(JSON.parse(r.body), { ok: true }); assert.equal(r.headers['Access-Control-Allow-Origin'], '*'); });
test('userId reads Cognito subject claim', () => { assert.equal(userId({ requestContext: { authorizer: { claims: { sub: 'abc' } } } }), 'abc'); });
