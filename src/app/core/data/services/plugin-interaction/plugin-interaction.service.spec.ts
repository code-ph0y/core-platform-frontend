import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Subject } from 'rxjs';
import { ActionExecutionResponse, ActionExecutionService } from '../action/action-execution.service';
import { DataManagerFacade } from '../../facades/data-manager/data-manager.facade';
import { Router } from '@angular/router';
import { PLUGIN_EVENT_HANDLER } from '../../../plugins/nodes/plugin-event';
import { PluginInteractionService } from './plugin-interaction.service';
import { NodeHostComponent } from '../../../plugins/nodes/node-host.component';
import { NODE_PROVIDERS } from '../../../plugins/nodes/node-providers';

describe('trusted AJAX Action button', () => {
  let pending: Subject<ActionExecutionResponse>;
  let calls: Array<{ applicationId: string; actionName: string; parameters: unknown }>;
  let refreshCount: number;
  let name: FormControl;
  let form: FormGroup;

  beforeEach(() => {
    pending = new Subject<ActionExecutionResponse>();
    calls = [];
    refreshCount = 0;
    name = new FormControl('example', Validators.required);
    form = new FormGroup({ name, private: new FormControl('not submitted'), disabled: new FormControl({ value: 'secret', disabled: true }) });
    TestBed.configureTestingModule({
      imports: [NodeHostComponent],
      providers: [
        ...NODE_PROVIDERS,
        { provide: PLUGIN_EVENT_HANDLER, useExisting: PluginInteractionService },
        { provide: Router, useValue: { navigateByUrl: jest.fn().mockResolvedValue(true) } },
        { provide: ActionExecutionService, useValue: {
          execute: (applicationId: string, actionName: string, parameters: unknown) => {
            calls.push({ applicationId, actionName, parameters });
            return pending;
          }
        } },
        { provide: DataManagerFacade, useValue: { refreshPageData: () => refreshCount++ } }
      ]
    });
  });

  const action = { applicationId: 'administration', actionName: 'roles_create', parameters: { name: '$form.name' } };

  async function render(config: Record<string, unknown>, context: Record<string, unknown> = { bundle: 'input', form }) {
    const fixture = TestBed.createComponent(NodeHostComponent);
    fixture.componentRef.setInput('config', { key: 'run', type: 'input/ajax-button', ...config });
    fixture.componentRef.setInput('context', context);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    return { fixture, element, button: element.querySelector('button')! };
  }

  function success(): void {
    pending.next({ version: 1, applicationId: 'administration', actionName: 'roles_create', results: { role: { type: 'capability' } } });
    pending.complete();
  }

  it('submits explicit enabled bindings only, blocks duplicate requests and refreshes after success', async () => {
    const { fixture, element, button } = await render({ action });
    expect(button.type).toBe('button');
    button.click();
    button.click();
    fixture.detectChanges();
    expect(calls).toEqual([{ applicationId: 'administration', actionName: 'roles_create', parameters: { name: 'example' } }]);
    expect(button.disabled).toBe(true);
    expect(refreshCount).toBe(0);
    success();
    fixture.detectChanges();
    expect(refreshCount).toBe(1);
    expect(button.disabled).toBe(false);
    expect(element.textContent).toContain('Action completed successfully');
    expect(name.value).toBe('example');
    fixture.destroy();
  });

  it('rejects an invalid form and disabled field bindings', async () => {
    const { fixture, button, element } = await render({ action });
    name.setValue('');
    button.click();
    fixture.detectChanges();
    expect(name.touched).toBe(true);
    expect(calls).toHaveLength(0);
    expect(element.textContent).toContain('check the form');
    fixture.destroy();
    name.setValue('example');
    const second = await render({ action: { ...action, parameters: { name: '$form.disabled' } } });
    second.button.click();
    second.fixture.detectChanges();
    expect(calls).toHaveLength(0);
    expect(second.element.textContent).toContain('invalid or incomplete');
    second.fixture.destroy();
  });

  it('does not enable the legacy arbitrary endpoint or invalid Action identity', async () => {
    const legacy = await render({ endpoint: '/api/roles', useFormValue: true, action });
    expect(legacy.button.disabled).toBe(true);
    expect(legacy.element.textContent).toContain('trusted Action');
    legacy.fixture.destroy();
    const invalid = await render({ action: { ...action, applicationId: '../administration' } });
    expect(invalid.button.disabled).toBe(true);
    expect(calls).toHaveLength(0);
    invalid.fixture.destroy();
  });

  it('does not refresh on failure or expose arbitrary backend payloads', async () => {
    const { fixture, element, button } = await render({ action });
    button.click();
    pending.error({ status: 409, error: { message: 'private details' } });
    fixture.detectChanges();
    expect(element.textContent).toContain('conflicts');
    expect(element.textContent).not.toContain('private details');
    expect(refreshCount).toBe(0);
    expect(button.disabled).toBe(false);
    fixture.destroy();
  });

  it('resolves row bindings without consulting the enclosing invalid form', async () => {
    name.setValue('');
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
    try {
      const { fixture, button } = await render({
        action: { ...action, parameters: { name: '$row.name' } }, confirm: 'Continue?'
      }, { bundle: 'input', scope: 'row', row: { name: 'selected', private: 'not submitted' }, form });
      button.click();
      expect(calls).toEqual([{ applicationId: 'administration', actionName: 'roles_create', parameters: { name: 'selected' } }]);
      expect(name.touched).toBe(false);
      fixture.destroy();
    } finally { confirm.mockRestore(); }
  });

  it('does not allow a row mutation without confirmation or a confirmed request after cancellation', async () => {
    const first = await render({ action: { ...action, parameters: { name: '$row.name' } } },
      { bundle: 'input', scope: 'row', row: { name: 'selected' } });
    expect(first.button.disabled).toBe(true);
    first.fixture.destroy();
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      const second = await render({ action: { ...action, parameters: { name: '$row.name' } }, confirm: 'Continue?' },
        { bundle: 'input', scope: 'row', row: { name: 'selected' } });
      second.button.click();
      second.fixture.detectChanges();
      expect(calls).toHaveLength(0);
      expect(second.button.disabled).toBe(false);
      second.fixture.destroy();
    } finally { confirm.mockRestore(); }
  });

  it('navigates to a safe row-relative route without issuing an Action', async () => {
    const { fixture, button } = await render({ navigate: '/admin/roles/{_key}/edit' },
      { bundle: 'input', scope: 'row', row: { _key: '123' } });
    button.click();
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/admin/roles/123/edit');
    expect(calls).toHaveLength(0);
    await fixture.whenStable();
    fixture.destroy();
  });

  it('cancels a pending request when a reused row host receives a different row', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
    try {
      const { fixture, button, element } = await render({
        action: { ...action, parameters: { name: '$row.name' } }, confirm: 'Continue?'
      }, { bundle: 'input', scope: 'row', row: { name: 'first' } });
      button.click();
      fixture.componentRef.setInput('context', { bundle: 'input', scope: 'row', row: { name: 'second' } });
      fixture.detectChanges();
      success();
      fixture.detectChanges();
      expect(refreshCount).toBe(0);
      expect(element.textContent).not.toContain('Action completed successfully');
      expect(button.disabled).toBe(false);
      fixture.destroy();
    } finally { confirm.mockRestore(); }
  });

  it('dispatches a generic table column node against the selected row', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
    try {
      const fixture = TestBed.createComponent(NodeHostComponent);
      fixture.componentRef.setInput('config', {
        key: 'table', type: 'display/field-table', columns: [
          'name', { label: 'Actions', nodes: [
            { key: 'run', type: 'input/ajax-button', action: { ...action, parameters: { name: '$row.name' } }, confirm: 'Continue?' }
          ] }
        ]
      });
      fixture.componentRef.setInput('context', { bundle: 'display', value: [{ name: 'first' }, { name: 'second' }] });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const buttons = fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
      expect(buttons).toHaveLength(2);
      buttons[1].click();
      expect(calls).toEqual([{ applicationId: 'administration', actionName: 'roles_create', parameters: { name: 'second' } }]);
      fixture.destroy();
    } finally { confirm.mockRestore(); }
  });

  it('does not refresh if the response is cancelled or the node is destroyed', async () => {
    const { fixture, element, button } = await render({ action });
    button.click();
    pending.complete();
    fixture.detectChanges();
    expect(element.textContent).toContain('context changed');
    expect(refreshCount).toBe(0);
    fixture.destroy();
    pending = new Subject();
    const second = await render({ action });
    second.button.click();
    second.fixture.destroy();
    success();
    expect(refreshCount).toBe(0);
  });
});
