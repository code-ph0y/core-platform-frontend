import { Injectable, TemplateRef } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import type { Alert } from '../../../plugins/containers/container-alerts/schema';
import type { AlertSource } from '../../../plugins/containers/container-alerts/alert-source';

@Injectable({
  providedIn: 'root'
})
export class AlertService implements AlertSource {
  alerts: Alert[] = [];
  private readonly feed = new BehaviorSubject<readonly Alert[]>([]);
  readonly alerts$ = this.feed.asObservable();

  private publish(): void { this.feed.next([...this.alerts]); }
  dismiss(alert: Alert): void { this.remove(alert); }

  show(textOrTpl: string | TemplateRef<any>, options: any = {}) {
    this.alerts.push({ textOrTpl, ...options });
    this.publish();
  }

  remove(alert: any) {
    this.alerts = this.alerts.filter(t => t !== alert);
    this.publish();
  }

  success(textOrTpl: string, options: any = {})
  {
    options.classname = 'bg-success text-light';
    options.type = 'success';
    this.alerts.push({ textOrTpl, ...options });
    this.publish();
  }

  error(textOrTpl: string, options: any = {})
  {
    options.classname = 'bg-danger text-light';
    options.type = 'error';
    this.alerts.push({ textOrTpl, ...options });
    this.publish();
  }

  clear() {
    this.alerts.splice(0, this.alerts.length);
    this.publish();
  }
}
