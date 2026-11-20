(function () {
  const session = HealthAuth.requireAuth();
  if (!session) return;
  HealthAuth.renderUserBar('user-bar');

  const esc = HealthUtil.escapeHtml;
  const statsEl = document.getElementById('patients-stats');
  const searchInput = document.getElementById('patient-search');
  const listEl = document.getElementById('patients-list');
  const emptyEl = document.getElementById('patients-empty');
  const addToggleBtn = document.getElementById('add-patient-toggle');
  const reloadDemoBtn = document.getElementById('reload-demo-data');
  const syncBtn = document.getElementById('sync-history-json');
  const addFormWrap = document.getElementById('add-patient-form-wrap');
  const addForm = document.getElementById('add-patient-form');
  const addCancelBtn = document.getElementById('add-patient-cancel');

  const SEVERITY_LABEL = { high: 'High Concern', moderate: 'Moderate Concern', info: 'For Your Information', ok: 'Normal' };
  const SEVERITY_ORDER = { high: 0, moderate: 1, info: 2, ok: 3 };

  let allPatients = [];

  function topSeverity(findings) {
    if (!findings || !findings.length) return 'ok';
    return findings.slice().sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])[0].severity;
  }

  function groupByPatient(entries) {
    const groups = new Map();
    entries.forEach(e => {
      const key = (e.patient.name || 'Unnamed').trim().toLowerCase();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    });
    return Array.from(groups.values()).map(visits => {
      const latest = visits[0];
      return {
        key: (latest.patient.name || 'Unnamed').trim().toLowerCase(),
        name: latest.patient.name || 'Unnamed',
        age: latest.patient.age,
        gender: latest.patient.gender,
        visits,
        visitCount: visits.length,
        latestSeverity: topSeverity(latest.findings),
        latestDate: latest.date,
      };
    }).sort((a, b) => new Date(b.latestDate) - new Date(a.latestDate));
  }

  function renderStats(patients, entries) {
    const highConcernPatients = patients.filter(p => p.latestSeverity === 'high').length;
    const tiles = [
      ['Total Patients', patients.length],
      ['Total Assessments', entries.length],
      ['Currently High Concern', highConcernPatients],
    ];
    statsEl.innerHTML = tiles.map(([label, value]) => `
      <div class="stat-tile stat-tile-plain">
        <span class="stat-tile-count">${esc(String(value))}</span>
        <span class="stat-tile-label">${esc(label)}</span>
      </div>
    `).join('');
  }

  function visitRowHtml(entry) {
    const sev = topSeverity(entry.findings);
    const dt = new Date(entry.date);
    const findingNames = (entry.findings || []).filter(f => f.id !== 'normal').map(f => f.name).join(', ') || 'No abnormalities detected';
    return `
      <div class="visit-row">
        <div class="visit-row-main">
          <span class="severity-badge severity-badge-${sev}">${SEVERITY_LABEL[sev]}</span>
          <span class="visit-row-date">${dt.toLocaleString()}</span>
        </div>
        <div class="visit-row-findings">${esc(findingNames)}</div>
      </div>
    `;
  }

  function editFormHtml(patient) {
    return `
      <form class="edit-patient-form">
        <div class="grid grid-3">
          <div class="field">
            <label>Full Name</label>
            <input type="text" name="name" value="${esc(patient.name)}" required />
          </div>
          <div class="field">
            <label>Age (years)</label>
            <input type="number" name="age" min="0" max="120" value="${patient.age != null ? patient.age : ''}" />
          </div>
          <div class="field">
            <label>Gender</label>
            <select name="gender">
              <option value="" ${!patient.gender ? 'selected' : ''}>—</option>
              <option value="male" ${patient.gender === 'male' ? 'selected' : ''}>Male</option>
              <option value="female" ${patient.gender === 'female' ? 'selected' : ''}>Female</option>
              <option value="other" ${patient.gender === 'other' ? 'selected' : ''}>Other</option>
            </select>
          </div>
        </div>
        <div class="actions">
          <button type="submit" class="btn btn-primary btn-sm">Save Changes</button>
          <button type="button" class="btn btn-ghost btn-sm cancel-edit">Cancel</button>
        </div>
      </form>
    `;
  }

  function patientCardHtml(patient) {
    const dt = new Date(patient.latestDate);
    return `
    <div class="card patient-card" data-key="${esc(patient.key)}">
      <div class="history-entry-header">
        <div>
          <strong class="patient-name-display">${esc(patient.name)}</strong>
          <span class="history-meta">${patient.age != null ? patient.age + ' yrs' : ''}${patient.gender ? ' · ' + esc(patient.gender) : ''} · ${patient.visitCount} visit${patient.visitCount === 1 ? '' : 's'}</span>
        </div>
        <span class="severity-badge severity-badge-${patient.latestSeverity}">${SEVERITY_LABEL[patient.latestSeverity]}</span>
      </div>
      <div class="history-meta">Last visit: ${dt.toLocaleString()}</div>
      <div class="history-actions">
        <button type="button" class="btn btn-ghost btn-sm toggle-visits">View ${patient.visitCount} Visit${patient.visitCount === 1 ? '' : 's'}</button>
        <button type="button" class="btn btn-ghost btn-sm edit-patient">Edit</button>
        <button type="button" class="btn btn-ghost btn-sm delete-patient">Delete Patient</button>
      </div>
      <div class="history-detail hidden">
        <div class="visit-list">
          ${patient.visits.map(visitRowHtml).join('')}
        </div>
      </div>
      <div class="edit-patient-wrap hidden"></div>
    </div>`;
  }

  function renderList(patients) {
    if (!patients.length) {
      listEl.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.classList.add('hidden');
    listEl.innerHTML = patients.map(patientCardHtml).join('');

    listEl.querySelectorAll('.toggle-visits').forEach(btn => {
      btn.addEventListener('click', function () {
        const card = btn.closest('.patient-card');
        const detail = card.querySelector('.history-detail');
        const wasHidden = detail.classList.toggle('hidden');
        const n = card.querySelector('.history-meta').textContent.match(/(\d+) visit/);
        const count = n ? n[1] : '';
        btn.textContent = wasHidden ? `View ${count} Visit${count === '1' ? '' : 's'}` : 'Hide Visits';
      });
    });

    listEl.querySelectorAll('.edit-patient').forEach(btn => {
      btn.addEventListener('click', function () {
        const card = btn.closest('.patient-card');
        const key = card.dataset.key;
        const patient = allPatients.find(p => p.key === key);
        const wrap = card.querySelector('.edit-patient-wrap');
        wrap.innerHTML = editFormHtml(patient);
        wrap.classList.remove('hidden');

        wrap.querySelector('.edit-patient-form').addEventListener('submit', async function (e) {
          e.preventDefault();
          const fd = new FormData(e.target);
          const patch = {
            name: fd.get('name').trim() || patient.name,
            age: fd.get('age') ? parseFloat(fd.get('age')) : null,
            gender: fd.get('gender') || null,
          };
          await HealthStorage.updatePatientInfo(patient.name, patch);
          await render();
        });
        wrap.querySelector('.cancel-edit').addEventListener('click', function () {
          wrap.classList.add('hidden');
          wrap.innerHTML = '';
        });
      });
    });

    listEl.querySelectorAll('.delete-patient').forEach(btn => {
      btn.addEventListener('click', async function () {
        const card = btn.closest('.patient-card');
        const key = card.dataset.key;
        const patient = allPatients.find(p => p.key === key);
        if (!patient) return;
        if (confirm(`Delete ${patient.name} and all ${patient.visitCount} visit${patient.visitCount === 1 ? '' : 's'}? This cannot be undone.`)) {
          await HealthStorage.removeByPatientName(patient.name);
          await render();
        }
      });
    });
  }

  function applyFilter() {
    const q = searchInput.value.trim().toLowerCase();
    const filtered = q ? allPatients.filter(p => p.name.toLowerCase().includes(q)) : allPatients;
    renderList(filtered);
  }

  async function render() {
    const entries = await HealthStorage.getAll();
    allPatients = groupByPatient(entries);
    renderStats(allPatients, entries);
    applyFilter();
  }

  searchInput.addEventListener('input', applyFilter);

  reloadDemoBtn.addEventListener('click', async function () {
    if (!confirm("Reload data from history.json? This replaces everything currently saved in this browser's local history.")) return;
    const result = await HealthStorage.reseedFromFile();
    if (!result.ok) {
      alert("Couldn't reach history.json, so nothing was changed. Make sure you opened this page as " +
        "http://127.0.0.1:5500/patients.html (or similar) via a local server — browsers block file access " +
        "when a page is opened directly from disk (a file:// URL).");
      return;
    }
    await render();
  });

  syncBtn.addEventListener('click', async function () {
    const entries = await HealthStorage.getAll();
    if (!confirm(`Sync ${entries.length} record(s) to history.json? This overwrites the file on disk with what's currently shown here (requires the backend to be running).`)) return;
    const result = await HealthUtil.syncHistoryToFile(entries);
    if (!result.ok) {
      alert("Couldn't sync — make sure the explainable ML backend is running (see how_to_use.md).");
      return;
    }
    alert(`Synced ${result.count} record(s) to history.json.`);
  });

  addToggleBtn.addEventListener('click', function () {
    addFormWrap.classList.toggle('hidden');
  });
  addCancelBtn.addEventListener('click', function () {
    addFormWrap.classList.add('hidden');
    addForm.reset();
  });

  addForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    const fd = new FormData(addForm);
    const patient = {
      name: (fd.get('name') || '').trim() || 'Unnamed',
      age: fd.get('age') ? parseFloat(fd.get('age')) : null,
      gender: fd.get('gender') || null,
    };
    const severity = fd.get('severity') || 'ok';
    const notes = (fd.get('notes') || '').trim();

    const findings = severity === 'ok' && !notes
      ? [{
          id: 'normal', name: 'No abnormalities detected', severity: 'ok',
          explanation: 'Manually added record — no abnormalities noted.',
          recommendations: [],
        }]
      : [{
          id: 'manual', name: notes || 'Manually recorded finding', severity,
          explanation: notes || 'Manually entered by staff, not generated by the assessment form.',
          recommendations: [],
        }];

    await HealthStorage.addEntry(patient, findings, session.username);
    addFormWrap.classList.add('hidden');
    addForm.reset();
    await render();
  });

  render();
})();
