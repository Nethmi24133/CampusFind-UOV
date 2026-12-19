// Minimal stand-in for express.Router, used ONLY by the route tests.
const segments = (p) => p.split('/').filter(Boolean);

function matchPath(pattern, url) {
  const a = segments(pattern);
  const b = segments(url.split('?')[0]);
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

function runChain(handlers, req, res) {
  return new Promise((resolve, reject) => {
    res._finish = resolve;
    let i = 0;
    const next = (err) => {
      if (err) return reject(err);
      const handler = handlers[i++];
      if (!handler) return resolve();
      try {
        const out = handler(req, res, next);
        if (out && typeof out.then === 'function') out.catch(reject);
      } catch (e) {
        reject(e);
      }
    };
    next();
  });
}

export function Router() {
  const layers = [];
  const router = {
    use: (...handlers) => layers.push({ handlers }),
    async handle(req, res) {
      const before = [];
      for (const layer of layers) {
        if (!layer.method) {
          before.push(...layer.handlers);
          continue;
        }
        if (layer.method !== req.method) continue;
        const params = matchPath(layer.path, req.url);
        if (!params) continue;
        req.params = params;
        return runChain([...before, ...layer.handlers], req, res);
      }
      res.status(404).json({ message: 'Endpoint not found' });
    },
  };
  for (const method of ['get', 'post', 'patch', 'delete']) {
    router[method] = (path, ...handlers) => layers.push({ method: method.toUpperCase(), path, handlers });
  }
  return router;
}

export default { Router };
