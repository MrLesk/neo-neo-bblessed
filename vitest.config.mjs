import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: [
      'test/unit/**/*.test.ts',
      'test/e2e/**/*.test.ts',
      'test/integration/**/*.test.ts',
    ],
    exclude: [
      'test/widget-*.ts',
      'test/*.ts',
      'node_modules/**/*',
      'test/integration/modern-features.test.ts',
      'test/integration/applications.test.ts',
      'test/integration/performance.test.ts',
      'test/integration/compatibility.test.ts',
      'test/integration/widgets.test.ts',
    ],
  },
  esbuild: {
    target: 'node20',
  },
});
