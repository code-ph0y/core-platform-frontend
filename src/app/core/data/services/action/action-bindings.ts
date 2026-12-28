import { copyJsonObject } from '../../../plugins/registry/json-value';
import type { JsonObject, JsonValue } from '../../../plugins/registry/json-value';

export type ActionValue = JsonValue;
export type ActionParameters = JsonObject;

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
  return prepare(template, formValues, "form");
}

export function copyActionParameters(parameters: unknown): ActionParameters {
  return copyJsonObject(parameters);
}

/** Row actions resolve only their explicitly named row fields. */
export function resolveRowActionParameters(template: unknown, row: unknown): ActionParameters {
  return prepare(template, row, "row");
}

const rowReference = /^\$row\.([A-Za-z_][A-Za-z0-9_-]*(?:\.[A-Za-z_][A-Za-z0-9_-]*)*)$/;

function prepare(template: unknown, values: unknown, bindingSource: "form" | "row" | null): ActionParameters {
  if (!plain(template) || !plain(values)) throw new Error('Invalid Action parameter configuration');
  let nodes = 0;
  function visit(value: unknown, depth: number, resolve: boolean): ActionValue {
    if (++nodes > 10000 || depth > 16) throw new Error('Action parameters exceed complexity limit');
    if (typeof value === 'string') {
      if (resolve && value.startsWith('$')) {
        const match = (bindingSource === "row" ? rowReference : reference).exec(value);
        if (!match) throw new Error('Invalid or missing Action binding');
        let bound: unknown = values;
        for (const segment of match[1].split('.')) {
          if (unsafe.has(segment) || !plain(bound) || !own(bound, segment)) {
            throw new Error('Invalid or missing Action binding');
          }
          bound = bound[segment];
        }
        return visit(bound, depth, false);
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
  return visit(template, 0, bindingSource !== null) as ActionParameters;
}
