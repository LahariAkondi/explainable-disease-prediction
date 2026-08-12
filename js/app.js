(function () {
  const form = document.getElementById('health-form');
  const resultsSection = document.getElementById('results');
  const patientSummaryEl = document.getElementById('patient-summary');
  const findingsListEl = document.getElementById('findings-list');
  const downloadBtn = document.getElementById('download-pdf');
  const newAssessmentBtn = document.getElementById('new-assessment');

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
      ['Name', p.name],
      ['Age', p.age != null ? `${p.age} yrs` : '—'],
      ['Gender', p.gender ? p.gender[0].toUpperCase() + p.gender.slice(1) : '—'],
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

  form.addEventListener('submit', function (e) {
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
    generatePDF(lastPatient, lastFindings);
  });

  function generatePDF(p, findings) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 48;
    const maxWidth = pageWidth - margin * 2;
    let y = 56;

    function ensureSpace(lineHeight) {
      if (y + lineHeight > doc.internal.pageSize.getHeight() - margin) {
        doc.addPage();
        y = 56;
      }
    }

    doc.setFontSize(18);
    doc.setFont(undefined, 'bold');
    doc.text('HealthScan — Assessment Report', margin, y);
    y += 26;

    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    doc.setTextColor(90);
    doc.text(`Generated on ${new Date().toLocaleString()}`, margin, y);
    doc.setTextColor(0);
    y += 22;

    doc.setDrawColor(200);
    doc.line(margin, y, pageWidth - margin, y);
    y += 20;

    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    doc.text('Patient Details', margin, y);
    y += 18;

    const bmiInfo = HealthRules.bmiCategory(p.height, p.weight);
    doc.setFont(undefined, 'normal');
    doc.setFontSize(10.5);
    const details = [
      `Name: ${p.name}`,
      `Age: ${p.age != null ? p.age + ' yrs' : 'N/A'}`,
      `Gender: ${p.gender || 'N/A'}`,
      `BMI: ${bmiInfo ? bmiInfo.bmi + ' kg/m2' : 'N/A'}`
    ];
    details.forEach(line => { ensureSpace(16); doc.text(line, margin, y); y += 16; });
    y += 10;

    doc.setDrawColor(200);
    doc.line(margin, y, pageWidth - margin, y);
    y += 20;

    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    ensureSpace(20);
    doc.text('Findings', margin, y);
    y += 18;

    findings.forEach((f, idx) => {
      ensureSpace(20);
      doc.setFontSize(11.5);
      doc.setFont(undefined, 'bold');
      const title = `${idx + 1}. ${f.name} [${f.severity.toUpperCase()}]`;
      doc.text(title, margin, y);
      y += 16;

      doc.setFontSize(10);
      doc.setFont(undefined, 'normal');
      const expLines = doc.splitTextToSize(f.explanation, maxWidth);
      expLines.forEach(line => { ensureSpace(14); doc.text(line, margin, y); y += 14; });

      if (f.recommendations && f.recommendations.length) {
        y += 2;
        ensureSpace(14);
        doc.setFont(undefined, 'italic');
        doc.text('Recommendations:', margin, y);
        y += 14;
        doc.setFont(undefined, 'normal');
        f.recommendations.forEach(rec => {
          const recLines = doc.splitTextToSize(`• ${rec}`, maxWidth - 10);
          recLines.forEach(line => { ensureSpace(14); doc.text(line, margin + 10, y); y += 14; });
        });
      }
      y += 12;
    });

    ensureSpace(50);
    y += 6;
    doc.setDrawColor(200);
    doc.line(margin, y, pageWidth - margin, y);
    y += 16;
    doc.setFontSize(8.5);
    doc.setFont(undefined, 'italic');
    doc.setTextColor(110);
    const disclaimer = doc.splitTextToSize(
      'This report is generated automatically from reference-range pattern matching and is intended for educational/screening purposes only. It is not a medical diagnosis. Please consult a licensed physician for proper evaluation and treatment.',
      maxWidth
    );
    disclaimer.forEach(line => { ensureSpace(12); doc.text(line, margin, y); y += 12; });

    const safeName = (p.name || 'patient').replace(/[^a-z0-9]+/gi, '_');
    doc.save(`HealthScan_Report_${safeName}.pdf`);
  }
})();
