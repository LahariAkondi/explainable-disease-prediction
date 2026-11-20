(function () {
  const session = HealthAuth.requireAuth();
  if (!session) return;
  HealthAuth.renderUserBar('user-bar');

  const listEl = document.getElementById('history-list');
  const emptyEl = document.getElementById('history-empty');
  const clearBtn = document.getElementById('clear-history');
  const reloadDemoBtn = document.getElementById('reload-demo-data');
  const syncBtn = document.getElementById('sync-history-json');
  const esc = HealthUtil.escapeHtml;

  const SEVERITY_LABEL = { high: 'High Concern', moderate: 'Moderate Concern', info: 'For Your Information', ok: 'Normal' };
  const SEVERITY_ORDER = { high: 0, moderate: 1, info: 2, ok: 3 };

  function topSeverity(findings) {
    if (!findings || !findings.length) return 'ok';
    return findings.slice().sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])[0].severity;
  }

  function renderSummary(p) {
    const bmiInfo = HealthRules.bmiCategory(p.height, p.weight);
    const rows = [
      ['Name', esc(p.name)],
      ['Age', p.age != null ? `${p.age} yrs` : '—'],
      ['Gender', p.gender ? esc(p.gender[0].toUpperCase() + p.gender.slice(1)) : '—'],
      ['BMI', bmiInfo ? `${bmiInfo.bmi} kg/m²` : '—']
    ];
    return rows.map(([k, v]) => `<div><strong>${k}:</strong> ${v}</div>`).join('');
  }

  function renderFindings(findings) {
    return findings.map((f, i) => `
      <div class="finding severity-${f.severity}">
        <div class="finding-title">
          <span>${f.name}</span>
          <span class="severity-badge">${SEVERITY_LABEL[f.severity]}</span>
        </div>
        <p>${f.explanation}</p>
        ${f.recommendations && f.recommendations.length ? `
          <p><strong>Recommendations:</strong></p>
          <ul>${f.recommendations.map(r => `<li>${r}</li>`).join('')}</ul>
        ` : ''}
        ${HealthExplain.findingHtml(f, i)}
      </div>
    `).join('');
  }

  async function render() {
    const entries = await HealthStorage.getAll();

    if (!entries.length) {
      listEl.innerHTML = '';
      emptyEl.textContent = 'No past assessments yet. Records will appear here after you analyze results on the assessment page.';
      emptyEl.classList.remove('hidden');
      clearBtn.disabled = true;
      return;
    }
    emptyEl.classList.add('hidden');
    clearBtn.disabled = false;

    listEl.innerHTML = entries.map(e => {
      const sev = topSeverity(e.findings);
      const dt = new Date(e.date);
      return `
      <div class="card history-entry" data-id="${e.id}">
        <div class="history-entry-header">
          <div>
            <strong>${esc(e.patient.name)}</strong>
            <span class="history-meta">${e.patient.age != null ? e.patient.age + ' yrs' : ''}${e.patient.gender ? ' · ' + esc(e.patient.gender) : ''}</span>
          </div>
          <span class="severity-badge severity-badge-${sev}">${SEVERITY_LABEL[sev]}</span>
        </div>
        <div class="history-meta">${dt.toLocaleString()}${e.recordedBy ? ' · recorded by ' + esc(e.recordedBy) : ''}</div>
        <div class="history-actions">
          <button type="button" class="btn btn-ghost btn-sm toggle-detail">View Details</button>
          <button type="button" class="btn btn-primary btn-sm download-entry">Download PDF</button>
          <button type="button" class="btn btn-ghost btn-sm delete-entry">Delete</button>
        </div>
        <div class="history-detail hidden">
          <div class="patient-summary">${renderSummary(e.patient)}</div>
          <div class="stat-tiles">${HealthUtil.statTilesHtml(e.findings)}</div>
          <div class="findings-list">${renderFindings(e.findings)}</div>
        </div>
      </div>`;
    }).join('');

    listEl.querySelectorAll('.history-entry').forEach((card, i) => {
      const findingsListEl = card.querySelector('.findings-list');
      if (findingsListEl) HealthExplain.init(findingsListEl, entries[i].findings);
    });

    listEl.querySelectorAll('.toggle-detail').forEach(btn => {
      btn.addEventListener('click', function () {
        const card = btn.closest('.history-entry');
        const detail = card.querySelector('.history-detail');
        detail.classList.toggle('hidden');
        btn.textContent = detail.classList.contains('hidden') ? 'View Details' : 'Hide Details';
      });
    });

    listEl.querySelectorAll('.download-entry').forEach(btn => {
      btn.addEventListener('click', async function () {
        const id = btn.closest('.history-entry').dataset.id;
        const entry = await HealthStorage.getById(id);
        if (entry) HealthPDF.generate(entry.patient, entry.findings);
      });
    });

    listEl.querySelectorAll('.delete-entry').forEach(btn => {
      btn.addEventListener('click', async function () {
        const id = btn.closest('.history-entry').dataset.id;
        if (confirm('Delete this record from history?')) {
          await HealthStorage.removeEntry(id);
          render();
        }
      });
    });
  }

  clearBtn.addEventListener('click', async function () {
    const entries = await HealthStorage.getAll();
    if (!entries.length) return;
    if (confirm('Clear all prediction history? This cannot be undone.')) {
      await HealthStorage.clearAll();
      render();
    }
  });

  reloadDemoBtn.addEventListener('click', async function () {
    if (!confirm("Reload data from history.json? This replaces everything currently saved in this browser's local history.")) return;
    const result = await HealthStorage.reseedFromFile();
    if (!result.ok) {
      alert("Couldn't reach history.json, so nothing was changed. Make sure you opened this page as " +
        "http://127.0.0.1:5500/history.html (or similar) via a local server — browsers block file access " +
        "when a page is opened directly from disk (a file:// URL).");
      return;
    }
    render();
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

  render();
})();
