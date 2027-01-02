import { test, expect } from '@playwright/test'
import { act, fight, observe, pair, shot, state, stage, setSize } from './players'

test('a dropped order resumes exactly once without taking over movement or the other seat', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100, true)
  await observe(h)
  await fight(h, g)
  const start = (await state(h)).heroes[1].y
  await g.evaluate(() => {
    const send = RTCDataChannel.prototype.send as (this: RTCDataChannel, data: string | ArrayBuffer) => void
    let skipped = false
    RTCDataChannel.prototype.send = function (this: RTCDataChannel, data: string | ArrayBuffer) {
      if (typeof data === 'string') {
        const m = JSON.parse(data)
        if (m.type === 'input' && m.cmd?.pin && !skipped) {
          skipped = true
          return
        }
        if (m.type === 'input' && m.retry) {
          send.call(this, data)
          send.call(this, data)
          return
        }
      }
      send.call(this, data)
    } as typeof RTCDataChannel.prototype.send
  })
  await g.keyboard.down('s')
  await g.keyboard.press('4')
  await g.keyboard.press('2')
  await expect(act(g, 'pin')).toHaveAttribute('aria-pressed', 'true')
  await expect(g.locator('[data-order=hold]')).toHaveAttribute('aria-pressed', 'true')
  await g.keyboard.up('s')
  await g.waitForTimeout(600)
  const f = await state(h)
  expect(f.heroes[1].y).toBeGreaterThan(start + 3)
  expect(f.heroes[1].order).toBe('hold')
  expect(f.basin!.teams[1].pin).toBeTruthy()
  expect(f.basin!.teams[0].pin).toBeNull()
  expect(f.ack.last).toBe(0)
  await shot(g, 'ordered-guest')
  const url = g.url()
  await g.goto('about:blank')
  await expect(h.locator('#panel-heading')).toHaveText('Reconnecting…')
  await g.goto(url)
  await stage(g, 'game')
  await expect(act(g, 'pin')).toHaveAttribute('aria-pressed', 'true')
  await g.keyboard.press('4')
  await expect(act(g, 'pin')).toHaveAttribute('aria-pressed', 'false')
  await expect(g.locator('[data-order=hold]')).toHaveAttribute('aria-pressed', 'true')
  await h.close()
  await g.close()
})

test('an omitted terminal frame is retried, a prior rematch vote is never reused', async ({ browser }) => {
  test.setTimeout(70000)
  const { h, g } = await pair(browser, 0)
  await fight(h, g)
  await h.evaluate(() => {
    const send = RTCDataChannel.prototype.send as (this: RTCDataChannel, d: ArrayBuffer | string) => void
    let skip = true
    RTCDataChannel.prototype.send = function (this: RTCDataChannel, d: ArrayBuffer | string) {
      if (d instanceof ArrayBuffer) {
        const n = new DataView(d).getUint16(0)
        const { outcome, round, tick } = JSON.parse(new TextDecoder().decode(new Uint8Array(d, 2, n)))
        if (outcome !== null) {
          document.body.dataset.finals = String(Number(document.body.dataset.finals || 0) + 1)
        }
        if (outcome !== null && document.body.dataset.holdResult === 'yes') return
        if (outcome !== null && skip) {
          // Arm the guest's loss simulation before the first retry can arrive.
          document.body.dataset.holdResult = 'yes'
          document.body.dataset.omitted = 'yes'
          const received = (event: MessageEvent) => {
            if (typeof event.data !== 'string') return
            const receipt = JSON.parse(event.data)
            if (receipt.type !== 'seen' || receipt.round !== round || receipt.tick !== tick) return
            document.body.dataset.ackedAt = document.body.dataset.finals
            this.removeEventListener('message', received)
          }
          this.addEventListener('message', received)
          skip = false
          return
        }
      }
      send.call(this, d)
    } as typeof RTCDataChannel.prototype.send
  })
  await g.evaluate(() => {
    const send = RTCDataChannel.prototype.send as (this: RTCDataChannel, d: ArrayBuffer | string) => void
    RTCDataChannel.prototype.send = function (this: RTCDataChannel, d: ArrayBuffer | string) {
      if (typeof d === 'string' && JSON.parse(d).type === 'seen' && document.body.dataset.noAck === 'yes')
        return
      if (typeof d === 'string' && JSON.parse(d).type === 'again') {
        send.call(this, d)
        setTimeout(() => send.call(this, d), 4200)
        return
      }
      send.call(this, d)
    } as typeof RTCDataChannel.prototype.send
  })
  for (let i = 0; i < 2; i++) {
    await expect(g.locator('.timer')).toHaveText(/^9:/)
    if (i === 1)
      await h.evaluate(() => {
        document.body.dataset.holdResult = 'yes'
      })
    await g.keyboard.down('a')
    if (i === 0) {
      await h.waitForFunction(() => document.body.dataset.omitted === 'yes')
      await g.evaluate(() => {
        document.body.dataset.noAck = 'yes'
      })
      await h.evaluate(() => {
        delete document.body.dataset.holdResult
      })
    } else {
      await stage(h, 'end')
      await stage(g, 'game')
      await expect(act(h, 'again')).not.toHaveText('Accept rematch')
      await act(h, 'again').click()
      await h.evaluate(() => {
        delete document.body.dataset.holdResult
      })
    }
    await stage(g, 'end')
    await stage(h, 'end')
    await g.keyboard.up('a')
    await expect(g.locator('#panel-heading')).toHaveText('胜利')
    await expect(h.locator('body')).toHaveAttribute('data-omitted', 'yes')
    if (i === 0) {
      // Missed acks extend beyond the 650 ms before results. A duplicate
      // must still trigger the receipt and then stop the host retry loop.
      const publications = async () => Number(await h.locator('body').getAttribute('data-finals'))
      const previous = await publications()
      await expect.poll(publications, { timeout: 3000 }).toBeGreaterThan(previous + 1)
      await expect(h.locator('body')).not.toHaveAttribute('data-acked-at')
      await g.evaluate(() => {
        delete document.body.dataset.noAck
      })
      // A retry is legal until the matching receipt reaches the host.
      const host = h.locator('body')
      await expect(host).toHaveAttribute('data-acked-at', /^\d+$/, { timeout: 3000 })
      const after = Number(await host.getAttribute('data-acked-at'))
      await g.waitForTimeout(1300)
      expect(await publications()).toBe(after)
      await act(g, 'again').click()
      await expect(act(h, 'again')).toHaveText('Accept rematch')
      await act(h, 'again').click()
      await stage(g, 'game')
    }
  }
  await expect(act(g, 'again')).toHaveText('接受再战')
  await g.waitForTimeout(650)
  await stage(h, 'end')
  await act(g, 'again').click()
  await stage(h, 'game')
  await h.close()
  await g.close()
})

test('a blur while charging clears held buttons, T and F without releasing an attack', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 40)
  await observe(h)
  await fight(h, g)
  const before = await state(h)
  // Blur on the first observed windup frame. A round trip through Playwright
  // can outlast the entire charge. Record the first transition so a completed
  // light or heavy attack cannot pass just by returning to idle later.
  await h.evaluate(() => {
    let frame = window.observedBattle
    let blurred = false
    Object.defineProperty(window, 'observedBattle', {
      get: () => frame,
      set(next: typeof frame) {
        frame = next
        const act = frame.heroes[0].act
        if (!blurred && act === 'windup') {
          blurred = true
          window.dispatchEvent(new Event('blur'))
        } else if (blurred && act !== 'windup') {
          document.body.dataset.afterBlur ??= act
        }
      },
    })
  })
  await h.keyboard.down('j')
  await expect(h.locator('body')).toHaveAttribute('data-after-blur', 'idle')
  expect((await state(h)).heroes[0].act).toBe('idle')
  await h.keyboard.up('j')
  await h.keyboard.down('t')
  await h.waitForTimeout(320)
  await h.evaluate(() => window.dispatchEvent(new Event('blur')))
  await h.keyboard.up('t')
  await h.keyboard.down('f')
  await h.evaluate(() => window.dispatchEvent(new Event('blur')))
  await h.keyboard.up('f')
  await h.waitForTimeout(360)
  const f = await state(h)
  expect(f.heroes[0].order).toBe(before.heroes[0].order)
  expect(f.ack.last).toBe(before.ack.last)
  expect(f.basin!.teams[0].squads.every((q) => !q)).toBeTruthy()
  await expect(h.locator('#choices')).toBeHidden()
  await h.close()
  await g.close()
})

test('ready at a prior size cannot authorize a changed lobby or return a running guest to it', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  await g.evaluate(() => {
    const send = RTCDataChannel.prototype.send as (this: RTCDataChannel, d: ArrayBuffer | string) => void
    RTCDataChannel.prototype.send = function (this: RTCDataChannel, d: ArrayBuffer | string) {
      if (typeof d === 'string' && JSON.parse(d).type === 'ready') {
        window.addEventListener('replay-vote', () => send.call(this, d), { once: true })
      }
      send.call(this, d)
    } as typeof RTCDataChannel.prototype.send
  })
  await h.evaluate(() => {
    const send = RTCDataChannel.prototype.send as (this: RTCDataChannel, d: ArrayBuffer | string) => void
    RTCDataChannel.prototype.send = function (this: RTCDataChannel, d: ArrayBuffer | string) {
      if (typeof d === 'string' && JSON.parse(d).type === 'lobby') {
        window.addEventListener('replay-page', () => send.call(this, d), { once: true })
      }
      send.call(this, d)
    } as typeof RTCDataChannel.prototype.send
  })
  await setSize(h, 40)
  await expect(g.locator('.fixed-size strong')).toHaveText('40')
  await act(g, 'ready').click()
  await expect(act(h, 'start')).toBeEnabled()
  await setSize(h, 100)
  await expect(g.locator('.fixed-size strong')).toHaveText('100')
  await setSize(h, 40)
  await expect(g.locator('.fixed-size strong')).toHaveText('40')
  await g.evaluate(() => window.dispatchEvent(new Event('replay-vote')))
  await h.waitForTimeout(400)
  await expect(act(h, 'start')).toBeDisabled()
  await act(g, 'ready').click()
  await fight(h, g)
  await h.evaluate(() => window.dispatchEvent(new Event('replay-page')))
  await g.keyboard.press('2')
  await expect(g.locator('[data-order=hold]')).toHaveAttribute('aria-pressed', 'true')
  await stage(g, 'game')
  await h.close()
  await g.close()
})
