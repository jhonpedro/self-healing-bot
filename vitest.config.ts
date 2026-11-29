import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['site/test/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
})
