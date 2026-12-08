/**
 * themes.ts - semantic 24-bit TrueColor theme engine and curated 2027 presets.
 */

export interface Theme {
  readonly name: string;
  readonly label: string;
  readonly mode: 'dark' | 'light';
  readonly bg: string;
  readonly surface: string;
  readonly surfaceAlt: string;
  readonly surfaceElevated: string;
  readonly border: string;
  readonly borderFocus: string;
  readonly text: string;
  readonly textMuted: string;
  readonly accent: string;
  readonly accentMuted: string;
  readonly success: string;
  readonly warning: string;
  readonly danger: string;
  readonly info: string;
  readonly selectionBg: string;
  readonly selectionFg: string;
  readonly chartPalette: readonly string[];
}

export const obsidian: Theme = Object.freeze({
  name: 'obsidian',
  label: 'Obsidian Carbon',
  mode: 'dark',
  bg: '#090b10',
  surface: '#11151f',
  surfaceAlt: '#171c29',
  surfaceElevated: '#1e2536',
  border: '#283147',
  borderFocus: '#38bdf8',
  text: '#f1f5f9',
  textMuted: '#8b9bb4',
  accent: '#38bdf8',
  accentMuted: '#1d4ed8',
  success: '#34d399',
  warning: '#fbbf24',
  danger: '#f87171',
  info: '#818cf8',
  selectionBg: '#1e3a5f',
  selectionFg: '#f8fafc',
  chartPalette: Object.freeze([
    '#38bdf8',
    '#818cf8',
    '#34d399',
    '#fbbf24',
    '#f472b6',
    '#fb923c',
    '#2dd4bf',
    '#a78bfa',
  ]),
});

export const tokyoNight: Theme = Object.freeze({
  name: 'tokyoNight',
  label: 'Tokyo Night',
  mode: 'dark',
  bg: '#1a1b26',
  surface: '#1f2335',
  surfaceAlt: '#24283b',
  surfaceElevated: '#292e42',
  border: '#3b4261',
  borderFocus: '#7aa2f7',
  text: '#c0caf5',
  textMuted: '#737aa2',
  accent: '#7aa2f7',
  accentMuted: '#3d59a1',
  success: '#9ece6a',
  warning: '#e0af68',
  danger: '#f7768e',
  info: '#7dcfff',
  selectionBg: '#2e3c64',
  selectionFg: '#c0caf5',
  chartPalette: Object.freeze([
    '#7aa2f7',
    '#bb9af7',
    '#9ece6a',
    '#e0af68',
    '#f7768e',
    '#7dcfff',
    '#ff9e64',
    '#2ac3de',
  ]),
});

export const catppuccinMocha: Theme = Object.freeze({
  name: 'catppuccinMocha',
  label: 'Catppuccin Mocha',
  mode: 'dark',
  bg: '#11111b',
  surface: '#1e1e2e',
  surfaceAlt: '#181825',
  surfaceElevated: '#313244',
  border: '#45475a',
  borderFocus: '#cba6f7',
  text: '#cdd6f4',
  textMuted: '#9399b2',
  accent: '#cba6f7',
  accentMuted: '#6c7086',
  success: '#a6e3a1',
  warning: '#f9e2af',
  danger: '#f38ba8',
  info: '#89b4fa',
  selectionBg: '#45475a',
  selectionFg: '#cdd6f4',
  chartPalette: Object.freeze([
    '#89b4fa',
    '#cba6f7',
    '#a6e3a1',
    '#f9e2af',
    '#f38ba8',
    '#fab387',
    '#94e2d5',
    '#f5c2e7',
  ]),
});

export const nord: Theme = Object.freeze({
  name: 'nord',
  label: 'Nord Frost',
  mode: 'dark',
  bg: '#242933',
  surface: '#2e3440',
  surfaceAlt: '#3b4252',
  surfaceElevated: '#434c5e',
  border: '#4c566a',
  borderFocus: '#88c0d0',
  text: '#eceff4',
  textMuted: '#9aa5b8',
  accent: '#88c0d0',
  accentMuted: '#5e81ac',
  success: '#a3be8c',
  warning: '#ebcb8b',
  danger: '#bf616a',
  info: '#81a1c1',
  selectionBg: '#434c5e',
  selectionFg: '#eceff4',
  chartPalette: Object.freeze([
    '#88c0d0',
    '#81a1c1',
    '#a3be8c',
    '#ebcb8b',
    '#b48ead',
    '#d08770',
    '#8fbcbb',
    '#bf616a',
  ]),
});

export const paperLight: Theme = Object.freeze({
  name: 'paperLight',
  label: 'Paper Light',
  mode: 'light',
  bg: '#f8fafc',
  surface: '#ffffff',
  surfaceAlt: '#f1f5f9',
  surfaceElevated: '#e2e8f0',
  border: '#cbd5e1',
  borderFocus: '#0284c7',
  text: '#0f172a',
  textMuted: '#64748b',
  accent: '#0284c7',
  accentMuted: '#bae6fd',
  success: '#059669',
  warning: '#d97706',
  danger: '#dc2626',
  info: '#4f46e5',
  selectionBg: '#e0f2fe',
  selectionFg: '#0c4a6e',
  chartPalette: Object.freeze([
    '#0284c7',
    '#4f46e5',
    '#059669',
    '#d97706',
    '#db2777',
    '#ea580c',
    '#0d9488',
    '#7c3aed',
  ]),
});

export const highContrast: Theme = Object.freeze({
  name: 'highContrast',
  label: 'High Contrast',
  mode: 'dark',
  bg: '#000000',
  surface: '#0a0a0a',
  surfaceAlt: '#141414',
  surfaceElevated: '#1f1f1f',
  border: '#666666',
  borderFocus: '#00ffff',
  text: '#ffffff',
  textMuted: '#bfbfbf',
  accent: '#00ffff',
  accentMuted: '#007777',
  success: '#00ff66',
  warning: '#ffcc00',
  danger: '#ff3355',
  info: '#66aaff',
  selectionBg: '#ffffff',
  selectionFg: '#000000',
  chartPalette: Object.freeze([
    '#00ffff',
    '#00ff66',
    '#ffcc00',
    '#ff3355',
    '#66aaff',
    '#ff66ff',
    '#ff9900',
    '#ffffff',
  ]),
});

export const themes = Object.freeze({
  obsidian,
  tokyoNight,
  catppuccinMocha,
  nord,
  paperLight,
  highContrast,
});

export type ThemeName = keyof typeof themes;

export const themeList: readonly Theme[] = Object.freeze([
  obsidian,
  tokyoNight,
  catppuccinMocha,
  nord,
  paperLight,
  highContrast,
]);

export function resolveTheme(input?: Theme | ThemeName | string | null): Theme {
  if (!input) return obsidian;
  if (typeof input === 'string') {
    return (themes as Record<string, Theme>)[input] || obsidian;
  }
  return input;
}

export function getScreenTheme(screen?: any): Theme {
  if (screen?.theme) {
    return resolveTheme(screen.theme);
  }
  return obsidian;
}

export function createTheme(
  base: Theme | ThemeName,
  overrides: Partial<Theme>
): Theme {
  const resolved = resolveTheme(base);
  return Object.freeze({
    ...resolved,
    ...overrides,
    chartPalette: Object.freeze(
      overrides.chartPalette
        ? [...overrides.chartPalette]
        : [...resolved.chartPalette]
    ),
  });
}

export function cycleTheme(current?: Theme | ThemeName | string | null): Theme {
  const resolved = resolveTheme(current);
  const idx = themeList.findIndex(t => t.name === resolved.name);
  return themeList[(idx + 1) % themeList.length];
}

export function applyTheme(
  screen: any,
  themeInput: Theme | ThemeName | string
): Theme {
  const resolved = resolveTheme(themeInput);
  if (!screen) return resolved;

  const walk = (node: any): void => {
    if (!node) return;
    if (typeof node.applyTheme === 'function') {
      node.applyTheme(resolved);
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        walk(child);
      }
    }
  };

  screen.theme = resolved;
  walk(screen);
  if (typeof screen.setTheme === 'function') {
    screen.setTheme(resolved);
  } else if (typeof screen.render === 'function') {
    screen.render();
  }
  return resolved;
}
