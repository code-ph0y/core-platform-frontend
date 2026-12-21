import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { createSelector, Store } from '@ngrx/store';
import { take } from 'rxjs';

import {
  rehydrateAuth,
  selectOrganisation
} from './core/data/facades/authentication/actions/authentication.actions';

import {
  isAuthenticated,
  selectAvailableOrganisations,
  selectSelectedOrganisationId
} from './core/data/facades/authentication/selectors/authentication.selectors';

import { selectApplicationRoutesState } from './core/data/facades/router/selectors/router.selectors';
import { selectCurrentApplicationId } from './core/data/facades/container-manager/selectors/container-manager.selectors';
import { AppState } from './core/data/facades/index.facade';
import { applicationOptions } from './application-picker';

const selectContextPicker = createSelector(
  isAuthenticated,
  selectAvailableOrganisations,
  selectSelectedOrganisationId,
  selectApplicationRoutesState,
  selectCurrentApplicationId,
  (authenticated, organisations, organisationId, routeState, applicationId) => {
    const applications = authenticated && routeState.loaded
      ? applicationOptions(routeState.routes, organisationId)
      : [];

    return {
      showOrganisation: authenticated && organisations.length > 1,
      organisations,
      selectedOrganisationId: organisationId ?? '',
      showApplication: applications.length > 0,
      applications,
      selectedApplicationId: applications.some(app => app.id === applicationId)
        ? applicationId ?? '' : ''
    };
  }
);

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  standalone: false
})
export class AppComponent {
  private readonly store = inject<Store<AppState>>(Store);
  private readonly router = inject(Router);

  title = 'core-platform';

  readonly contextPicker$ = this.store.select(selectContextPicker);

  constructor() {
    // Restore authentication state on application startup.
    this.store.dispatch(rehydrateAuth());
  }

  selectOrganisation(organisationId: string): void {
    if (organisationId) {
      this.store.dispatch(selectOrganisation({ organisationId }));
    }
  }

  selectApplication(applicationId: string): void {
    // Resolve the choice against the latest authorised catalogue, never
    // construct a URL from an arbitrary dropdown value.
    this.contextPicker$.pipe(take(1)).subscribe(picker => {
      const application = picker.applications.find(app => app.id === applicationId);
      if (application && applicationId !== picker.selectedApplicationId) {
        void this.router.navigateByUrl(application.path);
      }
    });
  }
}
