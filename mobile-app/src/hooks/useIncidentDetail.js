import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchIncident } from '../services/api/incidentsApi';
import { useIsFocused } from '@react-navigation/native';

// Loads one incident for the result screens. With no incidentId (e.g. opened from a demo shortcut)
// nothing is loaded and `detail` stays null, so the screen can show its sample content.
// pollMs (optional): keep refreshing while the screen is open, e.g. so a contact sees "marked safe".
export default function useIncidentDetail(incidentId, { pollMs } = {}) {
  const focused = useIsFocused();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(!!incidentId);
  const [error, setError] = useState(null);
  const latest = useRef(0);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (!incidentId) return;
    const version = ++latest.current;
    busy.current = true;
    try {
      const result = await fetchIncident(incidentId);
      if (version !== latest.current) return;
      setDetail(result);
      setError(null);
    } catch (e) {
      if (version === latest.current) setError(e);
    } finally {
      if (version === latest.current) {
        busy.current = false;
        setLoading(false);
      }
    }
  }, [incidentId]);

  useEffect(() => {
    setDetail(null);
    setLoading(!!incidentId);
    load();
    return () => { latest.current += 1; };
  }, [load, incidentId]);

  useEffect(() => {
    if (!focused || !pollMs || !incidentId) return undefined;
    const id = setInterval(() => { if (!busy.current) load(); }, pollMs);
    return () => clearInterval(id);
  }, [focused, pollMs, incidentId, load]);

  return { detail, loading, error, reload: load };
}
