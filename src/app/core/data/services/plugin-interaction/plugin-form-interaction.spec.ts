import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { ActionExecutionResponse, ActionExecutionService } from '../action/action-execution.service';
import { DataManagerFacade } from '../../facades/data-manager/data-manager.facade';
import type { ContainerPluginEventContext, PluginEventResult } from '../../../plugins/nodes/plugin-event';
import { PluginInteractionService } from './plugin-interaction.service';

function fixture() {
  const pending = new Subject<ActionExecutionResponse>();
  const execute = jest.fn().mockReturnValue(pending);
  const refreshPageData = jest.fn();
  const service = new PluginInteractionService({ execute } as unknown as ActionExecutionService,
    { refreshPageData } as unknown as DataManagerFacade, {} as Router);
  const form = new FormGroup({
    name: new FormControl('example', Validators.required),
    private: new FormControl('never sent'),
    disabled: new FormControl({ value: 'secret', disabled: true })
  });
  const request: ContainerPluginEventContext = {
    container: 'form', event: { type: 'submit' }, context: { form },
    attributes: { submitAction: { applicationId: 'administration', actionName: 'roles_create',
      parameters: { name: '$form.name', permissions: ['role:read'] } } }
  };
  const response: ActionExecutionResponse = { version: 1, applicationId: 'administration',
    actionName: 'roles_create', results: {} };
  return { pending, execute, refreshPageData, service, request, form, response };
}

describe('trusted form submission host', () => {
  it('binds only explicit enabled fields and confirms commit before requesting refresh', () => {
    const f = fixture();
    const results: PluginEventResult[] = [];
    f.refreshPageData.mockImplementation(() => expect(results).toEqual([
      { success: 'Action completed successfully.', refresh: 'pending' }
    ]));
    f.service.handle(f.request).subscribe(value => results.push(value));
    expect(f.execute).toHaveBeenCalledWith('administration', 'roles_create',
      { name: 'example', permissions: ['role:read'] });
    f.pending.next(f.response);
    f.pending.next(f.response);
    expect(f.refreshPageData).toHaveBeenCalledTimes(1);
    expect(results[1]?.refresh).toBe('requested');
  });

  it('rejects disabled bindings, invalid forms and malformed identities', () => {
    const f = fixture();
    const results: PluginEventResult[] = [];
    f.form.controls.name.setValue('');
    f.service.handle(f.request).subscribe(result => results.push(result));
    f.form.controls.name.setValue('example');
    f.request.attributes.submitAction = { applicationId: 'administration', actionName: 'roles_create',
      parameters: { name: '$form.disabled' } };
    f.service.handle(f.request).subscribe(result => results.push(result));
    f.request.attributes.submitAction = { applicationId: '../admin', actionName: 'roles_create', parameters: {} };
    f.service.handle(f.request).subscribe(result => results.push(result));
    expect(f.execute).not.toHaveBeenCalled();
    expect(results.every(result => !!result.error)).toBe(true);
  });

  it('sanitizes errors, preserves mutation success if refresh fails, and never refreshes a cancelled request', () => {
    const f = fixture();
    const failed: PluginEventResult[] = [];
    f.service.handle(f.request).subscribe(result => failed.push(result));
    f.pending.error({ status: 409, error: { message: 'private detail' } });
    expect(failed[0]?.error).toContain('conflicts');
    expect(failed[0]?.error).not.toContain('private detail');
    expect(f.refreshPageData).not.toHaveBeenCalled();
    const next = fixture();
    const results: PluginEventResult[] = [];
    next.refreshPageData.mockImplementation(() => { throw new Error('private detail'); });
    next.service.handle(next.request).subscribe(result => results.push(result));
    next.pending.next(next.response);
    expect(results[1]?.refresh).toBe('failed');
    expect(results[1]?.success).toContain('Action completed successfully.');
    expect(results[1]?.success).not.toContain('private detail');
    const cancelled = fixture();
    const cancelledResults: PluginEventResult[] = [];
    cancelled.service.handle(cancelled.request).subscribe(result => cancelledResults.push(result));
    cancelled.pending.complete();
    expect(cancelledResults[0]?.error).toContain('context changed');
    expect(cancelled.refreshPageData).not.toHaveBeenCalled();
  });
});
