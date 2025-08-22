
/**
 * MedAssist AI Triage Backend (Express)
 * NOTE: Biometric parts are mocked for demo. Replace in /services with real integrations.
 */
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(cors());
app.use(express.json());

// --- Mock Database (JSON files) ---
const DB_DIR = path.join(__dirname, 'data');
const patientsDBPath = path.join(DB_DIR, 'patients.json');
const visitsDBPath = path.join(DB_DIR, 'visits.json');

function readJSON(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }
function writeJSON(p, data) { fs.writeFileSync(p, JSON.stringify(data, null, 2), 'utf8'); }

// Utility: simple rule-based triage (can be swapped for ML later)
function triageRisk(vitals) {
  const { heartRate, systolicBP, diastolicBP, temperature, painLevel = 0 } = vitals;
  let score = 0;
  if (!isNaN(heartRate) && (heartRate < 50 || heartRate > 120)) score += 2;
  if (!isNaN(systolicBP) && (systolicBP < 90 || systolicBP > 180)) score += 2;
  if (!isNaN(diastolicBP) && (diastolicBP < 60 || diastolicBP > 110)) score += 1;
  if (!isNaN(temperature) && (temperature > 38.5 || temperature < 35)) score += 1;
  if (!isNaN(painLevel) && painLevel >= 8) score += 1;
  if (score >= 3) return "HIGH";
  if (score === 2) return "MODERATE";
  return "LOW";
}


// --- Clinical heuristics helpers (lightweight; NOT medical advice) ---
function normalizeText(t) { return (t || "").toString().toLowerCase(); }

function genderAwareChecks(gender, symptomsText) {
  const s = normalizeText(symptomsText);
  const warnings = []; const contradictions = [];
  const menstrualTerms = [/period/, /menstru/, /cramp/, /dysmenorrhea/];
  const pregnancyTerms = [/pregnan/, /labor/, /contraction/, /antenatal/];
  const isMenstrualLike = menstrualTerms.some(rx => rx.test(s));
  const isPregnancyLike = pregnancyTerms.some(rx => rx.test(s));
  if (gender === 'M' && (isMenstrualLike || isPregnancyLike)) {
    contradictions.push('Entered symptoms sound menstrual/pregnancy-related but gender is Male.');
  }
  return { warnings, contradictions };
}

function symptomSignals(symptomsText) {
  const s = normalizeText(symptomsText);
  return {
    chestPain: /(chest pain|tightness|pressure|angina)/.test(s),
    shortBreath: /(short(ness)? of breath|difficulty breathing|dyspnea)/.test(s),
    neuroDeficit: /(slurred speech|face droop|weakness one side|stroke)/.test(s),
    severeBleed: /(severe bleeding|uncontrolled bleed)/.test(s),
    syncope: /(passed out|faint(ed)?|syncope)/.test(s),
    abdominalPain: /(abdominal pain|stomach ache|tummy pain)/.test(s),
    periodCramps: /(period cramp|menstrual cramp|dysmenorrhea)/.test(s)
  };
}

function triageRisk(vitals, demographics = {}, symptomsText = '') {
  const { heartRate, systolicBP, diastolicBP, temperature, painLevel = 0, spo2, weight } = vitals;
  const { gender = 'O', age = null } = demographics;
  const sig = symptomSignals(symptomsText);
  const checks = genderAwareChecks(gender, symptomsText);
  let score = 0;
  if (!isNaN(heartRate) && (heartRate < 50 || heartRate > 120)) score += 2;
  if (!isNaN(systolicBP) && (systolicBP < 90 || systolicBP > 180)) score += 2;
  if (!isNaN(diastolicBP) && (diastolicBP < 60 || diastolicBP > 110)) score += 1;
  if (!isNaN(temperature) && (temperature > 38.5 || temperature < 35)) score += 1;
  if (!isNaN(spo2) && (spo2 < 92)) score += 2;
  if (!isNaN(weight) && (weight < 40 || weight > 130)) score += 1;
  if (!isNaN(painLevel) && painLevel >= 8) score += 1;
  if (sig.neuroDeficit || sig.severeBleed) score += 4;
  if (sig.chestPain && (age >= 40 || (!isNaN(spo2) && spo2 < 95))) score += 2;
  if (sig.shortBreath && (!isNaN(spo2) && spo2 < 95)) score += 2;
  if (sig.syncope) score += 2;
  let flags = []; let warnings = [];
  if (checks.contradictions.length) {
    warnings = warnings.concat(checks.contradictions);
    flags.push('input-contradiction');
    if (score < 3) score = Math.min(score, 1);
  }
  let risk = 'LOW';
  if (score >= 5) risk = 'HIGH';
  else if (score >= 3) risk = 'MODERATE';
  return { risk, score, flags, warnings, signals: sig };
}

// --- Routes ---


// Health check
app.get('/api/health', (req, res) => res.json({ status: 'ok', ts: Date.now() }));

// Phase 1: Triage classification
app.post('/api/triage', (req, res) => {
  const { vitals, symptoms, patientName, demographics = {} } = req.body || {};
  const visits = readJSON(visitsDBPath);
  const id = uuidv4();
  const { risk, score, flags, warnings, signals } = triageRisk(vitals || {}, demographics || {}, symptoms || '');
  const ticket = { id, vitals, symptoms, patientName, demographics, risk, score, flags, warnings, signals, createdAt: new Date().toISOString(), patientId: null };
  visits.push(ticket);
  writeJSON(visitsDBPath, visits);
  res.json({ risk, ticketId: id, warnings, score, signals });
});

// Phase 2: Patient biometric login (mock)
app.post('/api/patient/login', (req, res) => {
  const { mode, identifier } = req.body || {};
  const patients = readJSON(patientsDBPath);

  // Mock match: in real life, identifier is a biometric template. Here we match a demo string.
  const match = patients.find(p => p.biometrics?.[mode] && p.biometrics[mode] === identifier);

  if (!match) {
    return res.status(401).json({ error: "Patient not found. (Demo uses sample identifiers: FP123, FACE123, IRIS123)" });
  }
  res.json({ patient: match });
});

// Link triage ticket to a patient after login
app.post('/api/visit/link', (req, res) => {
  const { ticketId, patientId } = req.body || {};
  const visits = readJSON(visitsDBPath);
  const patients = readJSON(patientsDBPath);

  const visit = visits.find(v => v.id === ticketId);
  const patient = patients.find(p => p.id === patientId);
  if (!visit || !patient) return res.status(400).json({ error: "Invalid ticket or patient" });

  visit.patientId = patientId;
  writeJSON(visitsDBPath, visits);
  res.json({ ok: true, visit });
});

// Phase 3: Doctor login (mock fingerprint) and queue
app.post('/api/doctor/login', (req, res) => {
  const { fingerprintId } = req.body || {};
  // Demo single doctor
  if (fingerprintId !== 'DOCFP001') return res.status(401).json({ error: "Doctor not found. Use DOCFP001 for demo." });
  res.json({ doctor: { id: 'D1', name: 'Dr. A. Kumar', speciality: 'Emergency Medicine' }});
});

// Get prioritized queue (HIGH -> MODERATE -> LOW), newest first within each group
app.get('/api/queue', (req, res) => {
  const visits = readJSON(visitsDBPath);
  const riskOrder = { HIGH: 0, MODERATE: 1, LOW: 2 };
  const sorted = visits.slice().sort((a, b) => {
    const r = riskOrder[a.risk] - riskOrder[b.risk];
    if (r !== 0) return r;
    return new Date(b.createdAt) - new Date(a.createdAt);
  });
  res.json({ queue: sorted });
});

// Get patient records
app.get('/api/patient/:id', (req, res) => {
  const patients = readJSON(patientsDBPath);
  const patient = patients.find(p => p.id === req.params.id);
  if (!patient) return res.status(404).json({ error: "Patient not found" });
  res.json({ patient });
});

// Generate current situation PDF report for a visit (ticket)
app.get('/api/report/current/:ticketId', (req, res) => {
  const ticketId = req.params.ticketId;
  const visits = readJSON(visitsDBPath);
  const patients = readJSON(patientsDBPath);
  const visit = visits.find(v => v.id === ticketId);
  if (!visit) return res.status(404).json({ error: "Visit not found" });

  const patient = visit.patientId ? patients.find(p => p.id === visit.patientId) : null;

  const doc = new PDFDocument();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="current_report_${ticketId}.pdf"`);
  doc.pipe(res);

  doc.fontSize(18).text('MedAssist AI - Current Situation Report', { underline: true });
  doc.moveDown();
  doc.fontSize(12).text(`Ticket ID: ${visit.id}`);
  doc.text(`Created At: ${visit.createdAt}`);
  doc.text(`Risk: ${visit.risk}`);
  doc.moveDown();
  if (patient) {
    doc.text(`Patient: ${patient.name} (ID: ${patient.id})`);
    doc.text(`Age: ${patient.age} | Sex: ${patient.sex}`);
  } else {
    doc.text(`Patient: Not linked yet`);
  }
  doc.moveDown();
  doc.text('Vitals:');
  Object.entries(visit.vitals || {}).forEach(([k, v]) => doc.text(` - ${k}: ${v}`));
  doc.moveDown();
  doc.text('Symptoms:');
  doc.text(visit.symptoms || 'N/A');

  doc.end();
});

// Generate previous records (history) PDF for a patient
app.get('/api/report/history/:patientId', (req, res) => {
  const { patientId } = req.params;
  const patients = readJSON(patientsDBPath);
  const visits = readJSON(visitsDBPath);
  const patient = patients.find(p => p.id === patientId);
  if (!patient) return res.status(404).json({ error: "Patient not found" });

  const doc = new PDFDocument();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="history_${patientId}.pdf"`);
  doc.pipe(res);

  doc.fontSize(18).text('MedAssist AI - Patient Medical History', { underline: true });
  doc.moveDown();
  doc.fontSize(12).text(`Patient: ${patient.name} (ID: ${patient.id})`);
  doc.text(`Age: ${patient.age} | Sex: ${patient.sex}`);
  doc.text(`Allergies: ${patient.allergies?.join(', ') || 'None'}`);
  doc.moveDown();
  doc.text('Past Visits:');

  visits.filter(v => v.patientId === patientId).forEach(v => {
    doc.moveDown(0.5);
    doc.text(`Visit ${v.id} | ${v.createdAt} | Risk: ${v.risk}`);
    Object.entries(v.vitals || {}).forEach(([k, val]) => doc.text(`   - ${k}: ${val}`));
    doc.text(`   Symptoms: ${v.symptoms || 'N/A'}`);
  });

  doc.end();
});

// Nearby clinics (mock; replace with Google Places API)
app.get('/api/nearby', (req, res) => {
  res.json({
    clinics: [
      { name: "CityCare Clinic", address: "12 MG Road", phone: "+91-98765-00001" },
      { name: "Sunrise Health Center", address: "44 Anna Salai", phone: "+91-98765-00002" },
      { name: "WellLife Hospital OPD", address: "301 Ring Road", phone: "+91-98765-00003" }
    ]
  });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`MedAssist backend running on http://localhost:${PORT}`));
