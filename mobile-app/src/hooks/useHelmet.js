import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import * as api from '../services/api/devicesApi';

// The rider's helmet, from the backend.
//   paired        - a helmet is linked to this account
//   connected     - same as paired for now (the Home card reads this). A live Bluetooth
//                   connection and battery level need the helmet to report in.
//   online        - the backend has heard from the helmet in the last few minutes
// It refreshes every time the screen comes back into view.
export default function useHelmet() {
  const [device, setDevice] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setDevice(await api.fetchHelmet());
    } catch {
      // offline: keep showing what we had
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const pair = useCallback(async (data) => {
    const paired = await api.pairHelmet(data);
    setDevice(paired);
    return paired;
  }, []);

  const unpair = useCallback(async () => {
    if (!device) return;
    await api.unpairHelmet(device.id);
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
