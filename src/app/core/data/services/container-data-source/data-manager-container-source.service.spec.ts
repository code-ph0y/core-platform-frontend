import { BehaviorSubject } from 'rxjs';
import { DataManagerFacade } from '../../facades/data-manager/data-manager.facade';
import { DataManagerContainerSource } from './data-manager-container-source.service';

describe('DataManagerContainerSource', () => {
  it('observes only the named result, emits raw data, and clears missing results', () => {
    const result = { data: [{ name: 'Role' }] };
    const state = new BehaviorSubject<{ data: unknown; loading: boolean }>({ data: null, loading: true });
    const getDataById = jest.fn(() => state);
    const source = new DataManagerContainerSource({ getDataById } as unknown as DataManagerFacade);
    const values: unknown[] = [];
    const subscription = source.observe('roles').subscribe(value => values.push(value));
    state.next({ data: result, loading: false });
    state.next({ data: result, loading: true });
    state.next({ data: null, loading: false });
    expect(getDataById).toHaveBeenCalledWith('roles');
    expect(values).toEqual([undefined, result, undefined]);
    subscription.unsubscribe();
    expect(state.observed).toBe(false);
  });
  it('distinguishes loading, ready, error and cleared state without exposing backend errors', () => {
    const result = { data: [{ name: 'Role' }] };
    const state = new BehaviorSubject<{ data: unknown; loading: boolean; error?: string }>({ data: null, loading: true });
    const source = new DataManagerContainerSource({ getDataById: () => state } as unknown as DataManagerFacade);
    const values: unknown[] = [];
    const subscription = source.observeState('roles').subscribe(value => values.push(value));
    state.next({ data: result, loading: false });
    state.next({ data: result, loading: true });
    state.next({ data: result, loading: false });
    state.next({ data: null, loading: false, error: 'private' });
    state.next({ data: null, loading: false });
    expect(values).toEqual([{ status: 'loading' }, { status: 'ready', data: result },
      { status: 'loading' }, { status: 'ready', data: result }, { status: 'error' }, { status: 'unavailable' }]);
    subscription.unsubscribe();
  });

});
