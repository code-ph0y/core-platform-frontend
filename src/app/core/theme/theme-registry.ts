import { ThemeDefinition, ThemeId, ThemePreferences } from './theme.types';

// Trusted, locally shipped assets only. Never construct a URL from metadata,
// organisation settings or browser storage.
export const THEMES: readonly ThemeDefinition[] = Object.freeze([
  Object.freeze({
    id: 'default',
    label: 'VariableWorks Default',
    stylesheet: 'assets/themes/default/theme.css'
  } as const)
]);

// Legacy stored preferences now fall back to the shipped default theme.
export const DEFAULT_THEME: ThemeId = 'default';
export const THEME_STORAGE_KEY = 'vws.theme.preferences.v1';

export function findTheme(id: unknown): ThemeDefinition | undefined {
  return typeof id === 'string' ? THEMES.find(theme => theme.id === id) : undefined;
}

export function parseThemePreferences(raw: string | null): ThemePreferences {
  let value: unknown;
  try {
    value = raw === null ? null : JSON.parse(raw);
  } catch {
    value = null;
  }
  const data = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
  return {
    themeId: data['version'] === 1 ? findTheme(data['themeId'])?.id ?? DEFAULT_THEME : DEFAULT_THEME,
    mode: data['version'] === 1 && data['mode'] === 'dark' ? 'dark' : 'light',
    density: data['version'] === 1 && data['density'] === 'compact' ? 'compact' : 'comfortable'
  };
}
