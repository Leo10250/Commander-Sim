// Exercise the actual chart and the same live interactions a player sees.
// Everything here is a read from a public frame or a page action. No worker
// writes, forced starts, teleport or artificial clock changes.
import { resolve } from 'node:path'
export function chartPlayer(inputs, out, issued, strategy) {
  const screen = strategy === 'screen',
    opening = strategy === 'opening'
  const retry = new Map()
  const attempt = async (p, i, f, key, { at, boat, slot, share, op } = {}) => {
    const id = i + '-' + key
    if (issued.has(id) || f.tick < (retry.get(id) ?? 0)) return
    retry.set(id, f.tick + 180)
    const root = p.locator('#overview')
    const act = (action) => root.locator('[data-atlas="' + action + '"]')
    const click = async (what) => act(what).click({ timeout: 1200 })
    const started = performance.now()
    const row = { id, at: f.tick, slot, op, boat, result: 'opened' }
    inputs.push([f.tick, i, 'M', row])
    try {
      await p.keyboard.press('m')
      if (!(await root.isVisible())) {
        row.result = 'interrupted'
        return
      }
      if (slot) await p.keyboard.press(String(slot))
      if (at) {
        const map = root.locator('canvas'),
          box = await map.boundingBox()
        if (!box) return
        await map.click({
          position: { x: (at.x * box.width) / 3320, y: (at.y * box.height) / 1860 },
          timeout: 1200,
        })
      }
      if (share === 30) await p.keyboard.press('ArrowUp')
      if (boat) {
        await click('pier')
        if (!(await act('ferry').isVisible()) || (await act('ferry').isDisabled())) {
          row.result = 'no crossing'
          row.note = await root.locator('.chart-stages').textContent()
          return
        }
        await click('ferry')
      }
      if (op) await click(op)
      // Record what the player was asked to review. Never approve a
      // replacement just because the original review stopped being valid.
      row.detail = await root.evaluate((el) =>
        [
          '#destination',
          '.chart-mission',
          '.chart-manpower',
          '.chart-way',
          '.chart-control',
          '.chart-effect',
          '.chart-status',
          '.chart-recent',
          '[data-atlas=send]',
        ].map((c) => el.querySelector(c).textContent),
      )
      await p.screenshot({ path: resolve(out, 'map-' + id + '.png') })
      if (
        !(await root.isVisible()) ||
        (await act('send').isDisabled()) ||
        (await root.getAttribute('data-issue')) === 'true'
      ) {
        row.result = 'unavailable'
        return
      }
      if (i) await p.keyboard.press('Enter')
      else await click('send')
      row.result = 'submitted'
      if (
        await root.waitFor({ state: 'hidden', timeout: 1500 }).then(
          () => true,
          () => false,
        )
      ) {
        issued.add(id)
        row.result = 'closed'
      } else {
        row.result = 'needs review'
        row.note = await root.locator('.chart-status').textContent()
      }
    } catch (error) {
      if (await root.isVisible()) throw error
      row.result = 'interrupted'
    } finally {
      if (await root.isVisible()) await p.keyboard.press('Escape')
      row.ms = Math.round(performance.now() - started)
      console.log('map', JSON.stringify(row))
    }
  }

  return async (p, i, f, keys, solo) => {
    const v = f.basin,
      t = v.teams[i],
      h = f.heroes[i],
      tm = f.tick / 60,
      local = (o) => (i ? 3320 - o.x : o.x)
    const near = (o) => Math.hypot(o.x - h.x, o.y - h.y),
      mine = v.sites[i],
      pier = v.sites[3],
      rival = f.heroes[1 - i]
    const follow = (x, y, march = true, r = 26) => ({ goal: [x, y, march, r], want: 'follow' })
    const toward = (x, r = 26) => follow(local(x), x.y, true, r)
    if (!i) {
      if (tm > 2 && tm < 16 && !pier.guarded && pier.owner !== i)
        await attempt(p, i, f, 'flag', { at: pier, share: 30 })
      const canLaunch = opening ? tm > 52 && tm < 99 : tm < 74
      if (pier.owner === i && canLaunch && !t.sailing && !t.squads.some((q) => q?.mission === 'raid'))
        await attempt(p, i, f, 'sail', { boat: true })
      if (tm > 56 && tm < 110) {
        const index = t.squads.findIndex((q) => q?.site === 3)
        if (index >= 0) await attempt(p, i, f, 'redirect', { slot: index + 1, at: mine })
      }
      if (tm > 104 && tm < 131) {
        const index = t.squads.findIndex((q) => q && q.mission !== 'return')
        if (index >= 0) await attempt(p, i, f, 'recall', { slot: index + 1, op: 'recall' })
      }
    } else {
      const raid = v.teams[0].squads.find((q) => q?.mission === 'raid' && q.post >= 0)
      if (!opening && raid && tm < 90)
        await attempt(p, i, f, 'protect', { at: v.buildings[raid.post], share: 30 })
      if (tm >= 80 && tm < 110 && t.squads[0]?.mission === 'guard')
        await attempt(p, i, f, 'return', { slot: 1, op: 'recall' })
    }
    const enemyDistance = near(rival)
    if (h.hp && !h.back && rival.hp && enemyDistance < 135 && !h.bash && !keys.includes('q')) keys.push('q')
    if (f.exposed[i] && local(h) < 1500) return follow(370, 930, true, 56)
    // An alternative to meeting a raid with an immediate garrison. Take
    // the Keep while the other army waits at the pier. Return in person.
    if (opening && i && tm > 24 && tm < 87) return tm < 54 ? follow(1830, 285) : toward(v.sites[2])
    if (opening && !i && tm >= 76 && tm < 102 && t.sailing) return follow(1240, 1550, true, 40)
    if (!i && tm < 76) {
      if (tm < 13) return follow(1220, 1549)
      if (pier.owner !== i) return follow(1585, 1550, true, 35)
      // Identical practice opening, then stand between the flag and the
      // incoming counter-raid until the squad reaches the far bank.
      if (screen && (!issued.has('0-sail') || t.sailing)) return follow(1800, 1550, true, 24)
      if (!issued.has('0-sail') || t.sailing) return follow(1240, 1550, true, 40)
      return toward(mine)
    }
    if (tm < 34) return toward(mine)
    if (tm < 126) {
      if (mine.owner !== i || tm > 96) return toward(mine)
      return toward(v.sites[4 + i])
    }
    const e = v.event
    if (tm < 252 || (e && tm < 460 && !f.exposed[1 - i] && local(h) < 1570)) {
      if (solo && rival.hp && local(rival) < 1330) return toward(rival, 40)
      if (e) {
        const nearby = v.creatures.filter((c) => c.hp && c.kind !== 'guard' && local(c) < 1660)
        const mark = nearby.find((c) => c.kind === 'caller') ?? nearby.sort((a, b) => near(a) - near(b))[0]
        if (mark) return toward(mark, 32)
        if (!e.active && e.points[i] && !['storm', 'eruption'].includes(e.name))
          return toward(e.points[i], 62)
      }
      const flag = v.sites[8 + i]
      if (tm < 157 || tm > 222) return toward(mine)
      return toward(flag)
    }
    // Rally after each casualty spike. Use both current bridges, withdraw
    // with the surviving main force, then make a second push.
    const t0 = tm - 252,
      cycle = t0 % 136
    const attack = cycle < 36 || cycle >= 78 || f.exposed[1 - i]
    if (!attack && local(h) > 1760) return follow(1720, 930)
    if (!attack) return follow(1005, 785)
    // Enter the next leg *before* reaching the ±25 stopping tolerance.
    // An earlier threshold of 1430 could strand both captains at 1425.
    const entry = local(h) < 1410,
      bridge = local(h) < 1850
    const y = Math.floor(t0 / 136) % 2 ? 1550 : 930
    if (bridge) return { goal: [entry ? 1450 : 1920, y, true, 25], want: 'follow' }
    if (f.exposed[1 - i] && local(h) > 2880 && !keys.includes('j')) keys.push('j')
    return { goal: [3110, 930, true, 16], want: 'charge' }
  }
}
