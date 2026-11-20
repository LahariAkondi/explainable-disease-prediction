/**
 * HealthExplain — renders the "Why this result?" SHAP/LIME panel for a
 * finding card. Charts are built lazily (only when a panel is expanded)
 * using Chart.js, loaded via CDN in index.html/history.html.
 */
const HealthExplain = (function () {
  const chartInstances = new WeakMap(); // canvas -> Chart

  function cssColor(varName) {
    return getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  }

  function itemValue(item, method) {
    return method === 'shap' ? item.contribution : item.weight;
  }

  function summarySentence(items, method) {
    if (!items.length) return '';
    const top = items.slice().sort((a, b) => Math.abs(itemValue(b, method)) - Math.abs(itemValue(a, method)))[0];
    const direction = itemValue(top, method) >= 0 ? 'increased' : 'decreased';
    return `${top.feature} ${direction} the likelihood of this result the most, according to the model's own ${method.toUpperCase()} attribution.`;
  }

  function drawChart(canvas, items, method) {
    const existing = chartInstances.get(canvas);
    if (existing) existing.destroy();

    const ordered = items.slice().sort((a, b) => Math.abs(itemValue(a, method)) - Math.abs(itemValue(b, method)));
    const dangerColor = cssColor('--color-danger') || '#c0392b';
    const okColor = cssColor('--color-ok') || '#227a4b';

    const chart = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: ordered.map(it => it.feature),
        datasets: [{
          data: ordered.map(it => itemValue(it, method)),
          backgroundColor: ordered.map(it => (itemValue(it, method) >= 0 ? dangerColor : okColor)),
          borderRadius: 4,
        }],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `${method === 'shap' ? 'Contribution' : 'Weight'}: ${ctx.parsed.x.toFixed(4)}`,
            },
          },
        },
        scales: {
          x: {
            title: { display: true, text: method === 'shap' ? 'SHAP contribution (→ increases risk)' : 'LIME weight (→ increases risk)' },
            grid: { color: 'rgba(0,0,0,0.06)' },
          },
          y: { grid: { display: false } },
        },
      },
    });
    chartInstances.set(canvas, chart);
  }

  function activate(panel, finding, method) {
    panel.querySelectorAll('.explain-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.method === method);
    });
    const items = method === 'shap' ? finding.shap : finding.lime;
    panel.querySelector('.explain-summary').textContent = summarySentence(items || [], method);
    drawChart(panel.querySelector('.explain-chart'), items || [], method);
  }

  function findingHtml(finding, idx) {
    if (!finding.shap || !finding.shap.length) return '';
    return `
      <div class="explain-toggle-wrap" data-idx="${idx}">
        <button type="button" class="explain-toggle">Why this result? <span class="explain-caret">▾</span></button>
        <div class="explain-panel">
          <div class="explain-tabs">
            <button type="button" class="explain-tab active" data-method="shap">SHAP</button>
            <button type="button" class="explain-tab" data-method="lime">LIME</button>
          </div>
          <p class="explain-summary"></p>
          <div class="explain-chart-wrap"><canvas class="explain-chart"></canvas></div>
        </div>
      </div>`;
  }

  function init(container, findings) {
    container.querySelectorAll('.explain-toggle-wrap').forEach(wrap => {
      const idx = Number(wrap.dataset.idx);
      const finding = findings[idx];
      if (!finding) return;
      const toggle = wrap.querySelector('.explain-toggle');
      const panel = wrap.querySelector('.explain-panel');
      let opened = false;

      toggle.addEventListener('click', function () {
        const isOpen = panel.classList.toggle('is-open');
        toggle.classList.toggle('is-open', isOpen);
        if (isOpen && !opened) {
          activate(panel, finding, 'shap');
          opened = true;
        }
      });

      panel.querySelectorAll('.explain-tab').forEach(tab => {
        tab.addEventListener('click', function () {
          activate(panel, finding, tab.dataset.method);
        });
      });
    });
  }

  return { findingHtml, init };
})();
