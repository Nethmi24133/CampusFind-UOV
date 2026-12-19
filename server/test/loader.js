// Node module-loader hook used only by `npm test`:
//  - "../firebase.js"  -> in-memory Firestore (no Firebase account / network needed)
//  - express, jsonwebtoken, dotenv, multer -> tiny shims, so the ROUTE code can be exercised too
const SHIMS = {
  express: './shims/express.js',
  jsonwebtoken: './shims/jsonwebtoken.js',
  dotenv: './shims/dotenv.js',
  multer: './shims/multer.js',
};

export async function resolve(specifier, context, nextResolve) {
  if (specifier.endsWith('/firebase.js') && context.parentURL?.includes('/src/')) {
    return { url: new URL('./fakeFirebase.js', import.meta.url).href, shortCircuit: true };
  }
  if (SHIMS[specifier]) {
    return { url: new URL(SHIMS[specifier], import.meta.url).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
