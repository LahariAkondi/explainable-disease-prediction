/**
 * HealthStorage — reads/writes past assessments to the browser's
 * localStorage. No file connection or server involved; records live only
 * on this device/browser. On first use, seeds itself once from the bundled
 * history.json (if reachable) so existing demo records aren't lost.
 */
(function () {
  const KEY = 'healthscan_history';
  const SEED_URL = 'history.json';
  let seedPromise = null;

  function readRaw() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writeRaw(list) {
    localStorage.setItem(KEY, JSON.stringify(list));
  }

  // Returns { ok, data }. ok is false if history.json couldn't be fetched at
  // all (e.g. the page was opened as a file:// URL, where browsers block
  // fetch() entirely) — callers must not treat that the same as "the file
  // legitimately contains zero records".
  async function fetchSeed() {
    try {
      const res = await fetch(SEED_URL, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) return { ok: true, data };
      }
    } catch (e) { /* no bundled history.json reachable */ }
    return { ok: false, data: [] };
  }

  async function ensureSeeded() {
    if (seedPromise) return seedPromise;
    seedPromise = (async () => {
      if (readRaw() !== null) return; // already initialized, even if empty
      const { data } = await fetchSeed();
      writeRaw(data);
    })();
    return seedPromise;
  }

  // Force-resyncs local storage from the bundled history.json, overwriting
  // whatever is currently saved. Use this to pull in updates to history.json
  // made after this browser already seeded once (seeding otherwise only
  // ever happens on the very first run). Returns { ok, data }; on failure
  // (ok: false) nothing currently saved is touched.
  async function reseedFromFile() {
    const result = await fetchSeed();
    if (!result.ok) return result;
    writeRaw(result.data);
    seedPromise = Promise.resolve();
    return result;
  }

  async function getAll() {
    await ensureSeeded();
    const list = readRaw() || [];
    return list.slice().sort((a, b) => new Date(b.date) - new Date(a.date));
  }

  async function getById(id) {
    const list = await getAll();
    return list.find(e => e.id === id) || null;
  }

  async function addEntry(patient, findings, recordedBy) {
    await ensureSeeded();
    const list = readRaw() || [];
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      date: new Date().toISOString(),
      recordedBy: recordedBy || null,
      patient,
      findings
    };
    list.unshift(entry);
    writeRaw(list);
    return entry;
  }

  async function removeEntry(id) {
    await ensureSeeded();
    const list = (readRaw() || []).filter(e => e.id !== id);
    writeRaw(list);
  }

  async function clearAll() {
    writeRaw([]);
  }

  function nameKey(name) {
    return (name || '').trim().toLowerCase();
  }

  // Applies `patch` (e.g. { name, age, gender }) to every visit belonging to
  // the patient currently identified by `currentName`, keeping their whole
  // visit history grouped under the corrected identity.
  async function updatePatientInfo(currentName, patch) {
    await ensureSeeded();
    const key = nameKey(currentName);
    const list = readRaw() || [];
    list.forEach(e => {
      if (nameKey(e.patient.name) === key) {
        Object.assign(e.patient, patch);
      }
    });
    writeRaw(list);
  }

  // Removes every visit belonging to the given patient name.
  async function removeByPatientName(name) {
    await ensureSeeded();
    const key = nameKey(name);
    const list = (readRaw() || []).filter(e => nameKey(e.patient.name) !== key);
    writeRaw(list);
  }

  window.HealthStorage = { getAll, getById, addEntry, removeEntry, clearAll, updatePatientInfo, removeByPatientName, reseedFromFile };
})();
