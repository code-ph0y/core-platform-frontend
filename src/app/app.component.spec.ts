import { CommonModule } from '@angular/common';
import { RouterTestingModule } from '@angular/router/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { rehydrateAuth } from './core/data/facades/authentication/actions/authentication.actions';
import { authenticationKey, initialState } from './core/data/facades/authentication/reducers/authentication.reducers';
import { TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AppComponent],
      imports: [CommonModule, RouterTestingModule],
      providers: [provideMockStore({ initialState: { [authenticationKey]: initialState } })],
    }).compileComponents();
  });

  it('should request authentication rehydration on startup', () => {
    const store = TestBed.inject(MockStore);
    const dispatch = jest.spyOn(store, 'dispatch');
    TestBed.createComponent(AppComponent);
    expect(dispatch).toHaveBeenCalledWith(rehydrateAuth());
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it(`should have the 'core-platform' title`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toEqual('core-platform');
  });

  it('should render the application shell without an unauthenticated organisation picker', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).not.toBeNull();
    expect(compiled.querySelector('#organisation-selection')).toBeNull();
  });
});
