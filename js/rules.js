/**
 * HealthRules — client-side rule-based screening engine.
 * Pattern-matches submitted values against common clinical reference ranges.
 * Every rule is skipped automatically when its required input is missing.
 */
const HealthRules = (function () {

  function push(list, finding) {
    list.push(finding);
  }

  function bmiCategory(heightCm, weightKg) {
    if (!heightCm || !weightKg) return null;
    const h = heightCm / 100;
    const bmi = weightKg / (h * h);
    return { bmi: Math.round(bmi * 10) / 10 };
  }

  function detect(p) {
    const findings = [];

    // ---------- Diabetes / Prediabetes ----------
    (function diabetes() {
      const g = p.fastingGlucose, a1c = p.hba1c;
      if (g == null && a1c == null) return;

      let severity = null, notes = [];
      if (g != null) {
        if (g >= 126) { severity = 'high'; notes.push(`fasting glucose ${g} mg/dL (≥126 mg/dL)`); }
        else if (g >= 100) { severity = severity || 'moderate'; notes.push(`fasting glucose ${g} mg/dL (100–125 mg/dL)`); }
      }
      if (a1c != null) {
        if (a1c >= 6.5) { severity = 'high'; notes.push(`HbA1c ${a1c}% (≥6.5%)`); }
        else if (a1c >= 5.7) { severity = severity || 'moderate'; notes.push(`HbA1c ${a1c}% (5.7–6.4%)`); }
      }
      if (!severity) return;

      const isDiabetes = severity === 'high';
      push(findings, {
        id: 'diabetes',
        name: isDiabetes ? 'Diabetes Mellitus (likely)' : 'Prediabetes (borderline blood sugar)',
        severity,
        explanation: `Based on ${notes.join(' and ')}, your blood sugar levels are ${isDiabetes ? 'in the diabetic range' : 'above normal, in the prediabetic range'}.`,
        recommendations: isDiabetes ? [
          'Consult a physician/endocrinologist for confirmatory testing and a treatment plan.',
          'Reduce intake of refined sugar and processed carbohydrates.',
          'Engage in at least 30 minutes of moderate physical activity most days.',
          'Monitor blood glucose regularly and get periodic HbA1c checks.'
        ] : [
          'Adopt a low-sugar, high-fiber diet and increase physical activity.',
          'Recheck fasting glucose / HbA1c in 3–6 months.',
          'Maintain a healthy body weight to reduce diabetes risk.'
        ]
      });
    })();

    // ---------- Hypertension ----------
    (function bloodPressure() {
      const s = p.systolic, d = p.diastolic;
      if (s == null && d == null) return;

      let severity = null, label = null;
      if ((s != null && s >= 140) || (d != null && d >= 90)) { severity = 'high'; label = 'Hypertension (Stage 2)'; }
      else if ((s != null && s >= 130) || (d != null && d >= 80)) { severity = 'moderate'; label = 'Hypertension (Stage 1)'; }
      else if (s != null && s >= 120 && (d == null || d < 80)) { severity = 'info'; label = 'Elevated Blood Pressure'; }
      if (!severity) return;

      push(findings, {
        id: 'hypertension',
        name: label,
        severity,
        explanation: `Blood pressure reading${s != null && d != null ? ` of ${s}/${d} mmHg` : ''} is above the normal range (<120/80 mmHg).`,
        recommendations: [
          'Reduce salt/sodium intake and limit processed foods.',
          'Monitor blood pressure regularly at home.',
          'Maintain a healthy weight and exercise regularly.',
          'Limit alcohol and avoid smoking.',
          severity === 'high' ? 'Consult a physician promptly — Stage 2 hypertension may need medication.' : 'Recheck BP periodically and consult a doctor if it stays elevated.'
        ]
      });
    })();

    // ---------- BMI (Obesity / Underweight) ----------
    (function bmi() {
      const r = bmiCategory(p.height, p.weight);
      if (!r) return;
      const { bmi } = r;

      if (bmi >= 30) {
        push(findings, {
          id: 'obesity', name: 'Obesity', severity: 'moderate',
          explanation: `BMI is ${bmi} kg/m² (≥30), which falls in the obese range and raises risk for diabetes, heart disease, and joint problems.`,
          recommendations: [
            'Adopt a calorie-controlled, balanced diet.',
            'Increase physical activity gradually with a structured plan.',
            'Consult a physician or dietitian for a personalized weight-management plan.'
          ]
        });
      } else if (bmi >= 25) {
        push(findings, {
          id: 'overweight', name: 'Overweight', severity: 'info',
          explanation: `BMI is ${bmi} kg/m² (25–29.9), which is above the healthy range.`,
          recommendations: ['Increase physical activity.', 'Moderate portion sizes and reduce processed food intake.']
        });
      } else if (bmi < 18.5) {
        push(findings, {
          id: 'underweight', name: 'Underweight', severity: 'info',
          explanation: `BMI is ${bmi} kg/m² (<18.5), which is below the healthy range.`,
          recommendations: ['Increase intake of nutrient-dense, calorie-rich foods.', 'Consult a physician to rule out underlying causes.']
        });
      }
    })();

    // ---------- Dyslipidemia ----------
    (function lipids() {
      const tc = p.totalCholesterol, hdl = p.hdl, ldl = p.ldl, tg = p.triglycerides;
      if (tc == null && hdl == null && ldl == null && tg == null) return;

      const issues = [];
      if (tc != null) {
        if (tc >= 240) issues.push(`total cholesterol ${tc} mg/dL (high, ≥240)`);
        else if (tc >= 200) issues.push(`total cholesterol ${tc} mg/dL (borderline, 200–239)`);
      }
      if (ldl != null) {
        if (ldl >= 160) issues.push(`LDL ${ldl} mg/dL (high, ≥160)`);
        else if (ldl >= 130) issues.push(`LDL ${ldl} mg/dL (borderline, 130–159)`);
      }
      if (tg != null) {
        if (tg >= 200) issues.push(`triglycerides ${tg} mg/dL (high, ≥200)`);
        else if (tg >= 150) issues.push(`triglycerides ${tg} mg/dL (borderline, 150–199)`);
      }
      const hdlThreshold = p.gender === 'female' ? 50 : 40;
      if (hdl != null && hdl < hdlThreshold) issues.push(`HDL ${hdl} mg/dL (low, <${hdlThreshold})`);

      if (issues.length === 0) return;
      const severity = issues.some(i => i.includes('high')) ? 'moderate' : 'info';

      push(findings, {
        id: 'dyslipidemia', name: 'Dyslipidemia (abnormal cholesterol/lipid profile)', severity,
        explanation: `Lipid panel shows: ${issues.join('; ')}. This pattern is associated with increased cardiovascular risk.`,
        recommendations: [
          'Reduce saturated fat, trans fat, and fried food intake.',
          'Increase fiber intake (fruits, vegetables, whole grains).',
          'Exercise regularly to raise HDL and lower triglycerides.',
          'Consult a physician regarding statin therapy if levels remain high.'
        ]
      });
    })();

    // ---------- Anemia ----------
    (function anemia() {
      const hb = p.hemoglobin;
      if (hb == null) return;
      const threshold = p.gender === 'female' ? 12 : 13;
      if (hb >= threshold) return;
      const severity = hb < 8 ? 'high' : 'moderate';

      push(findings, {
        id: 'anemia', name: severity === 'high' ? 'Severe Anemia' : 'Anemia', severity,
        explanation: `Hemoglobin is ${hb} g/dL, below the normal threshold of ${threshold} g/dL for ${p.gender === 'female' ? 'women' : 'men'}.`,
        recommendations: [
          'Increase iron-rich foods (leafy greens, legumes, red meat, fortified cereals).',
          'Pair iron-rich foods with vitamin C to improve absorption.',
          severity === 'high' ? 'Seek prompt medical evaluation — severe anemia may need urgent treatment.' : 'Consult a physician for further tests (iron studies, B12, folate) if levels persist.'
        ]
      });
    })();

    // ---------- Liver function ----------
    (function liver() {
      const sgot = p.sgot, sgpt = p.sgpt, bili = p.bilirubin;
      if (sgot == null && sgpt == null && bili == null) return;

      const issues = [];
      if (sgot != null && sgot > 40) issues.push(`SGOT/AST ${sgot} U/L (normal ≤40)`);
      if (sgpt != null && sgpt > 41) issues.push(`SGPT/ALT ${sgpt} U/L (normal ≤41)`);
      if (bili != null && bili > 1.2) issues.push(`total bilirubin ${bili} mg/dL (normal ≤1.2)`);
      if (issues.length === 0) return;

      const severity = (sgot > 120 || sgpt > 120 || bili > 3) ? 'high' : 'moderate';
      push(findings, {
        id: 'liver', name: 'Liver Dysfunction (possible hepatitis / fatty liver)', severity,
        explanation: `Liver panel shows abnormal values: ${issues.join('; ')}. This can indicate liver inflammation, fatty liver, or hepatitis.`,
        recommendations: [
          'Avoid alcohol and hepatotoxic medications until evaluated.',
          'Consult a physician for further tests (viral hepatitis panel, liver ultrasound).',
          'Maintain a healthy weight and balanced diet to reduce fatty liver risk.'
        ]
      });
    })();

    // ---------- Thyroid ----------
    (function thyroid() {
      const tsh = p.tsh;
      if (tsh == null) return;
      if (tsh > 4.0) {
        push(findings, {
          id: 'hypothyroid', name: 'Hypothyroidism (likely)', severity: tsh > 10 ? 'high' : 'moderate',
          explanation: `TSH is ${tsh} mIU/L, above the normal range (0.4–4.0 mIU/L), suggesting an underactive thyroid.`,
          recommendations: [
            'Consult a physician/endocrinologist for confirmatory tests (free T4) and treatment.',
            'Report symptoms like fatigue, weight gain, or cold intolerance to your doctor.'
          ]
        });
      } else if (tsh < 0.4) {
        push(findings, {
          id: 'hyperthyroid', name: 'Hyperthyroidism (likely)', severity: 'moderate',
          explanation: `TSH is ${tsh} mIU/L, below the normal range (0.4–4.0 mIU/L), suggesting an overactive thyroid.`,
          recommendations: [
            'Consult a physician/endocrinologist for confirmatory tests (free T4/T3) and treatment.',
            'Report symptoms like palpitations, weight loss, or heat intolerance to your doctor.'
          ]
        });
      }
    })();

    // ---------- Urinalysis: UTI ----------
    (function uti() {
      const leuko = p.urineLeukocytes === 'positive';
      const nitrites = p.urineNitrites === 'positive';
      const pus = p.urinePusCells != null && p.urinePusCells > 5;
      if (!leuko && !nitrites && !pus) return;

      const signs = [];
      if (leuko) signs.push('leukocytes positive');
      if (nitrites) signs.push('nitrites positive');
      if (pus) signs.push(`pus cells ${p.urinePusCells}/HPF (elevated, normal ≤5)`);

      push(findings, {
        id: 'uti', name: 'Urinary Tract Infection (possible)', severity: nitrites ? 'moderate' : 'info',
        explanation: `Urinalysis shows ${signs.join(', ')}, which is commonly associated with a urinary tract infection.`,
        recommendations: [
          'Drink plenty of water.',
          'Consult a physician — a urine culture and antibiotics may be needed.',
          'Avoid holding urine for long periods.'
        ]
      });
    })();

    // ---------- Urinalysis: Kidney / Proteinuria / Hematuria ----------
    (function kidney() {
      const protein = p.urineProtein === 'positive';
      const blood = p.urineBlood === 'positive';
      if (!protein && !blood) return;

      const signs = [];
      if (protein) signs.push('protein positive (proteinuria)');
      if (blood) signs.push('blood positive (hematuria)');

      push(findings, {
        id: 'kidney', name: 'Possible Kidney Involvement', severity: protein ? 'moderate' : 'info',
        explanation: `Urinalysis shows ${signs.join(', ')}. This can be a sign of kidney irritation, infection, or, if persistent, kidney disease — especially in combination with diabetes or hypertension.`,
        recommendations: [
          'Consult a physician for further kidney function tests (serum creatinine, eGFR).',
          'Keep blood sugar and blood pressure well controlled, as both affect kidney health.',
          'Stay well hydrated unless advised otherwise by a doctor.'
        ]
      });
    })();

    // ---------- Urinalysis: Glycosuria (supports diabetes signal) ----------
    (function glycosuria() {
      if (p.urineGlucose !== 'positive') return;
      push(findings, {
        id: 'glycosuria', name: 'Glycosuria (glucose in urine)', severity: 'moderate',
        explanation: 'Glucose detected in urine, which typically occurs when blood sugar is significantly elevated and can support a diabetes diagnosis.',
        recommendations: [
          'Get a fasting blood glucose and HbA1c test if not already done.',
          'Consult a physician for evaluation.'
        ]
      });
    })();

    // ---------- No findings ----------
    if (findings.length === 0) {
      push(findings, {
        id: 'normal', name: 'No abnormalities detected', severity: 'ok',
        explanation: 'Based on the values provided, all parameters fall within typical reference ranges.',
        recommendations: [
          'Maintain a balanced diet and regular physical activity.',
          'Continue routine health check-ups.',
          'Provide more test results for a more complete screening.'
        ]
      });
    }

    const order = { high: 0, moderate: 1, info: 2, ok: 3 };
    findings.sort((a, b) => order[a.severity] - order[b.severity]);
    return findings;
  }

  return { detect, bmiCategory };
})();
