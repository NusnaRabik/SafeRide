import { useCallback, useRef, useState } from 'react';
import * as api from '../services/api/incidentsApi';

export default function useIncidents() {
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      setIncidents(await api.fetchIncidents());
      setError(false);
    } catch {
      setError(true);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  // Call when the screen comes back into view, so new incidents appear
  return { incidents, loading, error, reload: load };
}
