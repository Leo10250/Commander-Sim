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
} from '../game/content'
import { CAMPS, dist2, type Frame, type Side } from '../game/model'
import {
  buildTime,
  choices,
  editable,
  keyVillage,
  online,
  plotLimit,
  structuresAt,
  structureHealth,
  shotRange,
  workingTech,
  worksOrder,
  techLevel,
} from '../game/map'
import { layout, segmentHP } from '../game/rampart'
import { rate } from '../game/economy'
import { t, detail } from '../i18n'
import {
  effect,
  reusesWorker,
  counter,
  join,
  pct,
  lossText,
  say,
  workText,
  siteName,
  perMinute,
} from './insight'

export type Tab = 'build' | 'service' | 'tech'
export type Job = { works: WorksOrder } | { project: ProjectOrder }
export type Row = {
  key: string
  art: Building
  title: string
  badge: string
  benefit: string
  hint: string
  button: string
  task?: Job
  state?: 'live' | 'locked' | 'progress' | 'alert' | 'ready'
  existing?: number
  swap?: boolean
  service?: boolean
}
export const roman = ['I', 'II', 'III', 'IV']
export const manage = (p: Structure) => (p.kind === 'bastion' ? 'fort' : p.kind === 'fort' ? 'castle' : null)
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
  return choices(v, s, false).filter((p) => p.action === 'fort' || p.action === 'castle')
}
export function jobTime(k: Building) {
  return say('1 worker', '1 人') + ' · ' + buildTime(k) + t('sec') + say(' + travel', ' + 路程')
}
function partName(p: Structure) {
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
  return direction + (p.kind === 'gate' ? say('gate', '门') : say('wall', '墙'))
}
const hp = (p: Structure) => Math.ceil(p.hp) + ' / ' + p.max
const status = (_f: Frame, p: Structure) =>
  p.down > 0
    ? Math.ceil(p.down) + t('sec')
    : !p.hp
      ? say('Ruins', '废墟')
      : p.upgrade || p.progress < 1
        ? pct(p.work ?? p.progress)
        : p.hp < p.max
          ? pct(p.hp / p.max)
          : say('Built', '已建')
const state = (p: Structure): Row['state'] =>
  !p.hp || p.down > 0 ? 'alert' : p.upgrade || p.progress < 1 ? 'progress' : 'live'
const busy = (p: Structure) => p.hp > 0 && (!!p.upgrade || p.progress < 1)
const fullText = (i: number, era: number) =>
  i >= 0 && era < 2
    ? say('Full · +1 slot in III', '已满 · III 增加 1 个名额')
    : say('Full · Replace a building', '已满 · 可选旧建筑改建')
export function description(f: Frame, s: Side, k: Building) {
  if (k === 'barracks') return say('Train reserves', '补充预备兵')
  if (k === 'tower') return say('Automatic fire', '自动射击')
  if (k === 'training') return say('Larger army', '扩编军队')
  if (k === 'range')
    return f.basin!.teams[s].era === 0
      ? say('More bows from II', 'II 起增加弓手')
      : say('Ranged training', '远程训练')
  if (k === 'smith') return say('Faster attacks', '提高攻速')
  if (k === 'gate') return say('Enclose the site', '围墙与城门')
  return detail(k)
}
function benefit(f: Frame, s: Side, k: Building, old?: Structure) {
  if (k === 'barracks' && old && online(old)) {
    const n = f.basin!.teams[s].supply.active
    return join(description(f, s, k), '+' + rate(f.size, n) + perMinute())
  }
  if (k === 'gate') {
    const era = old?.tier ?? f.basin!.teams[s].era
    return join(
      say('Gate HP ', '城门耐久 ') + segmentHP(true, era),
      say('Wall ', '围墙 ') + segmentHP(false, era),
    )
  }
  if (old && !online(old) && ['smith', 'range', 'training'].includes(k)) {
    const elsewhere = f.basin!.buildings.some((p) => p.owner === s && p.kind === k && p !== old && online(p))
    if (elsewhere)
      return join(description(f, s, k), say('Backup only · Active elsewhere', '仅作备用 · 他处已生效'))
  }
  if (old && online(old) && ['smith', 'range', 'training'].includes(k))
    return join(description(f, s, k), say('Active · Does not stack', '生效中 · 不叠加'))
  return effect(f, s, k, true)
}
function techOptions(v: BasinView, s: Side): readonly Project[] {
  const team = v.teams[s],
    index = FAMILIES.findIndex((k) => k === team.primary)
  if (team.phase === 0) return LANDMARKS
  if (team.phase === 1) return FINALS.slice(2 * index, 2 * index + 2)
  if (team.phase === 2) return TECHNIQUES.filter((_, i) => i !== index)
  return []
}
export function catalog(f: Frame, s: Side, i: number, tab: Tab, swap = -1): Row[] {
  const v = f.basin!,
    team = v.teams[s],
    era = team.era,
    site = v.sites[i],
    old = swap >= 0 ? v.buildings[swap] : undefined
  if (!own(v, s, i) || site?.name === 'ferry') return []
  const here = structuresAt(v, s, i),
    limit = plotLimit(i, era),
    full = here.length >= limit
  const plots = choices(v, s, false, swap)
  const common = !f.heroes[s].hp
    ? say('Await return', '等待复活')
    : site?.contested
      ? say('Contested', '据点争夺中')
      : team.editing >= 0
        ? say('Cancel X first', '先按 X 取消改建')
        : ''
  const check = common || (!team.available && !reusesWorker(f, s, old) ? t('noCrew') : '')
  const make = (action: WorksOrder['action'], slot = -1) => ({ works: worksOrder(v, i, action, slot) })
  const slotTitle = (k: Building) => t(k)
  const locked = (text: string) => text || say('Unavailable', '暂不可用')
  if (tab === 'tech') {
    const pending = v.buildings.find((p) => p.owner === s && !p.vacant && techLevel(p.kind) > team.phase)
    const level = team.phase + 1,
      need = roman[level]
    const allowed = i < 0 || keyVillage(site) || site.name === 'outpost'
    const waiting = workingTech(v, s) < team.phase
    const name = [say('Family', '主系'), say('Branch', '分支'), say('Technique', '辅修')][team.phase]
    return techOptions(v, s).map((k) => {
      const at = plots.find((p) => p.action === k && p.target === i)
      const reason = !allowed
        ? say('Camp, village or outpost only', '请在主营、村庄或哨所建造')
        : era < level
          ? say('Unlocks in ', '解锁时代 ') + need
          : pending
            ? join(siteName(v, pending.site), workText(f, pending))
            : waiting
              ? say('Restore your landmark', '先修复文明地标')
              : check
      const ok = !!at && !reason
      return {
        key: k,
        art: k,
        title: t(k),
        badge: pending?.kind === k ? status(f, pending) : !ok && era < level ? need : detail(k).split(' · ')[0],
        benefit: detail(k),
        hint:
          pending?.kind === k
            ? workText(f, pending)
            : join(counter(k), join(name + say(' locks in ', '锁定倒计时 ') + COMMIT_TICKS / 60 + t('sec'))),
        button: ok
          ? join(team.commitAt ? say('Change choice', '改选') : say('Choose', '选定'), jobTime(k))
          : locked(reason),
        task: ok ? { project: { action: k, target: i } } : undefined,
        state: ok ? 'ready' : pending?.kind === k ? 'progress' : 'locked',
      }
    })
  }
  if (tab === 'build') {
    const rows: Row[] = []
    for (const [j, k] of ECONOMY.entries()) {
      if (site?.name === 'keep' && k !== 'gate' && k !== 'tower') continue
      const built = here.find((p) => p.kind === k)
      if (built && old) continue
      const slot = built ? v.buildings.indexOf(built) : -1
      const canEdit = built && editable(v, s, slot) && !common
      const need = j >= 3 && k !== 'gate' && !era
      const available = plots.some((p) => p.target === i && p.action === k)
      const reason = need ? say('Era II', '时代 II') : full && !old ? fullText(i, era) : check
      const ok = !built && available && !reason
      const service = built && (!built.hp || busy(built) || built.hp < built.max || built.down > 0)
      const hint = old
        ? join(
            say('Lose ', '失去') + t(old.kind),
            online(old) ? lossText(f, s, old.kind, old) : say('Clear this plot', '清理该地块'),
          )
        : built
          ? busy(built)
            ? workText(f, built)
            : join(hp(built), say('No upgrade', '无升级路线'))
          : need
            ? say('Requires Era II', '到时代 II 开放')
            : full
              ? fullText(i, era)
              : description(f, s, k)
      rows.push({
        key: k,
        art: k,
        title: slotTitle(k),
        benefit: benefit(f, s, k, built),
        hint,
        existing: slot >= 0 ? slot : undefined,
        swap: !!canEdit && !service,
        service: !!service,
        badge: built
          ? status(f, built)
          : need
            ? 'II'
            : !ok && full && !old
              ? say('Full', '已满')
              : buildTime(k) + t('sec'),
        state: built ? state(built) : ok ? 'ready' : 'locked',
        button: built
          ? service
            ? busy(built)
              ? say('Track worker', '查看工人进度')
              : say('View repairs', '查看修复')
            : canEdit
              ? say('Replace or remove', '改建或拆除')
              : locked(common)
          : ok
            ? join(old ? say('Replace', '替换') : say('Build', '建造'), jobTime(k))
            : locked(reason),
        task: ok ? make(k, swap) : undefined,
      })
    }
    if (old) {
      const ok = !common && editable(v, s, swap)
      rows.push({
        key: 'removePlot',
        art: old.kind,
        title: say('Remove', '拆除'),
        badge: t(old.kind),
        state: 'alert',
        benefit: lossText(f, s, old.kind, old),
        hint: say('Lose this building and free its slot', '移除建筑并腾出名额'),
        button: ok ? say('Remove ', '拆除') + t(old.kind) : locked(common),
        task: ok ? make('removePlot', swap) : undefined,
      })
    }
    return rows
  }
  const posts = v.buildings
    .map((p, slot) => ({ p, slot }))
    .filter(({ p }) => p.owner === s && p.site === i && !p.vacant)
  const rows: Row[] = []
  const candidates = posts.filter(({ p, slot }) => {
    if (p.kind !== 'wall') return true
    // Group identical sections. Repair the most damaged accessible one first.
    const q = posts
      .filter(({ p: a }) => a.kind === 'wall' && a.hp < a.max)
      .sort(
        ({ p: a }, { p: b }) =>
          Number(busy(a) || a.down > 0) - Number(busy(b) || b.down > 0) || a.hp / a.max - b.hp / b.max,
      )
    return q[0]?.slot === slot
  })
  for (const { p, slot } of candidates) {
    const next = manage(p),
      level = next === 'fort' ? 1 : 2
    const option = plots.find(
      (a) => a.target === slot && (a.action === 'mend' || a.action === 'fort' || a.action === 'castle'),
    )
    const upgrade = next && option?.action !== 'mend' && p.hp > 0 && !busy(p) ? next : null
    const action = option?.action === 'mend' ? 'mend' : upgrade
    const art = upgrade ?? p.kind
    const can = !!action && !!option && !check
    const unlock = upgrade && era < level ? say('Era ', '时代 ') + roman[level] : ''
    const need =
      p.down > 0
        ? join(t('disabled'), Math.ceil(p.down) + t('sec'))
        : busy(p)
          ? t('underway')
          : unlock
            ? join(unlock, say('required', '开放'))
            : option
              ? check
              : p.kind === 'castle'
                ? say('Max level', '已满级')
                : say('No upgrade', '无升级路线')
    const change = upgrade
      ? join(
          say('HP ', '耐久 ') + p.max + ' → ' + structureHealth(upgrade),
          say('Range ', '射程 ') + shotRange(p.kind) + ' → ' + shotRange(upgrade),
        )
      : action === 'mend'
        ? join(
            say('HP ', '耐久 ') +
              Math.ceil(p.hp) +
              ' → ' +
              (p.span === undefined ? p.max : segmentHP(p.kind === 'gate', era)),
            description(f, s, p.kind),
          )
        : benefit(f, s, p.kind, p)
    const badge = busy(p) ? status(f, p) : can && upgrade ? say('Upgrade', '可升级') : unlock || status(f, p)
    const button = can
      ? join(action === 'mend' ? t('mend') : say('Upgrade', '升级'), jobTime(art))
      : locked(need)
    const summary = upgrade
      ? join(t(p.kind) + ' → ' + t(upgrade), upgrade === 'fort' && say('Adds wings', '增加侧墙'))
      : busy(p)
        ? workText(f, p)
        : join(hp(p), p.kind === 'wall' ? join(partName(p), say('One section', '单段修复')) : partName(p))
    rows.push({
      key: 'p' + slot,
      art,
      title: partName(p),
      existing: slot,
      benefit: change,
      hint: summary,
      badge,
      button,
      state: can ? (action === 'mend' ? 'alert' : 'ready') : unlock ? 'locked' : state(p),
      task: can && action ? make(action, slot) : undefined,
    })
  }
  return rows.sort(
    (a, b) =>
      Number(!!b.task) - Number(!!a.task) ||
      Number(!!manage(v.buildings[b.existing!])) - Number(!!manage(v.buildings[a.existing!])),
  )
}
