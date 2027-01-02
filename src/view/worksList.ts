import {
  WORKSHOPS,
  type Building,
  type Structure,
  type BasinView,
  type WorksOrder,
  type Plot,
} from '../game/content'
import { CAMPS, dist2, type Frame, type Side, type Vec } from '../game/model'
import type { FrontierTown } from '../game/frontier'
import {
  buildTime,
  foreignPlot,
  hasCamp,
  choices,
  editable,
  town,
  online,
  padId,
  producer,
  structuresAt,
  structureHealth,
  wallOffsets,
  shotRange,
  worksOrder,
  canRestore,
  queueAt,
  SAFE_SECONDS,
  serviceDelay,
  serviceBlock,
  nextTier,
  townRecruitment,
} from '../game/map'
import { layout, segmentHP } from '../game/rampart'
import { t, detail } from '../i18n'
import { effect, reusesWorker, join, pct, lossText, say, trainingStatus, workshopLimit } from './insight'

// The All sites list and each site's service list expose the same row
// identities, facts and orders. No second dispatch path for the overview.
export const ALL_SITES = -2
export type Tab = 'build' | 'service'
export type Job = { works: WorksOrder }
export type Row = {
  key: string
  site: number
  destinations?: number[]
  chooseSite?: 'build' | 'service'
  art: Building
  title: string
  badge: string
  category: string
  benefit: string
  hint: string
  button: string
  task?: Job
  state: 'live' | 'locked' | 'progress' | 'alert' | 'ready'
  point?: Vec
  existing?: number
  manual?: boolean
  swap?: boolean
  service?: boolean
  active?: Structure
  priority?: 'first' | 'waiting' | 'eligible'
  duration?: Building
}
export const roman = ['I', 'II', 'III', 'IV']
export const own = (v: BasinView, s: Side, site: number) =>
  site === -1 ? hasCamp(v, s) : v.sites[site]?.owner === s && !foreignPlot(v, s, site)
export function locations(v: BasinView, s: Side) {
  return [-1, s, 4 + s, 2, 3, 5 - s, 1 - s].filter((i) =>
    i < 0 ? hasCamp(v, s) : !!v.sites[i] && !foreignPlot(v, s, i) &&
      (v.sites[i].owner===s || !!((v.teams[s].surveyed??0)&(1<<i))))
}
export function localSite(f: Frame, s: Side) {
  const b = f.basin!,
    h = f.heroes[s]
  let site = hasCamp(b, s) ? -1 : ALL_SITES,
    best = 400 ** 2
  for (const i of locations(b, s)) {
    const v = i < 0 ? CAMPS[s] : b.sites[i],
      d = dist2(v, h)
    if (d < best && own(b, s, i) && (i < 0 || town(b.sites[i]))) {
      site = i
      best = d
    }
  }
  return site
}
export function upgrades(v: BasinView, s: Side) {
  // This runs even with the office closed. Avoid rebuilding every plot just
  // to count the one post at home and the two possible frontier posts.
  const result: number[] = []
  for (const [i, p] of v.buildings.entries()) {
    if (p.owner !== s || p.vacant || p.upgrade || foreignPlot(v, s, p.site, i)) continue
    const next = nextTier(p)
    if (next && !serviceBlock(v, s, p, next)) result.push(i)
  }
  return result
}

export function occupied(p: Structure) {
  return !!p.upgrade || (p.hp > 0 && p.progress < 1)
}
export function maintenance(v: BasinView, s: Side) {
  let damaged = 0,
    active = 0,
    waiting = 0,
    support = 0
  for (const [i, p] of v.buildings.entries()) {
    if (p.owner !== s || p.vacant || !own(v, s, p.site) || foreignPlot(v, s, p.site, i)) continue
    const queue = queueAt(v, s, i)
    if (occupied(p)) {
      if (p.worker < 0) waiting++
      else active++
    } else {
      if (canRestore(p)) damaged++
      if (queue && queue !== 'skip') {
        waiting++
        support++
      }
    }
  }
  return { damaged, active, waiting, support }
}
// Town projects use the same two nouns, but have different effects and costs.
export function militaryName(v: BasinView, k: Building) {
  if (v.journey?.opening) {
    if (k === 'barracks') return say('Banner barracks', '战旗兵营')
    if (k === 'tower') return say('Military tower', '军用瞭望塔')
  }
  return t(k)
}
function partName(v: BasinView, p: Structure) {
  if (p.span === undefined && p.kind === 'wall') {
    const post = v.buildings.find(
      (q) =>
        q.site === p.site &&
        q.owner === p.owner &&
        !q.vacant &&
        q.kind !== 'wall' &&
        q.x === p.x &&
        wallOffsets.some((dy) => q.y + dy === p.y),
    )
    if (post) return p.y < post.y ? say('North wing', '北侧翼墙') : say('South wing', '南侧翼墙')
  }
  const ring = p.span !== undefined && layout(p.site, p.owner)
  if (!ring || (p.kind !== 'wall' && p.kind !== 'gate')) return militaryName(v,p.kind)
  const dx = p.x - ring.center.x,
    dy = p.y - ring.center.y
  const direction =
    Math.abs(dx) > Math.abs(dy)
      ? dx > 0
        ? say('East ', '东')
        : say('West ', '西')
      : dy > 0
        ? say('South ', '南')
        : say('North ', '北')
  return direction + (p.kind === 'gate' ? say('gate', '门') : say('wall ', '墙 ') + p.span)
}
const hp = (p: Structure) => Math.ceil(p.hp) + ' / ' + p.max
const state = (p: Structure): Row['state'] =>
  occupied(p) ? 'progress' : p.hp < p.max || p.down > 0 ? 'alert' : 'live'
const status = (p: Structure) =>
  occupied(p)
    ? pct(p.work ?? p.progress)
    : p.down > 0
      ? Math.ceil(p.down) + t('sec')
      : !p.hp
        ? say('Ruins', '废墟')
        : p.hp < p.max
          ? pct(p.hp / p.max)
          : say('Built', '已建')
const fullText = (i: number, era: number) =>
  i >= 0 && era < 2
    ? say('Full · +1 slot in III', '已满 · III 增加 1 个名额')
    : say('Full · Replace a building', '已满 · 可选旧建筑改建')

const category = (k: Building) =>
  k === 'barracks' ? say('Garrison', '驻防') : k === 'training' ? say('Recruit', '征兵') :
    k === 'smith' ? say('Equipment', '军备') : k === 'tower' ? say('Defense', '城防') : say('Works','建设')
const stalled = (p: Structure) =>
  p.worker < 0 ? t('noCrew') : p.stalled ? say('En route or held', '赶路或受阻') : say('At work', '施工中')
function gateCost(p: Structure) {
  if (p.kind !== 'gate') return ''
  const walls = layout(p.site, p.owner)
  return walls
    ? say('Lose entire ring · ', '拆掉整圈城防 · ') + walls.edges.length + say(' sections', ' 段')
    : ''
}
export function description(f: Frame, s: Side, k: Building) {
  const team = f.basin!.teams[s]
  if (k === 'barracks') return team.primary === 'industry' ? say('Extra armor inside the banner','战旗下获得额外护甲')
    : team.primary === 'arcane' ? say('The banner also heals allies','战旗额外治疗友军')
    : team.primary === 'savage' ? say('The banner grants blood fury','战旗下获得狂怒')
    : say('Fight inside its banner ring','在战旗光环内战斗')
  if (k === 'tower') return say('Range ', '射程 ') + shotRange(k)
  if (k === 'training') return townRecruitment(f.basin!,s)
    ? say('Recruit soldiers at your towns','在己方城镇招募士兵')
    : say('More archers from Era II','时代 II 起增训弓手')
  if (k === 'smith') return say('Two forges unlock masterwork gear','两座锻造坊可解锁精良武具')
  if (k === 'gate') return say('Allies pass · Blocks enemies', '友军可过 · 阻挡敌人')
  if (k === 'yard') return townRecruitment(f.basin!,s) ? say('Recruit in towns','在城镇招募') : say('Wave limit', '每波上限')
  if (k === 'wall') return say('One section · Blocks both sides', '单段城墙 · 双方都无法通过')
  return detail(k)
}
function benefit(f: Frame, s: Side, k: Building, old?: Structure) {
  if (k === 'barracks') return say('Nearby troops hit harder and take less damage','强化附近士兵的攻击与防御')
  if (k === 'tower') return say('Fires volleys at nearby enemies','自动齐射附近的敌人')
  if (k === 'training') return onlineOrFalse(old) ? trainingStatus(f, s) : effect(f, s, k, true)
  if (k === 'smith') {
    const gear = f.basin!.teams[s].gear ?? 0
    return gear >= 2 ? say('Masterwork gear equipped','已装备精良武具') : gear && !onlineOrFalse(old)
      ? say('Upgrade the army to masterwork gear','全军换装精良武具')
      : say('Equip the entire army with weapons and armor','强化全军武器与护甲')
  }
  if (k === 'gate') {
    const era = old?.tier ?? f.basin!.teams[s].era
    return join(
      say('Gate HP ', '城门耐久 ') + segmentHP(true, era),
      say('Wall ', '围墙 ') + segmentHP(false, era),
    )
  }
  if (k === 'range') {
    const elsewhere = f.basin!.buildings.some((p) => p.owner === s && p.kind === k && p !== old && online(p))
    if (elsewhere) return join(description(f, s, k), say('Backup · Active elsewhere', '备用 · 他处已生效'))
    if (onlineOrFalse(old)) return join(description(f, s, k), say('Active · One bonus', '生效中 · 不叠加'))
  }
  return effect(f, s, k, true)
}
const onlineOrFalse = (p?: Structure) => !!p && online(p)
function blocker(f: Frame, s: Side, site: number) {
  return !f.heroes[s].hp
    ? say('Await return', '等待复活')
    : f.basin!.sites[site]?.contested
      ? say('Contested · Secure the flag', '据点争夺中 · 先守住旗帜')
      : f.basin!.teams[s].editing >= 0
        ? say('Cancel X first', '先按 X 取消改建')
        : ''
}
const safeIn = (wait: number) =>
  wait >= SAFE_SECONDS
    ? say('Under threat', '附近有威胁')
    : say('Clear in ', '需安全 ') + Math.ceil(wait) + t('sec')
function waitText(v: BasinView, p: Structure, automatic: boolean) {
  const wait = serviceDelay(p, automatic)
  if (v.sites[p.site]?.contested) return say('Contested', '据点争夺中')
  if (!wait) return ''
  const seconds = Math.ceil(wait) + t('sec')
  if ((p.clear ?? 0) >= wait) return safeIn(wait)
  if (p.down >= wait) return say('Disabled ', '停用 ') + seconds
  return say('Crew waits ', '施工队等 ') + seconds
}
const targetName = (v: BasinView, p: Structure) =>
  p.upgrade && p.upgrade !== p.kind ? t(p.kind) + ' → ' + t(p.upgrade) : partName(v, p)
const upgraded = (p: Structure, next: Building) =>
  join(
    say('HP ', '耐久 ') + p.max + ' → ' + structureHealth(next),
    say('Range ', '射程 ') + shotRange(p.kind) + ' → ' + shotRange(next),
  )
const noSharedCrew = () => say('Need free crew · Last guard stays', '等待空闲士兵 · 留一人防守')
const activeLabel = (p: Structure) =>
  p.upgrade
    ? p.upgrade === p.kind
      ? p.progress < 1
        ? t('restart')
        : t('mend')
      : say('Upgrade', '升级')
    : say('Build', '建造')
export const locate = () => say('Locate', '定位')

function services(f: Frame, s: Side, i: number) {
  const v = f.basin!,
    team = v.teams[s],
    all = i === ALL_SITES
  const rows: (Row & { order: number })[] = []
  for (const [slot, p] of v.buildings.entries()) {
    if (p.owner !== s || p.vacant || !own(v, s, p.site) || foreignPlot(v, s, p.site, slot) || (!all && p.site !== i)) continue
    const site = p.site,
      next = nextTier(p),
      title = partName(v, p)
    const base = { site, existing: slot, point: p, title, key: 'p' + slot, art: p.kind }
    const q = queueAt(v, s, slot),
      queued = !!q && q !== 'skip'
    const check = blocker(f, s, site) || (!team.available ? t('noCrew') : '')
    const paused = queued && team.maintenance.paused
    const priority = q === 'first' && !paused ? 'first' : queued ? 'waiting' : 'eligible'
    const standby = paused ? say('Paused', '已暂停') : q === 'skip' ? say('Skipped', '已跳过') : ''
    const queueName =
      standby ||
      (q === 'first'
        ? say('First', '优先')
        : q === 'pass'
          ? say('Repair pass', '一键修复')
          : q === 'auto'
            ? say('Auto queue', '自动排队')
            : '')
    const unavailable = queued && !paused && !team.maintenance.available
    const saved = !!p.work && say('Saved ', '已施工 ') + pct(p.work)
    if (occupied(p)) {
      const kind = p.upgrade ?? p.kind
      const locked = waitText(v, p, queued)
      const off = kind === p.kind ? q === 'auto' && !team.maintenance.auto : !team.maintenance.improve
      const crew = off
        ? say('Auto off · Finishing', '自动已关 · 本项继续')
        : paused
          ? say('Finishing before pause', '完成后暂停')
          : say('Shared crew', '共用施工队')
      const target =
        kind !== p.kind
          ? upgraded(p, kind)
          : !online(p)
            ? benefit(f, s, kind, p)
            : say('HP ', '耐久 ') + Math.ceil(p.hp) + ' → ' + p.max
      rows.push({
        ...base,
        art: kind,
        title: targetName(v, p),
        state: 'progress',
        order: 4,
        category: activeLabel(p),
        badge: locked || status(p),
        benefit: target,
        hint: join(status(p), locked || stalled(p), queued && crew),
        active: p,
        duration: kind,
        button: locate(),
      })
      continue
    }
    const repair = canRestore(p),
      restart = p.progress < 1 && !p.hp
    if (repair || restart) {
      const action = restart ? 'restart' : 'mend'
      const block = serviceBlock(v, s, p, action)
      const reason = (block === 'unsafe' ? waitText(v, p, false) : block && t(block)) || check
      const delay = queued && waitText(v, p, true)
      const safety =
        block === 'unsafe' && p.clear && p.clear >= p.down
          ? say(`Keep foes away for ${SAFE_SECONDS}s`, `清除威胁并保持 ${SAFE_SECONDS} 秒`)
          : ''
      const badge = standby || delay || (unavailable ? t('noCrew') : reason || queueName || t(action))
      const target = !online(p)
        ? benefit(f, s, p.kind, p)
        : p.kind === 'training' && !townRecruitment(v, s)
          ? say('Still recruiting', '仍在招募')
          : description(f, s, p.kind)
      rows.push({
        ...base,
        state: 'alert',
        category: t(action),
        order: q === 'first' ? 0 : !p.hp ? (producer(p.kind) ? 1 : 2) : 3,
        badge,
        duration: p.kind,
        benefit: join(target, say('HP ', '耐久 ') + Math.ceil(p.hp) + ' → ' + p.max),
        hint: join(
          restart ? say('Unfinished · Manual only', '工程未完 · 需手动重启') : queueName,
          delay || safety || (unavailable && noSharedCrew()) || reason,
          saved,
        ),
        button:
          block === 'unsafe'
            ? join(t(action), reason)
            : reason || (queued ? say('Repair now', '立即修复') : t(action)),
        task: reason ? undefined : { works: worksOrder(v, site, action, slot) },
        manual: restart,
        priority: repair ? priority : undefined,
      })
    } else if (p.down > 0 || (!all && !next)) {
      rows.push({
        ...base,
        state: state(p),
        category: category(p.kind),
        order: p.down > 0 ? 1 : 9,
        badge: status(p),
        benefit: benefit(f, s, p.kind, p),
        hint: join(title, hp(p), p.down > 0 && say('Restarts in ', '恢复倒计时 ') + status(p)),
        button:
          p.down > 0
            ? waitText(v, p, false)
            : p.kind === 'castle'
              ? say('Max tier', '已满级')
              : say('No tier upgrades', '无升级路线'),
      })
    }
    if (!next || p.progress < 1) continue
    const required = next === 'fort' ? 1 : 2
    const block = serviceBlock(v, s, p, next)
    const lock =
      team.era < required
        ? say('Needs ', '需要时代 ') + roman[required]
        : block === 'unsafe'
          ? waitText(v, p, false)
          : block && t(block)
    const reason = lock || check
    const eligible = !repair && team.era >= required && team.maintenance.improve
    const wings =
      next === 'fort' &&
      !v.buildings.some(
        (w) =>
          !w.vacant &&
          w.kind === 'wall' &&
          w.span === undefined &&
          w.owner === s &&
          w.site === site &&
          w.x === p.x &&
          wallOffsets.some((dy) => p.y + dy === w.y),
      )
    rows.push({
      ...base,
      key: 'u' + slot,
      art: next,
      title: t(p.kind) + ' → ' + t(next),
      state: reason ? 'locked' : 'ready',
      category: say('Upgrade', '升级'),
      order: eligible && q === 'first' ? 0 : reason ? 8 : 5,
      badge:
        (eligible && standby) ||
        reason ||
        (eligible && (unavailable ? t('noCrew') : queueName)) ||
        say('Upgrade', '可升级'),
      benefit: upgraded(p, next),
      hint: join(
        wings
          ? say('Adds 2 wall wings', '增加左右两段侧墙')
          : next === 'fort'
            ? say('Faster fire', '射击更快')
            : say('Heavy courtyard fire', '庭院重炮'),
        eligible && queueName,
        eligible && unavailable && noSharedCrew(),
        !repair && saved,
      ),
      duration: next,
      button: reason || say('Upgrade to ', '升级为') + t(next),
      task: reason ? undefined : { works: worksOrder(v, site, next, slot) },
      priority: eligible ? priority : undefined,
    })
  }
  return rows.sort((a, b) => a.order - b.order || a.site - b.site || a.existing! - b.existing!)
}

// Only a town with a real military site can show a local order. In particular
// the -1 on a wilderness town is "no site", never a reference to the camp.
export function localMilitary(f: Frame, t: FrontierTown): Row[] {
  const v = f.basin!
  if (!v.journey?.founded || t.owner !== 0 || t.site < 0 ||
      v.frontier?.towns[t.id]?.site !== t.site ||
      !v.journey.opening?.offers.some(o => o.town === t.id)) return []
  const rows = catalog(f, 0, t.site, 'build')
  return WORKSHOPS.flatMap(k => rows.filter(r => r.key === k))
}

export type Destination = { site: number; raised: number }
// The standalone office starts at the nearest available plot. In the town
// desk an invalidated site must never redirect a command to a different town.
export function kingdomCatalog(f: Frame, s: Side, destination?: Destination): Row[] {
  const v = f.basin!,
    plots = choices(v, s, false),
    distance = (i: number) => dist2(f.heroes[s], i < 0 ? CAMPS[s] : v.sites[i])
  const local = locations(v, s)
    .filter(i => own(v, s, i))
    .sort((a, b) => distance(a) - distance(b))
    .flatMap(i => catalog(f, s, i, 'build', -1, plots))
  return WORKSHOPS.map(key => {
    const rows = local.filter(row => row.key === key)
    if (!rows.length) return
    const available = rows.filter(row => row.task)
    const existing = rows.filter(row => row.existing !== undefined)
    const options = available.length ? available : existing
    const destinations = options.map(row => row.site)
    const selected = destination && (options.length ? options : rows).find(row =>
      row.site === destination.site && (v.sites[row.site]?.raisedAt ?? 0) === destination.raised)
    if (destination && !selected && options.length) {
      const { title, category, art } = options[0]
      const chooseSite = available.length ? 'build' : 'service'
      const prompt = available.length ? say('Choose a build site', '请选择建造地点') : say('Choose a building', '请选择已有建筑')
      return { key, title, category, art, destinations, chooseSite, site: ALL_SITES, state: 'locked',
        badge: say('Choose site', '选择地点'), benefit: benefit(f,s,key), hint: description(f,s,key),
        button: prompt } satisfies Row
    }
    return { ...(selected || options[0] || rows[0]), destinations }
  }).filter(row => !!row)
}

export function catalog(f: Frame, s: Side, i: number, tab: Tab, swap = -1, sharedPlots?: Plot[]): Row[] {
  if (i === ALL_SITES || tab === 'service') return services(f, s, i)
  const v = f.basin!,
    team = v.teams[s],
    era = team.era,
    site = v.sites[i]
  const old = swap >= 0 ? v.buildings[swap] : undefined
  if (!own(v, s, i) || (site && !town(site))) return []
  const here = structuresAt(v, s, i),
    full = here.length >= workshopLimit(v, i, era)
  const plots = sharedPlots ?? choices(v, s, false, swap)
  const common = blocker(f, s, i)
  const check = common || (!team.available && !reusesWorker(f, s, old) ? t('noCrew') : '')
  const make = (action: WorksOrder['action'], slot = -1) => ({ works: worksOrder(v, i, action, slot) })
  const possible = (p?: Plot) =>
    check || (p?.blocked && t(p.blocked)) || (!p ? say('Plot blocked', '地块受阻') : '')
  const rows: Row[] = []
  for (const k of WORKSHOPS) {
    if (site?.name === 'keep' && k !== 'tower') continue
    const built = here.find((p) => p.kind === k)
    if (built && old) continue
    const slot = built ? v.buildings.indexOf(built) : -1
    const canEdit = built && editable(v, s, slot) && !common
    const at = plots.find((p) => p.target === i && p.action === k)
    const remaining = at?.blocked === 'unsafe' && team.maintenance.blocked?.[padId(i, k)]
    const lock = remaining ? safeIn(remaining) : ''
    const reason = full && !old
        ? fullText(i, era)
        : lock || possible(at)
    const service = built && (!built.hp || occupied(built) || built.hp < built.max || built.down > 0)
    const hint = old
      ? join(
          say('Lose ', '失去') + militaryName(v, old.kind),
          online(old) ? lossText(f, s, old.kind, old) : say('Clear this plot', '清理该地块'),
          gateCost(old),
        )
      : built
        ? occupied(built)
          ? join(status(built), stalled(built))
          : join(hp(built), say('1 per site', '每处限一座'))
        : full
            ? fullText(i, era)
            : lock
              ? say(`Rebuild after ${SAFE_SECONDS}s clear`, `安全保持 ${SAFE_SECONDS} 秒后可重建`)
              : description(f, s, k)
    rows.push({
      site: i,
      key: k,
      art: k,
      title: militaryName(v, k),
      category: category(k),
      benefit: benefit(f, s, k, built),
      hint,
      existing: built ? slot : undefined,
      point: built ?? at,
      swap: !!canEdit && !service,
      service: !!service,
      active: built && occupied(built) ? built : undefined,
      duration: !built || occupied(built) ? k : undefined,
      badge: built
        ? status(built)
        : full && !old
            ? say('Full', '已满')
            : lock || buildTime(k) + t('sec'),
      state: built ? state(built) : reason ? 'locked' : 'ready',
      button: built
        ? service
          ? occupied(built)
            ? say('Track worker', '查看施工')
            : say('View repairs', '查看修复')
          : canEdit
            ? site?.name === 'keep' ? t('removePlot') : say('Replace or remove', '改建或拆除')
            : common || say('Unavailable', '暂不可用')
        : reason || (old ? say('Replace with ', '替换为') : say('Build ', '建造')) + militaryName(v, k),
      task: !built && !reason ? make(k, swap) : undefined,
    })
  }
  rows.sort(
    (a, b) =>
      Number(!!b.task) - Number(!!a.task) ||
      Number(b.existing !== undefined) - Number(a.existing !== undefined),
  )
  if (old) {
    const ok = !common && editable(v, s, swap)
    rows.push({
      site: i,
      key: 'removePlot',
      art: old.kind,
      title: say('Remove', '拆除'),
      badge: militaryName(v, old.kind),
      state: 'alert',
      category: say('Demolish', '拆除'),
      benefit: online(old) ? lossText(f, s, old.kind, old) : t(old.kind),
      hint: join(say('Free 1 slot', '腾出 1 个名额'), gateCost(old)),
      point: old,
      button: ok ? say('Remove ', '拆除') + militaryName(v, old.kind) : common,
      task: ok ? make('removePlot', swap) : undefined,
    })
  }
  return rows
}
