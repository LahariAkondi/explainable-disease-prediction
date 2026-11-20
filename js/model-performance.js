(function () {
  const session = HealthAuth.requireAuth();
  if (!session) return;
  HealthAuth.renderUserBar('user-bar');

  const esc = HealthUtil.escapeHtml;
  const API_BASE = HealthUtil.getApiBase();

  const offlineEl = document.getElementById('mp-offline');
  const contentEl = document.getElementById('mp-content');
  const statsEl = document.getElementById('mp-stats');
  const listEl = document.getElementById('model-list');

  const FAMILY_NAME = {
    diabetes: 'Diabetes', hypertension: 'Hypertension', bmi_status: 'BMI Status',
    dyslipidemia: 'Dyslipidemia', anemia: 'Anemia', liver: 'Liver Function',
    thyroid: 'Thyroid', uti: 'Urinary Tract Infection', kidney: 'Kidney Involvement',
    glycosuria: 'Glycosuria',
  };

  function familyName(id) {
    return FAMILY_NAME[id] || id;
  }

  function cssColor(varName) {
    return getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  }

  function renderStats(models) {
    const avgAcc = models.reduce((sum, m) => sum + m.accuracy, 0) / models.length;
    const best = models.slice().sort((a, b) => b.accuracy - a.accuracy)[0];
    const tiles = [
      ['Trained Models', models.length],
      ['Average Accuracy', `${Math.round(avgAcc * 100)}%`],
      ['Best Performing', familyName(best.family_id)],
    ];
    statsEl.innerHTML = tiles.map(([label, value]) => `
      <div class="stat-tile stat-tile-plain">
        <span class="stat-tile-count">${esc(String(value))}</span>
        <span class="stat-tile-label">${esc(label)}</span>
      </div>
    `).join('');
  }

  function renderChart(models) {
    const sorted = models.slice().sort((a, b) => b.accuracy - a.accuracy);
    new Chart(document.getElementById('accuracy-chart').getContext('2d'), {
      type: 'bar',
      data: {
        labels: sorted.map(m => familyName(m.family_id)),
        datasets: [{ data: sorted.map(m => Math.round(m.accuracy * 1000) / 10), backgroundColor: cssColor('--color-primary'), borderRadius: 4 }],
      },
      options: {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (ctx) => `Accuracy: ${ctx.parsed.x}%` } },
        },
        scales: { x: { min: 0, max: 100, ticks: { callback: (v) => v + '%' } }, y: { grid: { display: false } } },
      },
    });
  }

  function modelCardHtml(m) {
    return `
    <div class="card model-card">
      <div class="history-entry-header">
        <div>
          <strong>${esc(familyName(m.family_id))}</strong>
          <span class="history-meta">${m.classes.length} classes · ${m.n_samples.toLocaleString()} training samples</span>
        </div>
        <span class="severity-badge severity-badge-ok">${Math.round(m.accuracy * 100)}% accuracy</span>
      </div>
      <div class="history-meta">F1 (macro): ${m.f1_macro.toFixed(3)} · trained ${new Date(m.trained_at).toLocaleString()} · seed ${m.seed}</div>
      <div class="history-actions">
        <button type="button" class="btn btn-ghost btn-sm toggle-model-detail">View Details</button>
      </div>
      <div class="history-detail hidden">
        <p><strong>Features used:</strong> ${m.features.map(esc).join(', ')}</p>
        <p><strong>Classes:</strong> ${m.classes.map(esc).join(', ')}</p>
      </div>
    </div>`;
  }

  function renderList(models) {
    const sorted = models.slice().sort((a, b) => b.accuracy - a.accuracy);
    listEl.innerHTML = sorted.map(modelCardHtml).join('');
    listEl.querySelectorAll('.toggle-model-detail').forEach(btn => {
      btn.addEventListener('click', function () {
        const detail = btn.closest('.model-card').querySelector('.history-detail');
        const wasHidden = detail.classList.toggle('hidden');
        btn.textContent = wasHidden ? 'View Details' : 'Hide Details';
      });
    });
  }

  async function render() {
    try {
      const res = await fetch(`${API_BASE}/models/metadata`, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      if (!body.models || !body.models.length) throw new Error('No models');

      offlineEl.classList.add('hidden');
      contentEl.classList.remove('hidden');
      renderStats(body.models);
      renderChart(body.models);
      renderList(body.models);
    } catch (err) {
      offlineEl.classList.remove('hidden');
      contentEl.classList.add('hidden');
    }
  }

  render();
})();
