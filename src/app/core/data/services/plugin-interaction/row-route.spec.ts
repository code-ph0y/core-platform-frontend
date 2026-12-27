import { rowRoute } from './row-route';

describe('runtime row routes', () => {
  it('supports nested own properties and finite numeric keys', () => {
    expect(rowRoute('/roles/{role._key}/edit', { role: { _key: 42 } })).toBe('/roles/42/edit');
  });

  it('rejects external, malformed, inherited and unsafe routes or row values', () => {
    for (const route of ['//example.org/{id}', '/roles/{constructor}', '/roles/../{id}', '/roles/{id}?a=1', '/roles/{missing}']) {
      expect(rowRoute(route, { id: 'ok' })).toBeNull();
    }
    for (const id of ['a/b', '..', '%2f', 'a?b', 'a#b', '', null, {}]) {
      expect(rowRoute('/roles/{id}', { id })).toBeNull();
    }
    expect(rowRoute('/roles/{id}', Object.create({ id: 'inherited' }))).toBeNull();
  });

});
