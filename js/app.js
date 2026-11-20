(function () {
  const session = HealthAuth.requireAuth();
  if (!session) return;
  HealthAuth.renderUserBar('user-bar');

  const API_BASE = HealthUtil.getApiBase();

  const form = document.getElementById('health-form');
  const submitBtn = form.querySelector('button[type="submit"]');
  const resultsSection = document.getElementById('results');
  const patientSummaryEl = document.getElementById('patient-summary');
  const findingsListEl = document.getElementById('findings-list');
  const downloadBtn = document.getElementById('download-pdf');
  const newAssessmentBtn = document.getElementById('new-assessment');
  const saveStatusEl = document.getElementById('save-status');
  const backendStatusEl = document.getElementById('backend-status');
  const findingsStatsEl = document.getElementById('findings-stats');
  const reportNavLink = document.querySelector('.form-nav-link-report');
  const esc = HealthUtil.escapeHtml;

  initScrollspy();

  const SEVERITY_LABEL = { high: 'High Concern', moderate: 'Moderate Concern', info: 'For Your Information', ok: 'Normal' };
  const submitBtnLabel = submitBtn ? submitBtn.textContent : 'Analyze Results';

  let lastPatient = null;
  let lastFindings = null;

  async function pingBackend() {
    if (!backendStatusEl) return;
    try {
      const res = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) throw new Error('unhealthy');
      const body = await res.json();
      backendStatusEl.textContent = `● Explainable ML backend: connected (${body.models_loaded} models)`;
      backendStatusEl.className = 'backend-status backend-status-ok';
    } catch (err) {
      backendStatusEl.textContent = '● Explainable ML backend: offline — using local rule-based fallback (no SHAP/LIME)';
      backendStatusEl.className = 'backend-status backend-status-warn';
    }
  }
  pingBackend();

  function initScrollspy() {
    const navLinks = Array.from(document.querySelectorAll('.form-nav-link'));
    const sectionEls = navLinks.map(l => document.getElementById(l.dataset.target)).filter(Boolean);
    if (!('IntersectionObserver' in window) || !sectionEls.length) return;
    const intersecting = new Set();
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) intersecting.add(entry.target.id);
        else intersecting.delete(entry.target.id);
      });
      // Of the currently-intersecting sections, activate the one closest to the top.
      let topMost = null;
      sectionEls.forEach((el) => {
        if (!intersecting.has(el.id)) return;
        if (!topMost || el.getBoundingClientRect().top < topMost.getBoundingClientRect().top) topMost = el;
      });
      if (topMost) navLinks.forEach(l => l.classList.toggle('active', l.dataset.target === topMost.id));
    }, { rootMargin: '-15% 0px -70% 0px', threshold: 0 });
    sectionEls.forEach(el => observer.observe(el));
  }

  function setSubmitLoading(loading) {
    if (!submitBtn) return;
    submitBtn.disabled = loading;
    submitBtn.classList.toggle('btn-loading', loading);
    submitBtn.textContent = loading ? 'Analyzing…' : submitBtnLabel;
  }

  async function getFindings(patient) {
    try {
      const res = await fetch(`${API_BASE}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patient),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`API error ${res.status}`);
      const body = await res.json();
      return { findings: body.findings, usedFallback: false };
    } catch (err) {
      return { findings: HealthRules.detect(patient), usedFallback: true };
    }
  }

  function num(id) {
    const v = document.getElementById(id).value;
    return v === '' ? null : parseFloat(v);
  }
  function str(id) {
    const v = document.getElementById(id).value;
    return v === '' ? null : v;
  }

  function collectPatient() {
    return {
      name: str('name') || 'Unnamed',
      age: num('age'),
      gender: str('gender'),
      height: num('height'),
      weight: num('weight'),
      systolic: num('systolic'),
      diastolic: num('diastolic'),
      fastingGlucose: num('fastingGlucose'),
      hba1c: num('hba1c'),
      hemoglobin: num('hemoglobin'),
      tsh: num('tsh'),
      totalCholesterol: num('totalCholesterol'),
      hdl: num('hdl'),
      ldl: num('ldl'),
      triglycerides: num('triglycerides'),
      sgot: num('sgot'),
      sgpt: num('sgpt'),
      bilirubin: num('bilirubin'),
      urineGlucose: str('urineGlucose'),
      urineProtein: str('urineProtein'),
      urineBlood: str('urineBlood'),
      urineLeukocytes: str('urineLeukocytes'),
      urineNitrites: str('urineNitrites'),
      urinePusCells: num('urinePusCells')
    };
  }

  function renderSummary(p) {
    const bmiInfo = HealthRules.bmiCategory(p.height, p.weight);
    const rows = [
      ['Name', esc(p.name)],
      ['Age', p.age != null ? `${p.age} yrs` : '—'],
      ['Gender', p.gender ? esc(p.gender[0].toUpperCase() + p.gender.slice(1)) : '—'],
      ['BMI', bmiInfo ? `${bmiInfo.bmi} kg/m²` : '—'],
      ['Date', new Date().toLocaleDateString()]
    ];
    patientSummaryEl.innerHTML = rows.map(([k, v]) => `<div><strong>${k}:</strong> ${v}</div>`).join('');
  }

  function renderFindings(findings, options) {
    const degraded = options && options.degraded;
    findingsListEl.innerHTML = findings.map((f, i) => `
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
        ${!degraded ? HealthExplain.findingHtml(f, i) : ''}
      </div>
    `).join('');
    if (!degraded) HealthExplain.init(findingsListEl, findings);
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const patient = collectPatient();
    setSubmitLoading(true);
    const { findings, usedFallback } = await getFindings(patient);
    setSubmitLoading(false);

    lastPatient = patient;
    lastFindings = findings;

    renderSummary(patient);
    findingsStatsEl.innerHTML = HealthUtil.statTilesHtml(findings);
    renderFindings(findings, { degraded: usedFallback });

    saveStatusEl.textContent = '';
    saveStatusEl.className = 'hint save-status';
    if (usedFallback) {
      saveStatusEl.textContent = 'Explainable ML backend unreachable — showing rule-based results without SHAP/LIME.';
      saveStatusEl.classList.add('save-status-warn');
    }
    try {
      await HealthStorage.addEntry(patient, findings, session.username);
      const savedMsg = 'Saved to history.';
      saveStatusEl.textContent = saveStatusEl.textContent ? `${saveStatusEl.textContent} ${savedMsg}` : savedMsg;
      if (!usedFallback) saveStatusEl.classList.add('save-status-ok');
    } catch (err) {
      const warnMsg = 'Could not save to local history (browser storage may be full or disabled).';
      saveStatusEl.textContent = saveStatusEl.textContent ? `${saveStatusEl.textContent} ${warnMsg}` : warnMsg;
      saveStatusEl.classList.add('save-status-warn');
    }

    resultsSection.classList.remove('hidden');
    if (reportNavLink) reportNavLink.classList.remove('hidden');
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  newAssessmentBtn.addEventListener('click', function () {
    form.reset();
    resultsSection.classList.add('hidden');
    if (reportNavLink) { reportNavLink.classList.add('hidden'); reportNavLink.classList.remove('active'); }
    lastPatient = null;
    lastFindings = null;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  downloadBtn.addEventListener('click', function () {
    if (!lastPatient || !lastFindings) return;
    HealthPDF.generate(lastPatient, lastFindings);
  });
})();
