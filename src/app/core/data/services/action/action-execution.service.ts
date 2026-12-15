import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Actions, ofType } from '@ngrx/effects';
import { Observable, defer, map, takeUntil } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { clearDataManager } from '../../facades/data-manager/actions/data-manager.actions';
import { ActionParameters, assertActionIdentity, copyActionParameters } from './action-bindings';

export type ActionOperationResult =
  | { type: 'create' | 'update' | 'delete'; _key: string }
  | { type: 'capability' };

export interface ActionExecutionResponse {
  version: 1;
  applicationId: string;
  actionName: string;
  results: Record<string, ActionOperationResult>;
}

@Injectable({ providedIn: 'root' })
export class ActionExecutionService {
  constructor(private readonly http: HttpClient, private readonly actions$: Actions) {}

  execute(applicationId: string, actionName: string, parameters: ActionParameters): Observable<ActionExecutionResponse> {
    return defer(() => {
      assertActionIdentity(applicationId, actionName);
      // Validate/copy literal parameters without interpreting any strings as bindings.
      const snapshot = copyActionParameters(parameters);
      const base = environment.apiUrl.replace(/\/+$/, '');
      return this.http.post<ActionExecutionResponse>(
        `${base}/api/actions/${encodeURIComponent(applicationId)}/${encodeURIComponent(actionName)}`,
        { version: 1, parameters: snapshot }
      ).pipe(map(response => {
        if (!response || response.version !== 1 || response.applicationId !== applicationId ||
            response.actionName !== actionName || !response.results ||
            typeof response.results !== 'object' || Array.isArray(response.results)) {
          throw new Error('Invalid Action response');
        }
        return response;
      }));
    }).pipe(takeUntil(this.actions$.pipe(ofType(clearDataManager))));
  }
}
