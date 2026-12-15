import { useEffect, useState } from 'react';
import * as api from '../services/api/settingsApi';

export default function useSettings() {
  const [settings, setSettings] = useState({ emergencyAlerts: true, rideNotifications: true });

  useEffect(() => {
    let active = true;
    api.fetchSettings().then((data) => active && setSettings(data));
    return () => {
      active = false;
    };
  }, []);

  // Update the switch immediately, save in the background, and undo it if saving fails
  const setSetting = async (key, value) => {
    const previous = settings[key];
    setSettings((prev) => ({ ...prev, [key]: value }));
    try {
      await api.saveSetting(key, value);
    } catch {
      setSettings((prev) => ({ ...prev, [key]: previous }));
    }
  };

  return { settings, setSetting };
}
