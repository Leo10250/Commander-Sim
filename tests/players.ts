import { expect, type Page, type Browser, type Worker } from '@playwright/test'

export const act = (p: Page, name: string) => p.locator('[data-act="' + name + '"]').first()
export const setSize = (p: Page, n: number) => p.locator('[data-n="' + n + '"]').click()
export const stage = (p: Page, phase: string) => expect(p.locator('#app')).toHaveAttribute('data-stage', phase)
export const shot = async (p: Page, id: string) => {
  if (process.env.PLAY_SHOTS) await p.screenshot({ path: (process.env.PLAY_SHOT_DIR ?? '.local') + '/' + id + '.png' })
}

// A lobby click can leave the pointer over a skill when the HUD replaces it.
// Its tooltip takes Escape first and can defer a civilization choice.
export async function clearSkillHover(p: Page) {
  await p.mouse.move(0, 0)
  await expect(p.locator('#skill-info')).toBeHidden()
}

// A restored save or a new level can offer a banked talent. Scenarios about
// other desks choose Later so they exercise the same exit players use.
export async function bankTalents(p: Page) {
  await p.addLocatorHandler(p.locator('#armory.quick-skills'), async prompt => {
    await prompt.locator('[data-kit=close]').click()
  })
}

export async function newPlayer(browser: Browser, cn = false) {
  const p = await browser.newPage({
    locale: cn ? 'zh-CN' : 'en-US',
    viewport: { width: cn ? 1280 : 1152, height: cn ? 800 : 720 },
  })
  p.on('pageerror', (e) => {
    throw e
  })
  await p.goto('./')
  await stage(p, 'home')
  return p
}

export async function pair(browser: Browser, size: number, byLink = false) {
  const h = await newPlayer(browser)
  await act(h, 'create').click()
  const code = await h.locator('#room-code').innerText()
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
  await setSize(h, size)
  await shot(h, 'hosting')
  const g = await newPlayer(browser, true)
  if (byLink) {
    await g.goto('./#join=' + code)
    await expect(g.locator('#code')).toHaveValue(code)
  } else {
    await act(g, 'join').click()
    await g.locator('#code').fill(code.toLowerCase())
  }
  await g.locator('#codeform button').click()
  await expect(g.locator('#room-code')).toHaveText(code)
  await expect(g.locator('.fixed-size strong')).toHaveText(size ? String(size) : '单挑')
  await expect(act(h, 'start')).toBeDisabled()
  await act(g, 'auto').click()
  await act(g, 'ready').click()
  await expect(act(h, 'start')).toBeEnabled()
  await shot(g, 'guest')
  return { h, g, code }
}

export async function fight(h: Page, g: Page, timer: RegExp = /^(9|19):/) {
  await act(h, 'start').click()
  for (const p of [h, g]) {
    await stage(p, 'game')
    await expect(p.locator('#field canvas')).toHaveCount(2)
    await expect(p.locator('.timer')).toHaveText(timer)
  }
  await expect(act(g, 'auto')).toHaveAttribute('aria-pressed', 'true')
  await expect(act(h, 'auto')).toHaveAttribute('aria-pressed', 'false')
}

// Controlled starting conditions only for Vite development tests. No hooks,
// debug commands or forced states are included in the shipped game.
export async function fixture(p: Page, setup: string, seed?: number) {
  await p.route('**/src/game/runner.ts*', async (route) => {
    const response = await route.fetch()
    const raw = await response.text()
    const source = seed === undefined ? raw : raw.replace('msg.scenario', `{...msg.scenario, seed:${seed}}`)
    const start = /solo\s*=\s*msg\.solo;?/
    expect(source).toMatch(start)
    await route.fulfill({
      response,
      body: source.replace(
        start,
        `$&;
      if (battle.basin && battle.round===1) {
        const b=battle.basin, [blue,red]=b?.teams ?? [], [h,g]=battle.heroes;
        ${setup}
      }
    `,
      ),
    })
  })
}

// Synchronize a staged event with the host's real Vite worker. Rendering a
// second client can take longer than the event itself on a software renderer.
export async function hostRunner(host: Page) {
  const matches = (worker: Worker) => new URL(worker.url()).pathname === '/src/game/runner.ts'
  return host.workers().find(matches) ?? host.waitForEvent('worker', { predicate: matches, timeout: 20_000 })
}

export async function signalFixture(host: Page, event: string, detail?: number) {
  const worker = await hostRunner(host)
  await worker.evaluate(({ name, detail }) => self.dispatchEvent(new CustomEvent(name, { detail })), { name: event, detail })
}

// Read real outgoing snapshots without a runtime debug interface. Do not
// change inputs, transport, timing or randomness.
type Observation = import('../src/game/model').Summary & { bytes: number }
declare global {
  interface Window {
    observedBattle: Observation
  }
}
export async function observe(host: Page) {
  await host.evaluate(async () => {
    const moduleURL='/src/game/dense.ts'
    const {expand}=await import(/* @vite-ignore */ moduleURL)
    const original = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (
      message: unknown,
      options?: StructuredSerializeOptions | Transferable[],
    ) {
      if ((message as { type?: string })?.type === 'start') {
        this.addEventListener('message', ({ data }) => {
          if (Array.isArray(data)) data=data[0]
          if (!(data instanceof ArrayBuffer)) return
          // A late single-player campaign can use the extended frame header.
          const view = new DataView(data), short = view.getUint16(0)
          const summary = JSON.parse(new TextDecoder().decode(new Uint8Array(data, short ? 2 : 6, short || view.getUint32(2))))
          window.observedBattle = { ...expand(summary), bytes: data.byteLength }
        })
      }
      return original.call(this, message, options as StructuredSerializeOptions)
    }
  })
}
export async function state(host: Page) {
  return host.evaluate(() => window.observedBattle)
}
