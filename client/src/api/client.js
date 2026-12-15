import { useEffect, useState } from 'react';

/**
 * Small fetch wrapper. Sends the httpOnly login cookie automatically,
 * returns parsed JSON and throws an Error whose message comes from the API.
 */
async function request(method, url, body) {
  const options = { method, credentials: 'same-origin', headers: {} };

  if (body instanceof FormData) {
    options.body = body; // browser sets the multipart boundary itself
  } else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(url, options);
  } catch {
    throw new Error('Cannot reach the server. Please check your connection.');
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty or non-JSON response */
  }

  if (!res.ok) {
    const err = new Error(data?.message || 'Something went wrong. Please try again.');
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  get: (url) => request('GET', url),
  post: (url, body) => request('POST', url, body ?? {}),
  patch: (url, body) => request('PATCH', url, body ?? {}),
  delete: (url) => request('DELETE', url),
};

// ---- Categories & locations come from the server (single source of truth) ----
let metaCache = null;

export function useMeta() {
  const [meta, setMeta] = useState(metaCache || { categories: [], locations: [] });

  useEffect(() => {
    if (metaCache) return;
    api
      .get('/api/meta')
      .then((data) => {
        metaCache = data;
        setMeta(data);
      })
      .catch(() => {});
  }, []);

  return meta;
}

/** Tiny helper hook: runs an async loader and tracks loading / error state. */
export function useLoad(loader, deps) {
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    loader()
      .then((data) => !cancelled && setState({ loading: false, error: null, data }))
      .catch((error) => !cancelled && setState({ loading: false, error, data: null }));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  return { ...state, reload: () => setTick((t) => t + 1) };
}

export const statusLabel = (status) => String(status).replace(/_/g, ' ');
