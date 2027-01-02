import {type TablePreference, type TablePreferencePort} from '../src/shared/ui/tables/table-preferences';
function valid(v: unknown): v is TablePreference {
  if (!v || typeof v !== 'object') return false;
  const p = v as TablePreference;
  return (
    Array.isArray(p.hidden) &&
    p.hidden.length <= 128 &&
    p.hidden.every(x => typeof x === 'string') &&
    (p.conditions === undefined || (Array.isArray(p.conditions) && p.conditions.length <= 8 && p.conditions.every(x => typeof x === 'string'))) &&
    Number.isInteger(p.size) && p.size >= 0 && p.size <= 500
  );
}
/** Review-only browser cache. No business values; production hydrates an authorized per-user preference port. */
export function createTablePreferenceStore(): TablePreferencePort {
  const memory = new Map<string, TablePreference>(),
    prefix = 'jag-review-table-v5:';  // v5(04 U80): 설정 목록 기본 열이 바뀌어(흐름 열 표시·운영 상태 열 숨김) 이전 열 숨김 저장값을 버린다. v4(04 U78): 이전 저장값은 화면을 열기만 해도 건수가 저장돼 '직접 고름'과 구분되지 않으므로 버리고, 건수 0 = 기본값 따름으로 다시 시작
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
      const v: TablePreference = {v:value.v, order:value.order, followColumns:value.followColumns, hidden: [...value.hidden], size: value.size, ...(value.conditions ? {conditions: [...value.conditions]} : {})};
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
