import { CARE, hospital, recoversMajor, services, treats, type Facility } from '../game/care'
import { TYPES, type MajorAction, type Kind, type Structure } from '../game/content'
import { dist2, type Frame, type Side } from '../game/model'
import { t, zh } from '../i18n'

const servicesText: Record<(typeof services)[Facility], [string, string]> = {
  ordinary: ['Basic troops', '基础步兵'],
  advanced: ['Specialists, machines & majors', '进阶兵、机械与主力'],
  machine: ['Machines & tank', '机械与坦克'],
  alien: ['Alien machines & UFO', '外星机械与飞碟'],
  arcane: ['Arcane troops', '奥术部队'],
  magic: ['Casters & wizard', '施法者与巫师'],
  mythic: ['Mythic troops & dragon', '神话兵与火龙'],
  savage: ['Orcs & beasts', '兽人与野兽'],
  horde: ['Orcs & troll', '兽人与巨魔'],
  monster: ['Monsters & titan', '怪物与泰坦'],
}
const modes: Record<MajorAction, [string, string]> = {
  advance: ['In formation', '随军行动'],
  screen: ['Under cover', '掩护中'],
  reverse: ['Reversing', '正面倒退'],
  circle: ['Circling back', '盘旋回撤'],
  strafe: ['Repositioning', '横移避箭'],
  barrier: ['Barrier up', '护盾生效'],
  fallBack: ['Falling back', '回撤中'],
  brace: ['Making space', '击退追兵'],
  turn: ['Turning', '转向中'],
  windup: ['Winding up', '蓄力中'],
  exposed: ['Exposed', '破绽期'],
  aid: ['Recovering', '休整中'],
  control: ['Under your control', '由你操控'],
}
const lang = (pair: [string, string]) => pair[zh ? 1 : 0]
export const occupants = (p: Structure) => {
  const b = p.beds
  if (!b) return ''
  if (b.closed) return zh ? '休整暂停' : 'Care suspended'
  const ordinary = (zh ? '士兵床位 ' : 'Troop beds ') + b.regular + '/' + CARE.ordinary
  return (
    ordinary +
    (recoversMajor(p.kind) ? (zh ? ' · 主力 ' : ' · Major ') + Number(b.major) + '/' + CARE.major : '')
  )
}
export const careName = (k: Structure['kind']) => (hospital(k) ? lang(servicesText[services[k]]) : '')
export function careSite(f: Frame, s: Side) {
  const h = f.heroes[s]
  let distance = CARE.range ** 2,
    nearest: Structure | undefined
  for (const p of f.basin!.buildings) {
    if (!p.beds || !p.hp || p.owner !== s) continue
    const d = dist2(h, p)
    if (d > distance) continue
    distance = d
    nearest = p
  }
  return nearest
}

export function majorMode(f: Frame, s: Side, kind: Kind, hp: number) {
  const b = f.basin!,
    team = b.teams[s],
    u = f.armies[s][team.major]
  const facility = b.buildings[team.aid.post],
    mode = team.majorState.mode
  if (f.heroes[s].slot === team.major) return lang(modes.control)
  if (u?.recovering && facility?.beds?.major) {
    const eta = Math.ceil((1 - hp / TYPES[kind].hp) / CARE.majorRate)
    return (
      (zh ? '休整于' : 'Resting at ') +
      t(facility.kind) +
      (zh ? ' · 回满约 ' : ' · Full in ~') +
      Math.max(1, eta) +
      t('sec')
    )
  }
  const resting =
    team.aid.wait &&
    !u.moving &&
    b.buildings.some(
      (p) => p.owner === s && p.beds && !p.beds.closed && treats(p.kind, kind) && dist2(p, u) < CARE.range ** 2,
    )
  if (resting && mode !== 'windup' && mode !== 'exposed')
    return (zh ? '可休整还需 ' : 'Care in ') + team.aid.wait + t('sec')
  if (mode === 'advance' && team.majorState.deployed >= 0 && f.tick - team.majorState.deployed < 180)
    return zh ? '已出战' : 'Deployed'
  return lang(modes[mode])
}
export function majorService(f: Frame, s: Side) {
  const b = f.basin!,
    t = b.teams[s],
    u = f.armies[s][t.major]
  if (!u?.kind) return
  return (
    b.buildings[t.aid.post] ??
    b.buildings
      .filter((p) => p.owner === s && p.hp && p.beds && !p.beds.closed && treats(p.kind, u.kind!))
      .sort((a, c) => dist2(a, u) - dist2(c, u))[0]
  )
}
export function aidDetail(f: Frame, s: Side) {
  const b = f.basin!,
    team = b.teams[s],
    u = f.armies[s][team.major]
  const regular = b.buildings.reduce((sum, p) => sum + (p.owner === s ? (p.beds?.regular ?? 0) : 0), 0)
  const summary = zh
    ? '普通兵休整 ' + regular + ' 人 · 按 2 驻守，连续 8 秒未受击后开始恢复'
    : 'Regulars resting ' + regular + ' · 2 Hold near care · Starts after 8s without damage'
  if (!u?.kind || !TYPES[u.kind].major) return summary
  const here = majorService(f, s)
  const suggestion = here
    ? t(here.kind) + ' · ' + occupants(here) + (here.beds?.major ? ' (' + t(u.kind) + ')' : '')
    : zh
      ? '暂无安全的主力休整点'
      : 'No safe major facility'
  return summary + '<br>' + suggestion
}
