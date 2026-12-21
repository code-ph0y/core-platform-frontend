export type ThemeId = 'default';
export type ThemeMode = 'light' | 'dark';
export type ThemeDensity = 'comfortable' | 'compact';

export interface ThemeDefinition {
  readonly id: ThemeId;
  readonly label: string;
  readonly stylesheet: string;
}

export interface ThemePreferences {
  readonly themeId: ThemeId;
  readonly mode: ThemeMode;
  readonly density: ThemeDensity;
}

export interface ThemeState extends ThemePreferences {
  readonly loading: boolean;
  readonly error: string | null;
}
