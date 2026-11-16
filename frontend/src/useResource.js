import { useEffect, useState } from 'react';
import { api } from './api';
import { useBooking } from './context';
export function useResource(path, { pollMs = 0 } = {}) {
  const { revision } = useBooking();
  const [result, setResult] = useState({ data: null, error: '', loading: true });
  useEffect(() => {
    let active = true;
    let timer;
    let busy = false;
    const load = async () => {
      if (!active || busy || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        const data = await api(path);
        if (active) setResult({ data, error: '', loading: false, updatedAt: Date.now() });
      } catch (error) {
        if (active)
          setResult((previous) => ({ ...previous, error: error.message, loading: false }));
      } finally {
        busy = false;
      }
    };
    setResult((previous) => ({ ...previous, loading: true, error: '' }));
    load();
    if (pollMs) timer = setInterval(load, pollMs);
    document.addEventListener('visibilitychange', load);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [path, revision, pollMs]);
  return result;
}
