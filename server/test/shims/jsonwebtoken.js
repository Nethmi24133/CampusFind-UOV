// Unsigned stand-in for jsonwebtoken (tests only).
export default {
  sign: (payload) => Buffer.from(JSON.stringify(payload)).toString('base64url'),
  verify: (token) => JSON.parse(Buffer.from(token, 'base64url').toString()),
};
