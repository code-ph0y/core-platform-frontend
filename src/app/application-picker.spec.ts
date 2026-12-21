import { applicationOptions } from './application-picker';
import type { ApplicationRouteMap } from './core/data/facades/router/actions/router.actions';

const routes: ApplicationRouteMap = {
  '/login': { applicationId: 'core', page: 'login', title: 'Login', access: 'public' },
  '/admin/users': { applicationId: 'administration', page: 'users', title: 'Users', access: 'organisation' },
  '/admin/dashboard': { applicationId: 'administration', page: 'dashboard', title: 'Overview', access: 'organisation' },
  '/admin': { applicationId: 'administration', page: 'dashboard', title: 'Overview', access: 'organisation' },
  '/plugin-test/layouts': { applicationId: 'plugin-test', page: 'layouts', title: 'Layouts', access: 'organisation' },
  '/plugin-test/dashboard': { applicationId: 'plugin-test', page: 'dashboard', title: 'Overview', access: 'organisation' },
  '/profile/settings': { applicationId: 'profile', page: 'settings', title: 'Settings', access: 'authenticated' },
  '/dynamic/{id}': { applicationId: 'dynamic', page: 'details', title: 'Details', access: 'organisation' },
  '/dynamic/:id': { applicationId: 'dynamic', page: 'details', title: 'Details', access: 'organisation' },
  '/dynamic/*': { applicationId: 'dynamic', page: 'details', title: 'Details', access: 'organisation' },
  '//external.test': { applicationId: 'external', page: 'dashboard', title: 'External', access: 'authenticated' }
};

describe('applicationOptions', () => {
  it('groups authorised routes, preferring a start alias and dashboard over other pages', () => {
    expect(applicationOptions(routes, 'organisation-1')).toEqual([
      { id: 'administration', label: 'Administration', path: '/admin' },
      { id: 'plugin-test', label: 'Plugin Test', path: '/plugin-test/dashboard' },
      { id: 'profile', label: 'Profile', path: '/profile/settings' }
    ]);
  });

  it('does not offer organisation routes until an organisation is selected', () => {
    expect(applicationOptions(routes, null)).toEqual([
      { id: 'profile', label: 'Profile', path: '/profile/settings' }
    ]);
  });

  it('selects an authorised static fallback deterministically without a dashboard', () => {
    const entry = { applicationId: 'example', page: 'list', title: 'List', access: 'organisation' as const };
    expect(applicationOptions({ '/ex/b': entry, '/ex/a': entry }, 'org')).toEqual([
      { id: 'example', label: 'Example', path: '/ex/a' }
    ]);
  });
});
