import { defineConfig } from '@playwright/test'

const url = process.env.PLAY_URL
const renderer = process.env.PLAY_RENDERER
if (renderer && renderer !== 'canvas' && renderer !== 'webgl') throw Error('Expected PLAY_RENDERER=canvas or webgl')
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
    // CI's virtual GPU can starve two real-time clients on the same runner.
    // Exercise the shipped Canvas fallback and check WebGL separately.
    launchOptions: { args: renderer === 'canvas' ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader'] },
    screenshot: 'only-on-failure',
  },
  webServer: url ? undefined : {
    command:'node tests/serve.mjs',
    url:'http://127.0.0.1:4252/',
    timeout: 40000,
    reuseExistingServer: false,
  },
})
