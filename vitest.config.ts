import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, 'frontend/src'),
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});

