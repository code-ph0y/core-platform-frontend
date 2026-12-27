const unsafe = new Set(['__proto__', 'constructor', 'prototype']);
const field = /^[A-Za-z_][A-Za-z0-9_-]*(?:\.[A-Za-z_][A-Za-z0-9_-]*)*$/;
const segment = /^[A-Za-z0-9_~-]+$/;

/** Only static root-relative routes with whole-segment row fields are supported. */
export function rowRoute(template: string, row: unknown): string | null {
  if (!template.startsWith('/') || template.startsWith('//')) return null;
  const parts = template.slice(1).split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (segment.test(part)) {
      resolved.push(part);
      continue;
    }
    const match = /^\{(.+)\}$/.exec(part);
    if (!match || !field.test(match[1])) return null;
    let value = row;
    for (const key of match[1].split('.')) {
      if (unsafe.has(key) || value === null || typeof value !== 'object' ||
          Array.isArray(value) || !Object.prototype.hasOwnProperty.call(value, key)) return null;
      value = (value as Record<string, unknown>)[key];
    }
    if (typeof value !== 'string' && (typeof value !== 'number' || !Number.isFinite(value))) return null;
    const text = String(value);
    // Do not allow row values to become route delimiters or traversal.
    if (!segment.test(text)) return null;
    resolved.push(text);
  }
  return '/' + resolved.join('/');
}

