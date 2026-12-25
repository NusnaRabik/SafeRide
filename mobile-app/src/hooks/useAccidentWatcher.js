import { useEffect } from 'react';
import { AppState, Vibration } from 'react-native';
import { getToken } from '../services/api/tokenStorage';
import { fetchPendingIncident, fetchReceivedAlerts } from '../services/api/incidentsApi';
import { hasSeen, seenKey } from '../services/api/seenAlerts';

// Opens the right alert screen on whatever screen the person is on:
//   - the rider's own "Are you OK?" when the helmet reports an accident
//   - the "emergency alert" screen when someone they look after sends an alert
// It asks the backend every few seconds while the app is open and logged in.
//
// LIMIT: this only works while the app is open on the phone. With the app closed or the phone
// locked, nothing opens (the backend still alerts the contacts on its own timer).
// Push notifications are the planned fix for that.

const POLL_MS = 750;
// Don't open an alert on top of the rider's own warning, or on the login screens
const NOT_ON = ['AccidentWarning', 'Welcome', 'Login', 'Register'];

// One check. Returns true if it opened a screen. (Separate from the hook so it can be tested.)
export async function checkForAlerts(navigationRef) {
  if (!navigationRef.isReady()) return false;
  if (NOT_ON.includes(navigationRef.getCurrentRoute()?.name)) return false;
  if (!(await getToken())) return false;

  // 1) The rider's own alert, waiting for an answer. This always comes first.
  const pending = await fetchPendingIncident();
  if (pending?.notified && !(await hasSeen('rider-' + pending.id))) {
    const current = navigationRef.getCurrentRoute();
    if (NOT_ON.includes(current?.name)) return false;
    if (current?.name === 'EmergencyNotificationSent' && String(current.params?.incidentId) === pending.id) return false;
    navigationRef.navigate('EmergencyNotificationSent', { incidentId: pending.id, requestFix: true });
    Vibration.vibrate([0, 400, 200, 400]);
    return true;
  }
  if (pending && !pending.notified) {
    // look again after the network call: the rider may have moved on in the meantime
    if (NOT_ON.includes(navigationRef.getCurrentRoute()?.name)) return false;
    navigationRef.navigate('AccidentWarning', {
      incidentId: pending.id,
      secondsRemaining: pending.secondsRemaining,
      deadline: pending.deadline,
    });
    return true;
  }

  // 2) An alert sent to this person as an emergency contact, that they have not opened yet
  const received = await fetchReceivedAlerts();
  for (const alert of received) {
    if (await hasSeen(seenKey(alert.id, alert.notificationId))) continue;
    const current = navigationRef.getCurrentRoute();
    if (current?.name === 'EmergencyContactAlert' && String(current.params?.incidentId) === alert.id) return false;
    if (NOT_ON.includes(navigationRef.getCurrentRoute()?.name)) return false;
    navigationRef.navigate('EmergencyContactAlert', { incidentId: alert.id });
    Vibration.vibrate([0, 400, 200, 400]);
    return true;
  }
  return false;
}

export default function useAccidentWatcher(navigationRef) {
  useEffect(() => {
    let stopped = false;
    let busy = false;

    const check = async () => {
      if (busy || stopped || AppState.currentState !== 'active') return;
      busy = true;
      try {
        await checkForAlerts(navigationRef);
      } catch {
        // offline or logged out: try again next time
      } finally {
        busy = false;
      }
    };

    const timer = setInterval(check, POLL_MS);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') check(); // check immediately when the app comes back to the front
    });
    check();

    return () => {
      stopped = true;
      clearInterval(timer);
      appState.remove();
    };
  }, [navigationRef]);
}
