/**
 * HealthStorage — persists past assessments (patient data + findings) to
 * localStorage so they can be reviewed later on the History page.
 */
(function () {
  const KEY = 'healthscan_history';

  function getAll() {
    try {
      const raw = localStorage.getItem(KEY);
      const list = raw ? JSON.parse(raw) : [];
      return list.slice().sort((a, b) => new Date(b.date) - new Date(a.date));
    } catch (e) {
      return [];
    }
  }

  function getById(id) {
    return getAll().find(e => e.id === id) || null;
  }

  function addEntry(patient, findings, recordedBy) {
    const list = getAll();
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      date: new Date().toISOString(),
      recordedBy: recordedBy || null,
      patient,
      findings
    };
    list.unshift(entry);
    localStorage.setItem(KEY, JSON.stringify(list));
    return entry;
  }

  function removeEntry(id) {
    const list = getAll().filter(e => e.id !== id);
    localStorage.setItem(KEY, JSON.stringify(list));
  }

  function clearAll() {
    localStorage.removeItem(KEY);
  }

  window.HealthStorage = { getAll, getById, addEntry, removeEntry, clearAll };
})();
