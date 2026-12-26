// Where the public API lives.
// Production (any host but localhost): always the real API.
// Local (localhost / 127.0.0.1): the mock API on the same origin, unless you open the
// page once with ?api=live to call the real API from http://localhost:5173
// (that origin is in the server's LANDING_ORIGINS). ?api=mock switches back.

export const PROD_API = 'https://pos-wallycell.evolve-tech.org';

function choose() {
  // Single-file preview: its built-in mock answers this base (see dev/build-preview.js).
  if (globalThis.WALLYCELL_PREVIEW) return globalThis.WALLYCELL_PREVIEW.apiBase;
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!local) return PROD_API;
  const pickParam = new URLSearchParams(location.search).get('api');
  try {
    if (pickParam === 'live') sessionStorage.setItem('wallycell.api', 'live');
    if (pickParam === 'mock') sessionStorage.removeItem('wallycell.api');
    return sessionStorage.getItem('wallycell.api') === 'live' ? PROD_API : location.origin;
  } catch {
    return pickParam === 'live' ? PROD_API : location.origin;
  }
}

export const API_BASE = choose();
