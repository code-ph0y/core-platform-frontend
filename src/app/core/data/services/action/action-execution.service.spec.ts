import { HttpClient } from '@angular/common/http';
import { Actions } from '@ngrx/effects';
import { Action } from '@ngrx/store';
import { Subject, of } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { clearDataManager } from '../../facades/data-manager/actions/data-manager.actions';
import { ActionExecutionResponse, ActionExecutionService } from './action-execution.service';

const response: ActionExecutionResponse = {
  version: 1, applicationId: 'administration', actionName: 'roles_create',
  results: { role: { type: 'capability' } }
};

describe('ActionExecutionService', () => {
  it('posts the versioned contract to the existing API base', () => {
    const post = jest.fn().mockReturnValue(of(response));
    const service = new ActionExecutionService({ post } as unknown as HttpClient, new Actions(new Subject<Action>()));
    const next = jest.fn();
    service.execute('administration', 'roles_create', { name: '$form.literal' }).subscribe(next);
    expect(post).toHaveBeenCalledWith(`${environment.apiUrl.replace(/\/+$/, '')}/api/actions/administration/roles_create`,
      { version: 1, parameters: { name: '$form.literal' } });
    expect(next).toHaveBeenCalledWith(response);
  });
  it('rejects invalid identities without making a request', () => {
    const post = jest.fn();
    const service = new ActionExecutionService({ post } as unknown as HttpClient, new Actions(new Subject<Action>()));
    const error = jest.fn();
    service.execute('../administration', 'roles_create', {}).subscribe({ error });
    expect(error).toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });
  it('rejects a response for another Action', () => {
    const post = jest.fn().mockReturnValue(of({ ...response, actionName: 'wrong' }));
    const service = new ActionExecutionService({ post } as unknown as HttpClient, new Actions(new Subject<Action>()));
    const error = jest.fn();
    service.execute('administration', 'roles_create', {}).subscribe({ error });
    expect(error).toHaveBeenCalled();
  });
  it('stops observing responses when the data context is cleared', () => {
    const events = new Subject<Action>();
    const pending = new Subject<ActionExecutionResponse>();
    const post = jest.fn().mockReturnValue(pending);
    const service = new ActionExecutionService({ post } as unknown as HttpClient, new Actions(events));
    const next = jest.fn();
    const complete = jest.fn();
    service.execute('administration', 'roles_create', {}).subscribe({ next, complete });
    events.next(clearDataManager());
    pending.next(response);
    expect(next).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalled();
  });
});
