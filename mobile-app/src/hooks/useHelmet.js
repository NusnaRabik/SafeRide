import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import * as api from '../services/api/devicesApi';

// The rider's helmet, from the backend.
//   paired        - a helmet is linked to this account
//   connected     - legacy pairing flag for existing ride checks
//   online        - the backend has heard from the helmet in the last few minutes
// It refreshes every time the screen comes back into view.
export default function useHelmet(refreshMs = 0) {
  const request = useRef(0);
  const [device, setDevice] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const id = ++request.current;
    try {
      const latest = await api.fetchHelmet();
      if (id === request.current) setDevice(latest);
    } catch {
      // Preserve the pairing so Manage Helmet remains available.
      if (refreshMs && id === request.current) {
        setDevice(previous => previous && { ...previous, online: false });
      }
    } finally {
      setLoading(false);
    }
  }, [refreshMs]);

  useFocusEffect(
    useCallback(() => {
      load();
      if (refreshMs) {
        const timer = setInterval(load, refreshMs);
        return () => clearInterval(timer);
      }
    }, [load, refreshMs])
  );

  const pair = useCallback(async (data) => {
    const paired = await api.pairHelmet(data);
    request.current++;
    setDevice(paired);
    return paired;
  }, []);

  const unpair = useCallback(async () => {
    if (!device) return;
    await api.unpairHelmet(device.id);
    request.current++;
    setDevice(null);
  }, [device]);

  const paired = !!device;
  return {
    device,
    deviceUid: device ? device.deviceUid : null,
    paired,
    connected: paired,
    online: !!(device && device.online),
    batteryPercent: device && device.batteryPercent != null ? device.batteryPercent : null,
    loading,
    reload: load,
    pair,
    unpair,
  };
}
