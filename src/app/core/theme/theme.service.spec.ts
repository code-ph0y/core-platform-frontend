import { ThemeService, THEME_LOAD_TIMEOUT_MS } from './theme.service';
import { parseThemePreferences, THEME_STORAGE_KEY } from './theme-registry';
import { jest } from '@jest/globals';

describe('ThemeService', () => {
  let service: ThemeService;
  const root = document.documentElement;
  const links = () => Array.from(document.querySelectorAll<HTMLLinkElement>('link[data-vws-theme-stylesheet]'));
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

  it('loads the default theme at startup and initializes only once', async () => {
    const first = service.initialize();
    expect(service.initialize()).toBe(first);
    expect(links()).toHaveLength(1);
    expect(root.hasAttribute('data-vws-theme')).toBe(false);
    const link = links()[0];
    expect(link.href).toBe(new URL('assets/themes/default/theme.css', document.baseURI).href);
    expect(link.media).toBe('not all');
    link.dispatchEvent(new Event('load'));
    await first;
    expect(link.media).toBe('all');
    expect(root.getAttribute('data-vws-theme')).toBe('default');
    expect(saved().themeId).toBe('default');
  });

  it('migrates persisted legacy preferences and preserves mode and density', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ version: 1, themeId: 'legacy', mode: 'dark', density: 'compact' }));
    const initialized = service.initialize();
    links()[0].dispatchEvent(new Event('load'));
    await initialized;
    expect(root.getAttribute('data-vws-theme')).toBe('default');
    expect(root.getAttribute('data-vws-mode')).toBe('dark');
    expect(root.getAttribute('data-vws-density')).toBe('compact');
    expect(saved()).toEqual({ version: 1, themeId: 'default', mode: 'dark', density: 'compact' });
  });

  it('switches mode and density without loading a duplicate stylesheet', async () => {
    const selected = service.selectTheme('default');
    const link = links()[0];
    link.dispatchEvent(new Event('load'));
    expect(await selected).toBe(true);
    expect(service.setMode('dark')).toBe(true);
    expect(service.setDensity('compact')).toBe(true);
    expect(await service.selectTheme('default')).toBe(true);
    expect(links()).toEqual([link]);
    expect(root.getAttribute('data-vws-mode')).toBe('dark');
    expect(root.getAttribute('data-vws-density')).toBe('compact');
  });

  it('rejects removed legacy and unknown themes without loading arbitrary URLs', async () => {
    for (const id of ['legacy', 'https://external.example/theme.css', '../default', '__proto__', null, {}]) {
      expect(await service.selectTheme(id)).toBe(false);
    }
    expect(links()).toHaveLength(0);
    expect(parseThemePreferences('{"version":1,"themeId":"constructor","mode":"invalid","density":null}'))
      .toEqual({ themeId: 'default', mode: 'light', density: 'comfortable' });
    expect(parseThemePreferences('{broken').themeId).toBe('default');
  });

  it('reports stylesheet errors and allows a retry', async () => {
    const initialized = service.initialize();
    links()[0].dispatchEvent(new Event('error'));
    await initialized;
    expect(links()).toHaveLength(0);
    expect(service.state()).toMatchObject({ loading: false, error: expect.any(String) });
    const selected = service.selectTheme('default');
    links()[0].dispatchEvent(new Event('load'));
    expect(await selected).toBe(true);
    expect(root.getAttribute('data-vws-theme')).toBe('default');
  });

  it('bounds startup waiting for an unavailable stylesheet', async () => {
    jest.useFakeTimers();
    const initialized = service.initialize();
    jest.advanceTimersByTime(THEME_LOAD_TIMEOUT_MS);
    await initialized;
    expect(service.state().loading).toBe(false);
    expect(service.state().error).toBeTruthy();
    expect(links()).toHaveLength(0);
    expect(root.hasAttribute('data-vws-theme')).toBe(false);
  });

  it('ignores superseded events and settles a cancelled selection', async () => {
    const first = service.selectTheme('default');
    const stale = links()[0];
    const second = service.selectTheme('default');
    expect(await first).toBe(false);
    stale.dispatchEvent(new Event('load'));
    expect(root.hasAttribute('data-vws-theme')).toBe(false);
    links()[0].dispatchEvent(new Event('load'));
    expect(await second).toBe(true);
    expect(links()).toHaveLength(1);
  });

  it('cleans up only its managed stylesheet when destroyed', async () => {
    const other = document.createElement('link');
    other.rel = 'stylesheet';
    document.head.appendChild(other);
    try {
      const selected = service.selectTheme('default');
      links()[0].dispatchEvent(new Event('load'));
      await selected;
      service.ngOnDestroy();
      expect(links()).toHaveLength(0);
      expect(root.hasAttribute('data-vws-theme')).toBe(false);
      expect(other.isConnected).toBe(true);
    } finally { other.remove(); }
  });

  it('cancels pending loads when destroyed', async () => {
    const selected = service.selectTheme('default');
    const link = links()[0];
    service.ngOnDestroy();
    expect(await selected).toBe(false);
    link.dispatchEvent(new Event('load'));
    expect(links()).toHaveLength(0);
  });

  it('remains usable when browser storage is denied', async () => {
    const spy = jest.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('denied'); });
    try {
      const initialized = service.initialize();
      links()[0].dispatchEvent(new Event('load'));
      await initialized;
      expect(root.getAttribute('data-vws-theme')).toBe('default');
    } finally { spy.mockRestore(); }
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
