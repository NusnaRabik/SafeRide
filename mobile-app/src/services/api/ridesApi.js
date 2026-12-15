import { api } from './apiClient';

// The history screen expects:
//   { id: '12', startedAt, durationMins, distanceKm: number, start: 'Home', end: 'Campus', hasGps }
// The backend stores durationS, may have no distance or place names, and uses numeric ids.

const toApp = (r) => ({
  id: String(r.id),
  startedAt: r.startedAt,
  durationMins: r.durationS ? Math.max(1, Math.round(r.durationS / 60)) : 0,
  distanceKm: r.distanceKm ?? 0, // 0 when the distance was not recorded
  start: r.startLabel || '',
  end: r.endLabel || '',
  hasGps: r.hasGps,
});

// Finished rides, newest first (a ride still in progress is not history yet)
export async function fetchRides() {
  const { rides } = await api.get('/rides');
  return rides.filter((r) => r.status === 'COMPLETED').map(toApp);
}

// ---- used by the Active Ride screen --------------------------------------

// Starts a ride. If one was already running (e.g. the app was closed mid-ride) it is resumed.
// `elapsedS` = seconds since the ride began, by the SERVER's clock, so the timer is right
// even if the phone's clock is off.  Optional: { startLat, startLng, startLabel }
export async function startRide(extra = {}) {
  const { ride, resumed } = await api.post('/rides/start', extra);
  return { id: String(ride.id), startedAt: ride.startedAt, elapsedS: ride.elapsedS ?? 0, resumed };
}

// Optional: { distanceKm, startLat, startLng, startLabel, endLat, endLng, endLabel }
export async function endRide(id, extra = {}) {
  const { ride } = await api.post(`/rides/${id}/end`, extra);
  return toApp(ride);
}

// The ride in progress, or null
export async function fetchActiveRide() {
  const { ride } = await api.get('/rides/active');
  return ride ? { id: String(ride.id), startedAt: ride.startedAt } : null;
}
