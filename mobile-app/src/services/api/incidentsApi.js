import { api } from './apiClient';
import { INCIDENT_STATUS } from '../../constants/incidentStatus';

// ---- history list ----------------------------------------------------------
// The history screen expects: { id: 'i1', riderName, occurredAt, status: INCIDENT_STATUS.ACCIDENT | SAFE }
//
// Safe includes both cancelled warnings and resolved emergencies.
// Extras: `role` ('RIDER' = your own incident, 'CONTACT' = an alert you received as someone's
// emergency contact) and `serverStatus` (the exact status, used to pick the right screen on tap).

const toApp = (i) => ({
  id: String(i.id),
  riderName: i.riderName,
  occurredAt: i.detectedAt,
  status: ['CANCELLED_SAFE', 'RESOLVED'].includes(i.status) ? INCIDENT_STATUS.SAFE : INCIDENT_STATUS.ACCIDENT,
  trigger: i.trigger,
  role: i.role,
  serverStatus: i.status,
  acknowledgedAt: i.acknowledgedAt,
  acknowledgedByMe: i.acknowledgedByMe,
});

// Newest first (the backend already sorts)
export async function fetchIncidents() {
  const { incidents } = await api.get('/incidents');
  return incidents.map(toApp);
}

// ---- the accident warning flow ---------------------------------------------

// The alert waiting for the rider's answer right now, or null.
// { id, secondsRemaining } - secondsRemaining is measured by the server's clock.
export async function fetchPendingIncident() {
  const { incident, activeAlertId } = await api.get('/incidents/pending');
  if (activeAlertId) return { id: String(activeAlertId), notified: true };
  if (!incident) return null;
  return {
    id: String(incident.id),
    secondsRemaining: incident.secondsRemaining,
    deadline: Date.now() + (incident.remainingMs ?? incident.secondsRemaining * 1000),
  };
}

// Everything about one incident. For the rider: incident, rider, events, notifiedContacts, sensors.
// For a contact who was alerted: incident and rider only (isRider is false).
export async function fetchIncident(id) {
  return api.get(`/incidents/${id}`);
}

// "I'M OK". Throws with status 409 if the alert was already sent.
export async function cancelIncident(id) {
  const { incident } = await api.post(`/incidents/${id}/cancel`, {});
  return incident;
}

// "SEND SOS NOW" / the countdown reached zero. reason: 'RIDER_REQUESTED_HELP' | 'APP_TIMEOUT'.
// Throws with status 409 if the incident was already cancelled (e.g. with the helmet's button).
export async function escalateIncident(id, reason = 'RIDER_REQUESTED_HELP') {
  const { incident } = await api.post(`/incidents/${id}/escalate`, { reason });
  return incident;
}

// "SOS" hold button: alerts the rider's emergency contacts right away.
// body (all optional): { lat, lng, accuracy, rideId }.  Throws if the alert could not be sent.
export async function sendSos(body = {}) {
  const { incident } = await api.post('/incidents/sos', body);
  return { id: String(incident.id), status: incident.status };
}

// "I'm safe now" after an alert was sent: closes the incident and lets the contacts see it.
export async function resolveIncident(id) {
  const { incident } = await api.post(`/incidents/${id}/resolve`, {});
  return incident;
}

// Active alerts this person received as someone's emergency contact (newest first).
export async function fetchReceivedAlerts() {
  const { incidents } = await api.get('/incidents/received');
  return incidents.map((i) => ({ id: String(i.id), notificationId: i.notificationId, riderName: i.riderName, trigger: i.trigger }));
}
