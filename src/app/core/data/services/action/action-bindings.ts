export type ActionValue = string | number | boolean | null | ActionValue[] | ActionParameters;
export interface ActionParameters { [name: string]: ActionValue; }

export interface FormActionDefinition {
  applicationId: string;
  actionName: string;
  parameters: ActionParameters;
  submitLabel?: string;
}

const unsafe = new Set(['__proto__', 'constructor', 'prototype']);
const own = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);
const reference = /^\$form\.([A-Za-z_][A-Za-z0-9_-]*)$/;

function plain(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function assertActionIdentity(applicationId: unknown, actionName: unknown): void {
  if (typeof applicationId !== 'string' || !/^[a-z][a-z0-9-]*$/.test(applicationId) ||
      typeof actionName !== 'string' || !/^[a-z][a-z0-9_-]*$/.test(actionName)) {
    throw new Error('Invalid Action identity');
  }
}

/** Resolve metadata bindings exactly once; bound values are literal JSON. */
export function resolveActionParameters(template: unknown, formValues: unknown): ActionParameters {
  return prepare(template, formValues, true);
}

export function copyActionParameters(parameters: unknown): ActionParameters {
  return prepare(parameters, {}, false);
}

function prepare(template: unknown, formValues: unknown, resolveBindings: boolean): ActionParameters {
  if (!plain(template) || !plain(formValues)) throw new Error('Invalid Action parameter configuration');
  let nodes = 0;
  function visit(value: unknown, depth: number, resolve: boolean): ActionValue {
    if (++nodes > 10000 || depth > 16) throw new Error('Action parameters exceed complexity limit');
    if (typeof value === 'string') {
      if (resolve && value.startsWith('$')) {
        const match = reference.exec(value);
        if (!match || unsafe.has(match[1]) || !own(formValues as object, match[1])) {
          throw new Error('Invalid or missing form binding');
        }
        return visit((formValues as Record<string, unknown>)[match[1]], depth, false);
      }
      return value;
    }
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (Array.isArray(value)) {
      // Array.from rejects sparse arrays through the undefined check below.
      return Array.from(value, item => visit(item, depth + 1, resolve));
    }
    if (!plain(value)) throw new Error('Action parameters must be JSON-compatible');
    const output: ActionParameters = Object.create(null);
    for (const [key, item] of Object.entries(value)) {
      if (unsafe.has(key)) throw new Error('Unsafe Action parameter property');
      output[key] = visit(item, depth + 1, resolve);
    }
    return output;
  }
  return visit(template, 0, resolveBindings) as ActionParameters;
}
