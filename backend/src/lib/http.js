const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};

const response = (statusCode, body) => ({ statusCode, headers, body: JSON.stringify(body) });

const claims = (event) => event?.requestContext?.authorizer?.claims || event?.requestContext?.authorizer?.jwt?.claims || {};

const userId = (event) => claims(event).sub;

// API Gateway REST passes array claims as a string such as "Admins" or "[Admins, Editors]"
// (HTTP APIs use "[Admins Editors]"). Normalise every shape into an array.
const groups = (event) => {
  const raw = claims(event)['cognito:groups'];
  if (Array.isArray(raw)) return raw.map(String);
  return String(raw || '').replace(/^\[|\]$/g, '').split(/[\s,]+/).filter(Boolean);
};

const parseBody = (event) => {
  try {
    const parsed = JSON.parse(event?.body || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

module.exports = { response, userId, groups, parseBody };
