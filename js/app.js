(function () {
  const session = HealthAuth.requireAuth();
  if (!session) return;
  HealthAuth.renderUserBar('user-bar');

  const form = document.getElementById('health-form');
  const resultsSection = document.getElementById('results');
  const patientSummaryEl = document.getElementById('patient-summary');
  const findingsListEl = document.getElementById('findings-list');
  const downloadBtn = document.getElementById('download-pdf');
  const newAssessmentBtn = document.getElementById('new-assessment');
  const saveStatusEl = document.getElementById('save-status');
  const esc = HealthUtil.escapeHtml;

  HealthFileUI.render('file-status');

  const SEVERITY_LABEL = { high: 'High Concern', moderate: 'Moderate Concern', info: 'For Your Information', ok: 'Normal' };

  let lastPatient = null;
  let lastFindings = null;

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

  function renderFindings(findings) {
    findingsListEl.innerHTML = findings.map(f => `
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
      </div>
    `).join('');
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const patient = collectPatient();
    const findings = HealthRules.detect(patient);

    lastPatient = patient;
    lastFindings = findings;

    renderSummary(patient);
    renderFindings(findings);

    saveStatusEl.textContent = '';
    saveStatusEl.className = 'hint save-status';
    try {
      await HealthStorage.addEntry(patient, findings, session.username);
      saveStatusEl.textContent = '✅ Saved to history.';
      saveStatusEl.classList.add('save-status-ok');
    } catch (err) {
      saveStatusEl.textContent = '⚠ Not saved — connect a history file above to keep this record.';
      saveStatusEl.classList.add('save-status-warn');
    }

    resultsSection.classList.remove('hidden');
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  newAssessmentBtn.addEventListener('click', function () {
    form.reset();
    resultsSection.classList.add('hidden');
    lastPatient = null;
    lastFindings = null;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  downloadBtn.addEventListener('click', function () {
    if (!lastPatient || !lastFindings) return;
    HealthPDF.generate(lastPatient, lastFindings);
  });
})();
