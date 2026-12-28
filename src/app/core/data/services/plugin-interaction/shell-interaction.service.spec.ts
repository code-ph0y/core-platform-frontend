import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Actions } from '@ngrx/effects';
import { Action } from '@ngrx/store';
import { Subject } from 'rxjs';
import { AuthenticationFacade } from '../../facades/authentication/authentication.facade';
import { loginFailure, logout } from '../../facades/authentication/actions/authentication.actions';
import type { ContainerPluginEventContext, PluginEventResult } from '../../../plugins/nodes/plugin-event';
import { ShellInteractionService } from './shell-interaction.service';

function setup() {
  const events = new Subject<Action>();
  const login = jest.fn();
  const requestLogout = jest.fn();
  const service = new ShellInteractionService({ login, logout: requestLogout } as unknown as AuthenticationFacade,
    new Actions(events), document);
  const form = new FormGroup({
    email: new FormControl('fixture@example.invalid', Validators.email),
    password: new FormControl('fixture-only', Validators.required)
  });
  const request: ContainerPluginEventContext = { container: 'login', attributes: { action: '/api/auth/login' },
    context: { form }, event: { type: 'login' } };
  return { service, login, requestLogout, events, request };
}

describe('trusted shell adapter', () => {
  afterEach(() => document.documentElement.classList.remove('vws-sidebar-collapsed'));

  it('subscribes before dispatch and forwards credentials only to the fixed authentication route', () => {
    const f = setup();
    f.login.mockImplementation(() => f.events.next(loginFailure({ error: 'private error' })));
    const results: PluginEventResult[] = [];
    f.service.handle(f.request).subscribe(value => results.push(value));
    expect(f.login).toHaveBeenCalledWith('/api/auth/login', 'fixture@example.invalid', 'fixture-only');
    expect(results[0]?.error).toContain('Sign-in failed');
    expect(results[0]?.error).not.toContain('private error');
    expect(f.events.observed).toBe(false);
  });

  it('rejects arbitrary login destinations without sending credentials', () => {
    const f = setup();
    f.request.attributes['action'] = '/api/other';
    const result = jest.fn();
    f.service.handle(f.request).subscribe(result);
    expect(f.login).not.toHaveBeenCalled();
    expect(result).toHaveBeenCalledWith(expect.objectContaining({ error: expect.any(String) }));
  });

  it('dispatches logout and toggles the host shell, not the plugin', () => {
    const f = setup();
    f.requestLogout.mockImplementation(() => f.events.next(logout()));
    const result = jest.fn();
    const request: ContainerPluginEventContext = { container: 'top-navigation', attributes: {}, context: {}, event: { type: 'logout' } };
    f.service.handle(request).subscribe(result);
    expect(f.requestLogout).toHaveBeenCalledTimes(1);
    expect(result).toHaveBeenCalledWith({});
    document.documentElement.classList.remove('vws-sidebar-collapsed');
    f.service.handle({ ...request, event: { type: 'sidebar-toggle' } }).subscribe(result);
    expect(document.documentElement.classList.contains('vws-sidebar-collapsed')).toBe(true);
    expect(result).toHaveBeenCalledWith({ data: { sidebarExpanded: false } });
  });

  it('cancels observation when the caller is destroyed', () => {
    const f = setup();
    const subscription = f.service.handle(f.request).subscribe();
    expect(f.events.observed).toBe(true);
    subscription.unsubscribe();
    expect(f.events.observed).toBe(false);
  });
});
