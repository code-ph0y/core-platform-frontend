import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { selectOrganisation } from './core/data/facades/authentication/actions/authentication.actions';
import { initialApplicationRoutesState } from './core/data/facades/router/reducers/application-routes.reducer';
import { initialContainerManagerState, containerManagerReducer } from './core/data/facades/container-manager/reducers/container-manager.reducer';
import { loadPageDefinition, clearPageDefinition } from './core/data/facades/container-manager/actions/container-manager.actions';
import type { ApplicationRouteMap } from './core/data/facades/router/actions/router.actions';
import { RouterTestingModule } from '@angular/router/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { rehydrateAuth } from './core/data/facades/authentication/actions/authentication.actions';
import { authenticationKey, initialState } from './core/data/facades/authentication/reducers/authentication.reducers';
import { TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';

const baseState = {
  [authenticationKey]: initialState,
  applicationRoutes: initialApplicationRoutesState,
  containerManager: initialContainerManagerState
};

const authenticated = {
  ...initialState,
  selectedOrganisationId: 'org-1',
  auth_response: {
    ...initialState.auth_response,
    access_token: 'test-token',
    expires_at: '2099-01-01T00:00:00Z',
    organisations: [
      { id: 'org-1', name: 'one', label: 'Organisation One' },
      { id: 'org-2', name: 'two', label: 'Organisation Two' }
    ]
  }
};

const routes: ApplicationRouteMap = {
  '/admin/dashboard': { applicationId: 'administration', page: 'dashboard', title: 'Overview', access: 'organisation' },
  '/plugin-test/dashboard': { applicationId: 'plugin-test', page: 'dashboard', title: 'Overview', access: 'organisation' },
  '/plugin-test/layouts': { applicationId: 'plugin-test', page: 'layouts', title: 'Layouts', access: 'organisation' },
  '/login': { applicationId: 'core', page: 'login', title: 'Login', access: 'public' }
};
const loaded = { ...initialApplicationRoutesState, loaded: true, routes };
const workspace = {
  ...baseState,
  auth: authenticated,
  applicationRoutes: loaded,
  containerManager: containerManagerReducer(initialContainerManagerState,
    loadPageDefinition({ applicationId: 'plugin-test', route: 'layouts' }))
};

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AppComponent],
      imports: [CommonModule, FormsModule, RouterTestingModule],
      providers: [provideMockStore({ initialState: baseState })],
    }).compileComponents();
  });

  it('should request authentication rehydration on startup', () => {
    const store = TestBed.inject(MockStore);
    const dispatch = jest.spyOn(store, 'dispatch');
    TestBed.createComponent(AppComponent);
    expect(dispatch).toHaveBeenCalledWith(rehydrateAuth());
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it(`should have the 'core-platform' title`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toEqual('core-platform');
  });

  it('should render the application shell without an unauthenticated organisation picker', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).not.toBeNull();
    expect(compiled.querySelector('#organisation-selection')).toBeNull();
    expect(compiled.querySelector('#application-selection')).toBeNull();
  });

  it('renders both selectors together, selects the current application, and navigates on selection', async () => {
    const store = TestBed.inject(MockStore);
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    store.setState(workspace);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const wrapper = fixture.nativeElement.querySelector('.vws-context-picker') as HTMLElement;
    const organisation = wrapper.querySelector('#organisation-selection') as HTMLSelectElement;
    const application = wrapper.querySelector('#application-selection') as HTMLSelectElement;
    expect(organisation.value).toBe('org-1');
    expect(application.value).toBe('plugin-test');
    expect([...application.options].map(option => option.textContent?.trim())).toEqual([
      'Select an application', 'Administration', 'Plugin Test'
    ]);

    application.value = 'administration';
    application.dispatchEvent(new Event('change'));
    expect(navigate).toHaveBeenCalledWith('/admin/dashboard');

    const dispatch = jest.spyOn(store, 'dispatch');
    organisation.value = 'org-2';
    organisation.dispatchEvent(new Event('change'));
    expect(dispatch).toHaveBeenCalledWith(selectOrganisation({ organisationId: 'org-2' }));
  });

  it('works with a single organisation and follows the resolved application on navigation', async () => {
    const store = TestBed.inject(MockStore);
    const state = {
      ...workspace,
      auth: { ...authenticated, auth_response: { ...authenticated.auth_response,
        organisations: authenticated.auth_response.organisations.slice(0, 1) } }
    };
    store.setState(state);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#organisation-selection')).toBeNull();
    const select = fixture.nativeElement.querySelector('#application-selection') as HTMLSelectElement;
    expect(select.value).toBe('plugin-test');

    store.setState({ ...state, containerManager: containerManagerReducer(
      state.containerManager, loadPageDefinition({ applicationId: 'administration', route: 'details', routeParams: { id: '1' } })) });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(select.value).toBe('administration');
  });

  it('hides stale application options on context invalidation and refuses unknown selections', () => {
    const store = TestBed.inject(MockStore);
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    store.setState(workspace);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    fixture.componentInstance.selectApplication('unknown');
    fixture.componentInstance.selectApplication('plugin-test');
    expect(navigate).not.toHaveBeenCalled();

    store.setState({ ...workspace, auth: { ...authenticated, selectedOrganisationId: 'org-2' },
      applicationRoutes: { ...initialApplicationRoutesState, loading: true },
      containerManager: containerManagerReducer(workspace.containerManager, clearPageDefinition()) });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#application-selection')).toBeNull();
    fixture.componentInstance.selectApplication('administration');
    expect(navigate).not.toHaveBeenCalled();
  });
});
