import {
  ECONOMY,
  FAMILIES,
  FINALS,
  LANDMARKS,
  TECHNIQUES,
  COMMIT_TICKS,
  type Building,
  type Structure,
  type BasinView,
  type Project,
  type WorksOrder,
  type ProjectOrder,
  type Plot,
} from '../game/content'
import { CAMPS, dist2, reserveSize, type Frame, type Side, type Vec } from '../game/model'
import {
  buildTime,
  choices,
  editable,
  keyVillage,
  town,
  online,
  padId,
  plotLimit,
  producer,
  structuresAt,
  structureHealth,
  wallOffsets,
  shotRange,
  workingTech,
  worksOrder,
  projectOrder,
  techLevel,
  canRestore,
  queueAt,
  SAFE_SECONDS,
  serviceDelay,
  serviceBlock,
  nextTier,
} from '../game/map'
import { layout, segmentHP } from '../game/rampart'
import { rate } from '../game/economy'
import { t, detail } from '../i18n'
import { effect, reusesWorker, counter, join, pct, lossText, say, siteName, perMinute } from './insight'

// The All sites list and each site's service list expose the same row
// identities, facts and orders. No second dispatch path for the overview.
export const ALL_SITES = -2
export type Tab = 'build' | 'service' | 'tech'
export type Job = { works: WorksOrder } | { project: ProjectOrder }
export type Row = {
  key: string
  site: number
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
export const own = (v: BasinView, s: Side, site: number) => site === -1 || v.sites[site]?.owner === s
export function locations(v: BasinView, s: Side) {
  return [-1, s, 4 + s, 2, 3, 5 - s, 1 - s].filter((i) => i < 0 || !!v.sites[i])
}
export function localSite(f: Frame, s: Side) {
  const b = f.basin!,
    h = f.heroes[s]
  let site = -1,
    best = 400 ** 2
  for (const i of locations(b, s)) {
    const v = i < 0 ? CAMPS[s] : b.sites[i],
      d = dist2(v, h)
    if (d < best && own(b, s, i)) {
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
    if (p.owner !== s || p.vacant || p.upgrade) continue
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
    if (p.owner !== s || p.vacant || !own(v, s, p.site)) continue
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
  if (!ring || (p.kind !== 'wall' && p.kind !== 'gate')) return t(p.kind)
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
  k === 'barracks' || k === 'yard' || k === 'training'
    ? say('Army', '兵力')
    : k === 'smith' || k === 'range'
      ? say('Training', '训练')
      : techLevel(k)
        ? say('Landmark', '地标')
        : say('Defense', '城防')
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
  if (k === 'barracks')
    return f.reserves[s] >= reserveSize(f.size)
      ? say('Store full · Restarts after a wave', '预备兵已满 · 出兵后恢复招募')
      : say('Replenish reserves', '补充预备兵')
  if (k === 'tower') return say('Automatic fire', '自动射击')
  if (k === 'training') return say('More room for waves', '提高场上兵力上限')
  if (k === 'range')
    return f.basin!.teams[s].era === 0
      ? say('More bows from II', 'II 起增加弓手')
      : say('Future troops', '后续训练')
  if (k === 'smith') return say('Faster troop attacks', '提高部队攻速')
  if (k === 'gate') return say('Allies pass · Blocks enemies', '友军可过 · 阻挡敌人')
  if (k === 'yard') return say('Wave limit', '每波上限')
  if (k === 'wall') return say('One section · Blocks both sides', '单段城墙 · 双方都无法通过')
  return detail(k)
}
function benefit(f: Frame, s: Side, k: Building, old?: Structure) {
  if (k === 'barracks') {
    const n = f.basin!.teams[s].supply.active
    return onlineOrFalse(old)
      ? join(say('Recruiting', '征募中'), '+' + rate(f.size, n) + perMinute())
      : join(say('Reserves', '预备兵'), effect(f, s, k, true))
  }
  if (k === 'gate') {
    const era = old?.tier ?? f.basin!.teams[s].era
    return join(
      say('Gate HP ', '城门耐久 ') + segmentHP(true, era),
      say('Wall ', '围墙 ') + segmentHP(false, era),
    )
  }
  if (['smith', 'range', 'training'].includes(k)) {
    const elsewhere = f.basin!.buildings.some((p) => p.owner === s && p.kind === k && p !== old && online(p))
    if (elsewhere) return join(description(f, s, k), say('Backup · Active elsewhere', '备用 · 他处已生效'))
    if (onlineOrFalse(old)) return join(description(f, s, k), say('Active · One bonus', '生效中 · 不叠加'))
  }
  return effect(f, s, k, true)
}
const onlineOrFalse = (p?: Structure) => !!p && online(p)
function techOptions(v: BasinView, s: Side): readonly Project[] {
  const team = v.teams[s],
    index = FAMILIES.findIndex((k) => k === team.primary)
  if (team.phase === 0) return LANDMARKS
  if (team.phase === 1) return FINALS.slice(2 * index, 2 * index + 2)
  if (team.phase === 2) return TECHNIQUES.filter((_, i) => i !== index)
  return []
}
function blocker(f: Frame, s: Side, site: number) {
  return !f.heroes[s].hp
    ? say('Await return', '等待复活')
    : f.basin!.sites[site]?.contested
      ? say('Contested', '据点争夺中')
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
    if (p.owner !== s || p.vacant || !own(v, s, p.site) || (!all && p.site !== i)) continue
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
        : p.kind === 'barracks'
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

export function catalog(f: Frame, s: Side, i: number, tab: Tab, swap = -1): Row[] {
  if (i === ALL_SITES || tab === 'service') return services(f, s, i)
  const v = f.basin!,
    team = v.teams[s],
    era = team.era,
    site = v.sites[i]
  const old = swap >= 0 ? v.buildings[swap] : undefined
  if (!own(v, s, i) || (site && !town(site))) return []
  const here = structuresAt(v, s, i),
    full = here.length >= plotLimit(i, era)
  const plots = choices(v, s, false, swap)
  const common = blocker(f, s, i)
  const check = common || (!team.available && !reusesWorker(f, s, old) ? t('noCrew') : '')
  const make = (action: WorksOrder['action'], slot = -1) => ({ works: worksOrder(v, i, action, slot) })
  const possible = (p?: Plot) =>
    check || (p?.blocked && t(p.blocked)) || (!p ? say('Plot blocked', '地块受阻') : '')
  if (tab === 'tech') {
    const pending = v.buildings.find((p) => p.owner === s && !p.vacant && techLevel(p.kind) > team.phase)
    const level = team.phase + 1,
      need = roman[level]
    const allowed = i < 0 || keyVillage(site) || site.name === 'outpost'
    const waiting = workingTech(v, s) < team.phase
    const name = [say('Family', '主系'), say('Branch', '分支'), say('Technique', '辅修')][team.phase]
    return techOptions(v, s).map((k) => {
      const at = plots.find((p) => p.action === k && p.target === i)
      const underway = pending?.kind === k
      const selected = team.pending?.action === k && team.pending.target === i && team.commitAt > f.tick
      const reason = selected
        ? say('Selected', '已选定')
        : !allowed
          ? say('Camp, village or outpost only', '仅限主营、村庄或哨所')
          : era < level
            ? say('Requires era ', '需要时代 ') + need
            : pending
              ? join(siteName(v, pending.site), t(pending.kind))
              : waiting
                ? say('Repair prior landmark', '先修复已有地标')
                : possible(at)
      const rule = join(
        name + say(' locks in ', '锁定倒计时 ') + COMMIT_TICKS / 60 + t('sec'),
        counter(k),
        team.phase < 2 && say('New units after training', '训练后获得新兵种'),
      )
      return {
        site: i,
        key: k,
        art: k,
        title: t(k),
        category: name,
        point: underway ? pending : at,
        badge: underway ? status(pending) : era < level ? need : detail(k).split(' · ')[0],
        benefit: detail(k),
        hint: underway
          ? join(siteName(v, pending.site), status(pending))
          : selected
            ? say('Change or cancel before lock', '锁定前可改选或取消')
            : rule,
        button: !reason
          ? (team.commitAt ? say('Change to ', '改选') : say('Choose ', '选定')) + t(k)
          : underway
            ? locate()
            : reason,
        task: reason ? undefined : { project: projectOrder(v, i, k) },
        state: reason ? (underway ? 'progress' : 'locked') : 'ready',
        existing: underway ? v.buildings.indexOf(pending) : undefined,
        active: underway && occupied(pending) ? pending : undefined,
        duration: k,
      }
    })
  }
  const rows: Row[] = []
  for (const [j, k] of ECONOMY.entries()) {
    if (site?.name === 'keep' && k !== 'gate' && k !== 'tower') continue
    const built = here.find((p) => p.kind === k)
    if (built && old) continue
    const slot = built ? v.buildings.indexOf(built) : -1
    const canEdit = built && editable(v, s, slot) && !common
    const need = j >= 3 && k !== 'gate' && !era
    const at = plots.find((p) => p.target === i && p.action === k)
    const remaining = at?.blocked === 'unsafe' && team.maintenance.blocked?.[padId(i, k)]
    const lock = remaining ? safeIn(remaining) : ''
    const reason = need
      ? say('Requires era II', '需要时代 II')
      : full && !old
        ? fullText(i, era)
        : lock || possible(at)
    const service = built && (!built.hp || occupied(built) || built.hp < built.max || built.down > 0)
    const hint = old
      ? join(
          say('Lose ', '失去') + t(old.kind),
          online(old) ? lossText(f, s, old.kind, old) : say('Clear this plot', '清理该地块'),
          gateCost(old),
        )
      : built
        ? occupied(built)
          ? join(status(built), stalled(built))
          : join(hp(built), say('1 per site', '每处限一座'))
        : need
          ? say('Requires era II', '需要时代 II')
          : full
            ? fullText(i, era)
            : lock
              ? say(`Rebuild after ${SAFE_SECONDS}s clear`, `安全保持 ${SAFE_SECONDS} 秒后可重建`)
              : description(f, s, k)
    rows.push({
      site: i,
      key: k,
      art: k,
      title: t(k),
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
        : need
          ? 'II'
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
            ? say('Replace or remove', '改建或拆除')
            : common || say('Unavailable', '暂不可用')
        : reason || (old ? say('Replace with ', '替换为') : say('Build ', '建造')) + t(k),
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
      badge: t(old.kind),
      state: 'alert',
      category: say('Demolish', '拆除'),
      benefit: online(old) ? lossText(f, s, old.kind, old) : t(old.kind),
      hint: join(say('Free 1 slot', '腾出 1 个名额'), gateCost(old)),
      point: old,
      button: ok ? say('Remove ', '拆除') + t(old.kind) : common,
      task: ok ? make('removePlot', swap) : undefined,
    })
  }
  return rows
}
