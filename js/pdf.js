/**
 * HealthPDF — builds the downloadable assessment report PDF.
 * Shared between the live assessment page and the History page so every
 * record (past or present) can be exported the same way.
 */
(function () {
  function generate(p, findings) {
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

  window.HealthPDF = { generate };
})();
