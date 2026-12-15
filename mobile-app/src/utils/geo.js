// Distance helpers for the Active Ride screen. Pure functions: no React, no phone APIs.

const toRad = (deg) => (deg * Math.PI) / 180;

// Readings at least this accurate (metres) are used for DISTANCE. Indoors, phones usually
// report 50-150 m, which is too coarse to measure walking, so those readings never add distance.
export const GOOD_ACCURACY_M = 50;

// Great-circle distance between two { lat, lng } points, in km
export function haversineKm(a, b) {
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Builds a ride's distance and its start / latest position from GPS readings.
 *
 *  Distance uses only GOOD readings (accuracy <= maxAccuracyM), ignoring jitter under
 *  minStepM and impossible jumps over maxSpeedKmh.
 *
 *  Start / end positions are more forgiving (accuracy <= maxPointAccuracyM): a rough position
 *  is far better than none, for the ride's end points and especially for an SOS alert.
 *
 * Only the running total and the two positions are kept: nothing is stored or uploaded per reading.
 */
export function createDistanceTracker({
  maxAccuracyM = GOOD_ACCURACY_M,
  maxPointAccuracyM = 200,
  minStepM = 5,
  maxSpeedKmh = 200,
} = {}) {
  let first = null; // first GOOD reading (start of the distance chain)
  let last = null; // latest GOOD reading
  let lastT = null;
  let total = 0;
  let startPoint = null; // first usable position (rough is fine)
  let latestPoint = null; // newest usable position

  return {
    // fix = { lat, lng, accuracy? (m), t? (ms) }. Returns the running distance in km.
    add({ lat, lng, accuracy, t }) {
      const point = { lat, lng };

      // A reading that implies impossible speed is a GPS glitch: ignore it completely
      if (last && t != null && lastT != null && t > lastT) {
        const hours = (t - lastT) / 3600000;
        if (haversineKm(last, point) / hours > maxSpeedKmh) return total;
      }

      // Rough positions count for start / end / SOS
      if (accuracy == null || accuracy <= maxPointAccuracyM) {
        if (!startPoint) startPoint = point;
        latestPoint = point;
      }

      // Only precise readings add distance
      if (accuracy != null && accuracy > maxAccuracyM) return total;

      if (!first) {
        first = point;
        last = point;
        lastT = t ?? null;
        return total;
      }

      const d = haversineKm(last, point);
      if (d * 1000 < minStepM) return total;

      total += d;
      last = point;
      lastT = t ?? lastT;
      return total;
    },
    get distanceKm() {
      return total;
    },
    get start() {
      return startPoint;
    },
    get end() {
      return latestPoint;
    },
  };
}
