import { useEffect, useState } from 'react';

export function useApi(path) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    fetch(path, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Request failed (' + response.status + ')');
        return response.json();
      })
      .then(data => { if (!controller.signal.aborted) setResult({ path, attempt, data }); })
      .catch(error => { if (!controller.signal.aborted) setResult({ path, attempt, error: error.message }); });
    return () => controller.abort();
  }, [path, attempt]);
  const current = result?.path === path && result?.attempt === attempt ? result : null;
  return { data: current?.data, error: current?.error, loading: Boolean(path && !current),
    retry: () => setAttempt(n => n + 1) };
}

export function apiPath(endpoint, params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  return '/api/' + endpoint + (query.size ? '?' + query.toString() : '');
}
