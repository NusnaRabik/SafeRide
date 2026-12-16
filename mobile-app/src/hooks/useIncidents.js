import { useCallback, useEffect, useState } from 'react';
import * as api from '../services/api/incidentsApi';

export default function useIncidents() {
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setIncidents(await api.fetchIncidents());
    } catch {
      // keep what is already shown
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Call when the screen comes back into view, so new incidents appear
  return { incidents, loading, reload: load };
}
