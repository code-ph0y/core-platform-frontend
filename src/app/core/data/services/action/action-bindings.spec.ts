import { assertActionIdentity, copyActionParameters, resolveActionParameters, resolveRowActionParameters } from './action-bindings';

describe('Action parameter bindings', () => {
  it('resolves explicit bindings and nested literals without forwarding other form fields', () => {
    expect(resolveActionParameters({ name: '$form.name', nested: [false, '$form.count', null] },
      { name: 'role', count: 0, ignored: 'private' })).toEqual({ name: 'role', nested: [false, 0, null] });
  });
  it('treats bound values as literal data and makes an independent snapshot', () => {
    const values = { permissions: ['$form.other'], other: 'unexpected' };
    const result = resolveActionParameters({ permissions: '$form.permissions' }, values);
    values.permissions.push('role:read');
    expect(result).toEqual({ permissions: ['$form.other'] });
    expect(copyActionParameters(result)).toEqual(result);
  });
  it('rejects missing, inherited and malformed references', () => {
    for (const value of ['$form.missing', '$form.toString', '$form.constructor', '$form.nested.key', '$route.id']) {
      expect(() => resolveActionParameters({ value }, {})).toThrow();
    }
  });
  it('rejects unsafe properties and non-JSON data', () => {
    expect(() => copyActionParameters(JSON.parse('{"__proto__": {"x":1}}'))).toThrow();
    for (const value of [undefined, NaN, Infinity, new Date(), new Array(1)]) {
      expect(() => resolveActionParameters({ value: '$form.value' }, { value })).toThrow();
    }
  });
  it('resolves explicit nested row fields without forwarding data or interpreting bound strings', () => {
    expect(resolveRowActionParameters({ id: '$row.role._key', label: '$row.label' },
      { role: { _key: '123' }, label: '$form.literal', secret: 'private' }))
      .toEqual({ id: '123', label: '$form.literal' });
    for (const value of ['$row.missing', '$row.role.constructor', '$form.label']) {
      expect(() => resolveRowActionParameters({ value }, { role: {}, label: 'name' })).toThrow();
    }
    expect(() => resolveActionParameters({ id: '$row._key' }, { _key: '123' })).toThrow();
  });
  it('rejects excessive nesting and expansion', () => {
    let value: unknown = 'end';
    for (let i = 0; i < 20; i++) value = [value];
    expect(() => copyActionParameters({ value })).toThrow();
    expect(() => copyActionParameters({ value: new Array(10001).fill(0) })).toThrow();
  });
  it('accepts only canonical Action and application identifiers', () => {
    expect(() => assertActionIdentity('project-management', 'project_initialise')).not.toThrow();
    expect(() => assertActionIdentity('../platform', 'run')).toThrow();
    expect(() => assertActionIdentity('administration', 'a/b')).toThrow();
  });
});
