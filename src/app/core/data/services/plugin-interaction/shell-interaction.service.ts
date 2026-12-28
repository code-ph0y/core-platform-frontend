import { DOCUMENT } from '@angular/common';
import { Inject, Injectable } from '@angular/core';
import { Actions, ofType } from '@ngrx/effects';
import { Observable, catchError, defer, finalize, from, map, of, take } from 'rxjs';
import { AuthenticationFacade } from '../../facades/authentication/authentication.facade';
import { loginFailure, loginSuccess, logout } from '../../facades/authentication/actions/authentication.actions';
import type { ContainerPluginEventContext, PluginEventResult } from '../../../plugins/nodes/plugin-event';

/** Host-only session and shell effects. Plugins never access auth or mutate the document. */
@Injectable({ providedIn: 'root' })
export class ShellInteractionService {
  private loginPending = false;

  constructor(
    private readonly auth: AuthenticationFacade,
    private readonly actions: Actions,
    @Inject(DOCUMENT) private readonly document: Document
  ) {}

  handle(request: ContainerPluginEventContext): Observable<PluginEventResult> {
    return defer(() => {
      if (request.container === 'login' && request.event.type === 'login') return this.signIn(request);
      if (request.container !== 'top-navigation') return of({ error: 'Unsupported interaction.' });
      switch (request.event.type) {
        case 'logout':
          return new Observable<PluginEventResult>(subscriber => {
            const subscription = this.actions.pipe(ofType(logout), take(1)).subscribe(() => {
              subscriber.next({});
              subscriber.complete();
            });
            try { this.auth.logout(); }
            catch { subscriber.next({ error: 'Sign-out could not be completed.' }); subscriber.complete(); }
            return subscription;
          });
        case 'sidebar-toggle': {
          const collapsed = this.document.documentElement.classList.toggle('vws-sidebar-collapsed');
          return of({ data: { sidebarExpanded: !collapsed } });
        }
        case 'fullscreen-toggle': {
          const operation = this.document.fullscreenElement
            ? this.document.exitFullscreen?.()
            : this.document.documentElement.requestFullscreen?.();
          return operation ? from(operation).pipe(map(() => ({}))) : of({ error: 'Fullscreen is unavailable.' });
        }
        default:
          return of({ error: 'Unsupported interaction.' });
      }
    }).pipe(catchError(() => of({ error: 'The interaction could not be completed.' })));
  }

  private signIn(request: ContainerPluginEventContext): Observable<PluginEventResult> {
    const form = request.context.form;
    const email = form?.get('email');
    const password = form?.get('password');
    if (!form?.valid || !email?.enabled || !password?.enabled ||
        typeof email.value !== 'string' || !email.value.trim() ||
        typeof password.value !== 'string' || !password.value) {
      return of({ error: 'Please check your sign-in details.' });
    }
    if (this.loginPending) return of({ error: 'A sign-in request is already in progress.' });
    // Never send credentials to an endpoint selected by page metadata.
    const address = '/api/auth/login';
    const configured = request.attributes['action'];
    if (configured !== undefined && configured !== null && configured !== '' &&
        configured !== address && configured !== address.slice(1)) {
      return of({ error: 'The sign-in configuration is invalid.' });
    }
    const emailValue = email.value;
    const passwordValue = password.value;
    this.loginPending = true;
    // Subscribe before dispatch so even a synchronous host response is observed.
    return new Observable<PluginEventResult>(subscriber => {
      const subscription = this.actions.pipe(ofType(loginSuccess, loginFailure, logout), take(1)).subscribe(action => {
        subscriber.next(action.type === loginSuccess.type ? { success: 'Signed in.' }
          : { error: 'Sign-in failed. Please check your details and try again.' });
        subscriber.complete();
      });
      try { this.auth.login(address, emailValue, passwordValue); }
      catch {
        subscriber.next({ error: 'Sign-in could not be completed.' });
        subscriber.complete();
      }
      return subscription;
    }).pipe(finalize(() => { this.loginPending = false; }));
  }
}
