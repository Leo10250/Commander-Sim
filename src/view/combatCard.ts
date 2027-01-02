import {
  FIELD_HEAL_WINDOW,
  TYPES,
  type Ability,
  type Kind,
  type Promotion,
  type RenownSource,
  type TeamView,
} from '../game/content'
import type { Fighter, Frame, Side } from '../game/model'
import { ADVENTURE_RANKS, canEcho, canRallyStrike, RANKS, splashHero, splashShellHero, splashTroop } from '../game/skillRules'
import { healthCap, staminaCap } from '../game/vitals'
import type { bodyAction } from '../game/weapons'
import { t } from '../i18n'
import { deedName } from './deedText'
import { join, say } from './insight'
import { commitment } from './releaseAim'

const seconds = (n: number) => Number(n.toFixed(3)) + t('sec')
import { levelPower } from '../game/talents'
export const timeLeft = (n: number) => Math.ceil(n * 10) / 10 + t('sec')
export const dashEcho = (h: Fighter, tick: number) =>
  !h.back && h.hp > 0 && h.echoUntil !== undefined ? Math.max(0, h.echoUntil - tick) / 60 : 0

export function primaryVerb(kind: Kind) {
  switch (TYPES[kind].attack) {
    case 'arrow':
      return kind === 'thrower' ? say('Throw', '投掷') : say('Shoot', '射箭')
    case 'shot':
      if (kind === 'mage' || kind === 'tempest') return say('Cast', '施法')
      if (kind === 'spitter') return say('Spit', '喷毒')
      return say('Fire', '射击')
    case 'shell':
      return kind === 'catapult'
        ? say('Bombard', '抛石')
        : kind === 'siegeMage'
          ? say('Bombard', '轰击')
          : say('Bombard', '炮击')
    case 'heal':
      return say('Treat', '治疗')
    case 'ram':
      return say('Breach', '破门')
    case 'charge':
      return say('Charge', '冲撞')
    case 'spell':
      return say('Cast', '施法')
    case 'slam':
      return say('Slam', '震地')
    case 'melee':
      return kind === 'pike' ? say('Thrust', '刺击') : t('attack')
    case 'beam':
      return say('Beam', '光束')
    case 'dive':
      return say('Dive', '俯冲')
  }
}

export function shove(h: Fighter) {
  return !!(h.back && h.kind && TYPES[h.kind].attack !== 'melee')
}

export function failedAction(h: Fighter) {
  switch (h.failure) {
    case 'patient':
      return say('No patient ahead', '前方无可救治的友军')
    case 'capacity':
      return say('Field busy · Retry', '战场拥挤，请重试')
    case 'blocked':
      return say('Path blocked', '路径受阻')
    default:
      return ''
  }
}

function reminder(action: Ability) {
  switch (action) {
    case 'arrow':
    case 'shot':
      return say('First target', '命中首个目标')
    case 'spell':
    case 'shell':
      return say('Aim at ground', '瞄准地面')
    case 'heal':
      return say('Within ' + seconds(FIELD_HEAL_WINDOW) + ' of hit', '受伤后' + seconds(FIELD_HEAL_WINDOW) + '内')
    case 'ram':
      return say('Close on gates', '贴近城门')
    case 'charge':
      return say('Face the lane', '对准冲撞方向')
    case 'slam':
      return say('Get close', '靠近敌人')
    default:
      return say('Q interrupts', 'Q 可打断')
  }
}

/** Only actor-bound warnings occupy the body. An airborne shell keeps
 * flying independently, including when a new soldier is in control. */
export function bodyLock(f: Frame, s: Side) {
  const h = f.heroes[s]
  if (!h.back || !h.kind || !h.hp) return ''
  if (h.stun && h.stun > 0) return say('Stunned ', '眩晕 ') + timeLeft(h.stun)
  const zone = commitment(f, s)
  return zone ? say('Committed ', '蓄力中 ') + timeLeft(zone.left) : ''
}

/** One compact instruction next to the body and immediately above its actual J. */
export function bodyHint(h: Fighter, auto: boolean, lock = '', exposed = 0) {
  if (!h.kind || !h.hp) return say('1–3 · Give orders', '1–3 仍可指挥部队')
  const action = TYPES[h.kind].attack
  const verb = 'J ' + primaryVerb(h.kind)
  if (lock) return join(verb, lock)
  if (h.act === 'stagger') return join(verb, say('Staggered', '硬直中'))
  if (exposed > 0 && TYPES[h.kind].major) return join(verb, say('Exposed ', '破绽 ') + timeLeft(exposed))
  if (h.reload && h.reload > 0) return join(verb, reloadText(h))
  if (h.turning) return join(verb, say('Turning…', '转向中…'))
  if (h.act === 'light' && h.time < (h.wind ?? 0)) return join(verb, say('Preparing', '准备中'))
  const rejection = failedAction(h)
  if (rejection) return join(verb, rejection)
  if (auto && h.guide?.target)
    return join(
      verb,
      action === 'heal' ? say('Ally in reach', '有伤员可救治') : say('Target in reach', '目标已进入范围'),
    )
  if (auto && action === 'heal')
    return join(verb, say('Wounds ≤' + seconds(FIELD_HEAL_WINDOW) + ' old', '仅限' + seconds(FIELD_HEAL_WINDOW) + '内的新伤'))
  return join(verb, reminder(action))
}

export function reloadText(h: Fighter) {
  const action = h.kind && TYPES[h.kind].attack
  const reloading =
    (action === 'arrow' && h.kind !== 'thrower') ||
    (action === 'shell' && h.kind !== 'siegeMage') ||
    (action === 'shot' && h.kind !== 'mage' && h.kind !== 'tempest' && h.kind !== 'spitter')
  return (reloading ? say('Reload ', '装填中 ') : say('Ready in ', '冷却中 ')) + timeLeft(h.reload ?? 0)
}

function careEffect(k: Kind) {
  switch (k) {
    case 'priest':
      return say('Clears slow effects.', '同时解除减速。')
    case 'shaman':
      return say('Also speeds up attacks.', '短暂加快友军攻击。')
    case 'regenerator':
      return say('Briefly shields the patient.', '短暂保护获救友军。')
    default:
      return ''
  }
}

function tactics(k: Kind) {
  switch (TYPES[k].attack) {
    case 'arrow':
    case 'shot':
      return say(
        'Aim through a gap. Shots stop at the first enemy or barrier.',
        '对准空隙射击，命中第一个敌人或障碍物即停止。',
      )
    case 'ram':
      return say(
        'Move against a wall or gate and face it. Weak against troops.',
        '靠近并面向城墙或城门破拆，对步兵伤害较低。',
      )
    case 'shell':
      return say(
        'Aim over cover with the pointer or face the target. The shell lands on the marked spot.',
        '可越过掩体。用指针指定落点，或面向目标。炮弹落在标记处。',
      )
    case 'charge':
      return say(
        'Face a clear lane. Walls stop the charge. Keep your rear away from enemies.',
        '对准通道冲撞。城墙会挡住你，避免背对敌人。',
      )
    case 'spell':
      return say(
        'Point or face the target. Enemies can escape the marked area before impact.',
        '指向或面向目标，敌人可以在法术生效前离开标记区域。',
      )
    case 'slam':
      return say(
        'Move close and face the group. A bash can interrupt the windup.',
        '靠近并面向敌群，蓄力时可能被盾击打断。',
      )
    default:
      return ''
  }
}

/** Base values from the same definition used on release. Only delayed attacks
 * apply the area conversion, and a structure value never describes a camp. */
export function bodyCard(k: Kind, a: ReturnType<typeof bodyAction>) {
  const reach = say('Reach ', '距离 ') + a.reach
  const wind = join(
    say('Windup ', '前摇 ') + seconds(a.wind),
    a.delay > 0 && say('Impact after ', '命中延迟 ') + seconds(a.delay),
    say('Base interval ', '基础间隔 ') + seconds(a.period),
  )
  if (a.attack === 'heal')
    return [
      join(t(k), say('Up to +', '最多恢复 ') + a.power + say(' HP', ' 生命'), reach),
      say(
        'Face an ally hit in the last ' + seconds(FIELD_HEAL_WINDOW) + '. Auto picks a patient. Only a heal starts cooldown.',
        '面向' + seconds(FIELD_HEAL_WINDOW) + '内受伤的友军。自动模式会选择伤员，治疗成功才进入冷却。',
      ),
      wind,
      careEffect(k),
      say(
        'Cannot treat yourself, machines, majors or buildings. Q pushes enemies away.',
        '无法治疗自己、机械、主力单位或建筑。按 Q 推开近敌。',
      ),
    ]
  const area = ['shell', 'spell', 'slam', 'charge'].includes(a.attack)
  const shape =
    a.attack === 'charge'
      ? say('Width ', '宽度 ') + a.radius * 2
      : a.radius
        ? say('Radius ', '半径 ') + a.radius
        : a.lane
          ? say('Width ', '宽度 ') + a.lane * 2
          : ''
  const hits = area
    ? join(
        say('Troops ', '士兵 ') + Math.round(splashTroop(a.power)),
        say('Hero ', '统帅 ') + (a.attack === 'shell' ? splashShellHero(a.power) : splashHero(a.power)),
      )
    : say('Power ', '基础威力 ') + a.power
  return [
    join(t(k), reach, shape),
    tactics(k),
    wind,
    join(hits, a.breach > 0 && say('Structures ', '建筑 ') + Math.round(a.breach)),
    a.attack === 'shell'
      ? say(
          'Base values at the center. Troops at the rim take less. Camp damage is separate.',
          '以上为落点中心的基础数值。士兵越靠近边缘，伤害越低。主营伤害单独结算。',
        )
      : say('Base values before defenses.', '以上为减免前的基础数值。'),
    say('No heavy attack. K guards. Space dodges.', '无法蓄力重击。按 K 格挡，按空格闪避。'),
  ]
}

function perk(level: number) {
  switch (level) {
    case 1:
      return say('K / Space → J push', 'K/空格 → J 击退')
    case 2:
      return say('I · Choose Q', '按 I 选择 Q 招式')
    case 3:
      return say('R → J extra hit', 'R 后 J 追加一击')
    default:
      return ''
  }
}

export const rankLabel = (mastery: number) => t('rank') + ' ' + (mastery + 1)
export function dashName(rank: Pick<TeamView, 'mastery' | 'adventurer'>) {
  if (canRallyStrike(rank)) return say('Whirlwind', '旋风斩')
  if (canEcho(rank)) return say('Free 2nd dash', '免费二段冲刺')
  return say('Dash slash', '冲刺斩')
}

export function dashPerk(mastery: number, adventurer = false) {
  if(adventurer && mastery>4){
    const extra=staminaCap(mastery)-staminaCap(mastery-1)
    return extra?'+'+extra+say(' stamina',' 体力'):say('Weapon +','武器 +')+mastery*levelPower+'%'
  }
  if (adventurer && mastery === 2)
    return '+' + (staminaCap(2) - staminaCap(1)) + say(' stamina', ' 体力')
  return dashName({ mastery, adventurer: adventurer || undefined })
}

export function deedCount(team: TeamView) {
  const next = ADVENTURE_RANKS[team.mastery]
  return say('Deeds ', '功绩 ') + team.renown + (next ? '/' + next : '')
}

export function nextPerk(team: TeamView) {
  return ADVENTURE_RANKS[team.mastery] ? promotionLine(team.mastery + 1, team) : say('Max rank', '已满级')
}

export function rankProgress(team: TeamView) {
  if (team.adventurer) return deedCount(team) + ' → ' + nextPerk(team)
  const next = RANKS[team.mastery]
  return next
    ? say('Renown ', '声望 ') +
        team.renown +
        '/' +
        next +
        ' → ' +
        dashPerk(team.mastery + 1)
    : join(say('Max rank', '已满级'), say('Renown ', '声望 ') + team.renown)
}

export function sourceName(source: RenownSource) {
  switch (source) {
    case 'escort':
      return say('Merchant escort','护送商人')
    case 'strike':
      return say('Hit', '命中')
    case 'parry':
      return say('Parry', '招架')
    case 'commander':
      return say('Hero down', '击败统帅')
    case 'rescue':
      return say('Rescue', '营救')
    case 'wagon':
      return say('Wagon', '救援马车')
    case 'discovery':
      return say('Site', '占领据点')
    case 'boss':
      return say('Boss', '击败首领')
    case 'beast':
      return say('Hunt', '狩猎')
    case 'sentry':
      return say('Guard', '击败守卫')
    default:
      return deedName(source)
  }
}

function cause(a?: Promotion) {
  return a ? sourceName(a[2]) + ' +' + a[1] : ''
}

export function rankDetails(team: TeamView) {
  if (team.adventurer) {
    const rank = team.mastery
    return [
      join(rankLabel(rank), rankProgress(team)),
      rank < ADVENTURE_RANKS.length && say(
        'Earn deeds from quests, rescue, escort, loot, towns and every 4 foes. U opens your skills.',
        '任务、救援、护送、开箱、收城或每击败 4 名敌人可获功绩。按 U 学技能。',
      ),
      rank > 0 && join(
        healthCap(rank) + say(' HP', ' 生命'), staminaCap(rank) + say(' stamina', ' 体力'),
        say('Riposte', '反击'), dashPerk(canRallyStrike(team) ? 3 : 1),
        canEcho(team) && say('Free 2nd dash', '免费二段冲刺'),
        canEcho(team) && say('Q styles', 'Q 招式'),
        canRallyStrike(team) && say('Rally strike', '集结一击'),
      ),
    ].filter((line): line is string => !!line)
  }
  const earned = RANKS.slice(0, team.mastery).map((_, index) => perk(index + 1))
  return [
    join(rankLabel(team.mastery), rankProgress(team)),
    earned.length
      ? join(dashPerk(team.mastery), ...earned, cause(team.promotions?.[team.mastery - 1]))
      : say('Fight, parry or rescue to earn renown.', '战斗、招架或营救都能赢得声望。'),
  ]
}

export function promotionLine(level: number, team: TeamView) {
  if (team.adventurer)
    return join('+' + (healthCap(level) - healthCap(level - 1)) + say(' HP', ' 生命'), say('Skill +1 · U','技能点 +1 · U'))
  const trigger = cause(team.promotions?.[level - 1])
  return (trigger || rankLabel(level)) + ' ↑ ' + dashPerk(level)
}

/** Follow persistent mastery instead of the last notice. A single action may
 * cross several thresholds. First paint and reconnect show facts, no toast. */
export class Promotions {
  private round = -1
  private tick = -1
  private shown = 0
  private until = 0

  sample(round: number, tick: number, mastery: number, canAnnounce: boolean) {
    if (this.round !== round || tick < this.tick || tick - this.tick >= 90) {
      this.shown = mastery
      this.until = 0
    }
    this.round = round
    this.tick = tick
    if (!canAnnounce) {
      // Preserve queued ranks but never announce the same one twice.
      this.until = 0
      return 0
    }
    if (tick >= this.until && this.shown < mastery) {
      this.shown++
      this.until = tick + 154
    }
    return tick < this.until ? this.shown : 0
  }
}
