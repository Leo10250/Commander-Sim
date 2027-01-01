import type { WorksOrder, Assignment, BasinView, Kind, ProjectOrder, Plot, Weapon } from './content'

export type Side = 0 | 1
export type Vec = { x: number; y: number }
export type Pair<T> = [T, T]
export const ARMIES = [0, 40, 100, 250] as const
export type Army = (typeof ARMIES)[number]
export type Kingdoms = 'peace' | 'war'
export type ArmySetting = { size: Army; growth?: true; expedition?: true; kingdoms?: Kingdoms }
export function validArmy(size: Army, growth: unknown, legacy?: unknown, expedition?: unknown, kingdoms?: unknown) {
  if (kingdoms !== undefined && (expedition !== true || (kingdoms !== 'peace' && kingdoms !== 'war'))) return false
  if (expedition !== undefined) return expedition === true && growth === true && size === 40 && legacy === undefined
  if (legacy !== undefined) return false
  return ARMIES.includes(size) && (growth === undefined || (growth === true && size === 40))
}
export const STEP = 1 / 60
export const RETURN_TIME = 30
export const WAVE_PERIOD = 20
export const REPLACEMENT_DELAY = 18
export const reserveSize = (n: number) => Math.floor(n / 2)
export const waveLimit = (n: number) => Math.ceil(n * 0.15)
export const TROOP_SIEGE_DAMAGE = 9
export const HERO_HP = 600
export const SOLDIER_HP = 48
export const CAMP_HP = 3000
export const RUN_SPEED = 205
export const MARCH_SPEED = 60
export const DASH = 128
export const CAMP_RADIUS = 66
export const SIEGE_RADIUS = 132
export const CLASSIC_FIELD = { width: 8600, height: 7600 } as const
export const BORDERLANDS_FIELD = { width: 10240, height: 9216 } as const
// Keep the shared object alive when the host or viewer changes maps.
export const FIELD: { width: number; height: number } = { ...CLASSIC_FIELD }
export const MID = { x: FIELD.width / 2, y: FIELD.height / 2 }
export const CAMPS: Pair<Vec> = [
  { x: 210, y: MID.y },
  { x: FIELD.width - 210, y: MID.y },
]
export const TILT = 0.81
export const ORDERS = ['follow', 'hold', 'charge'] as const
export type Order = (typeof ORDERS)[number]
export const guardRadius = (size: number) => Math.ceil(Math.sqrt(size) * 13.6 + 54)
export const BRACE = 0.8
export const SIDES = [0, 1] as const

export const CD = { bash: 3, rush: 6, horn: 20, dash: 0.36 }
export const STAMINA = { heavy: 20, dash: 25, guard: 10, parry: 15, regen: 25 }
export const MOVES = {
  light: { wind: 0.1, recovery: 0.22, reach: 69, arc: 2.12, damage: 54, push: 10 },
  heavy: { wind: 0.47, recovery: 0.46, reach: 102, arc: 3.46, damage: 126, push: 68 },
  bash: { wind: 0.05, recovery: 0.25, reach: 61, arc: 2.34, damage: 26, push: 45 },
  rush: { wind: 0.68, recovery: 0.49, reach: 224, arc: 0, damage: 102, push: 40 },
}
export const CHARGE_TIME = 0.32
// A tap lifts the weapon immediately. Only a sustained press previews a heavy.
export const CHARGE_PREVIEW = 0.16
export const LIGHT_VS_ARMOR = 30
export const AXE = { wind: 0.8, reach: 86, arc: 1.95, damage: 64, push: 36 }
export const carriesAxe = (slot: number) => slot % 7 === 3
export type Chop = { slot: number; dir: number; time: number }
export const RUSH_WIDTH = 30
export const PARRY = 0.17
export type Strike = keyof typeof MOVES
export type Action = Strike | 'idle' | 'dash' | 'block' | 'stagger' | 'windup' | 'dead'
export const isStrike = (act: Action): act is Strike => Object.hasOwn(MOVES, act)
export const isWinding = (a: Fighter) => isStrike(a.act) && a.time < (a.wind ?? MOVES[a.act].wind)

// Held controls are repeated over the wire. Edges are consumed once, even if the
// key is pressed and released within the same simulation step.
export const Button = { attack: 1, block: 2, dash: 4, bash: 8, rush: 16, horn: 32 } as const
export type Input = {
  dx: number
  dy: number
  aim: number | null
  ground?: Vec
  held: number
  press: number
  auto: boolean
  order?: Order
  style?: { life: number; style: import('./content').BashStyle }
  pin?: boolean
  interact?: boolean
  edit?: number
  editSerial?: number
  expect?: Pick<Plot, 'action' | 'target' | 'replaces'> & { raised?: number; serial?: number; pier?: Side; landing?: number }
  lineage?: import('./content').Lineage
  awaken?: import('./content').Legend
  invoke?: true
  discover?: import('./content').FindOrder
  project?: ProjectOrder
  works?: WorksOrder
  dispatch?: Assignment | true
  recallAll?: boolean
}
export const neutral = (): Input => ({ dx: 0, dy: 0, aim: null, held: 0, press: 0, auto: false })
export const facing = (a: Vec, b: Vec) => Math.atan2(b.y - a.y, b.x - a.x)
export const dist2 = (a: Vec, b: Vec) => (b.x - a.x) ** 2 + (b.y - a.y) ** 2
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
export const foe = (s: Side): Side => (s === 0 ? 1 : 0)
export const sign = (s: Side) => (s === 0 ? 1 : -1)
// River banks keep their west/east indexing even when the red army starts
// in the west or both homelands share a bank.
export const homeBank = (s: Side): Side => CAMPS[s].x < MID.x ? 0 : 1
export const homeSign = (s: Side) => sign(homeBank(s))
export function bounds(duel: boolean) {
  const x = duel ? MID.x - 448 : 34
  const y = duel ? MID.y - 330 : 34
  return { x, y, right: duel ? MID.x + 448 : FIELD.width - x, bottom: duel ? MID.y + 330 : FIELD.height - y }
}

export function hits(a: Vec, angle: number, b: Vec, move: Strike, radius = 0) {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const along = dx * Math.cos(angle) + dy * Math.sin(angle)
  if (move === 'rush') {
    const cross = dy * Math.cos(angle) - dx * Math.sin(angle)
    return along >= -radius && along <= MOVES.rush.reach + radius && Math.abs(cross) <= RUSH_WIDTH + radius
  }
  const spec = MOVES[move]
  const d = Math.hypot(dx, dy)
  return d <= spec.reach + radius && along >= d * Math.cos(spec.arc / 2) - radius
}

export function inChop(a: Vec, angle: number, b: Vec) {
  return dist2(a, b) <= AXE.reach ** 2 && Math.cos(facing(a, b) - angle) >= Math.cos(AXE.arc / 2)
}

export type Fighter = Vec & {
  /** On the far side of the pass. The expedition owns health and inputs. */
  away?: true
  life: number
  side: Side
  /** Personal campaign progress remains with the captain on either seat. */
  growth?: number
  talents?: number
  battleMarks?: number
  look?: number
  hp: number
  stamina: number
  act: Action
  time: number
  dir: number
  moving: boolean
  bash: number
  rush: number
  horn: number
  dash: number
  // Final simulation tick on which a second, free dash may begin.
  echoUntil?: number
  buff: number
  parry:number
  invuln: number
  back: number
  // A possessed infantry slot is omitted from its army until released.
  slot: number
  order: Order
  orderTick: number
  post: Vec | null
  kills: number
  downs: number
  lastDeath?: Vec
  hurt: number
  chain: number
  weapon?: Weapon
  kind?: Kind
  /** Seconds before the inherited body can begin the next primary action. */
  reload?: number
  stun?: number
  wind?: number
  turning?: boolean
  guide?: Vec & { target: boolean; radius: number }
  failure?: 'capacity' | 'patient' | 'blocked'
}

export type Unit = Vec & {
  guard?: boolean
  kind?: Kind
  group?: number
  busy?: boolean
  trained?: boolean
  veteran?:number
  covered?:boolean
  recovering?:boolean
  offline?: boolean
  hp: number
  dir: number
  swing: number
  hurt: number
  moving: boolean
}

export type FxKind =
  | Strike
  | 'chop'
  | 'parry'
  | 'guard'
  | 'break'
  | 'evade'
  | 'hit'
  | 'dash'
  | 'cleave'
  | 'horn'
  | 'defeat'
  | 'return'
  | 'fall'
  | 'interrupt'
  | 'siege'
  | 'tired'
  | 'perfect'
export type Effect = Vec & {
  kind: FxKind; side: Side; dir: number; amount: number
  moment?: 'egg' | 'hatched' | 'grown' | 'blades' | 'drum' | 'pledge' | 'council' | 'crowned' | 'company' | 'defended' | 'raid'
}
// Player actions survive a skipped state packet without competing with ambient fire.
export const RELEASE_TICKS = 14
export const RELEASE_LIMIT = 8
export const VARIANTS = ['arrow', 'pierce', 'shot', 'heal', 'shell', 'charge', 'spell', 'slam', 'ram', 'thrust', 'shove', 'impact', 'slash'] as const
export const CONTACTS = ['hit', 'block', 'wall', 'miss', 'heal', 'launch', 'evade', 'parry'] as const
export type Release = Vec & {
  round: number
  side: Side
  seq: number
  tick: number
  slot: number
  serial: number
  variant: (typeof VARIANTS)[number]
  kind?: Kind
  dir: number
  endX: number
  endY: number
  outcome: (typeof CONTACTS)[number]
  amount: number
  radius?: number
  arc?: number
  through?: Vec[]
  secondary?: Vec
  /** Bit 0 spends a riposte, bit 1 a rally. Contact points are optional on a miss. */
  technique?: 1 | 2 | 3
  riposte?: Vec
}
export type Outcome = Side | 'draw' | null
// Brief, local-only feedback for blows landed by the player's own weapon.
// A defeated victim may be gone by the time the next snapshot is drawn.
export type Contact = Vec & {
  dir: number
  force: 'light' | 'heavy' | 'shield' | 'arrow' | 'blade'
  killed: boolean
  mob?: import('./content').Creature
  troop?: Kind
  id?: number
  hard?: boolean
}
export type Summary = {
  partner?: Fighter
  /** Life IDs for the local campaign camera. A replacement can reuse a slot. */
  friendlyLives?: number[]
  contacts?: Contact[]
  protocol: number
  ack: import('./delivery').Acknowledgement
  tick: number
  round: number
  basin?: BasinView
  size: Army
  growth?: true
  heroes: Pair<Fighter>
  count: Pair<number>
  reserves: Pair<number>
  wave: Pair<number>
  chops: Pair<Chop | null>
  camps: Pair<number>
  exposed: Pair<boolean>
  outcome: Outcome
  releases: Release[]
  fx: Effect[]
}
export type Frame = Summary & { armies: Pair<Unit[]>; soloGrowth?: true; visiting?: true }
export const clock = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds) % 60).padStart(2, '0')

export function movementFactor(hero: Fighter) {
  switch (hero.act) {
    case 'dash':
    case 'stagger':
    case 'dead':
      return 0
    case 'heavy':
    case 'rush':
      return 0.17
    case 'block':
      return 0.55
    case 'windup':
    case 'light':
    case 'bash':
      return 0.79
    default:
      return 1
  }
}
