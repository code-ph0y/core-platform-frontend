import { Component } from '@angular/core';
import { provideMockStore } from '@ngrx/store/testing';
import { selectPageDefinition } from '../core/data/facades/container-manager/selectors/container-manager.selectors';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { PageComponent } from './page.component';
import { ActivatedRoute } from '@angular/router';

@Component({ selector: 'test-shell-child', template: 'Shell child', standalone: true })
class TestShellChildComponent {}

describe('PageComponent', () => {
  let component: PageComponent;
  let fixture: ComponentFixture<PageComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [PageComponent],
      providers: [
        provideMockStore({ selectors: [{ selector: selectPageDefinition, value: null }] }),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              data: {
                list: {
                  pagination: {}
                }
              }
            }
          }
        }
      ]
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(PageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('inserts dynamic page containers inside the layout host', () => {
    const ref = component.entry.createComponent(TestShellChildComponent);
    ref.changeDetectorRef.detectChanges();
    expect(fixture.nativeElement.querySelector('.vws-page-layout > test-shell-child')).not.toBeNull();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
