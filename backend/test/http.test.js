const test = require('node:test');
const assert = require('node:assert/strict');
const { response, userId, groups, parseBody } = require('../src/lib/http');

test('response serializes JSON and sets CORS headers', () => {
  const r = response(200, { ok: true });
  assert.equal(r.statusCode, 200);
  assert.deepEqual(JSON.parse(r.body), { ok: true });
  assert.equal(r.headers['Access-Control-Allow-Origin'], '*');
});

test('userId reads Cognito subject claim (REST and HTTP API shapes)', () => {
  assert.equal(userId({ requestContext: { authorizer: { claims: { sub: 'abc' } } } }), 'abc');
  assert.equal(userId({ requestContext: { authorizer: { jwt: { claims: { sub: 'xyz' } } } } }), 'xyz');
  assert.equal(userId({}), undefined);
});

test('groups normalises every cognito:groups claim shape', () => {
  const ev = (g) => ({ requestContext: { authorizer: { claims: { 'cognito:groups': g } } } });
  assert.deepEqual(groups(ev('Admins')), ['Admins']);
  assert.deepEqual(groups(ev('[Admins, Editors]')), ['Admins', 'Editors']);
  assert.deepEqual(groups(ev('[Admins Editors]')), ['Admins', 'Editors']);
  assert.deepEqual(groups(ev(['Admins'])), ['Admins']);
  assert.deepEqual(groups(ev(undefined)), []);
});

test('parseBody accepts objects and rejects bad JSON or non-objects', () => {
  assert.deepEqual(parseBody({ body: '{"a":1}' }), { a: 1 });
  assert.deepEqual(parseBody({}), {});
  assert.equal(parseBody({ body: '{bad' }), null);
  assert.equal(parseBody({ body: '[1]' }), null);
  assert.equal(parseBody({ body: 'null' }), null);
});
