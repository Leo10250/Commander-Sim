import { techniques } from '../game/discoveries'
import { currentOrder } from './foundingText'
import { readyJ } from '../game/mastery'
import {
  CHARGE_PREVIEW,
  CHARGE_TIME,
  DASH,
  PARRY,
  STAMINA,
  type Frame,
  type Side,
  type Fighter,
  type Strike,
} from '../game/model'
import {
  dashStats,
  splashBuilding,
  splashHero,
  splashTroop,
  duelPower,
  canEcho,
  canRallyStrike,
  cooldown,
  recovery,
  SKILLS as rule,
  strikePower,
  structureFactor,
  hitLimit,
  hornInterval,
  type Skill,
} from '../game/skillRules'
import { fieldHealth, healAmount } from '../game/vitals'
import { dashCost, hornAid, hornHeal, parryHeal } from '../game/talents'
import { attackShape, bodyAction } from '../game/weapons'
import { activeTechnique } from '../game/map'
import { localStarfall, STARFALL_REACH } from '../game/wilderness'
import type { TeamView } from '../game/content'
import type { PassBattle } from '../game/passBattle'
import { t } from '../i18n'
import { join, pct, say } from './insight'
import {
  bodyCard,
  bodyLock,
  dashEcho,
  dashName,
  dashPerk,
  failedAction,
  primaryVerb,
  rankDetails,
  reloadText,
  shove,
  timeLeft,
} from './combatCard'
import { combatArt, combatIcon } from './combatIcons'
import { weaponIcon } from './heroWeapon'
import { itemIcon } from './treasureArt'
import { artifactIcon } from './ancient'
import { description, itemName } from './treasureText'
import { badge as trailBadge } from './trailBadges'
import { BashPicker, bashName, bashRange, type SubmitStyle } from './bashStyle'

function warDrum(f:Frame, side:Side) {
  const q=f.basin?.frontier?.horde
  return side===0 && !!q?.stolen && !f.basin?.journey?.partnerDrum && q.mountain!==undefined
}

const touch = globalThis.matchMedia?.('(pointer:coarse)')
const buttons: [Skill, string][] = [
  ['attack', 'J'],
  ['block', 'K'],
  ['dash', 'Space'],
  ['bash', 'Q'],
  ['rush', 'E'],
  ['horn', 'R'],
]
const secs = (n: number) => Number(n.toFixed(3)) + t('sec')
const ct = (n: number) => String(n >= 10 ? Math.ceil(n) : Math.ceil(n * 10) / 10)
const keyName = (k: string) => (k === 'Space' ? t('space') : k)
const dm = (n: number) => n + say(' damage', ' 伤害')
const free = () => say('No stamina cost', '不消耗体力')
const reach = (n: number) => say('Reach ', '距离 ') + bashRange(n)
const shot = (h: Fighter) => !h.back && h.weapon === 'bow'
function label(id: Skill, h: Fighter, team?: TeamView) {
  switch (id) {
    case 'attack':
      if (h.back && h.kind) return primaryVerb(h.kind)
      return shot(h) ? say('Shoot', '射击') : t(id)
    case 'dash':
      if (h.back || !team?.mastery) return t(id)
      return canRallyStrike(team) ? say('Spin', '旋风斩')
        : canEcho(team) ? say('Double', '二段冲刺') : say('Slash', '冲刺斩')
    case 'horn':
      return say('Horn', '号角')
    case 'rush':
      if (!h.back && team?.asset && team.assetSlot<0) {
        if (team.research.loaded === 'earthbreak') return say('Quake rush', '地裂突进')
        if (team.asset === 'relic') return say('Spell rush', '法术突进')
        if (team.asset === 'device') return say('Ward rush', '结界突进')
        if (team.asset === 'emitter') return say('Beam rush', '光束突进')
      }
      return say('Rush', '突进')
    case 'bash':
      if (h.hp && !h.back && team?.bashStyle && team.bashStyle !== 'standard') return bashName(team.bashStyle)
      return shove(h) ? say('Shove', '推击') : say('Bash', '盾击')
    default:
      return t(id)
  }
}
function primed(id: Skill, h: Fighter, tick: number, team?: TeamView) {
  if (id !== 'attack' || !team) return
  const flags = readyJ(h, team, tick)
  if (!flags) return
  const riposte = !!(flags & 1),
    rally = !!(flags & 2)
  const left = (until: number) => ct((until - tick) / 60) + t('sec')
  return {
    corner: rally ? (riposte ? '↪+1' : '+1') : '↪',
    reason: join(
      riposte && say('Riposte ', '反击 ') + left(team.riposte!),
      rally && say('Rally strike ', '集结一击 ') + left(team.rallyStrike!),
    ),
  }
}
export function skillState(id: Skill, h: Fighter, tick: number, team?: TeamView, lock = '') {
  const primary = id === 'attack' && !!h.back
  const echo = id === 'dash' ? dashEcho(h, tick) : 0
  const cd = id === 'attack' ? (primary ? (h.reload ?? 0) : 0) : id === 'block' || echo ? 0 : h[id]
  const absent = !h.hp || (!!h.back && (id === 'rush' || id === 'horn'))
  const interrupted = id !== 'horn' && h.act === 'stagger'
  const loaded = id === 'rush' && !!team?.asset && team.assetSlot < 0 && !h.back
  const extra = id === 'attack' && !!team && !h.back && team.rageUntil > tick
  const strike = primed(id, h, tick, team)
  const charging = id === 'horn' && team && team.horn < 100
  const tired = id === 'dash' && !echo && h.stamina < dashCost(h)
  const inUse =
    !absent &&
    (id === 'attack'
      ? ['light', 'windup', 'heavy'].includes(h.act)
      : id === 'horn'
        ? h.buff > 0
        : h.act === id)
  const locked = !!(absent || interrupted || lock || charging || tired)
  let corner = ''
  if (!absent) {
    if (strike) corner = strike.corner
    else if ((id === 'horn' && h.buff) || extra) corner = '↑'
    else if (loaded) corner = '×' + (team.spoils?.length || 1)
    else if (id === 'block' && h.parry > 0) corner = '↻'
  }

  // A body can keep reloading through guard, a committed impact or a
  // stagger. Show the real remaining time even while execution is locked.
  let fill = 0
  if (cd > 0) {
    const total = primary && h.kind ? bodyAction(h.kind, team).period : cooldown(id, h, team)
    fill = total ? Math.min(1, cd / total) : 0
  } else if (charging) fill = 1 - team.horn / 100

  let state = 'ready'
  let reason = say('Ready', '就绪')
  let badge = ''
  if (absent) {
    state = 'locked'
    reason = !h.hp ? t('waitingReturn') : say('Commander only', '限统帅使用')
    badge = '×'
  } else if (interrupted || lock) {
    state = 'locked'
    reason = lock || say('Staggered', '硬直中')
    badge = primary && cd ? timeLeft(cd) : '×'
  } else if (id === 'attack' && h.act === 'windup' && h.time >= CHARGE_PREVIEW && !h.back) {
    state = 'charging'
    const power = Math.min(1, h.time / CHARGE_TIME)
    fill = 1 - power
    const light = h.stamina < STAMINA.heavy
    reason = light
      ? say('Light only · Need ', '只能轻击 · 重击需要 ') + STAMINA.heavy + ' ' + t('stamina')
      : say('Heavy ', '重击蓄力 ') + pct(power)
    badge = light ? 'ϟ' + STAMINA.heavy : pct(power)
  } else if (echo) {
    state = 'boost'
    reason = join(dashPerk(2), timeLeft(echo))
    badge = ct(echo)
    corner = '×2'
  } else if (tired || cd) {
    state = cd ? 'cooling' : 'tired'
    if (tired) reason = say('Need ', '需要 ') + dashCost(h) + say(' stamina', ' 点体力')
    else reason = primary ? reloadText(h) : say('Cooldown ', '冷却中 ') + ct(cd) + t('sec')
    badge = !cd ? 'ϟ' + dashCost(h) : primary ? timeLeft(cd) : ct(cd)
  } else if (primary && h.failure) {
    reason = failedAction(h)
  } else if (charging) {
    state = 'charging'
    reason = say('Charge ', '蓄能 ') + pct(team.horn / 100)
    badge = Math.floor(team.horn) + '%'
  } else if (loaded) {
    state = 'loaded'
    reason = say('One use', '可用一次')
    badge = '×1'
  } else if (strike) {
    state = 'boost'
    reason = strike.reason
  } else if (extra) {
    state = 'boost'
    reason = say('Empowered', '已强化')
    badge = '↑'
  } else if (inUse) {
    state = 'active'
    reason = say('Active', '生效中')
  }
  return { state, reason, badge, corner, fill, inUse, locked }
}
function attackLine(h: Fighter, tick: number, move: Strike, team?: TeamView, power?: number) {
  const shape = attackShape(h, move, team?.bashStyle),
    amount = power ?? strikePower(h, move, team, tick)
  const limit = hitLimit(h, move)
  const lane = shape.lane
  return join(
    dm(amount),
    reach(shape.reach),
    lane ? say('Width ', '宽度 ') + lane * 2 : Math.round((shape.arc * 180) / Math.PI) + '°',
    !!team && limit > 1 && '≤' + limit + say(' targets', ' 个目标'),
  )
}
const burst = (n: number, building: boolean) =>
  join(
    say('Troops ', '士兵 ') + Math.round(splashTroop(n)),
    say('Hero ', '统帅 ') + splashHero(n),
    building && say('Buildings ', '建筑 ') + splashBuilding(n),
  )
const wind = (h: Fighter, move: Strike, team?: TeamView) =>
  join(
    say('Windup ', '前摇 ') + secs(attackShape(h, move, team?.bashStyle).wind),
    say('Recovery ', '后摇 ') + secs(recovery(h, move, team)),
  )
function riposteHint(team?: TeamView) {
  return !team?.mastery
    ? ''
    : join(
        say('Riposte', '反击'),
        say('Tap J within ', '招架或闪避来袭后 ') +
          secs(rule.riposteTime) +
          say(' of parrying or dodging a hit', ' 内轻击'),
        say('Push first ground soldier +', '击退首名地面士兵，距离 +') + rule.ripostePush,
      )
}
function rallyHint(h: Fighter, team?: TeamView) {
  if (!team || !canRallyStrike(team)) return ''
  const bonus = pct(rule.rallyScale - 1)
  return join(
    say('Rally strike', '集结一击'),
    say('First light J during R', '号角期间首次轻击'),
    say('Hit a ground soldier to catch one more for ', '击中地面士兵后可再命中一名，造成 ') +
      pct(rule.rallyPower) +
      say(' damage', ' 伤害'),
    h.weapon === 'bow'
      ? say('Pierce within range', '射程内穿透')
      : h.weapon === 'spear'
        ? say('Reach +' + bonus + ' for extra hit', '追击距离 +' + bonus)
        : say('Arc +' + bonus + ' for extra hit', '追击角度 +' + bonus),
  )
}
export function describe(id: Skill, f: Frame, s: Side) {
  const h = f.heroes[s],
    team = f.basin?.teams[s],
    gear = h.back ? undefined : team?.plan
  const specialty = gear?.specialty
  const cd = cooldown(id, h, team)
  const recharge = join(free(), say('Cooldown ', '冷却 ') + secs(cd))
  const rank = team && gear ? t('rank') + ' ' + (team.mastery + 1) : ''
  const factor = structureFactor(h, shot(h))
  const opening = !!f.basin?.journey?.opening && s === 0
  const power = (k: Strike) => strikePower(h, k, team, f.tick, opening)
  const info = (k: Strike) => attackLine(h, f.tick, k, team, power(k))
  if (!h.hp) return [t('waitingReturn')]
  if (h.back && (id === 'rush' || id === 'horn'))
    return [
      say('Only your commander can use this.', '所接管的士兵无法使用。'),
      t('returns') + ' ' + secs(Math.ceil(h.back)),
    ]
  switch (id) {
    case 'attack': {
      const body =
        h.back && h.kind
          ? bodyAction(h.kind, team, !!f.basin && !!activeTechnique(f.basin, s), h.hp)
          : undefined
      if (body && h.kind && body.attack !== 'melee') return bodyCard(h.kind, body)
      const ranged = shot(h)
      const blade=!s && !h.back ? f.basin?.journey?.hoard.worn.weapon : undefined
      const name = h.back && h.kind ? t(h.kind) : gear ? join(blade?itemName(blade):t(gear.weapon), rank) : t('duel')
      const first = join(
        name,
        free(),
        team &&
          (ranged
            ? say('First target', '命中首个目标')
            : h.kind === 'pike' || h.weapon === 'spear'
              ? say('Straight jab', '直刺')
              : say('Swing', '挥砍')),
      )
      const heavy = h.back
        ? say('No heavy attack. Use Q to interrupt.', '士兵只能普通攻击，无法蓄力。按 Q 可打断。')
        : join(say('Hold ', '长按 ') + secs(CHARGE_TIME), STAMINA.heavy + ' ' + t('stamina'), info('heavy'))
      const bonus =
        specialty === 'berserker'
          ? join(
              t(specialty),
              say('Heavy hit heals ', '重击命中恢复 ') + healAmount(h,rule.rageHeal),
              say('Heavy damage +', '重击伤害 +') + pct(rule.ragePower - 1) + ' / ' + secs(rule.rageTime),
            )
          : ''
      return [
        first,
        blade ? description(blade,h) : '',
        !h.back && team?.crown ? say('Crown of Blades · Tap to fire straight. Hold for a wide fan.', '万剑王冠 · 轻按射出飞剑，长按扇形齐射。') : '',
        join(say('Tap', '轻按'), attackLine(h, f.tick, 'light', team, body?.power ?? power('light'))),
        wind(h, 'light', team),
        heavy,
        h.back
          ? ''
          : join(
              wind(h, 'heavy', team),
              ranged ? say('Pierces', '穿透') : say('Interrupts casts', '打断施法'),
            ),
        join(
          team && factor !== 1 && say('Structures ×', '建筑伤害 ×') + factor,
          !!team &&
            !h.back &&
            say('Tap vs hero ', '轻击对统帅 ') + duelPower(power('light')),
          team && say('Before defenses', '减免前伤害'),
        ),
        bonus,
        !h.back ? riposteHint(team) : '',
        !h.back ? rallyHint(h, team) : '',
        !h.back && team?.mastery
          ? say(
              'Auto also uses these openings. A miss spends the charge.',
              '自动攻击也会消耗招式，挥空后不返还。',
            )
          : '',
      ]
    }
    case 'block':
      return [
        say(
          'Face the hit. Hold to guard. Attacks from behind bypass it.',
          '面向来袭方向并持续按住格挡，背后的攻击无法挡住。',
        ),
        join(
          say('Up to ', '每次最多 ') + STAMINA.guard + ' ' + t('stamina'),
          say('Guard breaks when exhausted', '体力不足会破防'),
        ),
        join(
          say('Parry during the first ', '起手招架窗口 ') + secs(PARRY),
          '+' + STAMINA.parry + ' ' + t('stamina'),
          !!parryHeal(h) && '+' + parryHeal(h) + say(' HP',' 生命'),
        ),
        join(
          say('Parry cooldown ', '招架冷却 ') + secs(cd),
          h.parry > 0 && say('Remaining ', '剩余 ') + secs(+h.parry.toFixed(1)),
        ),
        say(
          'Parry staggers a melee attacker. Distant shooters stay mobile. Guard still works during parry cooldown.',
          '招架能使近战敌人陷入硬直，远处的射手不受影响。招架冷却时仍可格挡。',
        ),
        !h.back ? riposteHint(team) : '',
      ]
    case 'dash': {
      const level = h.back ? 0 : team?.mastery ?? 0
      const spin = team && !h.back && canRallyStrike(team)
      return [
        say(
          'Dodge in your movement direction or toward your aim while still.',
          '沿移动方向闪避，静止时朝瞄准方向闪避。',
        ),
        join(reach(DASH), secs(rule.dodgeTime), say('Invulnerable ', '无敌 ') + secs(rule.evade)),
        level ? join(
          say('On landing', '落地时') + ' ' + dashPerk(spin ? 3 : 1),
          say('Radius ', '半径 ') + bashRange(dashStats(h,!!spin).reach),
          dm(dashStats(h,!!spin).power),
          say('65% vs heroes', '对统帅造成 65% 伤害'),
        ) : '',
        team && !h.back && canEcho(team) ? say('Press Space again within 1s for a free dash.', '1 秒内再按空格，免费二段冲刺。') : '',
        join(dashCost(h) + ' ' + t('stamina'), say('Cooldown ', '冷却 ') + secs(cd)),
        specialty === 'assassin' ? join(t(specialty), say('Shorter cooldown', '冷却缩短')) : '',
        !!team ? say('Pass infantry. Solid walls stop the dodge.', '可穿过步兵，无法穿过实体城墙。') : '',
        !h.back ? riposteHint(team) : '',
      ]
    }
    case 'bash':
      return [
        shove(h)
          ? say('Push back nearby enemies even while J recharges.', '推开近敌，J 冷却时也可使用。')
          : '',
        join(recharge, rank),
        join(team && !h.back && bashName(team.bashStyle ?? 'standard'), info('bash')),
        wind(h, 'bash', team),
        say(
          'Knock back and interrupt windups. Armored rushes and tank charges resist the interrupt.',
          '击退并打断蓄力。无法打断霸体突进或坦克冲锋。',
        ),
        team
          ? join(
              say('Troop stun ', '士兵眩晕 ') + secs(rule.bashStun),
              say('Prioritizes casters', '优先打断施法者'),
            )
          : '',
        specialty === 'guardian'
          ? join(
              t(specialty),
              say('Ward radius ', '屏障半径 ') + rule.wardRadius,
              secs(rule.wardTime),
              say('Troop damage taken −', '士兵减伤 ') + pct(1 - rule.wardTroop),
              say('Commander −', '统帅减伤 ') + pct(1 - rule.wardHero),
            )
          : specialty === 'assassin'
            ? join(t(specialty), say('Brief invulnerability ', '短暂无敌 ') + secs(rule.evade))
            : '',
      ]
    case 'rush': {
      const asset = team?.assetSlot === -1 ? team.asset : null
      const discovery = team?.research.loaded
      const enhancement =
        discovery === 'arsenal' || discovery === 'earthbreak' ? techniques[discovery] : undefined
      const loot =
        asset && enhancement && discovery
          ? join(
              t(discovery),
              say('Next E only', '仅下次 E'),
              secs(enhancement.wind),
              'length' in enhancement
                ? reach(enhancement.length) + ' × ' + enhancement.radius * 2
                : say('Radius ', '半径 ') + enhancement.radius,
              burst(enhancement.power, true),
            )
          : asset && (asset === 'emitter' || asset === 'relic' || asset === 'device')
            ? join(
                t(asset),
                say('Next E only', '仅下次 E'),
                asset === 'device'
                  ? join(say('Ward radius ', '屏障半径 ') + rule.deviceRadius, secs(rule.deviceTime))
                  : join(
                      secs(rule.stolenWind),
                      asset === 'emitter'
                        ? reach(rule.emitterReach) + ' × ' + rule.emitterWidth * 2
                        : say('Radius ', '半径 ') + rule.relicRadius,
                      burst(rule.stolenPower, true),
                    ),
              )
            : ''
      const aim =
        asset === 'emitter'
          ? say('Beam follows aim', '沿瞄准方向发射')
          : asset === 'device' && discovery !== 'earthbreak'
            ? say('Ward at your feet', '在脚下生成护盾')
            : say('First target or end of reach', '落在首个命中目标或攻击最远点')
      return [
        loot && join(loot, aim),
        team?.spoils && team.spoils.length>1
          ? say('Next in line · ','后续突进 · ')+team.spoils.slice(1,4).map(item=>t(item)).join(' → ')+
            (team.spoils.length>4?' +'+(team.spoils.length-4):'')
          : '',
        join(recharge, rank),
        loot ? join(say('Plus', '同时施放'), t('rush'), info('rush')) : info('rush'),
        wind(h, 'rush', team),
        join(
          say('Advance up to ', '最多前进 ') + rule.rushSteps * rule.rushStep,
          say('Resists bash · Can be parried', '免疫盾击打断 · 可被招架'),
        ),
        specialty === 'ranger'
          ? join(
              t(specialty),
              say('Trap radius ', '陷阱半径 ') + rule.trapRadius,
              secs(rule.trapTime),
              burst(rule.trapPower, false),
              say('Troop stun ', '士兵眩晕 ') + secs(rule.trapStun),
            )
          : '',
      ]
    }
    case 'horn': {
      const count = localStarfall(f.basin, s)
      const order=currentOrder(f,s)
      return team
        ? [
            order?join(order.name,order.effect):'',
            order&&f.basin?.journey?.heart?.coronation?.kind==='orcHunter'?
              say('You fire the first volley with your hunters. If no one is wounded, the horn waits up to 8s.','你与猎手一同射出第一轮箭矢。若无伤员，号角会等待最多 8 秒。'):
              order&&f.basin?.journey?.heart?.coronation?.kind==='healer'?
                say('Shields block one hit for 1.6s. Garden medics spend one dose.','护盾在 1.6 秒内抵挡一次攻击。医圃医师消耗一剂药。'):'',
            join(recharge, secs(rule.hornDuration), say('Charge ', '蓄能 ') + pct(team.horn / 100)),
            count ? join(
              say('Each horn calls up to ', '每次吹响号角最多召唤 ') + count + say(' meteors on enemy groups', ' 颗陨星轰击敌群'),
              reach(STARFALL_REACH),
            ) : '',
            warDrum(f,s)
              ? say('Old Mountain charges the spot where you beat the drum. Dodge out of the circle. Recharges automatically.', '古山巨象冲向击鼓位置。闪出圆圈躲避践踏。战鼓自动充能。')
              : say('Fight and parry to charge. Requires 100%.', '战斗与招架可充能，达到 100% 后可用。'),
            join(
              say('Army attack interval −', '全军攻击间隔缩短 ') + pct(1 - hornInterval(team)),
              say('Movement unchanged', '移速不变'),
            ),
            hornHeal(h) ? say('Restore ','自身恢复 ') + hornHeal(h) + say(' HP',' 生命') : '',
            specialty === 'warlord' || hornAid(h)
              ? join(
                  specialty === 'warlord' && t(specialty),
                  say('Active regulars +', '未休整普通兵恢复 +') + (hornAid(h) + (specialty === 'warlord' ? rule.hornHeal : 0)),
                  say('Radius ', '半径 ') + rule.hornRadius,
                )
              : '',
            h.buff ? join(t('horn'), secs(Math.ceil(h.buff))) : '',
            rallyHint(h, team),
            canRallyStrike(team)
              ? say(
                  'Walls, front shields, commanders and major units stop the extra hit.',
                  '追击无法穿过城墙、正面盾牌、统帅或大型单位。',
                )
              : '',
          ]
        : []
    }
  }
}
export function skillMarkup(army: boolean) {
  return buttons
    .slice(0, army ? 6 : 5)
    .map(
      ([id, key]) =>
        `<button class="skill" data-skill="${id}" aria-describedby="skill-info"><span class="skill-art"></span><span class="shade"></span><b></b><i></i><span class="skill-name"></span><kbd>${keyName(key)}</kbd></button>`,
    )
    .join('')
}

export class SkillBar {
  private items: {
    id: Skill
    el: HTMLButtonElement
    art: HTMLElement
    badge: HTMLElement
    corner: HTMLElement
    shade: HTMLElement
    name: HTMLElement
  }[]
  private box: HTMLElement
  private header: HTMLElement
  private copy: HTMLElement
  private picker: BashPicker
  private me: Side
  private frame?: Frame
  private pinned = -1
  private hover = -1
  private focus = -1
  private lastSelection = 0
  private toggle: HTMLButtonElement
  private extra?: HTMLButtonElement
  constructor(root: HTMLElement, me: Side, send: SubmitStyle = () => {}) {
    this.box = root.querySelector('#skill-info')!
    this.me = me
    // Dynamic cooldown text must not replace a button under a held pointer.
    this.box.innerHTML =
      `<nav class="skill-browse" aria-label="${t('inspectSkills')}">
        <button type="button" data-browse="ArrowLeft" aria-label="${say('Previous skill','上个技能')}">‹</button>
        <button type="button" data-browse="Escape">${say('Close','关闭')}</button>
        <button type="button" data-browse="ArrowRight" aria-label="${say('Next skill','下个技能')}">›</button>
      </nav><header></header><div class="bash-picker" hidden></div><div class="skill-copy"></div>`
    for (const button of this.box.querySelectorAll<HTMLButtonElement>('[data-browse]'))
      button.onclick = () => this.key(button.dataset.browse!)
    this.header = this.box.querySelector('header')!
    this.copy = this.box.querySelector('.skill-copy')!
    this.picker = new BashPicker(
      this.box.querySelector('.bash-picker')!,
      (to) => {
        if (to !== 'open') {
          this.key(to === 'prev' ? 'ArrowLeft' : 'ArrowRight')
          return
        }
        this.pinned = buttons.findIndex(([name]) => name === 'bash')
        this.show()
      },
      send,
    )
    this.toggle = root.querySelector('[data-act=inspect]')!
    this.toggle.onclick = () => this.key('KeyI')
    this.items = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-skill]'), (el, i) => {
      this.bindHelp(el, i)
      return {
        id: buttons[i][0],
        el,
        art: el.querySelector('.skill-art')!,
        badge: el.querySelector('b')!,
        corner: el.querySelector('i')!,
        shade: el.querySelector('.shade')!,
        name: el.querySelector('.skill-name')!,
      }
    })
  }
  private bindHelp(el: HTMLButtonElement, i: number) {
    el.onpointerenter = event => {
      if (event.pointerType === 'touch') return
      this.hover = i
      this.show()
    }
    el.onpointerleave = () => { this.hover = -1; this.show() }
    el.onfocus = () => {
      if (touch?.matches && !el.matches(':focus-visible')) return
      this.focus = i
      this.show()
    }
    el.onblur = () => { this.focus = -1; this.show() }
  }
  // A chapter can supply a spell with its own input and cooldown rules.
  addSpell(el: HTMLButtonElement) {
    this.extra = el
    this.toggle.before(el)
    this.bindHelp(el, this.items.length)
  }
  close() {
    this.pinned = this.hover = this.focus = -1
    this.show()
  }
  key(code: string) {
    const n = this.items.length + (this.extra ? 1 : 0)
    if (code === 'Escape' && !this.box.hidden) this.close()
    else if (code === 'KeyI') {
      if (this.pinned >= 0) this.close()
      else this.pinned = this.hover >= 0 ? this.hover : this.focus >= 0 ? this.focus : this.lastSelection
    } else if (this.pinned >= 0 && this.picker.keydown(code)) return true
    else if (this.pinned >= 0 && (code === 'ArrowLeft' || code === 'ArrowRight')) {
      this.pinned = (this.pinned + n + (code === 'ArrowRight' ? 1 : -1)) % n
    } else if (this.pinned >= 0 && (code === 'PageUp' || code === 'PageDown')) {
      this.box.scrollBy(0, this.box.clientHeight * (code === 'PageUp' ? -0.65 : 0.65))
      return true
    } else return false
    this.show()
    return true
  }
  private show() {
    const i = this.pinned >= 0 ? this.pinned : this.focus >= 0 ? this.focus : this.hover
    const f = this.frame
    // Exploration uses the hotbar, but home-only style choices and
    // artifacts cannot be changed from inside the pass.
    this.box.hidden = i < 0 || !f || !!f.basin?.journey?.pass?.expedition
    this.toggle.setAttribute('aria-pressed', String(this.pinned >= 0))
    for (let j = 0; j < this.items.length; j++) this.items[j].el.classList.toggle('inspect', i === j)
    this.extra?.classList.toggle('inspect', i === this.items.length)
    if (!f || this.box.hidden) {
      this.picker.clear()
      this.box.removeAttribute('data-picker')
      this.box.removeAttribute('data-pinned')
      return
    }
    const pinned = this.pinned >= 0
    if (
      this.lastSelection !== i ||
      this.box.dataset.life !== String(f.heroes[this.me].life) ||
      pinned !== this.box.hasAttribute('data-pinned')
    ) {
      this.box.scrollTop = 0
      this.box.dataset.life = String(f.heroes[this.me].life)
    }
    this.box.toggleAttribute('data-pinned', pinned)
    this.box.setAttribute('role', pinned ? 'region' : 'tooltip')
    if (pinned) this.box.setAttribute('aria-label', t('inspectSkills'))
    else this.box.removeAttribute('aria-label')
    this.lastSelection = i
    if (this.extra && i === this.items.length) {
      this.picker.clear()
      this.box.removeAttribute('data-picker')
      const { heading, status, help } = this.extra.dataset
      this.content(`<strong>${heading}</strong><em>${status}</em>`,
        `<p>${help}</p><footer>${pinned ? say('← → Browse · I or Esc to close','← → 切换 · I 或 Esc 关闭') : say('I to pin and browse','按 I 固定并切换')}</footer>`)
      return
    }
    const [id, key] = buttons[i],
      h = f.heroes[this.me]
    const team = f.basin?.teams[this.me]
    const picker = pinned && !!team && !h.back && !!h.hp && h.slot < 0 && f.outcome === null
    this.box.toggleAttribute('data-picker', picker && id === 'bash')
    if (picker) this.picker.show(f, this.me, id === 'bash')
    else this.picker.clear()
    const status = skillState(id, h, f.tick, team, bodyLock(f, this.me))
    const lines = describe(id, f, this.me).filter(Boolean)
    const pass = f.basin?.journey?.pass
    if (id === 'attack' && !this.me && !h.back && h.slot < 0 && pass?.log?.outcome === 'won')
      lines.unshift(pass.charged
        ? say('Forgeheart ready · Your next strike releases a shockwave.', '熔炉之心已就绪 · 下一击释放冲击波。')
        : say('Forgeheart · Time a perfect guard with K to recharge your shockwave.', '熔炉之心 · 按 K 完美格挡，为冲击波充能。'))
    const plan = f.basin?.teams[this.me].plan
    const worn = !this.me && !h.back ? f.basin?.journey?.hoard.worn : undefined
    const armor = worn?.armor
    if(armor && (id==='rush' && armor==='gale' || id==='dash' && armor==='ghost' || id==='bash' && armor==='tide'))
      lines.unshift(join(itemName(armor),description(armor,h)))
    const kit =
      this.pinned >= 0 && !h.back && plan
        ? `<div class="skill-gear">${join(worn?.weapon?itemName(worn.weapon):t(plan.weapon), armor?itemName(armor):t(plan.armor), t(plan.specialty))}</div>`
        : ''
    const loaded = id === 'rush' && team?.asset && team.assetSlot < 0 && !h.back
    const order=id==='horn'&&currentOrder(f,this.me)
    const heading = order?order.name:id === 'horn' && warDrum(f,this.me) ? say('War drum', '战鼓')
      : id === 'horn' && localStarfall(f.basin, this.me)
      ? say('Starfall Horn', '陨星号角')
      : loaded
      ? t(team.research.loaded ?? team.asset!)
      : id === 'dash' && team?.mastery && !h.back
        ? dashName(team)
      : id === 'attack' || (id === 'bash' && shove(h))
        ? label(id, h)
        : t(id)
    const mastery =
      this.pinned >= 0 && team
        ? '<aside class="skill-rank">' +
          (h.back ? say('On return · ', '回归后生效 · ') : '') +
          rankDetails(team).join('<br>') +
          (team.adventurer ? '<br>' + say('Field recovery up to ', '野外回复上限 ') + fieldHealth(h) +
            say(' HP. Rest in a safe town to heal fully.', ' 生命。到安全城镇可完全恢复。') : '') +
          '</aside>'
        : ''
    const help = pinned
      ? picker && id === 'bash'
        ? say('← → Skill · ↑ ↓ Style · Esc close', '← → 切换技能 · ↑ ↓ 选择招式 · Esc 关闭')
        : say('← → Browse · I or Esc to close', '← → 切换 · I 或 Esc 关闭')
      : id === 'bash' && team && !h.back
        ? say('I to compare Bash styles', '按 I 比较盾击招式')
        : say('I to pin and browse · Esc to close', '按 I 固定并切换 · Esc 关闭')
    const pointer = id === 'attack' && !touch?.matches ? say(' / Left-click', ' / 鼠标左键') : ''
    const header = `<strong><kbd>${keyName(key)}</kbd>${pointer} ${heading}</strong><em>${status.reason}</em>${kit}`
    const copy = `${lines.map((line) => '<p>' + line + '</p>').join('')}${mastery}<footer>${help}</footer>`
    this.content(header,copy)
  }
  private content(header:string,copy:string) {
    if (header !== this.header.dataset.key) {
      this.header.dataset.key = header
      this.header.innerHTML = header
    }
    if (copy !== this.copy.dataset.key) {
      this.copy.dataset.key = copy
      this.copy.innerHTML = copy
    }
  }
  update(f: Frame, expedition?:PassBattle) {
    if (this.frame && this.frame.round !== f.round) {
      this.close()
      this.lastSelection = 0
    }
    this.frame = f
    const h = f.heroes[this.me],
      team = f.basin?.teams[this.me]
    const lock = bodyLock(f, this.me)
    for (const { id, el, art, badge, corner, name, shade } of this.items) {
      const state = skillState(id, h, f.tick, team, lock)
      const drum = id === 'horn' && !expedition && warDrum(f,this.me)
      const order=id==='horn'&&!expedition&&currentOrder(f,this.me)
      const surge = id === 'attack' && !this.me && !h.back && h.slot < 0 &&
        (expedition ? !!expedition.siege?.charged : !!f.basin?.journey?.pass?.charged)
      if (id === 'attack') el.classList.toggle('forgeheart', surge)
      const title = surge ? say('Surge', '震击') : order?order.name:drum ? say('Drum', '战鼓') : id === 'horn' && !expedition && localStarfall(f.basin, this.me)
        ? say('Starfall', '陨星号角') : label(id, h, team)
      if (el.dataset.state !== state.state) el.dataset.state = state.state
      if (el.getAttribute('aria-disabled') !== String(state.locked))
        el.setAttribute('aria-disabled', String(state.locked))
      if (name.textContent !== title) name.textContent = title
      const desc = join(
        id === 'bash' &&
          team &&
          !!h.hp &&
          !h.back &&
          team.bashStyle !== undefined &&
          team.bashStyle !== 'standard' &&
          t('bash'),
        title,
        id === 'rush' &&
          !!team?.asset &&
          team.assetSlot < 0 &&
          !h.back &&
          join(t(team.research.loaded ?? team.asset), state.corner),
        state.reason,
      )
      if (el.getAttribute('aria-label') !== desc) el.setAttribute('aria-label', desc)
      const symbol = drum ? 'drum' : combatIcon(id, h)
      const blade=id==='attack' && !this.me && !h.back ? f.basin?.journey?.hoard.worn.weapon : undefined
      const prize=id==='rush' && !h.back && team?.assetSlot===-1 ? team.asset : null
      const growing=id==='attack'&&!h.back&&h.growth!==undefined&&h.weapon
      const key=growing ? (blade??growing)+'/'+h.growth : prize ? team!.research.loaded??prize : blade??symbol
      if (art.dataset.icon !== key) {
        art.dataset.icon = key
        art.innerHTML = growing ? weaponIcon(growing,h.growth!,blade) : prize ? artifactIcon(prize,team!.research.loaded) :
          blade ? itemIcon(blade) : symbol==='drum' ? trailBadge(2) : combatArt(symbol)
      }
      if (badge.textContent !== state.badge) badge.textContent = state.badge
      if (corner.textContent !== state.corner) corner.textContent = state.corner
      el.classList.toggle('active', state.inUse)
      shade.style.transform = 'scaleY(' + state.fill.toFixed(2) + ')'
    }
    if (!this.box.hidden) this.show()
  }
}
