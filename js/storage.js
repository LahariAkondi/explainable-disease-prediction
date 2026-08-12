/**
 * HealthStorage — reads/writes past assessments through HealthFileStore
 * (the connected JSON file on disk). Throws HealthFileStore.FileNotConnectedError
 * when no file is connected yet; callers should prompt the user to connect one.
 */
(function () {
  async function getAll() {
    const list = await HealthFileStore.readAll();
    return list.slice().sort((a, b) => new Date(b.date) - new Date(a.date));
  }

  async function getById(id) {
    const list = await getAll();
    return list.find(e => e.id === id) || null;
  }

  async function addEntry(patient, findings, recordedBy) {
    const list = await HealthFileStore.readAll();
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      date: new Date().toISOString(),
      recordedBy: recordedBy || null,
      patient,
      findings
    };
    list.unshift(entry);
    await HealthFileStore.writeAll(list);
    return entry;
  }

  async function removeEntry(id) {
    const list = (await HealthFileStore.readAll()).filter(e => e.id !== id);
    await HealthFileStore.writeAll(list);
  }

  async function clearAll() {
    await HealthFileStore.writeAll([]);
  }

  window.HealthStorage = { getAll, getById, addEntry, removeEntry, clearAll };
})();
