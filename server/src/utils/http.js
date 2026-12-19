/** An error that carries an HTTP status code and a user-friendly message. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Wraps an async route handler so thrown errors reach the error middleware. */
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

/** Firestore auto-generated ids are 20 letters/digits. Anything else cannot exist. */
export function assertId(id, label = 'Item') {
  if (typeof id !== 'string' || !/^[A-Za-z0-9]{10,40}$/.test(id)) {
    throw new HttpError(404, `${label} not found`);
  }
}

/**
 * Claim document ids look like "<itemId>_<userId>" (two Firestore ids joined by "_"),
 * so they need their own check - assertId() would reject the underscore.
 */
export function assertClaimId(id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9]{10,40}_[A-Za-z0-9]{10,40}$/.test(id)) {
    throw new HttpError(404, 'Claim not found');
  }
}

/** Throws 400 when text is longer than allowed. */
export function assertMax(value, max, label) {
  if (value.length > max) throw new HttpError(400, `${label} must be at most ${max} characters.`);
}

export const nowIso = () => new Date().toISOString();
