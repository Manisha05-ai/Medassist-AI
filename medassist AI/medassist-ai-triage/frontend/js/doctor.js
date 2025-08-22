const API = 'http://localhost:4000/api';
const form = document.getElementById('doctorLoginForm');
const info = document.getElementById('doctorInfo');
const queueList = document.getElementById('queueList');
const refreshBtn = document.getElementById('refreshQueue');
const clinicsUL = document.getElementById('clinics');

let doctor = null;

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  const res = await fetch(`${API}/doctor/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fingerprintId: data.fingerprintId })
  });
  const out = await res.json();
  if (res.ok) {
    doctor = out.doctor;
    info.classList.remove('hidden');
    info.innerHTML = `<div class="font-semibold">${doctor.name}</div><div class="text-sm text-gray-600">${doctor.speciality}</div>`;
    loadQueue();
    loadClinics();
  } else {
    info.classList.remove('hidden');
    info.textContent = out.error || 'Login failed';
  }
});

async function loadQueue() {
  const res = await fetch(`${API}/queue`);
  const out = await res.json();
  queueList.innerHTML = '';
  out.queue.forEach(v => {
    const badge = v.risk === 'HIGH' ? 'bg-red-600' : (v.risk === 'MODERATE' ? 'bg-amber-500' : 'bg-emerald-600');
    const div = document.createElement('div');
    div.className = 'border rounded-2xl p-4 shadow-sm bg-white';
    div.innerHTML = `
      <div class="flex items-center justify-between mb-2">
        <div class="font-semibold">${v.patientName} <span class="text-xs text-gray-500">(Ticket: ${v.id.slice(0,8)})</span></div>
        <span class="px-2 py-1 text-xs rounded-lg text-white ${badge}">${v.risk}</span>
      </div>
      <div class="text-sm text-gray-600">Created: ${new Date(v.createdAt).toLocaleString()}</div>
      <div class="mt-2 text-sm">
        <div><b>Vitals:</b> HR ${v.vitals?.heartRate || '-'}, BP ${v.vitals?.systolicBP || '-'}/${v.vitals?.diastolicBP || '-'}, Temp ${v.vitals?.temperature || '-'}, Pain ${v.vitals?.painLevel || '-'}</div>
        <div class="mt-1"><b>Symptoms:</b> ${v.symptoms || '-'}</div>
      </div>
      <div class="mt-3 flex gap-3">
        <a class="underline ${v.id ? '' : 'pointer-events-none opacity-50'}" href="${API}/report/current/${v.id}" target="_blank">Download Current Report</a>
        ${v.patientId ? `<a class="underline" href="${API}/report/history/${v.patientId}" target="_blank">Patient History</a>` : '<span class="text-xs text-gray-500">Link patient to enable history</span>'}
      </div>
    `;
    queueList.appendChild(div);
  });
}

async function loadClinics() {
  const res = await fetch(`${API}/nearby`);
  const out = await res.json();
  clinicsUL.innerHTML = '';
  out.clinics.forEach(c => {
    const li = document.createElement('li');
    li.textContent = `${c.name} — ${c.address} (${c.phone})`;
    clinicsUL.appendChild(li);
  });
}

refreshBtn.addEventListener('click', loadQueue);
