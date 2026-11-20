(function () {
  const session = HealthAuth.requireAuth();
  if (!session) return;
  HealthAuth.renderUserBar('user-bar');

  const esc = HealthUtil.escapeHtml;
  const emptyEl = document.getElementById('dashboard-empty');
  const contentEl = document.getElementById('dashboard-content');
  const statsEl = document.getElementById('dashboard-stats');
  const recentEl = document.getElementById('recent-activity');

  const SEVERITY_LABEL = { high: 'High Concern', moderate: 'Moderate Concern', info: 'For Your Information', ok: 'Normal' };
  const SEVERITY_ORDER = { high: 0, moderate: 1, info: 2, ok: 3 };
  const SEVERITY_CHART_LABEL = { high: 'High', moderate: 'Moderate', info: 'Info', ok: 'Normal' };

  function cssColor(varName) {
    return getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  }

  function shortConditionName(name) {
    return name.replace(/\s*\(.*$/, '');
  }

  function topSeverity(findings) {
    if (!findings || !findings.length) return 'ok';
    return findings.slice().sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])[0].severity;
  }

  function renderStatTiles(entries) {
    const totalAssessments = entries.length;
    const highConcernCount = entries.filter(e => topSeverity(e.findings) === 'high').length;

    const conditionCounts = {};
    entries.forEach(e => (e.findings || []).forEach(f => {
      if (f.id === 'normal') return;
      const name = shortConditionName(f.name);
      conditionCounts[name] = (conditionCounts[name] || 0) + 1;
    }));
    const topCondition = Object.entries(conditionCounts).sort((a, b) => b[1] - a[1])[0];

    const lastDate = entries.length ? new Date(entries[0].date).toLocaleDateString() : '—';

    const tiles = [
      ['Total Assessments', totalAssessments],
      ['High Concern', highConcernCount],
      ['Most Common Finding', topCondition ? topCondition[0] : '—'],
      ['Last Assessment', lastDate],
    ];
    statsEl.innerHTML = tiles.map(([label, value]) => `
      <div class="stat-tile stat-tile-plain">
        <span class="stat-tile-count">${esc(String(value))}</span>
        <span class="stat-tile-label">${esc(label)}</span>
      </div>
    `).join('');
  }

  function renderSeverityChart(entries) {
    const counts = { high: 0, moderate: 0, info: 0, ok: 0 };
    entries.forEach(e => (e.findings || []).forEach(f => { if (counts[f.severity] != null) counts[f.severity]++; }));

    const labels = [], data = [], colors = [];
    const colorMap = {
      high: cssColor('--color-danger'), moderate: cssColor('--color-warning'),
      info: cssColor('--color-info'), ok: cssColor('--color-ok'),
    };
    ['high', 'moderate', 'info', 'ok'].forEach(sev => {
      if (counts[sev] === 0) return;
      labels.push(SEVERITY_CHART_LABEL[sev]);
      data.push(counts[sev]);
      colors.push(colorMap[sev]);
    });

    new Chart(document.getElementById('severity-chart').getContext('2d'), {
      type: 'doughnut',
      data: { labels, datasets: [{ data, backgroundColor: colors, borderWidth: 0 }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { family: "'Plus Jakarta Sans', sans-serif" } } } },
      },
    });
  }

  function renderConditionsChart(entries) {
    const counts = {};
    entries.forEach(e => (e.findings || []).forEach(f => {
      if (f.id === 'normal') return;
      const name = shortConditionName(f.name);
      counts[name] = (counts[name] || 0) + 1;
    }));
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6);

    new Chart(document.getElementById('conditions-chart').getContext('2d'), {
      type: 'bar',
      data: {
        labels: top.map(([name]) => name),
        datasets: [{ data: top.map(([, count]) => count), backgroundColor: cssColor('--color-primary'), borderRadius: 4 }],
      },
      options: {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { ticks: { precision: 0 } }, y: { grid: { display: false } } },
      },
    });
  }

  function renderRecentActivity(entries) {
    const recent = entries.slice(0, 5);
    recentEl.innerHTML = recent.map(e => {
      const sev = topSeverity(e.findings);
      const dt = new Date(e.date);
      return `
      <div class="card history-entry">
        <div class="history-entry-header">
          <div>
            <strong>${esc(e.patient.name)}</strong>
            <span class="history-meta">${e.patient.age != null ? e.patient.age + ' yrs' : ''}${e.patient.gender ? ' · ' + esc(e.patient.gender) : ''}</span>
          </div>
          <span class="severity-badge severity-badge-${sev}">${SEVERITY_LABEL[sev]}</span>
        </div>
        <div class="history-meta">${dt.toLocaleString()}${e.recordedBy ? ' · recorded by ' + esc(e.recordedBy) : ''}</div>
      </div>`;
    }).join('');
  }

  async function render() {
    const entries = await HealthStorage.getAll();

    if (!entries.length) {
      emptyEl.classList.remove('hidden');
      contentEl.classList.add('hidden');
      return;
    }
    emptyEl.classList.add('hidden');
    contentEl.classList.remove('hidden');

    renderStatTiles(entries);
    renderSeverityChart(entries);
    renderConditionsChart(entries);
    renderRecentActivity(entries);
  }

  render();
})();
