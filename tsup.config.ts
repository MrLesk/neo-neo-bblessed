import { defineConfig } from 'tsup';

export default defineConfig(options => ({
  entry: {
    blessed: 'lib/blessed.ts',
    charts: 'lib/subpaths/charts.ts',
    layout: 'lib/subpaths/layout.ts',
    reactive: 'lib/subpaths/reactive.ts',
    themes: 'lib/subpaths/themes.ts',
    testing: 'lib/subpaths/testing.ts',
    terminal: 'lib/subpaths/terminal.ts',
  },
  format: ['cjs', 'esm'],
  target: 'node20',
  dts: {
    compilerOptions: {
      strict: false,
      noImplicitAny: false,
      noImplicitThis: false,
      skipLibCheck: true,
      allowJs: true,
      checkJs: false,
      module: 'ESNext',
      moduleResolution: 'Bundler',
    },
  },
  sourcemap: true,
  clean: true,
  splitting: false,
  bundle: true,
  treeshake: true,
  minify: options.minify ?? process.env.NODE_ENV === 'production',
  outDir: 'dist',
  skipNodeModulesBundle: true,
  external: ['@xterm/headless', 'node-pty'],
  platform: 'node',
}));
