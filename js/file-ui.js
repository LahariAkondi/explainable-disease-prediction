/**
 * HealthFileUI — renders the "connect a history file" status banner
 * shared by index.html and history.html, backed by HealthFileStore.
 */
(function () {
  async function render(containerId, opts) {
    opts = opts || {};
    const el = document.getElementById(containerId);
    if (!el) return;

    if (!HealthFileStore.isSupported) {
      el.innerHTML = `<div class="filebar filebar-warn">
        Your browser doesn't support direct file access, so history can't be saved here.
        Please use <strong>Chrome</strong> or <strong>Edge</strong> to connect a history file.
      </div>`;
      return;
    }

    if (await HealthFileStore.isConnected()) {
      const name = await HealthFileStore.getConnectedFileName();
      el.innerHTML = `<div class="filebar filebar-ok">
        📄 History file connected: <strong>${HealthUtil.escapeHtml(name)}</strong>
        <button type="button" class="btn btn-ghost btn-sm" id="filebar-disconnect">Disconnect</button>
      </div>`;
      document.getElementById('filebar-disconnect').addEventListener('click', async () => {
        await HealthFileStore.disconnect();
        await render(containerId, opts);
        if (opts.onChange) opts.onChange();
      });
      return;
    }

    if (await HealthFileStore.hasStoredHandleNeedingPermission()) {
      el.innerHTML = `<div class="filebar filebar-warn">
        Access to your history file needs to be re-granted for this browser session.
        <button type="button" class="btn btn-primary btn-sm" id="filebar-reconnect">Reconnect History File</button>
      </div>`;
      document.getElementById('filebar-reconnect').addEventListener('click', async () => {
        try { await HealthFileStore.reconnectStored(); } catch (e) { /* ignore */ }
        await render(containerId, opts);
        if (opts.onChange) opts.onChange();
      });
      return;
    }

    el.innerHTML = `<div class="filebar filebar-warn">
      No history file connected — assessments won't be saved until you connect one.
      <button type="button" class="btn btn-primary btn-sm" id="filebar-open">Open Existing File…</button>
      <button type="button" class="btn btn-ghost btn-sm" id="filebar-create">Create New File…</button>
    </div>`;
    document.getElementById('filebar-open').addEventListener('click', async () => {
      try { await HealthFileStore.openExisting(); } catch (e) { /* user cancelled the picker */ }
      await render(containerId, opts);
      if (opts.onChange) opts.onChange();
    });
    document.getElementById('filebar-create').addEventListener('click', async () => {
      try { await HealthFileStore.createNew(); } catch (e) { /* user cancelled the picker */ }
      await render(containerId, opts);
      if (opts.onChange) opts.onChange();
    });
  }

  window.HealthFileUI = { render };
})();
