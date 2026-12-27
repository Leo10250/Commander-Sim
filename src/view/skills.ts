import { techniques } from '../game/discoveries'
import {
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
  splashBuilding,
  splashHero,
  splashTroop,
  duelPower,
  cooldown,
  recovery,
  SKILLS as rule,
  strikePower,
  structureFactor,
  hitLimit,
  hornInterval,
  type Skill,
} from '../game/skillRules'
import { attackShape, bodyAction } from '../game/weapons'
import { activeTechnique } from '../game/map'
import type { TeamView } from '../game/content'
import { t } from '../i18n'
import { join, pct, say } from './insight'
import {
  bodyCard,
  bodyLock,
  failedAction,
  primaryVerb,
  rankDetails,
  reloadText,
  shove,
  timeLeft,
} from './combatCard'
import { combatArt, combatIcon } from './combatIcons'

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
const reach = (n: number) => say('Reach ', '距离 ') + n
const shot = (h: Fighter) => !h.back && h.weapon === 'bow'
function label(id: Skill, h: Fighter) {
  switch (id) {
    case 'attack':
      if (h.back && h.kind) return primaryVerb(h.kind)
      return shot(h) ? say('Shoot', '射击') : t(id)
    case 'horn':
      return say('Horn', '号角')
    case 'rush':
      return say('Rush', '突进')
    case 'bash':
      return shove(h) ? say('Shove', '推击') : say('Bash', '盾击')
    default:
      return t(id)
  }
}
export function skillState(id: Skill, h: Fighter, tick: number, team?: TeamView, lock = '') {
  const primary = id === 'attack' && !!h.back
  const cd = id === 'attack' ? (primary ? (h.reload ?? 0) : 0) : id === 'block' ? 0 : h[id]
  const absent = !h.hp || (!!h.back && (id === 'rush' || id === 'horn'))
  const interrupted = id !== 'horn' && h.act === 'stagger'
  const loaded = id === 'rush' && !!team?.asset && team.assetSlot < 0 && !h.back
  const extra = id === 'attack' && !!team && !h.back && team.rageUntil > tick
  const charging = id === 'horn' && team && team.horn < 100
  const tired = id === 'dash' && h.stamina < STAMINA.dash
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
    if ((id === 'horn' && h.buff) || extra) corner = '↑'
    else if (loaded) corner = '×1'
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
  } else if (id === 'attack' && h.act === 'windup' && !h.back) {
    state = 'charging'
    const power = Math.min(1, h.time / CHARGE_TIME)
    fill = 1 - power
    const light = h.stamina < STAMINA.heavy
    reason = light
      ? say('Light only · Need ', '只能轻击 · 重击需要 ') + STAMINA.heavy + ' ' + t('stamina')
      : say('Heavy ', '重击蓄力 ') + pct(power)
    badge = light ? 'ϟ' + STAMINA.heavy : pct(power)
  } else if (tired || cd) {
    state = cd ? 'cooling' : 'tired'
    if (tired) reason = say('Need ', '需要 ') + STAMINA.dash + say(' stamina', ' 点体力')
    else reason = primary ? reloadText(h) : say('Cooldown ', '冷却中 ') + ct(cd) + t('sec')
    badge = !cd ? 'ϟ' + STAMINA.dash : primary ? timeLeft(cd) : ct(cd)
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
  const shape = attackShape(h, move),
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
    say('Windup ', '前摇 ') + secs(attackShape(h, move).wind),
    say('Recovery ', '后摇 ') + secs(recovery(h, move, team)),
  )
export function describe(id: Skill, f: Frame, s: Side) {
  const h = f.heroes[s],
    team = f.basin?.teams[s],
    gear = h.back ? undefined : team?.plan
  const specialty = gear?.specialty
  const cd = cooldown(id, h, team)
  const recharge = join(free(), say('Cooldown ', '冷却 ') + secs(cd))
  const rank = team && gear ? t('rank') + ' ' + (team.mastery + 1) : ''
  const factor = structureFactor(h, shot(h))
  const info = (k: Strike) => attackLine(h, f.tick, k, team)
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
      const name = h.back && h.kind ? t(h.kind) : gear ? join(t(gear.weapon), rank) : say('Duel', '单挑')
      const first = join(
        name,
        free(),
        team &&
          (ranged
            ? say('First target', '命中首个目标')
            : h.kind === 'pike'
              ? say('Thrust', '刺击')
              : say('Sweep', '横扫')),
      )
      const heavy = h.back
        ? say('No heavy attack. Use Q to interrupt.', '士兵只能普通攻击，无法蓄力。按 Q 可打断。')
        : join(say('Hold ', '长按 ') + secs(CHARGE_TIME), STAMINA.heavy + ' ' + t('stamina'), info('heavy'))
      const bonus =
        specialty === 'berserker'
          ? join(
              t(specialty),
              say('Heavy hit heals ', '重击命中恢复 ') + rule.rageHeal,
              say('Heavy damage +', '重击伤害 +') + pct(rule.ragePower - 1) + ' / ' + secs(rule.rageTime),
            )
          : ''
      return [
        first,
        join(say('Tap', '轻按'), attackLine(h, f.tick, 'light', team, body?.power)),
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
            say('Tap vs hero ', '轻击对统帅 ') + duelPower(strikePower(h, 'light', team, f.tick)),
          team && say('Before defenses', '减免前伤害'),
        ),
        bonus,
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
        ),
        join(
          say('Parry cooldown ', '招架冷却 ') + secs(cd),
          h.parry > 0 && say('Remaining ', '剩余 ') + secs(+h.parry.toFixed(1)),
        ),
        say(
          'Parry staggers a melee attacker. Distant shooters stay mobile. Guard still works during parry cooldown.',
          '招架能使近战敌人陷入硬直，远处的射手不受影响。招架冷却时仍可格挡。',
        ),
      ]
    case 'dash':
      return [
        say(
          'Dodge in your movement direction or toward your aim while still.',
          '沿移动方向闪避，静止时朝瞄准方向闪避。',
        ),
        join(reach(DASH), secs(rule.dodgeTime), say('Invulnerable ', '无敌 ') + secs(rule.evade)),
        join(STAMINA.dash + ' ' + t('stamina'), say('Cooldown ', '冷却 ') + secs(cd)),
        specialty === 'assassin' ? join(t(specialty), say('Shorter cooldown', '冷却缩短')) : '',
        !!team ? say('Pass infantry. Solid walls stop the dodge.', '可穿过步兵，无法穿过实体城墙。') : '',
      ]
    case 'bash':
      return [
        shove(h)
          ? say('Push back nearby enemies even while J recharges.', '推开近敌，J 冷却时也可使用。')
          : '',
        join(recharge, rank),
        info('bash'),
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
    case 'horn':
      return team
        ? [
            join(recharge, secs(rule.hornDuration), say('Charge ', '蓄能 ') + pct(team.horn / 100)),
            say('Fight and parry to charge. Requires 100%.', '战斗与招架可充能，达到 100% 后可用。'),
            join(
              say('Army attack interval −', '全军攻击间隔缩短 ') + pct(1 - hornInterval(team)),
              say('Movement unchanged', '移速不变'),
            ),
            specialty === 'warlord'
              ? join(
                  t(specialty),
                  say('Active regulars +', '未休整普通兵恢复 +') + rule.hornHeal,
                  say('Radius ', '半径 ') + rule.hornRadius,
                )
              : '',
            h.buff ? join(t('horn'), secs(Math.ceil(h.buff))) : '',
          ]
        : []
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
  private me: Side
  private frame?: Frame
  private pinned = -1
  private hover = -1
  private focus = -1
  private lastSelection = 0
  private toggle: HTMLButtonElement
  constructor(root: HTMLElement, me: Side) {
    this.box = root.querySelector('#skill-info')!
    this.me = me
    this.toggle = root.querySelector('[data-act=inspect]')!
    this.toggle.onclick = () => this.key('KeyI')
    this.items = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-skill]'), (el, i) => {
      el.onpointerenter = () => {
        this.hover = i
        this.show()
      }
      el.onpointerleave = () => {
        this.hover = -1
        this.show()
      }
      el.onfocus = () => {
        this.focus = i
        this.show()
      }
      el.onblur = () => {
        this.focus = -1
        this.show()
      }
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
  close() {
    this.pinned = this.hover = this.focus = -1
    this.show()
  }
  key(code: string) {
    const n = this.items.length
    if (code === 'Escape' && !this.box.hidden) this.close()
    else if (code === 'KeyI') {
      if (this.pinned >= 0) this.close()
      else this.pinned = this.hover >= 0 ? this.hover : this.focus >= 0 ? this.focus : this.lastSelection
    } else if (this.pinned >= 0 && (code === 'ArrowLeft' || code === 'ArrowRight')) {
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
    this.box.hidden = i < 0 || !f
    this.toggle.setAttribute('aria-pressed', String(this.pinned >= 0))
    for (let j = 0; j < this.items.length; j++) this.items[j].el.classList.toggle('inspect', i === j)
    if (!f || i < 0) return
    if (this.lastSelection !== i || this.box.dataset.life !== String(f.heroes[this.me].life)) {
      this.box.scrollTop = 0
      this.box.dataset.life = String(f.heroes[this.me].life)
    }
    this.lastSelection = i
    const [id, key] = buttons[i],
      h = f.heroes[this.me]
    const status = skillState(id, h, f.tick, f.basin?.teams[this.me], bodyLock(f, this.me))
    const lines = describe(id, f, this.me).filter(Boolean)
    const plan = f.basin?.teams[this.me].plan
    const kit =
      this.pinned >= 0 && !h.back && plan
        ? `<div class="skill-gear">${join(t(plan.weapon), t(plan.armor), t(plan.specialty))}</div>`
        : ''
    const team = f.basin?.teams[this.me]
    const loaded = id === 'rush' && team?.asset && team.assetSlot < 0 && !h.back
    const heading = loaded
      ? t(team.research.loaded ?? team.asset!)
      : id === 'attack' || (id === 'bash' && shove(h))
        ? label(id, h)
        : t(id)
    const mastery =
      this.pinned >= 0 && team
        ? '<aside class="skill-rank">' +
          (h.back ? say('On return · ', '回归后生效 · ') : '') +
          rankDetails(team).join('<br>') +
          '</aside>'
        : ''
    const help =
      this.pinned >= 0
        ? say('← → Browse · I or Esc to close', '← → 切换 · I 或 Esc 关闭')
        : say('I to pin and browse · Esc to close', '按 I 固定并切换 · Esc 关闭')
    const pointer = id === 'attack' ? say(' / Left-click', ' / 鼠标左键') : ''
    const html = `<header><strong><kbd>${keyName(key)}</kbd>${pointer} ${heading}</strong><em>${status.reason}</em>${kit}</header>${lines.map((line) => '<p>' + line + '</p>').join('')}${mastery}<footer>${help}</footer>`
    if (html !== this.box.dataset.key) {
      this.box.dataset.key = html
      this.box.innerHTML = html
    }
  }
  update(f: Frame) {
    this.frame = f
    const h = f.heroes[this.me],
      team = f.basin?.teams[this.me]
    const lock = bodyLock(f, this.me)
    for (const { id, el, art, badge, corner, name, shade } of this.items) {
      const state = skillState(id, h, f.tick, team, lock)
      const title = label(id, h)
      if (el.dataset.state !== state.state) el.dataset.state = state.state
      if (el.getAttribute('aria-disabled') !== String(state.locked))
        el.setAttribute('aria-disabled', String(state.locked))
      if (name.textContent !== title) name.textContent = title
      const desc = join(
        title,
        id === 'rush' &&
          !!team?.asset &&
          team.assetSlot < 0 &&
          !h.back &&
          t(team.research.loaded ?? team.asset),
        state.reason,
      )
      if (el.getAttribute('aria-label') !== desc) el.setAttribute('aria-label', desc)
      const symbol = combatIcon(id, h)
      if (art.dataset.icon !== symbol) {
        art.dataset.icon = symbol
        art.innerHTML = combatArt(symbol)
      }
      if (badge.textContent !== state.badge) badge.textContent = state.badge
      if (corner.textContent !== state.corner) corner.textContent = state.corner
      el.classList.toggle('active', state.inUse)
      shade.style.transform = 'scaleY(' + state.fill.toFixed(2) + ')'
    }
    if (!this.box.hidden) this.show()
  }
}
