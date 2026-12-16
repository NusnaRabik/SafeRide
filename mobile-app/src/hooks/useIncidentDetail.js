import { useCallback, useEffect, useState } from 'react';
import { fetchIncident } from '../services/api/incidentsApi';

// Loads one incident for the result screens. With no incidentId (e.g. opened from a demo shortcut)
// nothing is loaded and `detail` stays null, so the screen can show its sample content.
// pollMs (optional): keep refreshing while the screen is open, e.g. so a contact sees "marked safe".
export default function useIncidentDetail(incidentId, { pollMs } = {}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(!!incidentId);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!incidentId) return;
    try {
      setDetail(await fetchIncident(incidentId));
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [incidentId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!pollMs || !incidentId) return undefined;
    const id = setInterval(load, pollMs);
    return () => clearInterval(id);
  }, [pollMs, incidentId, load]);

  return { detail, loading, error, reload: load };
}
