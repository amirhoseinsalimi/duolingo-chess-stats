const reserved = new Set(['__proto__', 'prototype', 'constructor']);
export function stripUnsafeKeys(value: unknown, depth = 0): unknown {
  if (depth > 32) throw new Error('EXCESSIVE_DEPTH');
  if (Array.isArray(value)) return value.map((item) => stripUnsafeKeys(item, depth + 1));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !reserved.has(key))
      .map(([k, v]) => [k, stripUnsafeKeys(v, depth + 1)]),
  );
}
