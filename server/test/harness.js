// Calls a route module the way Express would: real middleware, real handlers, fake database.
import { signToken } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/errors.js';

export async function call(router, method, url, { user, body = {} } = {}) {
  const req = {
    method,
    url,
    params: {},
    query: {},
    body,
    headers: {},
    cookies: user ? { campusfind_token: signToken(user) } : {},
  };
  const res = {
    statusCode: 200,
    payload: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.payload = data;
      this._finish();
      return this;
    },
  };
  try {
    await router.handle(req, res);
  } catch (err) {
    errorHandler(err, req, res, () => {});
  }
  return { status: res.statusCode, body: res.payload };
}
