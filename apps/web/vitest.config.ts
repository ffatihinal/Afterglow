import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/**', 'src/components/**', 'src/app/api/**'],
      // Browser-only (WebGL / fetch-driven hooks): covered by the Playwright E2E tests instead.
      exclude: [
        'src/components/SunsetMap.tsx',
        'src/components/WeekStrip.tsx',
        'src/lib/useForecast.ts',
        'src/lib/api.ts',
      ],
      reporter: ['text', 'json-summary'],
      thresholds: { lines: 85, functions: 80, branches: 75, statements: 85 },
    },
  },
});
