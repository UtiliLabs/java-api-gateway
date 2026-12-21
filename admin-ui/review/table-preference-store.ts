import {preferenceSizes, type TablePreference, type TablePreferencePort} from '../src/shared/ui/tables/table-preferences';
function valid(v: unknown): v is TablePreference {
  if (!v || typeof v !== 'object') return false;
  const p = v as TablePreference;
  return (
    Array.isArray(p.hidden) &&
    p.hidden.length <= 128 &&
    p.hidden.every(x => typeof x === 'string') &&
    (p.conditions === undefined || (Array.isArray(p.conditions) && p.conditions.length <= 8 && p.conditions.every(x => typeof x === 'string'))) &&
    preferenceSizes.includes(p.size)
  );
}
/** Review-only browser cache. No business values; production hydrates an authorized per-user preference port. */
export function createTablePreferenceStore(): TablePreferencePort {
  const memory = new Map<string, TablePreference>(),
    prefix = 'jag-review-table-v1:';
  let cache: Record<string, TablePreference> = Object.create(null);
  try {
    const raw = localStorage.getItem(prefix);
    if (raw && raw.length <= 65536) {
      const x = JSON.parse(raw);
      if (x && typeof x === 'object' && !Array.isArray(x)) {
        for (const [k, v] of Object.entries(x).slice(-256)) {
          if (k.length <= 1024 && valid(v)) cache[k] = v;
        }
      }
    }
  } catch {
    /* file/offline policy may disallow storage */
  }
  return {
    read(key) {
      return memory.get(key) || (Object.prototype.hasOwnProperty.call(cache, key) && cache[key]) || undefined;
    },
    write(key, value) {
      if (key.length > 1024 || !valid(value)) return;
      const v: TablePreference = {hidden: [...value.hidden], size: value.size, ...(value.conditions ? {conditions: [...value.conditions]} : {})};
      memory.delete(key);
      memory.set(key, v);
      while (memory.size > 256) memory.delete(memory.keys().next().value!);
      delete cache[key];
      cache[key] = v;
      while (Object.keys(cache).length > 256) delete cache[Object.keys(cache)[0]];
      try {
        const text = JSON.stringify(cache);
        if (text.length <= 65536) localStorage.setItem(prefix, text);
      } catch {
        /* in-memory fallback */
      }
    }
  };
}
