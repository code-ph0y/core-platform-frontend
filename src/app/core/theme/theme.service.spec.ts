import { ThemeService, THEME_LOAD_TIMEOUT_MS } from './theme.service';
import { parseThemePreferences, THEME_STORAGE_KEY } from './theme-registry';
import { jest } from '@jest/globals';

describe('ThemeService', () => {
  let service: ThemeService;
  const root = document.documentElement;
  const links = () => Array.from(document.querySelectorAll<HTMLLinkElement>(
    'link[data-vws-theme-stylesheet]'));
  const saved = () => JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) ?? '{}');

  beforeEach(() => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    service = new ThemeService(document, 'browser');
  });

  afterEach(() => {
    service.ngOnDestroy();
    localStorage.removeItem(THEME_STORAGE_KEY);
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('starts with the legacy appearance and no stylesheet', async () => {
    const first = service.initialize();
    expect(service.initialize()).toBe(first);
    await first;
    expect(service.state().themeId).toBe('legacy');
    expect(root.hasAttribute('data-vws-theme')).toBe(false);
    expect(links()).toHaveLength(0);
  });

  it('loads the local default theme and restores preferences at startup', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({
      version: 1, themeId: 'default', mode: 'dark', density: 'compact'
    }));
    const initialized = service.initialize();
    expect(links()).toHaveLength(1);
    const link = links()[0];
    expect(link.href).toBe(new URL('assets/themes/default/theme.css', document.baseURI).href);
    expect(link.media).toBe('not all');
    expect(root.hasAttribute('data-vws-theme')).toBe(false);
    link.dispatchEvent(new Event('load'));
    await initialized;
    expect(link.media).toBe('all');
    expect(root.getAttribute('data-vws-theme')).toBe('default');
    expect(root.getAttribute('data-vws-mode')).toBe('dark');
    expect(root.getAttribute('data-vws-density')).toBe('compact');
    expect(saved()).toEqual({ version: 1, themeId: 'default', mode: 'dark', density: 'compact' });
  });

  it('switches modes and density without loading another stylesheet', async () => {
    const selected = service.selectTheme('default');
    const link = links()[0];
    link.dispatchEvent(new Event('load'));
    expect(await selected).toBe(true);
    expect(service.setMode('dark')).toBe(true);
    expect(service.setDensity('compact')).toBe(true);
    expect(links()).toEqual([link]);
    expect(root.getAttribute('data-vws-mode')).toBe('dark');
    expect(root.getAttribute('data-vws-density')).toBe('compact');
    expect(saved().mode).toBe('dark');
    expect(saved().density).toBe('compact');
    expect(await service.selectTheme('default')).toBe(true);
    expect(links()).toEqual([link]);
  });

  it('returns to legacy and removes only the managed stylesheet', async () => {
    const legacy = document.createElement('link');
    legacy.rel = 'stylesheet';
    document.head.appendChild(legacy);
    try {
      const selected = service.selectTheme('default');
      links()[0].dispatchEvent(new Event('load'));
      await selected;
      expect(await service.selectTheme('legacy')).toBe(true);
      expect(links()).toHaveLength(0);
      expect(legacy.isConnected).toBe(true);
      for (const attr of ['theme', 'mode', 'density']) {
        expect(root.hasAttribute('data-vws-' + attr)).toBe(false);
      }
      expect(saved().themeId).toBe('legacy');
    } finally {
      legacy.remove();
    }
  });

  it('rejects unknown IDs and never loads URLs supplied by preferences', async () => {
    for (const id of ['https://external.example/theme.css', '../default', '__proto__', null, {}]) {
      expect(await service.selectTheme(id)).toBe(false);
    }
    expect(links()).toHaveLength(0);
    expect(service.state().themeId).toBe('legacy');
    expect(parseThemePreferences('{"version":1,"themeId":"constructor","mode":"invalid","density":null}'))
      .toEqual({ themeId: 'legacy', mode: 'light', density: 'comfortable' });
    expect(parseThemePreferences('{broken')).toEqual({ themeId: 'legacy', mode: 'light', density: 'comfortable' });
    expect(parseThemePreferences('{"version":2,"themeId":"default","mode":"dark"}').themeId).toBe('legacy');
  });

  it('keeps the existing theme on a stylesheet error', async () => {
    await service.initialize();
    const selected = service.selectTheme('default');
    links()[0].dispatchEvent(new Event('error'));
    expect(await selected).toBe(false);
    expect(links()).toHaveLength(0);
    expect(service.state()).toMatchObject({ themeId: 'legacy', loading: false, error: expect.any(String) });
    expect(saved().themeId).toBe('legacy');
  });

  it('bounds startup waiting if the persisted stylesheet never loads', async () => {
    jest.useFakeTimers();
    localStorage.setItem(THEME_STORAGE_KEY, '{"version":1,"themeId":"default"}');
    const initialized = service.initialize();
    jest.advanceTimersByTime(THEME_LOAD_TIMEOUT_MS);
    await initialized;
    expect(service.state().themeId).toBe('legacy');
    expect(service.state().loading).toBe(false);
    expect(links()).toHaveLength(0);
    // A transient load failure does not erase the saved choice on startup.
    expect(saved().themeId).toBe('default');
  });

  it('ignores superseded events and settles the cancelled selection', async () => {
    const first = service.selectTheme('default');
    const stale = links()[0];
    expect(await service.selectTheme('legacy')).toBe(true);
    expect(await first).toBe(false);
    stale.dispatchEvent(new Event('load'));
    expect(service.state().themeId).toBe('legacy');
    expect(root.hasAttribute('data-vws-theme')).toBe(false);
    const second = service.selectTheme('default');
    links()[0].dispatchEvent(new Event('load'));
    expect(await second).toBe(true);
    expect(links()).toHaveLength(1);
  });

  it('cancels and cleans up pending loads when destroyed', async () => {
    const selected = service.selectTheme('default');
    const link = links()[0];
    service.ngOnDestroy();
    expect(await selected).toBe(false);
    link.dispatchEvent(new Event('load'));
    expect(links()).toHaveLength(0);
    expect(root.hasAttribute('data-vws-theme')).toBe(false);
  });

  it('remains usable when access to browser storage is denied', async () => {
    jest.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('denied'); });
    await service.initialize();
    const selected = service.selectTheme('default');
    links()[0].dispatchEvent(new Event('load'));
    expect(await selected).toBe(true);
    expect(service.state().themeId).toBe('default');
    jest.restoreAllMocks();
  });

  it('does not touch the DOM or storage on the server', async () => {
    const server = new ThemeService(document, 'server');
    await server.initialize();
    expect(await server.selectTheme('default')).toBe(false);
    expect(server.setMode('dark')).toBe(false);
    expect(links()).toHaveLength(0);
    server.ngOnDestroy();
  });
});
