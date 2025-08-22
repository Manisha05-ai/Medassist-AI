const API = 'http://localhost:4000/api';

const form = document.getElementById('triageForm');
const badge = document.getElementById('resultBadge');
const warnBox = document.createElement('div');
warnBox.className = 'mt-3 text-sm';
form.parentElement.appendChild(warnBox);

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  const vitals = {
    heartRate: Number(data.heartRate),
    systolicBP: Number(data.systolicBP),
    diastolicBP: Number(data.diastolicBP),
    temperature: Number(data.temperature),
    painLevel: Number(data.painLevel)
  };
  const res = await fetch(`${API}/triage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ vitals, symptoms: data.symptoms, patientName: data.patientName })
  });
  const out = await res.json();
  const warnings = out.warnings || [];
  const risk = out.risk;

  badge.classList.remove('hidden');
  warnBox.innerHTML = warnings.length ? `<div class='p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800'>` + warnings.map(w=>`• ${w}`).join('<br>') + `</div>` : '';
  badge.textContent = risk + ' RISK';
  badge.className = 'px-3 py-2 rounded-xl text-white text-sm font-semibold';
  if (risk === 'HIGH') badge.classList.add('bg-red-600');
  else if (risk === 'MODERATE') badge.classList.add('bg-amber-500');
  else badge.classList.add('bg-emerald-600');
  // store ticketId for user convenience
  navigator.clipboard.writeText(out.ticketId).catch(()=>{});
  alert('Ticket created. Ticket ID copied to clipboard: ' + out.ticketId);
});
