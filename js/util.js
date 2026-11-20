/**
 * Shared small utilities.
 */
(function () {
  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const SEVERITY_STAT_LABEL = { high: 'High Concern', moderate: 'Moderate', info: 'Info', ok: 'Normal' };
  const SEVERITY_STAT_ORDER = ['high', 'moderate', 'info', 'ok'];

  function statTilesHtml(findings) {
    const counts = { high: 0, moderate: 0, info: 0, ok: 0 };
    (findings || []).forEach(f => { if (counts[f.severity] != null) counts[f.severity]++; });
    return SEVERITY_STAT_ORDER
      .filter(sev => counts[sev] > 0)
      .map(sev => `
        <div class="stat-tile stat-tile-${sev}">
          <span class="stat-tile-count">${counts[sev]}</span>
          <span class="stat-tile-label">${SEVERITY_STAT_LABEL[sev]}</span>
        </div>
      `).join('');
  }

  const API_BASE_KEY = 'healthscan_api_base';
  // Local dev: run the backend and set the API URL on the Settings page to http://127.0.0.1:8000
  const DEFAULT_API_BASE = 'https://healthscan-api.onrender.com';

  function getApiBase() {
    try {
      const stored = localStorage.getItem(API_BASE_KEY);
      if (stored) return stored;
    } catch (e) { /* localStorage unavailable */ }
    return window.HEALTHSCAN_API_BASE || DEFAULT_API_BASE;
  }

  function setApiBase(url) {
    try {
      if (url) localStorage.setItem(API_BASE_KEY, url);
      else localStorage.removeItem(API_BASE_KEY);
    } catch (e) { /* localStorage unavailable */ }
  }

  // Writes `entries` into the repo's bundled history.json via the backend
  // (the browser has no direct filesystem access). Returns
  // { ok, count } on success or { ok: false, error } on failure — the
  // backend must be running for this to succeed.
  async function syncHistoryToFile(entries) {
    try {
      const res = await fetch(`${getApiBase()}/history/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entries }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      return { ok: true, count: body.count };
    } catch (err) {
      return { ok: false, error: err };
    }
  }

  window.HealthUtil = { escapeHtml, statTilesHtml, getApiBase, setApiBase, syncHistoryToFile, DEFAULT_API_BASE };
})();
