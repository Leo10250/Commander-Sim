import {
  isLegend,
  LEGENDS,
  LEGEND_COOLDOWN,
  LEGEND_TROOP,
  type Legend,
  ERAS,
  FAMILIES,
  PATHS,
  TECHNIQUES,
  TYPES,
  BUILDER_RATE,
  FERRY_TIME,
  family,
  isProject,
  majorFor,
  type Kind,
  type Path,
  type Family,
  type Project,
  type Building,
  type SiteName,
  type Creature,
  type Find,
} from '../game/content'
import { households, formations } from '../game/doctrine'
import { shotRange } from '../game/map'
import { section, type Topic } from '../game/memory'
import { seats } from '../game/ferry'
import { t, zh } from '../i18n'
import { synergyLabel, synergyText, towerText } from '../game/combinations'
import { counter, join, say } from './insight'
import { careName } from './aid'
import { details } from './legendDetails'
import { findInfo } from './finds'
import { siteRate } from './siteYield'

type Pair = readonly [string, string]
const local = (p: Pair) => p[zh ? 1 : 0]
export const topicTitle = (id: Topic) => (isLegend(id) ? details(id).name : id === 'camp' ? say('Main camp', '主营') : t(id))
export type Entry = {
  era: number | null
  source: string
  effect: string
  response: string
  obtain: string
  extra?: string
}
export const eraName = (n: number | null) =>
  n === null ? say('Any era', '不限时代') : ['I', 'II', 'III', 'IV'][n] + ' ' + t(ERAS[n])
const universal = () => say('All armies', '全阵营')
const combat: Record<Kind, Pair> = {
  warrior: ['Holds a flag or shields your archers in melee.', '近战守旗，掩护身后的弓箭手。'],
  axe: ['Commits to a wide chop near an enemy commander.', '敌将接近时蓄力横劈，攻击扇形区域。'],
  hunter: ['Moves ahead with a longer melee reach than a warrior.', '快速近战，攻击距离长于战士。'],
  archer: [
    'Fires over a friendly screen. Pin with 4 to hold a firing line.',
    '隔着己方前排射击。按 4 留守射击。',
  ],
  shield: ['Soaks hits in front of softer troops.', '前排承伤，保护脆弱的远程部队。'],
  pike: [
    'Long thrusts deal double damage to raiders. Face a tank to resist it.',
    '长枪对突袭兵造成双倍伤害。正面抵挡坦克更有效。',
  ],
  builder: [
    'Works at ' + BUILDER_RATE + '× speed on construction and recovery.',
    '建造与回收速度为普通兵的 ' + BUILDER_RATE + ' 倍。',
  ],
  cavalry: ['Fast ground raider. Useful for reaching distant flags.', '快速突袭兵，适合抢占远处旗点。'],
  horseBow: ['Trades bow range for speed on the flank.', '牺牲部分弓箭射程，换取侧翼机动。'],
  ram: [
    'Hits buildings hard at close range. Screen it on the approach.',
    '贴近建筑后造成重创，行进时需要掩护。',
  ],
  catapult: ['Lobs shells into structures and clusters from the rear.', '从后排抛射，重创建筑和密集部队。'],
  knight: ['A durable armored line that screens riflemen.', '高耐久前排，为火枪手挡住冲锋。'],
  rifle: ['Long shots can pick off flying troops.', '远距离射击，可击落飞兵。'],
  healer: ['Mends fresh wounds on nearby ordinary living troops.', '治疗附近刚受伤的普通生物兵。'],
  mage: ['Deals steady ranged damage from behind the line.', '躲在前排后方持续远程攻击。'],
  orc: ['Hits hard at close quarters and can hold a flag.', '近身打击有力，适合守旗。'],
  thrower: ['Javelins hit raiders and flyers harder.', '标枪对突袭兵和飞兵增伤。'],
  beast: ['Heavy melee line with extra reach and endurance.', '耐打的近战前排，攻击距离较长。'],
  armored: ['An armored screen for slower gunners.', '装甲前排，为较慢的机枪手挡伤。'],
  gunner: [
    'Prioritizes raiders. Bullets can hit a second nearby target.',
    '优先打突袭兵，子弹可波及邻近目标。',
  ],
  outrider: ['Camp recruits leave traps in smoke. A sprung trap calls in crossfire.', '营地新兵在烟中设伏，捕兽夹咬住敌人后呼叫交叉火力。'],
  medic: ['Stays close to allies to treat fresh wounds.', '随队行进，短程治疗刚受伤的友军。'],
  artillery: ['Long-range shells break walls and clustered lines.', '超远程炮击，擅长打击城墙与密集阵型。'],
  alienGuard: ['Long melee reach and extra damage against machines.', '近战距离长，对机械额外增伤。'],
  laser: ['Long shots seek and punish airborne targets.', '优先远射飞兵，并对其增伤。'],
  aegisDrone: [
    'Flies over walls and shields up to four nearby wounded troops.',
    '飞越城墙，保护附近最多四名刚受伤的士兵。',
  ],
  interceptor: ['Fast flying skirmisher that hunts other flyers.', '高速飞行，优先追击空中目标。'],
  repairDrone: [
    'Flies to fresh casualties. Can repair ordinary machines.',
    '飞行救护，能修理刚受损的普通机械。',
  ],
  plasma: ['Fires shells into groups and fortifications.', '发射等离子炮弹，打击集群与城防。'],
  spellblade: ['Melee hits can arc to one more nearby soldier.', '近战可连锁打击另一名邻近士兵。'],
  warder: ['Guards up to four nearby wounded allies in melee.', '近战时保护附近最多四名刚受伤的友军。'],
  veilKnife: ['Seeks healers and shooters. Hits support troops harder.', '突袭治疗与远程单位，对支援兵增伤。'],
  tempest: ['Lightning can jump from one soldier to a neighbor.', '闪电可从一名士兵跳到相邻目标。'],
  siegeMage: ['Ranged bombardment against buildings and packed infantry.', '从远处轰击建筑和密集步兵。'],
  drakeGuard: ['A resilient line in front of flame archers.', '坚韧前排，为焰弓手提供掩护。'],
  fireBow: ['Targets the line and can hit a second soldier.', '优先射击前排，可波及另一名士兵。'],
  drakeKnight: ['Long melee swing can cleave a second soldier.', '长距离挥砍，可顺劈另一名士兵。'],
  scout: ['Flies over walls. Its lance can pierce a second foe in line.', '飞越城墙，长枪能刺穿前排，命中身后的第二名敌人。'],
  priest: ['Treats fresh wounds and removes slow from its patient.', '治疗新伤并清除目标的减速效果。'],
  sunwing: ['Soars over walls and ignites the ground with firebombs.', '飞越城墙，投下燃烧弹点燃地面。'],
  stormRay: ['Flying raider. Lightning arcs between targets.', '飞行突袭，闪电在目标间跳跃。'],
  graveKnight: ['Armored cavalry that steal life in melee.', '在近战中汲取生命的重骑兵。'],
  frostColossus: ['Heavy giants that slow enemies with each blow.', '每次重击都能使敌人减速的重型巨人。'],
  fireDrake: ['Flies over walls. Its breath splits into three pools of fire.', '飞越城墙，龙息在空中分裂，点燃三片地面。'],
  furyAxe: [
    'Cleaves a neighbor. Extra damage to shield, armored and drake guards.',
    '可顺劈，对盾兵、装甲步兵与龙鳞卫士增伤。',
  ],
  orcHunter: ['Seeks targets below half health and hits them harder.', '优先攻击半血以下的敌人，并对其增伤。'],
  wolfRider: ['Den riders circle and pounce in turns. They drag lone enemies toward nearby traps.', '狼穴骑兵包抄后轮番扑击，把落单敌人拖向附近的捕兽夹。'],
  swarm: ['Attacks rapidly and seeks wounded targets.', '攻击频率高，追击受伤目标。'],
  shaman: ['Treats a fresh wound and briefly inspires the patient.', '治疗新伤并短暂鼓舞目标。'],
  demolisher: ['Breaks gates up close and cleaves troops in a melee.', '近距离破门，肉搏时可顺劈。'],
  mutant: [
    'Gains brief protection when landing a hit below half health.',
    '自身不足半血时，命中敌人可获得短暂防护。',
  ],
  spitter: [
    'Slows ordinary soldiers on hit and splashes a second target.',
    '喷射减速普通士兵，并波及邻近目标。',
  ],
  giant: ['Stockade giants beat out a charge and throw enemies into the ranks or onto traps.', '战寨巨人擂鼓冲锋，将敌人抛入敌阵或捕兽夹。'],
  ravager: [
    'Pursues the wounded and hits harder below 44% target health.',
    '追击伤兵，对生命低于 44% 的目标增伤。',
  ],
  regenerator: ['Treats fresh wounds and briefly protects the patient.', '治疗新伤，短暂保护目标。'],
  behemoth: ['Bulky siege beast that smashes walls and cleaves troops.', '重型攻城兽，擅长破墙与顺劈。'],
  tank: [
    'Armored front. Rams through the marked lane and breaks structures.',
    '正面装甲减伤，沿预警直线冲撞，重创建筑。',
  ],
  ufo: [
    'Flies over defenses. Sweeps a long straight lane with a beam.',
    '越过防线，用长距离直线光束贯穿队列。',
  ],
  wizard: [
    'Marks a spell circle and shields allies around the caster.',
    '标记圆形法阵，施法后在身边生成结界。',
  ],
  dragon: [
    'Flies over walls. Dives into a group and leaves burning ground.',
    '飞越城墙，俯冲打击集群，留下持续燃烧的火场。',
  ],
  troll: ['A quick close slam knocks pursuers away.', '近身重棒击退追兵，出手频繁。'],
  titan: ['Large, slow slam punishes tightly packed soldiers.', '大范围重砸，克制密集阵型，行动缓慢。'],
}
const replies: Partial<Record<Kind, Pair>> = {
  axe: ['Step sideways once the arc locks or bash before impact.', '扇形锁定后侧移，或用盾击打断。'],
  pike: ['Hold cavalry back and shoot from outside spear reach.', '骑兵后撤，在长枪范围外射击。'],
  builder: ['Raid the worker to stop the job.', '突袭施工者，迫使工程暂停。'],
  tank: ['Sidestep the charge. Hit its rear during recovery.', '横移躲开冲锋，趁收招绕后打薄弱装甲。'],
  dragon: ['Leave the circle. Shoot it or strike after it lands.', '撤出火圈，用弓手集火或趁落地收招近攻。'],
  ufo: ['Move across the beam, then focus it with archers.', '横移离开光束，弓箭手集火。'],
  wizard: ['Step out of the rune and close in behind the screen.', '离开法阵，绕开前排贴身攻击。'],
  troll: ['Bait the club, dodge out and hit on recovery.', '诱出重棒，闪开后趁收招反击。'],
  titan: ['Spread out and keep shooting beyond the ring.', '分散，在震圈外持续射击。'],
  fireDrake: ['Leave the fire and focus it with bows.', '离开火场，弓箭手集火。'],
  furyAxe: ['Spread out. Use pikemen or ranged fire.', '拉开间距，使用长枪兵或远程火力。'],
  veilKnife: ['Guard healers and archers with pikes.', '用长枪兵保护治疗和弓箭手。'],
}
function counterUnit(k: Kind) {
  const r = TYPES[k]
  if (replies[k]) return local(replies[k])
  if (r.air) return say('Keep archers behind a ground screen and focus fire.', '前排掩护弓箭手，集中对空射击。')
  if (r.attack === 'heal')
    return say('Flank the healer or finish wounded enemies quickly.', '绕后切治疗，或迅速击倒伤兵。')
  if (r.attack === 'shell')
    return say('Leave the warning circle and raid the back line.', '离开预警圈，绕后突袭。')
  if (r.attack === 'ram')
    return say('Shoot on approach. Do not let it reach a gate.', '在接近城门前拦截并集火。')
  if (r.job === 'raid') return say('Protect workers with a line of pikemen.', '用长枪兵拦截，保护工人。')
  if (r.job === 'support')
    return say('Take cover behind walls, then flank the shooters.', '借城墙挡住射线，侧翼接近射手。')
  return say('Kite with archers and keep melee troops spread.', '用弓手边退边打，近战兵分散站位。')
}
const extra: Partial<Record<Kind, Pair>> = {
  dragon: ['F on an egg raises one captured dragon instead.', '也可到龙蛋旁按 F，一次性孵化巨龙。'],
  tank: ['F on a wreck recovers one captured tank.', '也可到残骸旁按 F，一次性回收坦克。'],
  orc: ['F on survivors recruits one orc.', '也可在幸存者旁按 F，招募一名兽人。'],
  cavalry: ['Or free a prison wagon to retrain a few early troops.', '或首次解救囚车，提前转训少量士兵。'],
  shield: ['Or be first to capture a field smithy to retrain early troops.', '或首次占领野外铁匠铺，提前转训少量士兵。'],
  fireDrake: ['V can turn a dragon egg into one drake.', '击败龙后，也可按 V 用龙蛋研究一名火翼龙。'],
  furyAxe: ['V can recruit one after defeating an orc chief.', '击败兽人酋长后，也可按 V 招募一名。'],
  repairDrone: ['V at a newly captured ruin can restore one.', '首次占领遗迹后，也可按 V 复原一架。'],
}
const roots = (p: Path) => 'II ' + t(family(p)) + ' → III ' + t(p)
function relicEntry(id: Legend, troop = false): Entry {
  const { name, power, effect } = details(id)
  const k = LEGEND_TROOP[id]
  return {
    era: null,
    source: troop ? name : say('Rare discovery', '稀有发现'),
    effect: troop ? local(combat[k]) : join(t(k), local(combat[k])),
    response: counterUnit(k),
    obtain: say('Pick one relic from an expedition, shrine, ruin or boss. Any civilization can wield it.',
      '远征、圣坛、遗迹或首领可带来奇珍。每局选一件，适用于任意文明。'),
    extra: join('H', power, LEGEND_COOLDOWN / 60 + t('sec'), effect),
  }
}

function troop(k: Kind): Entry {
  const id = LEGENDS.find(id => LEGEND_TROOP[id] === k)
  if (id) return relicEntry(id, true)
  const major = TYPES[k].major
  const path = PATHS.find((p) => majorFor(p) === k || formations[p].some(([u]) => u === k))
  const fam = FAMILIES.find((p) => households[p].some(([u]) => u === k))
  const start = ['warrior', 'hunter', 'axe'].includes(k)
  const era = major ? 3 : path || ['cavalry', 'horseBow', 'ram', 'catapult'].includes(k) ? 2 : start ? 0 : 1
  const source = path ? join(t(family(path)), t(path)) : fam ? t(fam) : universal()
  const route = path ? roots(path) : fam ? 'II ' + t(fam) : ''
  const obtain = start
    ? say('Starting army and basic recruits.', '初始军队与基础补员。')
    : join(
        route,
        major
          ? say(
              'One native unit. Needs a free ground crew and major slot.',
              '本土限一名，需要空闲地面兵和主力名额。',
            )
          : route
            ? say('Join on adoption and with reinforcements.', '确认选择后转训，后续援军也可转训。')
            : say('Gradually retrain available troops.', '空闲士兵逐步转训。'),
      )
  return {
    era,
    source,
    effect: local(combat[k]),
    response: counterUnit(k),
    obtain,
    extra: extra[k] && local(extra[k]),
  }
}

const tactics: Record<Path | Family, Pair> = {
  industry: ['Flank riflemen behind the knights.', '绕开骑士，突袭后排火枪手。'],
  arcane: ['Eliminate healers before focusing the line.', '先击倒治疗师，再集火前排。'],
  savage: ['Stay at range and protect archers against rushes.', '远射消耗，保护弓箭手免受突袭。'],
  modern: ['Attack artillery from a flank and circle behind the tank.', '侧袭火炮，绕到坦克背后。'],
  alien: ['Split your columns and protect your archers.', '分队站位，保护对空弓手。'],
  magic: ['Spread out and get behind the casters.', '分散阵型，绕后贴近施法者。'],
  mythic: ['Keep bows covered. Focus flyers when they dive.', '保护弓手，趁俯冲落地集火。'],
  horde: ['Screen workers with pikemen. Eliminate riders first.', '长枪兵保护工人，优先击倒骑兵。'],
  monster: ['Avoid clusters. Kite the slower giants.', '避免聚堆，拉开距离消耗慢速巨人。'],
}
function culture(k: Path | Family): Entry {
  const leaf = PATHS.includes(k as Path)
  const names = (leaf ? formations[k as Path] : households[k as Family]).map(([u]) => t(u))
  const extra = leaf
    ? join('IV', t(majorFor(k as Path)))
    : join(
        'III ' + PATHS.filter((p) => family(p) === k).map(t).join(' / '),
        t('tower'), towerText(k as Family, zh),
        'H ' + synergyLabel(k as Family, zh), synergyText(k as Family, zh),
      )
  return {
    era: leaf ? 2 : 1,
    source: leaf ? t(family(k as Path)) : say('Primary civilization', '主系文明'),
    effect: join(counter(k), names.join(say(', ', '、'))),
    response: local(tactics[k]),
    obtain: leaf
      ? join(roots(k as Path), say('Pick one branch for this battle.', '本局只能选择一个分支。'))
      : say('Choose one civilization in Era II from anywhere. Uses no building plot.', '时代 II 可在任意地点三选一，不占建筑地块。'),
    extra,
  }
}
function technique(k: (typeof TECHNIQUES)[number]): Entry {
  const i = TECHNIQUES.indexOf(k)
  return {
    era: 3,
    source: join(t(FAMILIES[i]), say('Secondary technique', '辅修科技')),
    effect: counter(k),
    response: i === 0
      ? say('Use concentrated attacks.', '集中火力，逐个击破。')
      : i === 1
        ? say('Scatter before the bombardment.', '炮击前分散。')
        : say('Finish wounded targets at range.', '保持距离，优先击倒伤兵。'),
    obtain: say('After choosing a branch, borrow one technique from another civilization.', '选定分支后，可辅修一项其他文明的科技。'),
  }
}
const defensive: Record<Exclude<Building, Project>, Pair> = {
  yard: ['Raises the maximum size of each reinforcement wave.', '提高每波可上场的援军人数。'],
  bastion: [
    'Automatically fires on nearby enemies. Upgrade to a fort in II.',
    '自动射击附近敌人。II 可升要塞。',
  ],
  fort: [
    'Adds flanking walls and ranged fire. Upgrade to a castle in III.',
    '附带两翼城墙，自动射击。III 可升城堡。',
  ],
  castle: ['Long-range fire protects the approach. Final upgrade.', '超远程火力守卫通道，已达最高级。'],
  wall: [
    'Blocks ground movement and direct shots. Break a section to open a gap.',
    '阻挡地面兵和直射火力，破坏一段即可打开缺口。',
  ],
  gate: ['Surrounds the site with walls. Allies pass through gates.', '围墙包围据点，友军可从城门出入。'],
  tower: [
    'Fires automatically. Industry widens blasts, Arcane stuns troops and Savage fires rapid volleys.',
    '自动射击。工业增强炮击范围，奥术眩晕敌军，蛮荒快速连射。',
  ],
  barracks: [
    'Nearby troops hit harder and take less damage. Industry adds armor, Arcane heals and Savage increases attack.',
    '附近士兵攻防提升。工业强化防御，奥术持续治疗，蛮荒强化攻击。',
  ],
  training: ['Recruits reserves, raises army capacity and trains more archers from Era II.', '持续征兵，扩大军队，时代 II 起增训弓手。'],
  range: ['Archery training is now part of the Training Camp from Era II.', '从时代 II 起，弓手训练已并入训练营。'],
  smith: ['Equips the whole army. A second active forge grants masterwork weapons and armor.', '全军换装。两座锻造坊同时运作可锻造精良武器和护甲。'],
}
function building(k: Exclude<Building, Project>): Entry {
  const era = k === 'castle' ? 2 : k === 'fort' ? 1 : 0
  const post = ['tower', 'bastion', 'castle', 'fort'].includes(k)
  const path = k === 'fort' || k === 'castle'
  const obtain =
    k === 'yard'
      ? say('Starts beside your camp.', '开局位于主营附近。')
      : k === 'bastion'
        ? say('At the camp or by taking an outpost.', '开局位于主营附近，或占领哨所。')
        : k === 'wall' || k === 'gate'
          ? say('Automatic at a developed camp in Era II or a settlement that reaches Town.', '主营有建筑时，时代 II 自动筑墙。领地发展到城镇后也会筑墙。')
          : path
            ? join(
                say('B · Upgrades', 'B · 升级与修复'),
                t('bastion') + ' → ' + t('fort') + ' → ' + t('castle'),
              )
            : say('B · Build at the camp, village or outpost.', 'B · 在主营、村庄或哨所建造。')
  const care = careName(k)
  return {
    era,
    source: universal(),
    effect: join(local(defensive[k]), post && say('Range ', '射程 ') + shotRange(k)),
    response:
      post || k === 'gate' || k === 'wall'
        ? say('Escort a ram, bombard it or go around.', '掩护冲车，远程炮击或绕行。')
        : say('Raid with a squad or capture its flag.', '派小队突袭，或夺下所在的旗点。'),
    obtain: k === 'range' ? say('Build a Training Camp.', '建造训练营。') : obtain,
    extra: care ? join(say('Recovery', '休整'), care) : undefined,
  }
}
const land: Record<SiteName | 'camp', Pair> = {
  camp: [
    'Defend your camp. The campaign has no time limit and continues after you destroy the AI camp.',
    '守住自己的主营。战役不限时，攻破敌国主营后可继续玩。',
  ],
  ashwick: [
    'Forward rally, construction and safe return. Gains a second ordinary slot in III.',
    '前线集结、建设与安全回归。III 增加第二个普通名额。',
  ],
  bramble: [
    'Forward rally, construction and safe return. Gains a second ordinary slot in III.',
    '前线集结、建设与安全回归。III 增加第二个普通名额。',
  ],
  outpost: [
    'Adds a bastion and a forward rally site. Safe fallback for the commander.',
    '获得堡垒、前线集结点与统帅安全回归点。',
  ],
  keep: [
    'Leave troops by the flag to call volleys. Build a tower.',
    '留兵守旗可指挥齐射。可建瞭望塔。',
  ],
  ferry: [
    'Raid enemy production across the river. Up to ' +
      seats +
      ' troops cross in ' +
      FERRY_TIME +
      's after gathering.',
    '绕后突袭对岸生产设施。集结后 ' + FERRY_TIME + ' 秒渡河，最多 ' + seats + ' 名士兵。',
  ],
  mine: ['First capture starts your next new building half done.', '首占后，下一项新建工程从一半进度开始。'],
  smithy: [
    'First capture retrains up to six eligible early troops as shield guards.',
    '首占可将最多六名符合条件的基础兵转训为盾兵。',
  ],
  shrine: ['First capture reveals a civilization relic and gives a 30s ward.', '首占可发现文明奇珍，并获得 30 秒结界。'],
  wagon: ['The first rescue brings a family home. Up to six free early troops become cavalry, even away from the wagon.', '首占者营救一家人。最多六名空闲基础兵转训为骑兵，可以不在现场。'],
  ruins: [
    'First capture reveals a civilization relic. F salvages a ward for your next rush. V can exchange that device for a repair drone.',
    '首占可发现文明奇珍。F 回收可为下次突进附加结界。V 可改为复原一架维修无人机。',
  ],
  den: ['First capture yields one egg. Press F with a free major slot.', '首占掉落一枚龙蛋，主力名额空闲时按 F 回收。'],
}
function place(k: SiteName | 'camp'): Entry {
  const ferry = k === 'ferry',
    camp = k === 'camp'
  const output = camp ? undefined : siteRate(k)
  const income = output ? say('Campaign only · ' + output.rate + ' while held.', '战役限定 · 占领后' + output.rate + '。') : ''
  const capture = say('Hold with ground troops for 6s.', '带地面兵守旗 6 秒。')
  return {
    era: null,
    source: camp ? universal() : output ? say('Field site', '野外据点') : say('Territory', '领地'),
    effect: local(land[k]) + (income ? ' ' + income : ''),
    response: camp
      ? say(
          'Keep ground troops in the ring and protect both outer posts.',
          '让地面兵守住内圈，保护外围两座据点。',
        )
      : ferry
        ? say(
            'Contest the flag to cancel a crossing or guard the landing.',
            '争夺渡口可中断渡河，或在对岸拦截。',
          )
        : output
          ? say('Clear the guards. Contest the flag to pause campaign production.', '清除守卫。战役中，争夺旗帜可暂停产出。')
          : say('Contest the flag with ground troops.', '派地面部队争夺旗点。'),
    obtain: camp
      ? say(
          'Get ground troops into the ring, wipe out enemy ground troops or destroy both outer posts.',
          '地面兵进圈、消灭敌方全部地面兵、摧毁两座外围据点，任选其一。',
        )
      : ferry
        ? join(
            capture,
            say('B → Reed Ferry, or F at the flag or a dock.', 'B → 芦苇渡口，或在旗旁、码头按 F。'),
          )
        : capture,
    extra: ferry
      ? say(
          'Needs a free squad or dock guards. Your commander stays behind.',
          '需要空闲小队或码头守军。统帅留在原地。',
        )
      : k === 'wagon'
        ? say('B shows eligible riders. No riders? The family still settles at camp.', '按 B 查看可转训人数。即使无人符合，家人也会在主营安家。')
        : k === 'ashwick' || k === 'bramble'
          ? say('After a raid, allow 12s clear and 3s to return. Z shows paid troops sent via home.', '遇袭后，安全 12 秒再用 3 秒返回。按 Z 查看改从主营出发的预备兵。')
          : undefined,
  }
}

type BeastEntry = [Pair, Pair, Pair]
const wild: Record<Creature, BeastEntry> = {
  guard: [
    ['Keeps a flag neutral while alive.', '存活时阻止旗点被占领。'],
    ['Clear the sentries, then hold the ring.', '清除守卫后守住旗圈。'],
    ['Approach a guarded flag.', '接近有守卫的旗点。'],
  ],
  wolf: [
    ['Den packs howl, circle and drag isolated prey.', '狼群长嚎后包抄，把落单的猎物拖走。'],
    ['Turn when they crouch. Strike to break a bite.', '狼群伏低时转向。被咬住时攻击挣脱。'],
    ['Dens, wolf packs and nests.', '兽穴、狼群或巢穴事件。'],
  ],
  raider: [
    ['Camp raiders fake a retreat and cover a snare with smoke.', '营地流寇佯退，在烟中藏下捕兽夹。'],
    ['Dodge the jaws to prevent the signal flare.', '铁齿张开时闪避，阻止流寇发射信号弹。'],
    ['Raider camps, bandits or a frozen river.', '流寇营地、强盗或冰封事件。'],
  ],
  zombie: [
    ['Bitten soldiers turn in 5s or on death. New zombies can infect more troops.', '被咬的士兵将在 5 秒后或死亡时变成丧尸，并能继续传染。'],
    ['Ward the bitten, or bash, parry or kill the biter yourself. A heavy hit or artillery kill also saves its victims.', '用结界保护伤员，或亲自盾击、招架、击杀感染源。重击或用炮弹击杀也能救人。'],
    ['Blood Moon.', '血月事件。'],
  ],
  caller: [
    ['Directs one horde and can call reinforcements.', '带领一支尸群，可继续召唤援兵。'],
    [
      'Kill the caller to scatter its pack and cure everyone bitten by that pack.',
      '击杀召尸者可驱散对应尸群，并救下被这群丧尸咬伤的所有士兵。',
    ],
    ['Blood Moon on either bank.', '血月时出现在两岸。'],
  ],
  chief: [
    ['Leads raids. At a stockade, hurls soldiers into the rear ranks.', '率队突袭，在战寨将前排士兵扔向后排。'],
    ['Leave the impact ring and watch for aftershocks.', '离开重击范围，当心余震。'],
    ['Orc stockades and invasions.', '兽人战寨和兽人入侵。'],
  ],
  invader: [
    ['Stockade defenders charge after three drumbeats.', '战寨守卫在三声战鼓后冲锋。'],
    ['Stun the drummer. Face the charge with pikes or shields.', '击晕鼓手，让长枪兵或盾兵正面迎击。'],
    ['Orc stockades and invasions.', '兽人战寨和兽人入侵。'],
  ],
  drake: [
    ['Flies over walls and dives into packed troops.', '越过城墙，俯冲攻击密集部队。'],
    ['Scatter and shoot it with bows. Avoid the fire.', '散开，用弓手集火，避开火场。'],
    ['Dragon migration.', '巨龙迁徙。'],
  ],
  saucer: [
    ['Hunts machinery. Its beam disables buildings.', '优先追击机械，光束可使建筑停工。'],
    ['Sidestep the beam. Use bows and rifles.', '横移离开光束，用弓箭和火枪还击。'],
    ['Alien invasion.', '外星入侵。'],
  ],
  colossus: [
    ['Two giants block the central bridge and silence the keep. Their slams knock back whole formations.', '两名巨人封锁中央桥，压制要塞齐射。重砸可将整队士兵击退。'],
    ['Press 1 and fall back. Hit the same giant within 3s of the other army for +85% damage. Armies that deal 12% to either giant get a 25s ward if both fall.', '按 1 集结撤离。双方在 3 秒内集火同一巨人，伤害提高 85%。两军均可参战，对任一巨人造成 12% 伤害即可在全歼后获得 25 秒结界。'],
    ['Giant Blockade. Nest attacks also bring smaller groups.', '巨人封桥。巢穴事件也可能出现巨人。'],
  ],
  overlord: [
    ['Shakes the ground and threatens both armies with pulses.', '震击地面，用脉冲同时威胁两方。'],
    ['Avoid circles and attack between pulses.', '离开震圈，在脉冲间隙进攻。'],
    ['World boss at the river.', '河道上的世界首领事件。'],
  ],
}
function creature(k: Creature): Entry {
  const [what, how, where] = wild[k]
  return {
    era: null,
    source: say('Neutral', '中立生物'),
    effect: local(what),
    response: local(how),
    obtain: local(where),
  }
}
function discovery(k: Find): Entry {
  const [why, effect, response] = findInfo(k)
  const blood = k === 'bloodRite'
  return {
    era: null,
    source: say('Once per battle', '本局一次'),
    effect,
    response,
    obtain: join(
      why,
      blood
        ? say('Trade a lunar ward within 10s.', '10 秒内消耗血月结界。')
        : k === 'lostArts'
          ? say('Use V within 50s of first capture.', '首次占领后 50 秒内按 V。')
          : k === 'warband' || k === 'earthbreak'
            ? say('Deal ≥12% damage. Use V within 50s.', '造成 ≥12% 伤害，50 秒内按 V。')
            : say(
                'Deal ≥12% to the neutral or kill a native major. Use V within 50s.',
                '对中立目标造成 ≥12% 伤害或击杀敌方本土主力，50 秒内按 V。',
              ),
    ),
    extra: blood
      ? undefined
      : say(
          'One worker and one loot slot. F consumes the same drop.',
          '需要一名工人和一个战利品名额，与 F 共用掉落。',
        ),
  }
}
export function entry(k: Topic): Entry {
  switch (section(k)) {
    case 'troops':
      return troop(k as Kind)
    case 'buildings':
      return building(k as Exclude<Building, Project>)
    case 'places':
      return place(k as SiteName | 'camp')
    case 'cultures':
      return isProject(k) ? technique(k) : culture(k as Path | Family)
    case 'creatures':
      return creature(k as Creature)
    case 'discoveries':
      return isLegend(k) ? relicEntry(k) : discovery(k as Find)
  }
}
