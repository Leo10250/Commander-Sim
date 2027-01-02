import type { Recruitment } from './economy'
import type { Kingdoms, Pair, Side, Vec } from './model'

// Identity and balanced choices shared by the worker and both renderers. The
// short numeric index of a troop in this table is part of the wire protocol.
export const WEAPONS = ['sword', 'greatsword', 'axes', 'hammer', 'spear', 'bow'] as const
export const ARMORS = ['lightArmor', 'mail', 'plate'] as const
export const CLASSES = ['berserker', 'warlord', 'guardian', 'assassin', 'ranger'] as const
export const FAMILIES = ['industry', 'arcane', 'savage'] as const
export const PATHS = ['modern', 'alien', 'magic', 'mythic', 'horde', 'monster'] as const
export const ERAS = ['tribal', 'settlement', 'strongholds', 'powers'] as const
export const MILESTONES = [0, 85, 195, 335]
export const LANDMARKS = ['foundry', 'sanctuary', 'lodge'] as const
export const FINALS = ['factory', 'observatory', 'mageTower', 'roost', 'warCamp', 'lair'] as const
export const TECHNIQUES = ['plating', 'enchant', 'ferocity'] as const
export type Weapon = (typeof WEAPONS)[number]
export type Armor = (typeof ARMORS)[number]
export type Specialty = (typeof CLASSES)[number]
export type Family = (typeof FAMILIES)[number]
export type Path = (typeof PATHS)[number]
export type Lineage = Family | Path | (typeof TECHNIQUES)[number]
export type Loadout = { weapon: Weapon; armor: Armor; specialty: Specialty }
export const PROJECTS = [...LANDMARKS, ...FINALS, ...TECHNIQUES] as const
export type Project = (typeof PROJECTS)[number]
export type ProjectOrder = { action: Project; target: number; raised?: number }
export const isProject = (k: unknown): k is Project => PROJECTS.includes(k as Project)
export type Scenario = { plans: Pair<Loadout>; look?: number; otherLook?: number; seed: number; borderlands?:true; drill?: EventName; crisis?: true; intro?: boolean; growth?: true; adventure?: true; opening?: true; staged?: true; expedition?: true; kingdoms?: Kingdoms }
export const family = (path: Path) => FAMILIES[Math.floor(PATHS.indexOf(path) / 2)]
export const defaultPlan = (): Loadout => ({
  weapon: 'sword',
  armor: 'mail',
  specialty: 'guardian',
})
export function readPlan(raw: Partial<Loadout> | null | undefined): Loadout | undefined {
  if (!raw) return
  const { weapon, armor, specialty } = raw
  if (typeof raw !== 'object' || 'path' in raw || 'secondary' in raw || 'primary' in raw) return
  if (weapon && WEAPONS.includes(weapon) && armor && ARMORS.includes(armor) && specialty && CLASSES.includes(specialty))
    return { weapon, armor, specialty }
}

// A saved pre-v1 loadout may have a route. Only migrate its valid gear.
export function migratePlan(raw: Partial<Loadout> | null | undefined) {
  return readPlan({ weapon: raw?.weapon, armor: raw?.armor, specialty: raw?.specialty }) ?? defaultPlan()
}

export const ARMY_DURATION = 20 * 60
export const duration = (army: number) => (army ? ARMY_DURATION : 600)
export const archerShare = (range: boolean) => range ? 0.27 : 0.2
export const SMITH_INTERVAL = 0.9
export const BUILDER_RATE = 1.35
export const RECOVERY_TIME = 6
export const FERRY_TIME = 4
export const FIELD_HEAL_WINDOW = 4
export const COMMIT_TICKS = 90
export const extraSlots = (n: number) => Math.floor(n / 5)
export const MAJOR = ['tank', 'ufo', 'dragon', 'titan', 'wizard', 'troll'] as const
export type Job = 'line' | 'support' | 'raid' | 'engineer'
export type Ability =
  | 'melee'
  | 'arrow'
  | 'shot'
  | 'shell'
  | 'heal'
  | 'charge'
  | 'beam'
  | 'dive'
  | 'spell'
  | 'slam'
  | 'ram'
function unit(
  job: Job,
  hp: number,
  reach: number,
  damage: number,
  period: number,
  speed = 1,
  attack: Ability = 'melee',
  air = false,
  major = false,
) {
  return { job, hp, reach, damage, period, speed, attack, air, major }
}
export const TYPES = {
  warrior: unit('line', 48, 27, 14, 1.12),
  axe: unit('line', 48, 30, 16, 1.3),
  hunter: unit('raid', 42, 41, 11, 1.04, 1.04),
  archer: unit('support', 35, 224, 10, 1.84, 0.96, 'arrow'),
  shield: unit('line', 74, 26, 11, 1.22, 0.96),
  pike: unit('line', 49, 49, 14, 1.42),
  builder: unit('engineer', 40, 25, 9, 1.3),
  cavalry: unit('raid', 67, 37, 19, 1.38, 1.32),
  horseBow: unit('raid', 46, 169, 11, 1.95, 1.27, 'arrow'),
  ram: unit('engineer', 126, 41, 8, 1.95, 0.74, 'ram'),
  catapult: unit('engineer', 64, 248, 17, 4.8, 0.68, 'shell'),
  knight: unit('line', 81, 32, 18, 1.45, 0.96),
  rifle: unit('support', 40, 243, 17, 2.24, 0.92, 'shot'),
  healer: unit('engineer', 38, 144, 11, 2.3, 0.98, 'heal'),
  mage: unit('support', 41, 193, 14, 2.35, 0.98, 'shot'),
  thrower: unit('support',47,182,15,2.1,1.02,'arrow'),
  orc: unit('line', 69, 31, 19, 1.55),
  wolfRider: unit('raid', 61, 32, 16, 1.15, 1.3),
  beast: unit('line', 86, 39, 19, 1.5, 0.94),
  artillery: unit('support', 83, 286, 20, 4.8, 0.68, 'shell'),
  interceptor: unit('raid', 39, 133, 10, 1.85, 1.32, 'shot', true),
  scout: unit('raid', 40, 43, 12, 1.47, 1.4, 'melee', true),
  swarm: unit('raid', 39, 30, 12, 0.88, 1.25),
  giant: unit('line', 109, 47, 22, 2, 0.81),
  // Family and branch training share the same combat pipeline, footprint
  // and assignment model. Reach, cadence and role drive targeting.
  armored: unit('line', 68, 34, 16, 1.43, 0.96),
  gunner: unit('support', 49, 206, 9, 1.36, 0.83, 'shot'),
  outrider: unit('raid', 54, 115, 14, 1.64, 1.33, 'shot'),
  medic: unit('engineer', 43, 116, 9, 2.65, 1.03, 'heal'),
  alienGuard: unit('line', 58, 50, 14, 1.17, 1.06),
  laser: unit('support', 35, 250, 16, 2.48, 1.05, 'shot'),
  aegisDrone: unit('support', 31, 111, 7, 2.1, 1.08, 'shot', true),
  repairDrone: unit('engineer', 30, 123, 10, 2.42, 1.16, 'heal', true),
  plasma: unit('support', 59, 256, 17, 4.1, 0.86, 'shell'),
  tempest: unit('support', 39, 192, 13, 2.16, .95, 'shot'),
  spellblade: unit('line', 62, 43, 17, 1.38, 1.03),
  warder: unit('line', 76, 28, 10, 1.32, 0.89),
  veilKnife: unit('raid', 41, 32, 14, 0.93, 1.25),
  siegeMage: unit('support', 49, 221, 18, 4.55, 0.94, 'shell'),
  drakeGuard: unit('line', 62, 37, 15, 1.37, 0.97),
  fireBow: unit('support', 38, 208, 12, 2.1, 0.98, 'arrow'),
  drakeKnight: unit('line', 70, 42, 17, 1.76, 1.08),
  priest: unit('engineer', 39, 145, 12, 3.15, 0.92, 'heal'),
  fireDrake: unit('support', 44, 167, 15, 4.7, 1.02, 'shell', true),
  orcHunter: unit('support', 48, 194, 16, 1.82, 1.03, 'arrow'),
  furyAxe: unit('line', 69, 41, 18, 1.23, 1.04),
  shaman: unit('engineer', 46, 133, 10, 2.42, 1.06, 'heal'),
  demolisher: unit('engineer', 94, 49, 20, 1.67, 0.95, 'ram'),
  mutant: unit('line', 79, 39, 18, 1.33, 0.97),
  spitter: unit('support', 54, 187, 14, 1.79, 0.98, 'shot'),
  ravager: unit('raid', 77, 32, 17, 1.46, 1.11),
  regenerator: unit('engineer', 59, 134, 10, 2.36, 0.94, 'heal'),
  behemoth: unit('engineer', 135, 52, 17, 2.42, 0.76, 'ram'),
  tank: unit('line', 238, 146, 40, 4.8, 0.78, 'charge', false, true),
  ufo: unit('support', 166, 266, 38, 4.8, 1.06, 'beam', true, true),
  wizard: unit('support', 107, 227, 32, 4.1, 0.96, 'spell', false, true),
  dragon: unit('raid', 181, 205, 42, 5.2, 1.27, 'dive', true, true),
  troll: unit('line', 220, 76, 35, 3.3, 0.86, 'slam', false, true),
  titan: unit('line', 250, 96, 52, 4.2, 0.69, 'slam', false, true),
  sunwing: unit('support', 63, 202, 21, 3.2, 1.14, 'shell', true),
  stormRay: unit('raid', 54, 189, 14, 1.4, 1.34, 'shot', true),
  graveKnight: unit('line', 91, 46, 21, 1.18, 1.18),
  frostColossus: unit('line', 128, 60, 27, 1.9, 0.88),
}
export type Kind = keyof typeof TYPES
export const KINDS = Object.keys(TYPES) as Kind[]
export const kindIndex = Object.fromEntries(KINDS.map((k, i) => [k, i])) as Record<Kind, number>
export const basic = (slot: number): Kind => (slot % 7 === 3 ? 'axe' : slot % 10 === 6 ? 'hunter' : 'warrior')
export const isSupport = (kind: Kind) => TYPES[kind].job === 'support'
export const machine = (k: Kind) => k === 'tank' || k === 'artillery' || k === 'ram' || k === 'catapult' ||
  k === 'outrider' || k === 'interceptor' || k === 'plasma' || k === 'repairDrone' || k === 'aegisDrone' || k === 'ufo'
export const ranged = (kind: Kind) => TYPES[kind].reach >= 120 && TYPES[kind].attack !== 'heal'
export const majorFor = (path: Path): Kind =>
  (
    ({
      modern: 'tank',
      alien: 'ufo',
      magic: 'wizard',
      mythic: 'dragon',
      horde: 'troll',
      monster: 'titan',
    }) as const
  )[path]

export const SITE_NAMES = [
  'ashwick',
  'bramble',
  'keep',
  'ferry',
  'outpost',
  'mine',
  'smithy',
  'shrine',
  'wagon',
  'ruins',
  'den',
] as const
export type SiteName = (typeof SITE_NAMES)[number]
export const ECONOMY = ['barracks', 'range', 'tower', 'training', 'smith', 'gate'] as const
export const WORKSHOPS = ['training', 'tower', 'barracks', 'smith'] as const
export const DEFENSES = ['yard', 'bastion', 'fort', 'castle', 'wall'] as const
export const BUILDINGS = [...DEFENSES, ...ECONOMY, ...LANDMARKS, ...FINALS, ...TECHNIQUES] as const
export type Building = (typeof BUILDINGS)[number]
export const PRIZES = ['salvage', 'egg', 'emitter', 'relic', 'survivors', 'device'] as const
export type Prize = (typeof PRIZES)[number]
export const LEGENDS = ['phoenix', 'storm', 'grave', 'frost'] as const
export type Legend = (typeof LEGENDS)[number]
export const isLegend = (id: string): id is Legend => (LEGENDS as readonly string[]).includes(id)
export const LEGEND_TROOP: Record<Legend, Kind> = {
  phoenix: 'sunwing',
  storm: 'stormRay',
  grave: 'graveKnight',
  frost: 'frostColossus',
}
export const LEGEND_COOLDOWN = 20 * 60
export type RelicOffer = {
  choices: Pair<Legend>
  since: number
  source: 'ruins' | 'battle'
}
export type Legacy = Vec & { id: Legend; family?: Family; since: number; cast: number; ready: number }
export const DISCOVERIES = ['taming','arsenal','warband','lostArts','earthbreak','bloodRite'] as const
export type Find = typeof DISCOVERIES[number]
export type Unearthed = Exclude<Find,'bloodRite'>
// Positive requests point at a unique live salvage item. Negative ones
// trade the temporary aura of one specific Blood Moon.
export type FindOrder={id:number;kind:Find}
export type Research = {
  used:number
  blood:number
  until:number
  loaded:Unearthed|null
  last:Find|null
  when:number
}
export type Opportunity = {kind:Unearthed;eligible:number;until:number;studying?:true}
export const EVENTS = [
  'wolves',
  'bandits',
  'merchant',
  'blood',
  'orcs',
  'nest',
  'freeze',
  'migration',
  'storm',
  'giants',
  'invasion',
  'eruption',
  'boss',
] as const
export type EventName = (typeof EVENTS)[number]
export const BEASTS = [
  'guard',
  'wolf',
  'raider',
  'zombie',
  'caller',
  'chief',
  'invader',
  'drake',
  'saucer',
  'colossus',
  'overlord',
] as const
export type Creature = (typeof BEASTS)[number]
export const WARNINGS = [
  'volley',
  'towerShot',
  'charge',
  'beam',
  'dive',
  'shell',
  'spell',
  'slam',
  'fire',
  'trap',
  'ward',
  'bolt',
  'arrow',
  'shot',
] as const
export type HazardKind = (typeof WARNINGS)[number]
export const REWARDS = {
  survey: 8,
  watchfire: 6,
  capture: 15,
  defend: 10,
  build: 10,
  develop: 12,
  commanderDown: 10,
  production: 15,
  bossSlain: 20,
  survived: 10,
}
export const NOTICES = [
  ...(Object.keys(REWARDS) as (keyof typeof REWARDS)[]),
  'raised',
  'contested',
  'queued',
  'changedSite',
  'changedMission',
  'unsafe', 'repairFirst', 'sweepQueued', 'nothingToRepair', 'workFirst', 'workPaused', 'workResumed', 'workRemoved', 'policyChanged', 'guardChanged', 'projectCanceled',
  'editing',
  'removed',
  'editEnded',
  'choiceLocked',
  'relocated',
  'working',
  'readyTech',
  'lost',
  'repaired',
  'disabled',
  'rescue',
  'interrupted',
  'recovering',
  'recovered',
  'full',
  'noCrew',
  'bonus',
  'saved',
  'veteran',
  'pinned',
  'released',
  'sent',
  'withdrawn',
  'earnedHorn',
  'finding','uncovered','missedFind','sealed',
  'ferryGo', 'sailingNow', 'ferryLanded', 'ferryStopped',
  'wounded',
  'repelled',
  'siteReward',
  'rankUp',
  'styleSet', 'styleLocked', 'styleCombat', 'styleBusy', 'styleLife',
  'needLand',
  'noSquad',
  'occupied',
  'retrained',
  'nextEra',
  'noTarget',
] as const
export type Notice = (typeof NOTICES)[number]
export const ACTIONS = [...BUILDINGS, ...PRIZES, 'removePlot', 'sail', 'rally', 'mend', 'restart', 'claim', 'cancelClaim'] as const
// The building center orders work by identity, never by client coordinates.
export const GUARD_ORDERS = ['expedition', 'balanced', 'fortify'] as const
export const POLICY = [...GUARD_ORDERS,'returnHome','sweep','pauseWork','resumeWork','cancelWork','repairOn','repairOff','upgradeOn','upgradeOff','cancelProject'] as const
export const WORKS=[...ECONOMY,...POLICY,'fort','castle','mend','restart','rally','sail','removePlot','prioritize','skipWork'] as const
export const QUEUES = ['pass','first','auto','skip'] as const
export type Maintenance = {
  available:boolean
  auto:boolean
  improve:boolean
  paused:boolean
  queue:Partial<Record<number,typeof QUEUES[number]>>
  /** Unsafe, recently dismantled economy pads, indexed by site and type. */
  blocked?:Partial<Record<number,number>>
  /** Finds inside sealed hostile walls may have their own crew. Bits for pickup and study. */
  recovery?:Partial<Record<number,number>>
}
export type WorksOrder={
  action:typeof WORKS[number]
  /** A queue choice cannot follow a different job on the same structure. */
  purpose?:'mend'|'fort'|'castle'
  site:number
  raised:number
  slot:number
  serial:number
}
export type ActionName = (typeof ACTIONS)[number]
export type Owner = Side | -1
export type Plot = Vec & { action: ActionName; target: number; replaces?: number; blocked?: 'full' | 'noCrew' | 'occupied' | 'unsafe' | 'repairFirst' }
export const MISSIONS=['capture','guard','attack','raid','siege','return'] as const
export const SQUAD_STATES=['march','combat','capturing','garrison','returning','regroup','short'] as const
export const SQUAD_NEWS=['engaged','secured','lostSquad','raided','sacked','cleared','displaced','returned','overrun','ordered','roadOpen'] as const
export const SHARES=[10,15,30,50] as const
export type Share=typeof SHARES[number]
export type Mission=typeof MISSIONS[number]
export type Destination = Vec & {mission:Mission;site:number;post:number}
export type GoalReview = Pick<Destination, 'mission' | 'site' | 'post'> & { raised: number; serial: number }
export const PLAN_TICKS = 120
export const RAID_RETURN = { after: 180, percent: 28 }
export type MissionPlan = {
  at: number
  route: 'land' | 'walk' | 'ferry'
  terrain: number
  party: string
  endpoint: number
  posture: number
  landing: number
}
export type Assignment = Vec & {scout?:true; review?:GoalReview; plan?:MissionPlan; slot?:number; share?:Share; stamp?:number; op?:'send'|'create'|'retarget'|'reinforce'|'recall'}
export type Dispatch = Destination & {
  /** A temporary guard order at an announced storm seal. */
  seal?:number
  convoy?:number
  ironConvoy?:number
  roadPatrol?:number
  searching?:true
  /** A temporary defense or recapture, distinct from a permanent map garrison. */
  reliefTown?:number
  reclaimTown?:number
  /** A captain-led bridge watch has a rally point, but no storm magic. */
  captain?: number
  scout?: true
  banner?: { planted?: number; strike?: { at: number; chain: Vec[] } }
  landingTarget?:number
  landingSerial?:number
  postSerial?:number
  left:number; start:number; center:Vec; state:typeof SQUAD_STATES[number]; ordered:number; changed:number
}
export type SquadNews={id:number;at:number;event:typeof SQUAD_NEWS[number]; from?:number; to?:number; building?:Building}

export const MAJOR_ACTIONS = [
  'advance', 'screen', 'reverse', 'circle', 'strafe', 'barrier', 'fallBack', 'brace', 'turn',
  'windup', 'exposed', 'aid', 'control',
] as const
export type MajorAction = typeof MAJOR_ACTIONS[number]
// Times are host ticks. The renderer derives movement locally and cannot
// add a resident to the combat roster or alter the result of an evacuation.
export type Evacuation = { start: number; clear?: number }
export type Rescue = {
  side: Side
  /** The original recipient when two independent kingdoms share side zero. */
  captain?: Side
  at: number
  riders: number[]
  nearby: number
  veteran?: number
  fought: boolean
}
export const BASH_STYLES = ['standard', 'sweep', 'thrust'] as const
export type BashStyle = (typeof BASH_STYLES)[number]
export const RENOWN_SOURCES = ['strike','parry','commander','rescue','wagon','discovery','boss','beast','sentry','escort'] as const
export type DeedSource = 'quest' | 'battle' | 'cache' | 'roadRescue' | 'tradeRun' | 'stronghold' | 'hunt' | 'defense' | 'victory' | 'settlement' | 'kingdom'
export type RenownSource = (typeof RENOWN_SOURCES)[number] | DeedSource
export type Promotion = [at: number, gain: number, source: RenownSource]

export type TeamView = {
  policy?: number
  gear?: number
  alarmUntil?: number
  returningAt?: number
  returnReady?: number
  explored?: string
  surveyed?: number
  fires?:number
  sightedAt?: number
  outlook?: import('./disruption').Outlook
  raids?: import('./disruption').RaidReceipt[]
  muster?: import('./muster').MusterView
  evacuation?: Evacuation
  household?: 'wagon' | 'market'
  marketAt?: number
  candidates?: Partial<Record<number, { ready: number; nearby: number; veteran?: number }>>
  siteYields?: Partial<Record<number, import('./siteYield').SiteYield>>
  plan: Loadout
  era: number
  points: number
  primary: Family | null
  path: Path | null
  secondary: Family | null
  /** Confirmed decisions in order: civilization, branch, borrowed technique. */
  chosenAt?: number
  phase: number
  commitAt: number
  pending?: ProjectOrder
  maintenance: Maintenance
  supply: Recruitment
  aid:{post:number; wait:number; interrupt:number; restored:number}
  editing: number
  crew: number
  native: boolean
  available: boolean
  onlyHelper?: Kind
  advanceAt: number
  completion: { at: number; kind: Building; repair: boolean; site?:number; span?:number } | null
  aftermath?: EventReport
  mastery: number
  /** In the Solo adventure, renown counts unique deeds. */
  adventurer?: true
  promotions?: Promotion[]
  riposte?: number
  rallyStrike?: number
  bashStyle?: BashStyle
  styleAt?: number
  rageUntil: number
  renown: number
  horn: number
  research: Research
  crown?: import('./crown').Crown
  relic?: RelicOffer
  legend?: Legacy
  ward: number
  asset: Prize | null
  /** Field pickups carried by this expedition captain, in Rush order. */
  spoils?: Prize[]
  assetSlot: number
  major: number
  majorState:{mode:MajorAction;deployed:number;impact:number;openUntil:number;strike?:{from:Vec;to:Vec;radius:number}}
  pin: Vec | null
  pinned: number
  squads: (Dispatch | null)[]
  squadNews:SquadNews|null
  sailing:number
  ferry: number
  rally: number
  waveSite: number
  ground: number
  cap: number
  gain: keyof typeof REWARDS | null
  gainAt: number
  regrouping: boolean
  signals: {recent:number;losses:number;warned:number;critical:number;risk:number;attack:number}
  escort: boolean
  note: Notice | null
  noteAt: number
  action: ActionName | null
  focus: Plot | null
  captainKills: number
  captainRescues: number
  captainStands: number
  captures: number
  rescues: number
  parries: number
  captain: number
  captainSerial:number
  exploits: number
  first: number
  firstBow: number
}
export type Site = Vec & {
  prosperity?: number
  evacuation?: Evacuation
  rescue?: Rescue
  name: SiteName
  owner: Owner
  raising: Owner
  progress: number
  contested: boolean
  spent: boolean
  guarded?: boolean
  inside?: Pair<number>
  raisedAt?: number
}
export type Structure = Vec & {
  serial?:number
  /** Index into this site's surveyed perimeter, with 0 as the buildable gate. */
  span?: number
  /** The district spends its own materials to repair this surveyed span. */
  districtRepair?: true
  tier?: number
  kind: Building
  owner: Side
  site: number
  work?: number
  /** Remaining safety and automatic production locks in seconds. */
  clear?: number
  outage?: number
  scar?: boolean
  hp: number
  max: number
  progress: number
  down: number
  worker: number
  upgrade: Building | null
  beds?:{regular:number;major:boolean;closed:boolean}
  stalled?: boolean
  vacant?: boolean
}
export type Loot = Vec & {
  personal?: true
  offer?:Opportunity
  kind: Prize
  owner: Owner
  progress: number
  worker: number
  id: number
  expires: number
}
export type Zone = Vec & {
  // Both human captains use owner 0. Keep the caster’s seat after launch.
  captain?: Side
  player?: boolean
  brake?: boolean
  trail?: Kind
  kind: HazardKind
  owner: Owner
  source: number
  tx: number
  ty: number
  radius: number
  left: number
  total: number
}
export type Mob = Vec & {
  id: number
  kind: Creature
  hp: number
  max: number
  dir: number
  hit: number
  mark: number
  openUntil?: number
  jointUntil?: number
  militia?: { town:number; slot:number; friendly:boolean }
  cityGuard?: number
  cityRaid?: Side
  cityPatrol?: true
  citySwing?: number
  undead?: import('./afterlife').DeadMark
  citadel?:'body'|'left'|'right'
  hardware?:import('./harvesters').Hardware
  divinity?:import('./forgotten').Divine
  hybrid?:import('./diaspora').Hybrid
}
export type Bite = { side: Side; slot: number; by: number; left: number; bell?:number }
// The recorded interval is the active phase, excluding the warning. A
// settlement can shelter from either army or a natural hazard in that time.
export type EventReport = {
  name: EventName
  at: number
  shelters: number
  outages: number
  saved: number
  turned: number
  giants?: number
  cleared?: boolean
}
export type WorldEvent = {
  name: EventName
  serial: number
  stage: number
  // The warning counts down. Road storms also count down their active
  // phase. Other events keep their objectives until players resolve them.
  storm?:import('./stormRules').StormRoad[]
  startedAt?: number
  remaining?: number
  hold?: number[]
  left: number
  active: boolean
  route: number
  warning: number
  duration: number
  points: Vec[]
  giantCredit?: number
}
export type BattleRecord = {
  losses: number
  empty?: number
  breach?: {at:number; posts:number; ground:number; attackers:number}
  setback?: {at:number; site:number; from:number; to:number}
}
export const RAID_STAGES = ['muster', 'march', 'battle', 'broken', 'repelled', 'sacked', 'recalled'] as const
export type RaidReport = {
  source: number
  target: number
  stage: (typeof RAID_STAGES)[number]
  count: number
  since: number
}
export type EmpireReport = { holds: number; towns: number; raid?: RaidReport }
export type BasinView = {
  firstAge?: import('./firstAge').FirstAge
  starAge?: import('./starAge').StarAge
  gauntlet?: import('./gauntlet').Gauntlet
  onslaught?: import('./onslaught').Onslaught
  ford?: import('./fordRules').FordView
  journey?: import('./journey').JourneyView
  frontier?: import('./frontier').FrontierView
  empire?: EmpireReport
  worldSeed?: number
  borderlands?: true
  wilderness?: import('./wilderness').WildState[]
  record?:Pair<BattleRecord>
  teams: Pair<TeamView>
  sites: Site[]
  buildings: Structure[]
  loot: Loot[]
  creatures: Mob[]
  zones: Zone[]
  event: WorldEvent | null
  stage: number
  bites: Bite[]
  freeze: boolean
}
