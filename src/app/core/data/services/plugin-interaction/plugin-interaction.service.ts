import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, defaultIfEmpty, defer, from, map, of, take } from 'rxjs';
import type { BaseNodeConfig, NodeContext } from '../../../plugins/nodes/node-spec';
import type { PluginEventContext, PluginEventHandler, PluginEventResult, PluginInteractionState } from '../../../plugins/nodes/plugin-event';
import { ActionExecutionService } from '../action/action-execution.service';
import { assertActionIdentity, resolveActionParameters, resolveRowActionParameters } from '../action/action-bindings';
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
    private readonly router: Router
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

  handle({ config, context, event }: PluginEventContext): Observable<PluginEventResult> {
    return defer(() => {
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

      return this.actions.execute(action.applicationId, action.actionName, parameters).pipe(
        take(1),
        map(() => {
          try {
            this.data.refreshPageData();
            return { success: 'Action completed successfully.' };
          } catch {
            return { success: 'Action completed successfully. Reload the page to see updated data.' };
          }
        }),
        defaultIfEmpty({ error: 'The context changed before the result was received. Check the current data before retrying.' }),
        catchError((error: unknown) => of({ error: this.actionError(error) }))
      );
    });
  }

  private actionError(error: unknown): string {
    switch ((error as { status?: number } | null)?.status) {
      case 400: return 'The submitted values were rejected.';
      case 401: return 'Your session is no longer valid. Please sign in again.';
      case 403: return 'You do not have permission to perform this Action.';
      case 404: return 'The Action or requested record is unavailable.';
      case 409: return 'The Action conflicts with existing data.';
      default: return 'The result could not be confirmed. Check the current data before retrying.';
    }
  }
}
