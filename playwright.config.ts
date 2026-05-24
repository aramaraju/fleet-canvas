import { defineConfig, devices } from '@playwright/test'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  testDir: './playwright-tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'list',
  timeout: 30_000,
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: `CANVAS_AGENT_CMD="${process.execPath} ${path.resolve(__dirname, 'scripts/fake-claude.mjs')} --mode=done" PORT=3001 node server/index.js`,
      url: 'http://localhost:3001/api/agents',
      reuseExistingServer: !process.env.CI,
      timeout: 15_000,
    },
    {
      command: 'node_modules/.bin/vite preview --port 4173',
      url: 'http://localhost:4173',
      reuseExistingServer: !process.env.CI,
      timeout: 15_000,
    },
  ],
})
