/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// Relative base, so the built site works at https://<user>.github.io/<repo>/.
export default defineConfig({
  base: './',
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts', 'tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
