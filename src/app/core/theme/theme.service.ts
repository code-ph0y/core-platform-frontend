import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Inject, Injectable, OnDestroy, PLATFORM_ID, signal } from '@angular/core';
import { DEFAULT_THEME, findTheme, parseThemePreferences, THEMES, THEME_STORAGE_KEY } from './theme-registry';
import { ThemeDefinition, ThemeDensity, ThemeMode, ThemeState } from './theme.types';

export const THEME_LOAD_TIMEOUT_MS = 4000;

@Injectable({ providedIn: 'root' })
export class ThemeService implements OnDestroy {
  private readonly current = signal<ThemeState>(Object.freeze({
    themeId: DEFAULT_THEME,
    mode: 'light',
    density: 'comfortable',
    loading: false,
    error: null
  }));
  readonly state = this.current.asReadonly();
  readonly themes = THEMES;

  private readonly browser: boolean;
  private initialization?: Promise<void>;
  private activeLink?: HTMLLinkElement;
  private pending?: { cancel: () => void };
  private destroyed = false;

  constructor(@Inject(DOCUMENT) private readonly document: Document,
              @Inject(PLATFORM_ID) platformId: Object) {
    this.browser = isPlatformBrowser(platformId);
  }

  initialize(): Promise<void> {
    if (!this.initialization) {
      this.initialization = this.restore();
    }
    return this.initialization;
  }

  private async restore(): Promise<void> {
    if (!this.browser || this.destroyed) return;
    let raw: string | null = null;
    try {
      raw = this.document.defaultView?.localStorage.getItem(THEME_STORAGE_KEY) ?? null;
    } catch {
      // Storage can be unavailable in privacy mode or restricted environments.
    }
    const preferences = parseThemePreferences(raw);
    this.update({ mode: preferences.mode, density: preferences.density });
    this.applyRoot();
    // Failure resolves normally; startup must not depend on an optional theme.
    await this.selectTheme(preferences.themeId);
  }

  async selectTheme(id: unknown): Promise<boolean> {
    if (!this.browser || this.destroyed) return false;
    const theme = findTheme(id);
    if (!theme) return false;

    // Last valid selection wins. Cancel the pending link and settle its promise.
    this.pending?.cancel();
    if (theme.id === this.state().themeId) {
      this.update({ loading: false, error: null });
      this.applyRoot();
      this.save();
      return true;
    }
    if (!theme.stylesheet) {
      this.commit(theme);
      return true;
    }

    this.update({ loading: true, error: null });
    return this.load(theme);
  }

  setMode(mode: ThemeMode): boolean {
    if (!this.browser || this.destroyed || (mode !== 'light' && mode !== 'dark')) return false;
    this.update({ mode });
    this.applyRoot();
    this.save();
    return true;
  }

  setDensity(density: ThemeDensity): boolean {
    if (!this.browser || this.destroyed || (density !== 'comfortable' && density !== 'compact')) return false;
    this.update({ density });
    this.applyRoot();
    this.save();
    return true;
  }

  private load(theme: ThemeDefinition): Promise<boolean> {
    return new Promise(resolve => {
      const link = this.document.createElement('link');
      let timer: ReturnType<typeof setTimeout> | undefined;
      let settled = false;

      const finish = (outcome: 'loaded' | 'failed' | 'cancelled') => {
        if (settled) return;
        settled = true;
        if (timer !== undefined) clearTimeout(timer);
        link.removeEventListener('load', onLoad);
        link.removeEventListener('error', onError);
        this.pending = undefined;

        if (outcome === 'loaded' && !this.destroyed) {
          this.commit(theme, link);
          resolve(true);
          return;
        }
        link.remove();
        if (outcome === 'failed') {
          this.update({ loading: false, error: 'The selected theme could not be loaded.' });
        }
        resolve(false);
      };
      const onLoad = () => finish('loaded');
      const onError = () => finish('failed');
      this.pending = { cancel: () => finish('cancelled') };

      try {
        const href = new URL(theme.stylesheet!, this.document.baseURI);
        const origin = this.document.defaultView?.location.origin;
        if (!origin || href.origin !== origin || !['http:', 'https:'].includes(href.protocol)) {
          finish('failed');
          return;
        }
        link.rel = 'stylesheet';
        // Keep the incoming stylesheet inactive until its load is confirmed.
        link.media = 'not all';
        link.href = href.href;
        link.setAttribute('data-vws-theme-stylesheet', theme.id);
        link.addEventListener('load', onLoad);
        link.addEventListener('error', onError);
        timer = setTimeout(onError, THEME_LOAD_TIMEOUT_MS);
        this.document.head.appendChild(link);
      } catch {
        finish('failed');
      }
    });
  }

  private commit(theme: ThemeDefinition, link?: HTMLLinkElement): void {
    const previous = this.activeLink;
    this.activeLink = link;
    if (link) link.media = 'all';
    this.update({ themeId: theme.id, loading: false, error: null });
    this.applyRoot();
    previous?.remove();
    this.save();
  }

  private applyRoot(): void {
    const root = this.document.documentElement;
    const { themeId, mode, density } = this.state();
    if (themeId === 'legacy') {
      root.removeAttribute('data-vws-theme');
      root.removeAttribute('data-vws-mode');
      root.removeAttribute('data-vws-density');
    } else {
      root.setAttribute('data-vws-theme', themeId);
      root.setAttribute('data-vws-mode', mode);
      root.setAttribute('data-vws-density', density);
    }
  }

  private save(): void {
    const { themeId, mode, density } = this.state();
    try {
      this.document.defaultView?.localStorage.setItem(
        THEME_STORAGE_KEY, JSON.stringify({ version: 1, themeId, mode, density })
      );
    } catch {
      // The active theme remains usable without persistent storage.
    }
  }

  private update(changes: Partial<ThemeState>): void {
    this.current.update(state => Object.freeze({ ...state, ...changes }));
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.pending?.cancel();
    this.activeLink?.remove();
    this.activeLink = undefined;
    this.update({ themeId: DEFAULT_THEME, loading: false });
    if (this.browser) this.applyRoot();
  }
}
