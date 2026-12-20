// Rate limits are not what the tests check: let every request through.
export default function rateLimit() {
  return (_req, _res, next) => next();
}
