import { TestBed } from '@angular/core/testing';

import { AlertService } from './alert.service';

describe('AlertService', () => {
  let service: AlertService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(AlertService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
  it('publishes snapshots on show, dismiss and clear', () => {
    const snapshots: number[] = [];
    const subscription = service.alerts$.subscribe(alerts => snapshots.push(alerts.length));
    service.show('First');
    service.success('Second');
    service.dismiss(service.alerts[0]);
    service.clear();
    expect(snapshots).toEqual([0, 1, 2, 1, 0]);
    subscription.unsubscribe();
  });

});
