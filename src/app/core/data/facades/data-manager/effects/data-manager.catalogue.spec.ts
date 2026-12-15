import { TestBed } from '@angular/core/testing';
import { Actions } from '@ngrx/effects';
import { Action } from '@ngrx/store';
import { of, Subject, Subscription } from 'rxjs';
import { loadData, loadDataBatch, loadDataFailure, loadDataSuccess,
  preloadDataFromPageDefinition, refreshPageData, clearDataManager } from '../actions/data-manager.actions';
import { DataManagerEffects } from './data-manager.effects';
import { DataService } from '../services/data.service';

describe('Data Manager permission catalogue', () => {
  let events: Subject<Action>;
  let subscriptions: Subscription;
  let effects: DataManagerEffects;
  let results: Action[];
  let calls: number;
  const data = { data: [{ id: 'role:read', label: 'View roles', group: 'Roles' }] };
  const request = { containerId: 'permission-options', queryId: 'permissions', source: 'permission-catalogue' as const };

  beforeEach(() => {
    events = new Subject<Action>();
    subscriptions = new Subscription();
    results = [];
    calls = 0;
    TestBed.configureTestingModule({ providers: [DataManagerEffects,
      { provide: Actions, useValue: new Actions(events) },
      { provide: DataService, useValue: { getPermissionCatalogue: () => { calls++; return of(data); } } }
    ] });
    effects = TestBed.inject(DataManagerEffects);
    subscriptions.add(effects.load$.subscribe(action => results.push(action)));
    subscriptions.add(effects.loadBatch$.subscribe(action => results.push(action)));
  });

  afterEach(() => { subscriptions.unsubscribe(); events.complete(); });

  it('loads catalogue data into the requested slice', () => {
    events.next(loadData(request));
    expect(results).toEqual([loadDataSuccess({ containerId: request.containerId, data })]);
    expect(calls).toBe(1);
  });

  it('preserves the source through page preload and refresh', () => {
    const batches: Action[] = [];
    subscriptions.add(effects.preloadFromPageDefinition$.subscribe(action => batches.push(action)));
    events.next(preloadDataFromPageDefinition({ pageDefinition: {
      container: 'node', attributes: { load: request }
    } }));
    events.next(refreshPageData());
    expect(batches.length).toBe(2);
    expect(batches[0]).toEqual(batches[1]);
    const batch = batches[0] as ReturnType<typeof loadDataBatch>;
    expect(batch.requests[0].source).toBe('permission-catalogue');
    events.next(batch);
    events.next(batches[1] as ReturnType<typeof loadDataBatch>);
    expect(calls).toBe(2);
    expect(results).toEqual([
      loadDataSuccess({ containerId: request.containerId, data }),
      loadDataSuccess({ containerId: request.containerId, data })
    ]);
  });

  it('does not refresh without retained page requests or after clearing context', () => {
    const batches: Action[] = [];
    subscriptions.add(effects.preloadFromPageDefinition$.subscribe(action => batches.push(action)));
    events.next(refreshPageData());
    expect(batches).toHaveLength(0);
    events.next(preloadDataFromPageDefinition({ pageDefinition: {
      container: 'node', attributes: { load: request }
    } }));
    expect(batches).toHaveLength(1);
    events.next(clearDataManager());
    events.next(refreshPageData());
    expect(batches).toHaveLength(1);
  });

  it('rejects a conflicting query without requesting the catalogue', () => {
    events.next(loadData({ ...request, query: { resource: 'role' } }));
    expect(results).toEqual([loadDataFailure({ containerId: request.containerId, error: 'Invalid catalogue load declaration' })]);
    expect(calls).toBe(0);
  });
});
