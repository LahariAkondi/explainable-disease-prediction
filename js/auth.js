/**
 * HealthAuth — simple client-side login gate.
 * There is no backend, so this is not real security — it just keeps casual
 * visitors off the tool and lets each recorded assessment be tagged with a user.
 * The session lives in sessionStorage (not localStorage), so it's cleared
 * whenever the browser/tab is closed and login is required again next time.
 */
(function () {
  const USERS = [
    { username: 'admin', password: 'admin123', role: 'admin', displayName: 'Admin' },
    { username: 'lahari', password: 'admin123', role: 'admin', displayName: 'Lahari' }
  ];
  const SESSION_KEY = 'healthscan_session';

  function login(username, password) {
    const uname = String(username || '').trim().toLowerCase();
    const match = USERS.find(u => u.username.toLowerCase() === uname && u.password === password);
    if (!match) return false;
    const session = {
      username: match.username,
      displayName: match.displayName,
      role: match.role,
      loginAt: new Date().toISOString()
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return true;
  }

  function getSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
    window.location.href = 'login.html';
  }

  function requireAuth() {
    const session = getSession();
    if (!session) {
      window.location.replace('login.html');
      return null;
    }
    return session;
  }

  function renderUserBar(containerId) {
    const session = getSession();
    const el = document.getElementById(containerId);
    if (!el || !session) return;
    const esc = window.HealthUtil ? window.HealthUtil.escapeHtml : String;
    el.innerHTML = `
      <span class="user-chip">${esc(session.displayName)}</span>
      <button type="button" class="btn btn-ghost btn-sm" id="logout-btn">Logout</button>
    `;
    const btn = document.getElementById('logout-btn');
    if (btn) btn.addEventListener('click', logout);
  }

  window.HealthAuth = { login, logout, getSession, requireAuth, renderUserBar };
})();
