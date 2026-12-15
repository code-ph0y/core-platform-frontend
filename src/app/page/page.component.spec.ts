import { provideMockStore } from '@ngrx/store/testing';
import { selectPageDefinition } from '../core/data/facades/container-manager/selectors/container-manager.selectors';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { PageComponent } from './page.component';
import { ActivatedRoute } from '@angular/router';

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

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
