import path from 'node:path'
import { defineConfig, devices } from '@playwright/test'

const root = path.join(import.meta.dirname, '..')

export default defineConfig({
  testDir: path.join(root, 'bot'),
  outputDir: path.join(root, 'test-results'),
  timeout: 30_000,
  expect: { timeout: 5_000 },
  retries: 0,
  reporter: [['list'], ['json', { outputFile: path.join(root, 'tmp', 'report.json') }]],
  use: {
    baseURL: process.env.SHOP_URL || 'http://localhost:8787',
    actionTimeout: 5_000,
    trace: 'on',
    screenshot: 'on',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
