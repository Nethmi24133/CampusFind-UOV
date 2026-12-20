// Calls a route module the way Express would: real middleware, real handlers, fake database.
import { signToken } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/errors.js';

export async function call(router, method, url, { user, body = {}, token } = {}) {
  const req = {
    method,
    url,
    params: {},
    query: {},
    body,
    headers: {},
    cookies: token ? { campusfind_token: token } : user ? { campusfind_token: signToken(user) } : {},
  };
  const res = {
    statusCode: 200,
    payload: undefined,
    _finish() {}, // replaced while a route chain is running
    cookies: {},
    cookie(name, value) {
      this.cookies[name] = value;
    },
    clearCookie(name) {
      this.cookies[name] = null;
    },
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
  return { status: res.statusCode, body: res.payload, cookies: res.cookies };
}
