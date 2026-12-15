import { useCallback, useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import * as ridesApi from '../services/api/ridesApi';
import { sendSos as sendSosRequest } from '../services/api/incidentsApi';
import { createDistanceTracker, GOOD_ACCURACY_M } from '../utils/geo';

// Everything the Active Ride screen needs:
//  - starts the ride on the server when the screen opens (or resumes one already running)
//  - a timer that stays correct even if the app was in the background
//  - distance from the phone's GPS, kept on the phone: only the total and the two end points
//    are uploaded when the ride ends (no continuous tracking is sent anywhere)
//  - ending the ride and sending an SOS

const PLACE_NAME_TIMEOUT_MS = 4000;
const SOS_FIX_TIMEOUT_MS = 4000;

const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);

// "Galle Road, Colombo". Best effort only: never blocks or fails the ride.
async function placeName(point) {
  if (!point) return undefined;
  try {
    const [g] = await withTimeout(
      Location.reverseGeocodeAsync({ latitude: point.lat, longitude: point.lng }),
      PLACE_NAME_TIMEOUT_MS
    );
    if (!g) return undefined;
    const label = [g.street || g.name, g.city || g.subregion].filter(Boolean).join(', ');
    return label ? label.slice(0, 150) : undefined;
  } catch {
    return undefined;
  }
}

// A fresh position for an SOS. Resolves null if there is no permission, no signal, or it takes too long.
async function freshPosition() {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    if (permission.status !== 'granted') return null;
    const loc = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      SOS_FIX_TIMEOUT_MS
    );
    return { lat: loc.coords.latitude, lng: loc.coords.longitude, accuracy: loc.coords.accuracy };
  } catch {
    return null;
  }
}

export default function useRideSession() {
  const [status, setStatus] = useState('starting'); // 'starting' | 'active' | 'error'
  const [error, setError] = useState(null);
  const [seconds, setSeconds] = useState(0);
  const [distanceKm, setDistanceKm] = useState(0);
  const [gps, setGps] = useState('pending'); // 'pending' | 'on' | 'denied' | 'unavailable'
  const [weakSignal, setWeakSignal] = useState(false); // readings arrive but are too coarse for distance (indoors)

  const mountedRef = useRef(true);
  const rideIdRef = useRef(null);
  const startMsRef = useRef(Date.now());
  const trackerRef = useRef(createDistanceTracker());
  const watchRef = useRef(null);

  const stopWatching = useCallback(() => {
    if (watchRef.current) {
      watchRef.current.remove();
      watchRef.current = null;
    }
  }, []);

  // ---- start (or resume) the ride on the server ----
  const begin = useCallback(async () => {
    setStatus('starting');
    setError(null);
    try {
      const ride = await ridesApi.startRide();
      if (!mountedRef.current) return;
      rideIdRef.current = ride.id;
      startMsRef.current = Date.now() - ride.elapsedS * 1000;
      setSeconds(ride.elapsedS);
      setStatus('active');
    } catch (e) {
      if (!mountedRef.current) return;
      setError(e);
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    begin();
    return () => {
      mountedRef.current = false;
    };
  }, [begin]);

  // ---- timer: computed from the start time, so it survives the app being backgrounded ----
  useEffect(() => {
    const id = setInterval(() => {
      setSeconds(Math.max(0, Math.floor((Date.now() - startMsRef.current) / 1000)));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // ---- GPS distance (foreground only) ----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { status: permission } = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (permission !== 'granted') {
          setGps('denied');
          return;
        }
        const subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 10, timeInterval: 5000 },
          (loc) => {
            if (__DEV__) console.log('[gps] fix, accuracy:', loc.coords.accuracy, 'm');
            setWeakSignal(loc.coords.accuracy != null && loc.coords.accuracy > GOOD_ACCURACY_M);
            const km = trackerRef.current.add({
              lat: loc.coords.latitude,
              lng: loc.coords.longitude,
              accuracy: loc.coords.accuracy,
              t: loc.timestamp,
            });
            setDistanceKm(km);
            setGps('on');
          }
        );
        if (cancelled) {
          subscription.remove();
        } else {
          watchRef.current = subscription;
        }
      } catch {
        if (!cancelled) setGps('unavailable');
      }
    })();
    return () => {
      cancelled = true;
      stopWatching();
    };
  }, [stopWatching]);

  // ---- end the ride: saves duration (server side), distance and the two end points ----
  // Resolves { saved: true } or { saved: false, error }. Never throws.
  const endRide = useCallback(async () => {
    if (!rideIdRef.current) return { saved: false, error: new Error('Ride was never started') };
    const t = trackerRef.current;
    const [startLabel, endLabel] = await Promise.all([placeName(t.start), placeName(t.end)]);

    const extra = {};
    if (t.distanceKm > 0) extra.distanceKm = Math.round(t.distanceKm * 100) / 100;
    if (t.start) {
      extra.startLat = t.start.lat;
      extra.startLng = t.start.lng;
    }
    if (t.end) {
      extra.endLat = t.end.lat;
      extra.endLng = t.end.lng;
    }
    if (startLabel) extra.startLabel = startLabel;
    if (endLabel) extra.endLabel = endLabel;

    try {
      await ridesApi.endRide(rideIdRef.current, extra);
      stopWatching();
      return { saved: true };
    } catch (e) {
      return { saved: false, error: e }; // GPS keeps running so a retry still has the full distance
    }
  }, [stopWatching]);

  // ---- SOS: alerts the emergency contacts now. Throws if it could not be sent. ----
  // Uses a fresh position when the phone can get one within a few seconds, otherwise the
  // latest position seen during the ride, otherwise no position (the alert still goes out).
  const sendSos = useCallback(async () => {
    const body = {};
    const fresh = await freshPosition();
    const point = fresh || trackerRef.current.end;
    if (point) {
      body.lat = point.lat;
      body.lng = point.lng;
      if (fresh && fresh.accuracy != null) body.accuracy = fresh.accuracy;
    }
    if (rideIdRef.current) body.rideId = Number(rideIdRef.current);
    return sendSosRequest(body);
  }, []);

  return { status, error, seconds, distanceKm, gps, weakSignal, retry: begin, endRide, sendSos };
}
