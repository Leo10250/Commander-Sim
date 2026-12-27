import { defineConfig } from '@playwright/test'

const url = process.env.PLAY_URL
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 95000,
  workers: 1,
  reporter: 'list',
  expect: { timeout: 20000 },
  use: {
    baseURL: url || 'http://127.0.0.1:4252/',
    locale: 'en-US',
    viewport: { width: 1280, height: 760 },
    channel: process.env.PLAY_CHANNEL || undefined,
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
    screenshot: 'only-on-failure',
  },
  webServer: url ? undefined : {
    command:'node tests/serve.mjs',
    url:'http://127.0.0.1:4252/',
    timeout: 40000,
    reuseExistingServer: false,
  },
})
