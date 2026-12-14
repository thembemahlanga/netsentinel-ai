import { useLocation, useSearch } from 'wouter';

export function useParamsState() {
  const search = useSearch();
  const [location, setLocation] = useLocation();
  const params = new URLSearchParams(search);
  const get = (k: string) => params.get(k) ?? '';
  const set = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(search);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') p.delete(k);
      else p.set(k, v);
    }
    const qs = p.toString();
    setLocation(`${location}${qs ? `?${qs}` : ''}`, { replace: true });
  };
  return { get, set };
}
