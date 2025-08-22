const API = 'http://localhost:4000/api';
const form = document.getElementById('patientLoginForm');
const info = document.getElementById('patientInfo');
const linkDiv = document.getElementById('linkTicket');
const linkBtn = document.getElementById('linkBtn');
const ticketInput = document.getElementById('ticketId');

let currentPatient = null;

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  const res = await fetch(`${API}/patient/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: data.mode, identifier: data.identifier })
  });
  const out = await res.json();
  if (res.ok) {
    currentPatient = out.patient;
    info.classList.remove('hidden');
    info.innerHTML = `
      <div class="flex items-center justify-between">
        <div>
          <div class="font-semibold text-lg">${out.patient.name} (ID: ${out.patient.id})</div>
          <div class="text-sm text-gray-600">Age: ${out.patient.age} | Sex: ${out.patient.sex}</div>
          <div class="text-sm mt-1">Allergies: ${out.patient.allergies?.join(', ') || 'None'}</div>
        </div>
        <div class="flex gap-2">
          <a class="underline" href="${API}/report/history/${out.patient.id}" target="_blank">Download History (PDF)</a>
        </div>
      </div>
    `;
    linkDiv.classList.remove('hidden');
  } else {
    info.classList.remove('hidden');
    info.textContent = out.error || 'Login failed';
  }
});

linkBtn.addEventListener('click', async () => {
  if (!currentPatient) return alert('Login first.');
  const ticketId = ticketInput.value.trim();
  if (!ticketId) return alert('Enter ticket ID');
  const res = await fetch(`${API}/visit/link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticketId, patientId: currentPatient.id })
  });
  const out = await res.json();
  if (res.ok) {
    alert('Ticket linked! Now doctor can view and you can download current report from doctor queue card.');
  } else {
    alert(out.error || 'Failed to link');
  }
});
