import { Inject, Injectable, Injector } from '@angular/core';
import { ShellInteractionService } from './shell-interaction.service';
import { Router } from '@angular/router';
import { Observable, catchError, concat, concatMap, defaultIfEmpty, defer, from, map, of, take } from 'rxjs';
import type { BaseNodeConfig, NodeContext } from '../../../plugins/nodes/node-spec';
import type { ContainerPluginEventContext, PluginEventRequest, PluginEventHandler, PluginEventResult, PluginInteractionState } from '../../../plugins/nodes/plugin-event';
import { ActionExecutionService } from '../action/action-execution.service';
import { assertActionIdentity, resolveActionParameters, resolveRowActionParameters } from '../action/action-bindings';
import type { ActionParameters } from '../action/action-bindings';
import { DataManagerFacade } from '../../facades/data-manager/data-manager.facade';
import { rowRoute } from './row-route';

const legacy = ['endpoint', 'method', 'payload', 'useFormValue', 'mergeStrategy', 'after'];
const invalid = 'The Action configuration is invalid or incomplete.';
const own = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key);

@Injectable({ providedIn: 'root' })
export class PluginInteractionService implements PluginEventHandler {
  constructor(
    private readonly actions: ActionExecutionService,
    private readonly data: DataManagerFacade,
    private readonly router: Router,
    @Inject(Injector) private readonly injector: Injector | null = null
  ) {}

  describe(config: BaseNodeConfig, context: NodeContext): PluginInteractionState {
    try {
      if (legacy.some(key => own(config, key)) || config.disabled) return { enabled: false,
        ...(!config.disabled ? { error: 'A trusted Action configuration is required.' } : {}) };
      const row = context.scope === 'row' || config.bindingSource === 'row';
      if (typeof config.navigate === 'string' && !own(config, 'action')) {
        return rowRoute(config.navigate, row ? context.row : {}) !== null
          ? { enabled: true } : { enabled: false, error: 'The navigation configuration is invalid.' };
      }
      const action = config.action;
      if (own(config, 'navigate') || !action || (row && (typeof config.confirm !== 'string' || !config.confirm.trim()))) {
        return { enabled: false, error: 'A trusted Action configuration is required.' };
      }
      assertActionIdentity(action.applicationId, action.actionName);
      if (!action.parameters || typeof action.parameters !== 'object' || Array.isArray(action.parameters)) throw new Error();
      const label = typeof action.submitLabel === 'string' && action.submitLabel.trim() ? action.submitLabel : 'Run Action';
      return { enabled: true, label };
    } catch {
      return { enabled: false, error: 'A trusted Action configuration is required.' };
    }
  }

  handle(request: PluginEventRequest): Observable<PluginEventResult> {
    return defer(() => {
      if ('container' in request) return this.handleContainer(request);
      const { config, context, event } = request;
      if (event.type !== 'click' || !this.describe(config, context).enabled) return of({ error: invalid });
      const row = context.scope === 'row' || config.bindingSource === 'row';
      if (typeof config.navigate === 'string') {
        const route = rowRoute(config.navigate, row ? context.row : {});
        if (!route) return of({ error: 'The navigation configuration is invalid.' });
        return from(this.router.navigateByUrl(route)).pipe(map(ok => ok ? {} : { error: 'Navigation could not be completed.' }));
      }

      const form = row ? undefined : context.form;
      form?.markAllAsTouched();
      if (form && !form.valid) return of({ error: 'Please check the form fields.' });

      const values: Record<string, unknown> = Object.create(null);
      if (form) {
        for (const [key, control] of Object.entries(form.controls)) {
          if (control.enabled) values[key] = control.value;
        }
      }

      const action = config.action;
      let parameters;
      try {
        assertActionIdentity(action.applicationId, action.actionName);
        parameters = row
          ? resolveRowActionParameters(action.parameters, context.row)
          : resolveActionParameters(action.parameters, values);
      } catch {
        return of({ error: invalid });
      }

      if (typeof config.confirm === 'string' && config.confirm && !window.confirm(config.confirm)) return of({});

      return this.execute(action.applicationId, action.actionName, parameters, false);
    });
  }

  private handleContainer({ container, attributes, context, event }: ContainerPluginEventContext): Observable<PluginEventResult> {
    if (container !== 'form') {
      // Resolve shell dependencies only for shell events, not normal Action nodes.
      const shell = this.injector?.get(ShellInteractionService, null);
      return shell?.handle({ container, attributes, context, event }) ?? of({ error: 'No shell handler is configured.' });
    }
    if (event.type !== 'submit' || !context.form) return of({ error: invalid });
    const form = context.form;
    form.markAllAsTouched();
    if (!form.valid) return of({ error: 'Please check the form fields.' });
    const values: Record<string, unknown> = Object.create(null);
    for (const [key, control] of Object.entries(form.controls)) {
      if (control.enabled) values[key] = control.value;
    }
    const action = attributes.submitAction;
    if (!action || typeof action !== 'object' || Array.isArray(action)) return of({ error: invalid });
    const { applicationId, actionName, parameters: template } = action as Record<string, unknown>;
    let parameters: ActionParameters;
    try {
      assertActionIdentity(applicationId, actionName);
      parameters = resolveActionParameters(template, values);
    } catch {
      return of({ error: 'The form Action configuration is invalid or incomplete.' });
    }
    return this.execute(applicationId as string, actionName as string, parameters, true);
  }

  private execute(applicationId: string, actionName: string, parameters: ActionParameters, form: boolean): Observable<PluginEventResult> {
    const success = 'Action completed successfully.';
    const refresh = (): PluginEventResult => {
      try {
        this.data.refreshPageData();
        return { success, ...(form ? { refresh: 'requested' as const } : {}) };
      } catch {
        return {
          success: form
            ? success + ' Data refresh could not be requested. Reload the page to see updated data.'
            : success + ' Reload the page to see updated data.',
          ...(form ? { refresh: 'failed' as const } : {})
        };
      }
    };
    return this.actions.execute(applicationId, actionName, parameters).pipe(
      take(1),
      // Edit forms must invalidate their old snapshot BEFORE refresh can emit
      // a new record (including synchronous host implementations).
      concatMap(() => form
        ? concat(of<PluginEventResult>({ success, refresh: 'pending' }), defer(() => of(refresh())))
        : of(refresh())),
      defaultIfEmpty({ error: 'The context changed before the result was received. Check the current data before retrying.' }),
      catchError((error: unknown) => of({ error: this.actionError(error, form) }))
    );
  }

  private actionError(error: unknown, form = false): string {
    switch ((error as { status?: number } | null)?.status) {
      case 400: return form ? 'The submitted values were rejected. Please check the form.' : 'The submitted values were rejected.';
      case 401: return 'Your session is no longer valid. Please sign in again.';
      case 403: return 'You do not have permission to perform this Action.';
      case 404: return 'The Action or requested record is unavailable.';
      case 409: return 'The Action conflicts with existing data.';
      default: return 'The result could not be confirmed. Check the current data before retrying.';
    }
  }
}
