import type { ApplicationRouteMap } from './core/data/facades/router/actions/router.actions';

export interface ApplicationOption {
  id: string;
  label: string;
  path: string;
}

function isStaticPath(path: string): boolean {
  // Exclude parameterised routes, wildcards, redirects outside the app,
  // and paths that Angular could interpret as auxiliary routes or parameters.
  return /^\/[A-Za-z0-9_~-]+(?:\/[A-Za-z0-9_~-]+)*\/?$/.test(path);
}

function entryPriority(path: string, page: string): number {
  // Application-prefix aliases normally represent the configured start route.
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 1) return 0;
  if (/^(dashboard|overview|home)$/i.test(segments.at(-1) ?? '') ||
      /^(dashboard|overview|home)$/i.test(page)) return 1;
  return 2;
}

/** Group currently authorised, directly navigable routes by application ID. */
export function applicationOptions(
  routes: ApplicationRouteMap,
  organisationId: string | null
): ApplicationOption[] {
  const entries = new Map<string, ApplicationOption & { priority: number }>();

  for (const [path, route] of Object.entries(routes)) {
    if (!route.applicationId || !isStaticPath(path)) continue;
    if (route.access !== 'authenticated' &&
        !(route.access === 'organisation' && organisationId)) continue;

    const priority = entryPriority(path, route.page);
    const existing = entries.get(route.applicationId);
    if (existing && (existing.priority < priority ||
        (existing.priority === priority &&
          (existing.path.length < path.length ||
           (existing.path.length === path.length && existing.path <= path))))) continue;

    entries.set(route.applicationId, {
      id: route.applicationId,
      label: route.applicationId.split(/[-_]+/).map(word =>
        word.charAt(0).toUpperCase() + word.slice(1)
      ).join(' '),
      path,
      priority
    });
  }

  return [...entries.values()]
    .map(({ id, label, path }) => ({ id, label, path }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
}
