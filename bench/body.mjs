// P1 two-process visual probe. Run with node bench/body.mjs LABEL [SCENE ...].
// Vite serves only loopback. No shipped test hooks. All actions after setup
// come from Chrome's keyboard and mouse. See the JSON for inputs and ticks.
import assert from 'node:assert/strict'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from '@playwright/test'
import { PeerServer } from 'peer'
import { rankExchange } from './body-ranks.mjs'
import { createServer } from 'vite'
import { KINDS, TYPES } from '../src/game/content.ts'

const [label, ...which] = process.argv.slice(2)
assert(label && /^[a-z0-9-]+$/.test(label), 'Supply a new lowercase run label')
const dir = resolve('.local/ce/body-' + label)
const host = '127.0.0.1'
const port = Number(process.env.BODY_PORT || 4392)
const origin = 'http://' + host + ':' + port + '/'
process.env.VITE_SIGNAL_URL = 'http://' + host + ':' + (port + 1) + '/'

// Pair the same kind of attacks. Exercise a short-range projectile body,
// health rather than damage, and ground majors with different warnings.
const cases = {
  natural: { size: 100 },
  bow: { size: 40, bow: true },
  archer: { roles: ['archer', 'horseBow'], homecoming: true },
  catapult: { roles: ['catapult', 'artillery'], swap: true, homecoming: true },
  medic: { roles: ['medic', 'healer'], auto: true },
  rifle: { roles: ['outrider', 'rifle'], swap: true },
  volley: { roles: ['orcHunter', 'thrower'], auto: true, swap: true },
  melee: { roles: ['hunter', 'pike'] },
  small: { size:40, roles:['warrior','pike'] },
  large: { size:250, roles:['hunter','pike'], swap:true },
  rider: { roles: ['cavalry', 'warrior'], swap: true },
  ram: { roles: ['ram', 'demolisher'], gate: true },
  tank: { roles: ['tank', 'wizard'], swap: true },
  slam: { roles: ['troll', 'titan'] },
  crowd: { size: 250, bow: true, crowd: true, swap: true },
}
const main = Object.keys(cases)
// The exhaustive run includes every legal class without exposing a picker.
{
  for (const family of new Set(KINDS.map(k => TYPES[k].attack))) {
    const rest = KINDS.filter(k => !TYPES[k].air && TYPES[k].attack === family &&
      !Object.values(cases).some(c => c.roles?.includes(k)))
    for (let i = 0; i < rest.length; i += 2) {
      const roles = [rest[i], rest[i+1] ?? rest[i]]
      cases[roles[0]] = { roles, swap: !!(i % 4), gate: family === 'ram' }
    }
  }
}
const remaining = Object.keys(cases).slice(main.length)
Object.assign(cases, {
  wall: { roles: ['catapult','archer'], wall: true },
  moon: { roles: ['laser','archer'], moon: true, swap: true },
  skipped: { roles: ['archer','horseBow'], skip: 'short' },
  gap: { roles: ['archer','horseBow'], skip: 'long' },
  disarm: { roles: ['artillery','catapult'], rejoin: true, disarm:true },
  rejoin: { roles: ['artillery','catapult'], rejoin: true, swap: true },
})
const grown = {
  'grown-bow': { bow:true, crowd:true },
  'grown-archer': { roles:['archer','rifle'], homecoming:true, swap:true },
  'grown-shell': { roles:['catapult','artillery'], homecoming:true },
  'grown-heal': { roles:['medic','healer'], auto:true, swap:true },
  'grown-front': { roles:['hunter','pike'] },
  'grown-parry': { exchange:true, swap:true },
  'grown-combo': { exchange:true, combo:true },
}
for(const [name,cfg] of Object.entries(grown)) cases[name]={size:'growth',late:36780,...cfg}
// For a first-look reader, lettered scenes take one browser action chosen
// by the reviewer. Only the playfield is supplied for the first prediction.
// Full HUD screenshots and the authoritative trace remain beside it for audit.
const first = {
  'trial-a': {roles:['medic','healer'], swap:true},
  'trial-b': {roles:['artillery','catapult']},
  'trial-c': {roles:['archer','horseBow'],swap:true},
}
const requested = process.env.P1_ACTION ?? 'none'
assert(['none','click','j','k','q','e','r','o','Space'].includes(requested))
for(const name of which) if(Object.hasOwn(first,name))cases[name]={...first[name],first:true}
const selection = which.length
  ? which.flatMap(name => name==='all' ? Object.keys(cases) :
    name==='remaining' ? remaining : name==='grown' ? Object.keys(grown) : [name])
  : main
for (const name of selection) assert(Object.hasOwn(cases, name), 'Unknown scene ' + name)

// Placement before live play. Two pre-wounded commanders start inside a real
// neutral warning. The simulation, not the probe, kills them and selects
// nearby soldiers. Air scouts are closer than either ground candidate.
function start(battle, cfg) {
  const b = battle.basin
  b.creatures = []
  if (cfg.late) p1Late(battle, cfg.late, cfg.exchange && !cfg.combo)
  if (cfg.moon) b.wild.schedule('blood', .6, 1)
  let cx = 1340, cy = 930
  if (cfg.wall) {
    const edge = p1Layout(0,0).edges[0]
    cx=edge.x
    cy=edge.y
    b.sites[0].owner=0
    b.land.add(0,0,'gate',edge,true)
    b.navigation.refresh()
  }
  for (const player of battle.heroes) battle.army.command(player, 'hold', battle.tick)
  for (const s of [0, 1]) {
    const hero = battle.heroes[s], sign = s ? -1 : 1
    const x = cx - sign * cfg.gap / 2
    Object.assign(hero, { x, y: cfg.roles ? cy+150 : cy })
    const troops = b.units(s)
    if (cfg.exchange) {
      Object.assign(hero, {x:s ? 1355 : 1100, y:800, dir:s ? Math.PI : 0})
      battle.army.command(hero, 'hold', battle.tick)
      for (const u of troops) {
        const i = u.slot
        if (!s && i < 3) {
          b.train(u, 'cavalry')
          const offset = (i - 1) * 24
          // Stop the rear pair galloping back to different positions in
          // the larger formation before the parry can be converted.
          Object.assign(u, {x:1210,y:800+offset,stun:4,formation:{x:110,y:offset}})
        } else {
          u.x = 1228 - sign*(26 + (i%16)*16)
          u.y = 1020 + Math.floor(i/16)*16
          u.stun = 4
        }
      }
    }
    if (cfg.roles) {
      // Keep the sight line clear until the first exchange. Both armies
      // can then engage below the firing lane during the handback test.
      if (cfg.late) for (const u of troops) if(u.slot>2) {
        u.x = 1340 - sign*(26 + (u.slot%16)*16)
        u.y = 1300 + Math.floor(u.slot/16)*16
        u.stun = 3.2
      }
      hero.hp = 1
      const [body, patient, closer] = troops
      b.train(body, cfg.roles[s])
      Object.assign(body, { x, y: cy, merit: 5, wait: 1.78, stun: 1.27 })
      b.train(closer, 'scout')
      Object.assign(closer, { x, y: cy+240, stun: 4 })
      if (cfg.care) Object.assign(patient, { x: x + sign*54, y: cy, hp: 21, struckAt: battle.tick, stun: 5 })
      if (cfg.gate) b.land.add(1-s, -1, 'gate', {x: x + sign*57, y: cy}, true)
    }
    if (cfg.crowd) {
      // Real mass melee just south of the firing lane. Long-lived
      // zero-power tracers below isolate both cosmetic saturation limits.
      for (const u of troops) if (u.hp) {
        u.x = 1340 - sign*(23 + (u.slot % 14)*19)
        u.y = 1030 + Math.floor(u.slot / 14)*16
      }
      battle.army.command(hero, 'charge', battle.tick)
    }
  }
  if (cfg.late) {
    battle.army.refreshRoster(b)
    b.navigation.refresh()
    for (const side of [0,1]) {
      b.teams[side].ground = b.onGround(side)
      b.expeditions.preview(side)
      b.disruption.settle(side)
    }
  }
  if (cfg.roles) {
    const at = { x: cx, y: cy+150 }
    if (!b.fight.warn('spell', -1, at, at, 114, 1.2, 22)) throw Error('missing neutral warning')
  }
  if (cfg.crowd) for (let j=0; j<24; j++) {
    const from = {x: j%2 ? 1530 : 1140, y: 995+j*9}
    const to = {x: 2680-from.x, y: from.y-18}
    if (!b.fight.warn('arrow', j%2, from, to, 0, 50, 0)) throw Error('ambient pressure')
  }
}

// Read after each simulation step, before the paired snapshots are packed.
// Avoid calling summary(), which drains the one-shot effect list. This
// trace gives exact hit, recovery, succession and AI handoff timing even
// when a browser skips a paint or a frame omits the relevant simulation tick.
function observe(battle) {
  const samples = self.p1Trace ??= []
  const seen = self.p1Fx ??= new WeakSet()
  const effects = battle.fx.filter(e => {
    if (seen.has(e) || e.kind==='fall') return false
    seen.add(e)
    return true
  })
  const seats = battle.heroes.map(h => {
    const slot = battle.army.troops[h.side][0]
    const {x,y,hp,act,dir,back,kind,reload,wind,guide,failure} = h
    return {x,y,hp,act,dir,back,kind,reload,wind,guide,failure,slot:h.slot,
      first: {x:slot.x, y:slot.y, hp:slot.hp, wait:slot.wait, stun:slot.stun,
        merit:slot.merit, group:slot.group, kind:slot.kind}}
  })
  const releases = battle.releases?.filter(r=>r.tick===battle.tick)
  samples.push({tick:battle.tick, seats, effects, releases})
}

// Observe both renderers after validation. Capture the game+overlay canvas
// in the *same* paint that drew a release, before WebGL clears its buffer.
// These are uncropped-in-time field stills (HUD excluded), not FPS samples.
function instrument({ seat, seed, muted, capture, skip }) {
  const log = window.p1 = { seat, states: [], sounds: [], input: [], shown: [], snaps: [], dropped: [], channels: 0 }
  // PeerJS also constructs a short-lived capability probe with its own
  // defaults. Keep every connection, including this probe, offline.
  window.RTCPeerConnection = new Proxy(RTCPeerConnection, {
    construct(target, args) {
      if (args[0]?.iceServers?.length) args[0] = { ...args[0], iceServers: [] }
      return new target(...args)
    },
  })
  // Application-level skipped snapshots, independent of transport loss.
  const send = RTCDataChannel.prototype.send
  RTCDataChannel.prototype.send = function(data) {
    if (this.label==='alder') {
      if (window.p1Channel!==this) { log.channels++; window.p1Channel=this }
      if (skip && !seat && data instanceof ArrayBuffer) {
        const n = new DataView(data).getUint16(0)
        const {tick} = JSON.parse(new TextDecoder().decode(new Uint8Array(data,2,n)))
        if (tick>=(skip==='long'?122:128) && tick<=132) { log.dropped.push(tick); return }
      }
    }
    return send.call(this,data)
  }
  const seen = new Set()
  const pending = []
  const painted = new Set()
  log.draws=[]
  window.p1paint = e => {
    const key=[e.round,e.side,e.seq].join('/')
    if(painted.has(key))return
    painted.add(key)
    log.draws.push({key,tick:window.p1f.tick,event:e})
    pending.push({key,event:e,at:window.p1f.tick})
  }
  for (const type of ['keydown','keyup','pointerdown','pointerup']) {
    addEventListener(type, e => {
      if (window.p1f) log.input.push([window.p1f.tick, type, e.code ?? e.button, e.clientX, e.clientY])
    }, true)
  }
  if (muted) localStorage.setItem('commander-audio', '0')
  const post = Worker.prototype.postMessage
  Worker.prototype.postMessage = function (m, ...args) {
    if (m.type === 'start') {
      if (seed) m = { ...m, scenario: { ...m.scenario, seed } }
      log.seed = m.scenario.seed
    }
    return post.call(this, m, ...args)
  }
  window.p1sound = Sound => {
    const sweep = Sound.prototype.sweep
    Sound.prototype.sweep = function (...args) {
      if (window.p1f && this.enabled) log.sounds.push([window.p1f.tick, ...args])
      return sweep.apply(this, args)
    }
  }
  window.p1world = World => {
    const accept = World.prototype.accept, paint = World.prototype.paint
    World.prototype.accept = function (f) {
      accept.call(this, f)
      window.p1f = f
      log.releaseFeed = Array.isArray(f.releases)
      const releases = []
      for (const item of f.releases ?? []) {
        const key = [f.round, item.side, item.seq].join('/')
        if (!seen.has(key)) {
          seen.add(key)
          releases.push(item)
        }
      }
      if (!f.releases) for (const fx of f.fx) {
        if (fx.kind === 'light' || fx.kind === 'heavy') {
          pending.push({ key: [f.round,fx.side,f.tick].join('/'), event: fx, at: f.tick })
        }
      }
      const { zones } = f.basin
      log.states.push({
        tick: f.tick,
        event: f.basin.event?.active ? f.basin.event.name : null,
        heroes: f.heroes,
        count: f.count,
        reserves: f.reserves,
        slots: f.armies.map(units => units.slice(0,2)),
        ambient: zones.filter(z => z.kind === 'arrow' || z.kind === 'shot').length,
        zones: zones.filter(z => z.total < 45),
        posts: f.basin.buildings.slice(4).map(p => [p.kind,p.owner,p.hp]),
        releases,
        fx: f.fx,
      })
    }
    World.prototype.paint = function (...args) {
      const result = paint.apply(this,args)
      window.p1camera = { ...this.cam, scale: this.scale }
      if (window.p1capture && window.p1capturedTick!==window.p1f.tick) {
        window.p1capturedTick=window.p1f.tick
        const field=this.app.canvas
        const c=window.p1scratch??=document.createElement('canvas')
        c.width=field.width
        c.height=field.height
        const ctx=c.getContext('2d')
        ctx.drawImage(field,0,0)
        ctx.drawImage(this.overlay.canvas,0,0,c.width,c.height)
        window.p1last=c
      }
      if (pending.length) {
        const tick = window.p1f.tick
        const events = pending.splice(0)
        log.shown.push({ tick, events, camera: window.p1camera })
        if (capture && log.snaps.length < 48) {
          const field = this.app.canvas
          const canvas = document.createElement('canvas')
          canvas.width = field.width
          canvas.height = field.height
          const c = canvas.getContext('2d')
          c.drawImage(field, 0, 0)
          c.drawImage(this.overlay.canvas, 0, 0, field.width, field.height)
          log.snaps.push([tick, canvas.toDataURL('image/png')])
        }
      }
      return result
    }
  }
}

function setup(c) {
  const size = c.size ?? 100
  const spec = c.roles?.map(k => TYPES[k])
  const gap = c.gate ? 190 : spec ? Math.min(196, ...spec.map(t=>Math.floor(t.reach*.85))) : 150
  return { ...c, size, gap: Math.max(26,gap), care: spec?.[0].attack === 'heal' }
}
const act = (p, name) => p.locator('[data-act="' + name + '"]').first()
const time = (p,tick) => p.waitForFunction(t => window.p1f?.tick >= t, tick, { timeout: 36000 })
const now = p => p.evaluate(() => window.p1f.tick)
const heroes = p => p.evaluate(() => window.p1f.heroes)
// Shuffle HUD-free field captures from both perspectives. The yellow marker
// always identifies the shooter's seat. Keep the key outside the review set.
async function blindSet(folder,cards) {
  await mkdir(resolve(folder,'blind'))
  for (let i=cards.length-1; i>0; i--) {
    const j=Math.floor(Math.random()*(i+1))
    const first=cards[i]
    cards[i]=cards[j]
    cards[j]=first
  }
  for (const [i,row] of cards.entries()) {
    row.card='card-'+String(i+1).padStart(2,'0')+'.png'
    await copyFile(resolve(folder,row.file), resolve(folder,'blind',row.card))
  }
  await writeFile(resolve(folder,'key.json'),JSON.stringify(cards,null,2))
}
const trigger = async (p, seat, theta=0, directionOnly=false) => {
  const [x,y] = await p.evaluate(({ seat, theta, directionOnly }) => {
    const cam = window.p1camera, me = window.p1f.heroes[seat], other = window.p1f.heroes[1-seat]
    // At full zoom knockback can put an extended bow bearing over the
    // scoreboard or a button. Use the same ray at a clear distance, without
    // changing a ground mark for artillery, or firing through the UI.
    const distance = Math.hypot(me.x-other.x,me.y-other.y)
    const d = directionOnly ? Math.min(distance,105) : distance
    const ang = Math.atan2(other.y-me.y,other.x-me.x) + theta
    const x=innerWidth/2+(me.x-cam.x+Math.cos(ang)*d)*cam.scale
    const y=innerHeight/2+(me.y-cam.y+Math.sin(ang)*d)*cam.scale*.81
    const target=document.elementFromPoint(x,y)
    if(!target?.closest('#field'))throw Error('Pointer over '+target?.outerHTML.slice(0,118)+' at '+[x,y])
    return [x,y]
  }, { seat, theta, directionOnly })
  await p.mouse.click(x,y)
}

async function run(name, browsers) {
  const cfg = setup(cases[name])
  const at = (p,tick) => time(p,(cfg.late ?? 0) + tick)
  const folder = resolve(dir, name)
  await mkdir(folder)
  const locales = cfg.swap ? ['zh-CN', 'en-US'] : ['en-US', 'zh-CN']
  const errors = []
  const pages = await Promise.all(browsers.map(async (browser,seat) => {
    const p = await browser.newPage({
      locale: locales[seat],
      reducedMotion: seat ? 'reduce' : 'no-preference',
      viewport: seat ? { width: 1280,height: 800 } : { width: 1152,height: 720 },
    })
    p.on('pageerror', e => errors.push([seat,e.message]))
    await p.addInitScript(instrument, { seat, seed: name === 'natural' ? 0 : 377, muted: seat===1, capture: name !== 'natural', skip: cfg.skip })
    if (!seat) await p.route('**/src/game/runner.ts*', async route => {
      const response = await route.fetch()
      let body = await response.text()
      const step = /battle\.advance\(solo\);?/
      assert.match(body, step)
      body = body.replace(step,'$&;p1Observe(battle);')+'\nconst p1Observe='+observe.toString()
      if (name !== 'natural') {
        if (cfg.late) body = "import {prepareLate as p1Late} from '/bench/late-field.ts';\n"+body
        if (cfg.wall) body = "import {layout as p1Layout} from '/src/game/rampart.ts';\n"+body
        const match = /solo\s*=\s*msg\.solo;?/
        assert.match(body, match)
        body = body.replace(match, '$&;(' + start.toString() + ')(battle,' + JSON.stringify(cfg) + ');')
      }
      await route.fulfill({response, body})
    })
    await p.goto(origin)
    await p.locator('#app[data-stage=home]').waitFor()
    return p
  }))
  const both = cb => Promise.all(pages.map(cb))
  const [h,g] = pages
  const shot = key => both((p,i) => p.screenshot({ path: resolve(folder, key+'-'+locales[i]+'.png') }))
  try {
    console.log('Starting',name,cfg.first ? requested : cfg.roles ?? '',locales)
    await act(h,'create').click()
    const code = await h.locator('#room-code').innerText()
    await h.locator('[data-n="' + cfg.size + '"]').click()
    await act(g,'join').click()
    await g.locator('#code').fill(code)
    await g.locator('#codeform button').click()
    await g.locator('#room-code').waitFor()
    if (cfg.bow) await both(p=>p.selectOption('[data-pick=weapon]', 'bow'))
    if (cfg.exchange) {
      await h.selectOption('[data-pick=weapon]', 'bow')
      await g.selectOption('[data-pick=weapon]', 'spear')
      await act(g, 'auto').click()
    }
    if (name === 'natural') await g.selectOption('[data-pick=weapon]', 'greatsword')
    await act(g,'ready').click()
    await act(h,'start').click()
    await both(p => at(p,5))
    if (cfg.late) await both(async p=>{
      const roster = await p.evaluate(()=>{
        const f = window.p1f
        return [f.growth,window.p1.states[0].count,...f.basin.teams.map(t=>[t.mastery,t.muster.entered,t.muster.paid])]
      })
      assert.deepEqual(roster,[true,[300,300],[3,250,50],[cfg.exchange && !cfg.combo ? 0 : 3,250,50]])
    })
    assert.deepEqual(errors,[])
    if (name === 'natural') {
      await h.keyboard.press('3')
      await h.keyboard.down('d')
      await g.keyboard.press('2')
      await g.keyboard.press('o')
      await shot('march')
      await h.waitForFunction(()=>window.p1f.heroes[0].x > 2460 || window.p1f.heroes[0].hp<460)
      await shot('contact')
      // Stick to the defender under knockback. An unattended hero can
      // otherwise be pushed clear of the fight and heal back to full.
      const down = new Set(['d'])
      const end = (await now(h)) + 2700
      while ((await now(h)) < end) {
        const [blue,red] = await heroes(h)
        if (blue.back) break
        const dx = red.x-blue.x, dy = red.y-blue.y
        for (const [key,held] of [['d',dx>16],['a',dx< -16],['s',dy>16],['w',dy< -16]]) {
          if (held && !down.has(key)) { await h.keyboard.down(key); down.add(key) }
          if (!held && down.has(key)) { await h.keyboard.up(key); down.delete(key) }
        }
        await wait(90)
      }
      for (const key of down) await h.keyboard.up(key)
      assert((await heroes(h))[0].back>0, 'No takeover from natural fight')
      await shot('transfer')
      await h.keyboard.press('j')
      await h.keyboard.press('o')
      await h.keyboard.press('1')
      await h.keyboard.down('w')
      await wait(430)
      await h.keyboard.up('w')
      await h.keyboard.press('k')
      await time(h,(await now(h))+14)
      await h.keyboard.press('q')
      await time(h,(await now(h))+100)
      await shot('resist')
      await h.waitForFunction(()=>window.p1f.heroes[0].back===0,null,{ timeout: 34000 })
      await shot('return')
    } else {
      await both(async (p,i) => {
        for (let n=0;n<7;n++) await p.keyboard.press(i || cfg.first ? '=' : '-')
      })
      if (cfg.roles) {
        await shot('incoming')
        await both(p=>at(p,84))
        const f = await heroes(h)
        assert.deepEqual(f.map(x=>x.kind), cfg.roles)
        assert(f.every(x=>x.slot===0 && x.back>29 && x.back<=30 && x.hp===TYPES[x.kind].hp))
        await both(async p=>{
          for (const id of ['rush','horn']) assert(await p.locator('[data-skill='+id+']').isDisabled())
        })
        await h.keyboard.down('d')
        await wait(34)
        await h.keyboard.up('d')
        await shot('transfer')
        await both(p=>at(p,120))
      } else await both(p=>at(p,42))
      if (cfg.exchange) {
        await rankExchange({h,g,both,shot,at,combo:!!cfg.combo})
      } else if (cfg.first) {
        const field = async id => {
          const url=await h.evaluate(()=> {
            const root = document.querySelector('#game') ?? document
            const layers=[...root.querySelectorAll('canvas')].filter(c=>c.clientWidth>700)
            const canvas=document.createElement('canvas')
            canvas.width=layers[0].width
            canvas.height=layers[0].height
            const g=canvas.getContext('2d')
            for(const l of layers) g.drawImage(l,0,0,canvas.width,canvas.height)
            return canvas.toDataURL('image/png')
          })
          await writeFile(resolve(folder,'view-'+id+'.png'),Buffer.from(url.split(',')[1],'base64'))
        }
        // Capture from the paint call itself, before WebGL clears the buffer.
        await h.evaluate(()=>{window.p1capture=true})
        const see = async index=>{
          const url=await h.evaluate(()=>window.p1last?.toDataURL('image/png'))
          if(!url)return field(index)
          await writeFile(resolve(folder,'view-'+index+'.png'),Buffer.from(url.split(',')[1],'base64'))
        }
        await at(h,123)
        const before=await now(h)
        await see(0)
        if (requested==='click')await trigger(h,0)
        else if(requested!=='none')await h.keyboard.press(requested)
        for (const [i,dt] of [12,24,64,105].entries()){
          await time(h,before+dt)
          await see(i+1)
        }
        await shot('after-use')
      } else if (cfg.crowd) {
        if (cfg.late) {
          await both(p=>p.keyboard.press('r'))
          await both((p,s)=>p.waitForFunction(i=>window.p1f.basin.teams[i].rallyStrike>window.p1f.tick,s,{timeout:3000}))
          await shot('rally')
        }
        for (let i=0; i<20; i++) {
          const before = await now(h)
          await both((p,seat)=>trigger(p,seat,[0,-1.1,1.1,.7,-.7][i%5],true))
          if ([0,5,12,19].includes(i)) {
            await time(h,before+8)
            await shot('crowd-'+i)
          }
          await time(h,before+42)
        }
      } else {
        const before = await now(h)
        await Promise.all([h.keyboard.press('j'), cfg.auto ? g.keyboard.press('o') : trigger(g,1)])
        await time(h,before+10)
        await shot('fire')
        if (cfg.rejoin) {
          if(!cfg.disarm) {
            await both(p=>p.waitForFunction(()=>window.p1f.basin.zones.filter(z=>z.player && z.kind==='shell').length===2,null,{timeout:3000}))
          }
          await g.evaluate(()=>window.p1Channel.close())
          await g.waitForFunction(()=>window.p1.channels>1)
          await both(p=>time(p,before+25))
          await shot('reconnected')
        }
        await time(h,before+32)
        await shot('warning')
        if (name === 'catapult') {
          await g.keyboard.down('s')
          await wait(620)
          await g.keyboard.up('s')
        }
        await time(h,before+122)
        await shot('resolution')
        if (cfg.auto) await g.keyboard.press('o')
        await both(p=>p.keyboard.press('i'))
        await shot('skills')
        await both(p=>p.keyboard.press('Escape'))
        if (cfg.homecoming) {
          await h.keyboard.down('k')
          await wait(250)
          await h.keyboard.up('k')
          await g.keyboard.press('Space')
          await at(h,390)
          await shot('ready')
          await at(h,1830)
          await both((p,seat)=>trigger(p,seat))
          await at(h,1860)
          await shot('final-shot')
          await at(h,1880)
          await shot('return')
          await at(h,2190)
          await shot('handback')
        }
      }
    }
    assert.deepEqual(errors,[])
    const worker = h.workers().find(w=>w.url().includes('/runner.ts'))
    assert(worker,'missing simulation worker')
    const trace = await worker.evaluate(()=>self.p1Trace)
    assert(trace.length > 100 && trace[0].tick===(cfg.late ?? 0) + 1)
    await writeFile(resolve(folder,'ticks.json'),JSON.stringify(trace))
    for (const seat of name==='natural' ? [0] : cfg.homecoming ? [0,1] : []) {
      const transfer = trace.find(f=>f.seats[seat].back)
      const returned = trace.find(f=>f.tick>transfer.tick && !f.seats[seat].back)
      assert.equal(returned.tick-transfer.tick,1800)
      assert(!TYPES[transfer.seats[seat].kind].air)
    }
    const cards = []
    const results = await both(async (p,seat)=>{
      const {snaps, ...data} = await p.evaluate(()=>window.p1)
      const {states,shown} = data
      if (cfg.skip && !seat) assert(data.dropped.length>=(cfg.skip==='long'?4:2))
      const fired=trace.flatMap(f=>f.releases??[]).filter(r=>r.side===seat)
      const drawn=data.draws.filter(d=>d.event.side===seat)
      if (cfg.late && cfg.bow) {
        assert(fired[0].technique & 2, 'missing rally strike')
        assert(fired.slice(1).every(e=>!(e.technique & 2)), 'repeated rally strike')
      }
      if(cfg.skip==='long' && seat){
        assert(fired.length)
        assert.equal(drawn.length,0,'expired shots must not play')
      }
      if(cfg.skip==='short' || cfg.crowd){
        assert(fired.length)
        assert.deepEqual(data.draws.map(d=>d.key).sort(),trace.flatMap(f=>f.releases??[]).map(e=>[e.round,e.side,e.seq].join('/')).sort())
      }
      if(cfg.disarm) {
        assert(trace.some(f=>f.seats[seat].act==='light'))
        assert.equal(fired.length,0,'disconnected before launch')
        assert.equal(states.at(-1).heroes[seat].reload,0)
      } else if(cfg.rejoin) {
        assert.equal(fired.filter(r=>r.outcome==='launch').length,1)
        assert.equal(fired.filter(r=>r.variant==='impact').length,1)
        assert(states.at(-1).heroes[seat].reload>0)
        assert(states.filter(f=>f.tick>150 && f.tick<210).every(f=>f.zones.filter(z=>z.player).length===2))
      }
      if (cfg.rejoin) assert(data.channels>=2)
      if (cfg.moon) assert(states.some(f=>f.tick>=120 && f.event==='blood'))
      const releases = states.flatMap(f=>f.releases).filter(e=>e.side===seat)
      const summary = {
        seat, ticks: states.at(-1)?.tick, frames: states.length,
        transfer: states.find(f=>f.heroes[seat].back)?.tick,
        body: states.find(f=>f.heroes[seat].back)?.heroes[seat].kind,
        returned: states.find(f=>f.fx.some(x=>x.kind==='return' && x.side===seat))?.tick,
        releaseFeed:data.releaseFeed, releases, drawn:drawn.length, fired:fired.length, paints: shown.length, saved: snaps.length,
        generic: states.filter(f=>f.fx.some(e=>e.side===seat && e.kind==='light')).map(f=>f.tick),
        arrowFrames: states.filter(f=>f.zones.some(z=>z.owner===seat && z.kind==='arrow' && z.source===-1)).length,
        shellFrames: states.filter(f=>f.zones.some(z=>z.owner===seat && z.kind==='shell')).length,
        peaks: Math.max(...states.map(f=>f.ambient)),
        hp: states.at(-1)?.heroes.map(p=>p.hp),
      }
      if(!cfg.first)console.log(name,JSON.stringify(summary))
      await writeFile(resolve(folder,locales[seat]+'.json'),JSON.stringify({...data, summary, cfg, errors}))
      for (const [tick,png] of snaps) {
        const file = locales[seat]+'-field-'+tick+'.png'
        await writeFile(resolve(folder,file),Buffer.from(png.split(',')[1], 'base64'))
        if (cfg.crowd) for (const {event} of shown.find(s=>s.tick===tick).events) {
          if (event.side!==seat) continue
          const angle = event.dir ?? Math.atan2(event.endY-event.y,event.endX-event.x)
          const screen = Math.atan2(Math.sin(angle)*.81,Math.cos(angle))
          cards.push({file,seat,tick,degreesClockwiseFromEast:Math.round(screen*180/Math.PI),event})
        }
      }
      return summary
    })
    if (cfg.homecoming) for (const r of results) assert(Math.abs(r.returned-r.transfer-1800)<=3)
    if(cfg.first)console.log('Field frames saved to',folder,'view-0.png to view-4.png')
    if (cfg.roles && !cfg.skip && !cfg.disarm && !cfg.first) for (const r of results) {
      assert(r.releases.length || r.generic.length, 'No primary action observed for '+r.body)
    }
    if (cfg.crowd) for (const r of results) {
      assert(r.peaks>=22)
      assert.equal(r.releaseFeed ? r.releases.length : r.generic.length,20)
    }
    if (cfg.crowd) {
      assert.equal(cards.length,40)
      await blindSet(folder,cards)
    }
  } catch (err) {
    await shot('failure').catch(()=>{})
    console.error('Failure',name,errors)
    throw err
  } finally {
    await both(p=>p.close())
  }
}

const browsers = []
let web, signal
try {
  await mkdir(resolve('.local/ce'),{recursive:true})
  await mkdir(dir) // Fail on duplicate labels to preserve evidence.
  signal = await new Promise(ok => PeerServer({ host, port: port+1, path: '/' }, ok))
  web = await createServer({
    server: {host,port,strictPort:true,hmr:false,watch:null},
    cacheDir: resolve('.local/ce/body-cache-'+port),
    logLevel: 'error',
    plugins: [{
      name: 'p1-observation',
      transform(source,id) {
        if (id.endsWith('/src/view/releaseArt.ts')) {
          const updated=source.replace(/function paint\(g[^)]*\)\s*\{/, m=>m+'\nwindow.p1paint(e);')
          assert.notEqual(updated,source,'release paint instrumentation missing')
          return updated
        }
        if (id.endsWith('/src/view/world.ts')) return source+'\nwindow.p1world(World);'
        if (id.endsWith('/src/sound.ts')) return source+'\nwindow.p1sound(Sound);'
      },
    }],
  })
  await web.listen()
  for (let i=0; i<2; i++) browsers.push(await chromium.launch({
    channel: process.env.PLAY_CHANNEL || 'chrome', headless: true, args:['--enable-unsafe-swiftshader'],
  }))
  for (const name of selection) await run(name,browsers)
} catch (e) {
  console.error(e)
  process.exitCode = 1
} finally {
  await Promise.all(browsers.map(b=>b.close()))
  await web?.close()
  signal?.close()
  process.exit(process.exitCode||0)
}
