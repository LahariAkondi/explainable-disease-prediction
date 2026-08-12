/**
 * HealthFileStore — connects directly to a JSON file on disk using the
 * File System Access API (Chrome/Edge). No server involved: the browser
 * talks to the file after you grant it permission via a native picker.
 * The chosen file handle is remembered across reloads in IndexedDB.
 */
(function () {
  const DB_NAME = 'healthscan-filestore';
  const STORE_NAME = 'handles';
  const HANDLE_KEY = 'historyFile';

  const isSupported = typeof window.showOpenFilePicker === 'function'
    && typeof window.showSaveFilePicker === 'function';

  let cachedHandle = null;

  function FileNotConnectedError() {
    this.name = 'FileNotConnectedError';
    this.message = 'No history file is connected.';
  }
  FileNotConnectedError.prototype = Object.create(Error.prototype);

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGet(key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbSet(key, value) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbDelete(key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function verifyPermission(handle, requestIfNeeded) {
    const opts = { mode: 'readwrite' };
    if ((await handle.queryPermission(opts)) === 'granted') return true;
    if (requestIfNeeded && (await handle.requestPermission(opts)) === 'granted') return true;
    return false;
  }

  async function readRaw(handle) {
    try {
      const file = await handle.getFile();
      const text = await file.text();
      if (!text.trim()) return null;
      const parsed = JSON.parse(text);
      return Array.isArray(parsed) ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  async function writeRaw(handle, list) {
    const writable = await handle.createWritable();
    await writable.write(JSON.stringify(list, null, 2));
    await writable.close();
  }

  // Silent restore: only succeeds if permission is already granted (no user gesture needed).
  async function restore() {
    if (cachedHandle) return cachedHandle;
    const handle = await idbGet(HANDLE_KEY);
    if (!handle) return null;
    const ok = await verifyPermission(handle, false);
    if (!ok) return null;
    cachedHandle = handle;
    return handle;
  }

  async function hasStoredHandleNeedingPermission() {
    const handle = await idbGet(HANDLE_KEY);
    if (!handle) return false;
    return !(await verifyPermission(handle, false));
  }

  // Requires a user gesture (call from a click handler).
  async function reconnectStored() {
    const handle = await idbGet(HANDLE_KEY);
    if (!handle) return null;
    const ok = await verifyPermission(handle, true);
    if (!ok) return null;
    cachedHandle = handle;
    return handle;
  }

  async function openExisting() {
    const [handle] = await window.showOpenFilePicker({
      types: [{ description: 'JSON File', accept: { 'application/json': ['.json'] } }],
      multiple: false
    });
    const ok = await verifyPermission(handle, true);
    if (!ok) throw new Error('Permission to read/write the file was not granted.');
    cachedHandle = handle;
    await idbSet(HANDLE_KEY, handle);
    return handle;
  }

  async function createNew() {
    const handle = await window.showSaveFilePicker({
      suggestedName: 'history.json',
      types: [{ description: 'JSON File', accept: { 'application/json': ['.json'] } }]
    });
    const ok = await verifyPermission(handle, true);
    if (!ok) throw new Error('Permission to read/write the file was not granted.');
    cachedHandle = handle;
    await idbSet(HANDLE_KEY, handle);
    const existing = await readRaw(handle);
    if (existing === null) await writeRaw(handle, []);
    return handle;
  }

  async function disconnect() {
    cachedHandle = null;
    await idbDelete(HANDLE_KEY);
  }

  async function isConnected() {
    return !!(await restore());
  }

  async function getConnectedFileName() {
    const handle = cachedHandle || (await idbGet(HANDLE_KEY));
    return handle ? handle.name : null;
  }

  async function readAll() {
    const handle = await restore();
    if (!handle) throw new FileNotConnectedError();
    const list = await readRaw(handle);
    return list || [];
  }

  async function writeAll(list) {
    const handle = await restore();
    if (!handle) throw new FileNotConnectedError();
    await writeRaw(handle, list);
  }

  window.HealthFileStore = {
    isSupported,
    openExisting,
    createNew,
    disconnect,
    reconnectStored,
    hasStoredHandleNeedingPermission,
    getConnectedFileName,
    isConnected,
    readAll,
    writeAll,
    FileNotConnectedError
  };
})();
