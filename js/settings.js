(function () {
  const session = HealthAuth.requireAuth();
  if (!session) return;
  HealthAuth.renderUserBar('user-bar');

  const esc = HealthUtil.escapeHtml;

  const accountInfoEl = document.getElementById('account-info');
  const apiBaseInput = document.getElementById('api-base-input');
  const apiBaseStatusEl = document.getElementById('api-base-status');
  const dataStatsEl = document.getElementById('data-stats');
  const logoutBtn = document.getElementById('settings-logout');

  function renderAccount() {
    const rows = [
      ['Name', esc(session.displayName)],
      ['Username', esc(session.username)],
      ['Role', esc(session.role)],
      ['Signed in', session.loginAt ? new Date(session.loginAt).toLocaleString() : '—'],
    ];
    accountInfoEl.innerHTML = rows.map(([k, v]) => `<div><strong>${k}:</strong> ${v}</div>`).join('');
  }

  function setApiBaseStatus(text, kind) {
    apiBaseStatusEl.textContent = text;
    apiBaseStatusEl.className = `hint save-status ${kind ? 'save-status-' + kind : ''}`;
  }

  async function refreshDataStats() {
    const entries = await HealthStorage.getAll();
    dataStatsEl.innerHTML = `
      <div class="stat-tile stat-tile-plain">
        <span class="stat-tile-count">${entries.length}</span>
        <span class="stat-tile-label">Saved Assessments</span>
      </div>
    `;
    return entries;
  }

  apiBaseInput.value = HealthUtil.getApiBase();

  document.getElementById('save-api-base').addEventListener('click', function () {
    const value = apiBaseInput.value.trim().replace(/\/+$/, '');
    if (!value) { setApiBaseStatus('Enter a URL first.', 'warn'); return; }
    HealthUtil.setApiBase(value);
    setApiBaseStatus('Saved. New assessments will use this backend URL.', 'ok');
  });

  document.getElementById('reset-api-base').addEventListener('click', function () {
    HealthUtil.setApiBase(null);
    apiBaseInput.value = HealthUtil.DEFAULT_API_BASE;
    setApiBaseStatus(`Reset to default (${HealthUtil.DEFAULT_API_BASE}).`, 'ok');
  });

  document.getElementById('test-api-base').addEventListener('click', async function () {
    const value = apiBaseInput.value.trim().replace(/\/+$/, '');
    setApiBaseStatus('Testing connection…', '');
    try {
      const res = await fetch(`${value}/health`, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      setApiBaseStatus(`Connected — ${body.models_loaded} models loaded.`, 'ok');
    } catch (err) {
      setApiBaseStatus('Could not reach that URL. The app will use the offline fallback instead.', 'warn');
    }
  });

  document.getElementById('export-history').addEventListener('click', async function () {
    const entries = await HealthStorage.getAll();
    const blob = new Blob([JSON.stringify(entries, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `healthscan-history-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  document.getElementById('clear-history-settings').addEventListener('click', async function () {
    const entries = await HealthStorage.getAll();
    if (!entries.length) return;
    if (confirm('Clear all prediction history? This cannot be undone.')) {
      await HealthStorage.clearAll();
      refreshDataStats();
    }
  });

  logoutBtn.addEventListener('click', function () {
    HealthAuth.logout();
  });

  renderAccount();
  refreshDataStats();
})();
