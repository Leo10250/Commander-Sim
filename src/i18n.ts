import { labels, details } from './lexicon'
import { WAVE_PERIOD, reserveSize, waveLimit } from './game/model'

// The language and control preferences belong to this browser, never the room.
export const phrases = {
  ...labels,
  crisis: ['Blood Moon → Giants', '血月 → 巨人封桥'],
  orderQueueFull: ['Orders pending · try again shortly', '命令正在处理，请稍后再试'],
  combatQueueFull: ['Too many inputs · press again', '操作过快，请重新按键'],
  badOrder: ['Order rejected · check the target', '命令无效，请重新选择目标'],
  expiredOrder: ['Order expired · select again', '命令已过期，请重新选择'],
  title: ['Commander Sim', '军团统帅'],
  create: ['Host PvP room', '创建对战房间'],
  expedition: ['Unknown World Co-op', '未知世界双人合作'],
  explore: ['Start exploring', '一起出发'],
  partner: ['Partner', '队友'],
  waitPartner: ['Waiting for your partner…', '等待队友回应…'],
  join: ['Join room', '加入房间'],
  solo: ['Solo vs AI', '单人征战'],
  controls: ['How to play', '玩法指南'],
  soundOn: ['Turn sound on', '开启音效'],
  soundOff: ['Mute sound', '关闭音效'],
  fullscreen: ['Full screen', '全屏'],
  windowed: ['Exit full screen', '退出全屏'],
  menu: ['Game menu', '游戏菜单'],
  toggleLanguage: ['Switch to Simplified Chinese', '切换到英语'],
  back: ['Back', '返回'],
  close: ['Close', '关闭'],
  home: ['Main menu', '主菜单'],
  select: ['Select', '选择'],
  leave: ['Leave room', '离开房间'],
  leaveGame: ['Leave battle', '退出战斗'],
  confirmLeave: ['Leave this battle?', '确定退出战斗？'],
  endRoom: ['Leaving will close the room for both players.', '退出后，双方的房间都会关闭。'],
  endSolo: ['Your current practice battle will end.', '本次练习将会结束。'],
  endRound: [
    'Both players will return to this room. Your room code will stay the same.',
    '双方将回到当前房间，房间码保持不变。',
  ],
  backToLobby: ['Back to room', '返回房间'],
  cancel: ['Cancel', '取消'],
  retry: ['Try again', '重试'],
  resume: ['Resume', '继续战斗'],
  unpaused: ['The battle continues while this menu is open.', '打开菜单时，联机战斗仍在继续。'],
  paused: ['Paused', '已暂停'],
  practice: ['Practice', '练习模式'],
  private: ['Online battle', '联机对战'],
  arena: ['The Unknown World', '未知世界'],
  size: ['Soldiers per side', '每方士兵人数'],
  duel: ['Duel', '单挑'],
  duelName: ['Commander duel', '统帅对决'],
  armyName: ['Camp assault', '突袭主营'],
  objectiveDuel: ['Defeat the rival commander in a single life.', '一命定胜负，击败敌方统帅。'],
  objectiveArmy: [
    'Scout the fog. Find and destroy the enemy camp.',
    '派遣斥候，探索迷雾，找到并攻破敌营。',
  ],
  objectiveSoloGrowth: [
    'Rescue the guards, form a party and reclaim your first town.',
    '救下护卫，组建队伍，夺回第一座城。',
  ],
  adventureUse: ['Talk, trade, recruit or build at the highlighted target', '在高亮目标处交谈、贸易、招募或建造'],
  fieldCommandKey: ['Pause for orders, trade routes, gear and journal', '暂停，查看指挥、商路、装备和日志'],
  fieldCommandTip: [
    'F to interact · Tab for command, trade and gear · P for your journal',
    'F 互动 · Tab 指挥、贸易和装备 · P 打开日志',
  ],
  tipDuel: ['Step out of red attacks or parry just before impact.', '避开红色攻击区域，或在命中前一刻精准格挡。'],
  tipArmy: [
    'March with Shift. F builds at flags. T sends a squad. Tap 1 for the main army, hold 1 for all.',
    '按住 Shift 行军，F 建造，T 派遣小队，短按 1 集结主力，长按 1 全军归队。',
  ],
  start: ['Start battle', '开始战斗'],
  enter: ['Enter the six-character code from your host.', '输入房主分享的六位房间码。'],
  invalid: [
    'Check the code. It uses A–Z and 2–9, excluding I and O.',
    '请检查房间码。仅包含字母和数字 2–9，不含 I 和 O。',
  ],
  roomCode: ['Room code', '房间码'],
  copyCode: ['Copy code', '复制房间码'],
  copyLink: ['Copy invite link', '复制邀请链接'],
  copied: ['Copied!', '已复制！'],
  manualCopy: ['Select and copy the text below.', '请选择并复制下方文字。'],
  connecting: ['Connecting…', '正在连接…'],
  creating: ['Creating room…', '正在创建房间…'],
  ready: ['Ready', '准备就绪'],
  readyUp: ['Ready up', '准备'],
  unready: ['Cancel ready', '取消准备'],
  joined: ['Connected', '已连接'],
  waiting: ['Waiting for player…', '等待玩家加入…'],
  waitReady: ['Waiting for opponent to ready up', '等待对手准备'],
  waitHost: ['Waiting for the host to start', '等待房主开始'],
  share: [
    'Share the code or invite link. Keep this tab open.',
    '分享房间码或邀请链接，保持此页开启。',
  ],
  host: ['Host', '房主'],
  guest: ['Guest', '访客'],
  you: ['You', '你'],
  opponent: ['Opponent', '对手'],
  bot: ['AI', '电脑'],
  blue: ['Blue', '蓝方'],
  red: ['Red', '红方'],
  hostSize: ['The host sets the army size.', '房主可调整兵力。'],
  reconnect: ['Reconnecting…', '正在重连…'],
  timeToReconnect: ['Time left to reconnect', '重连剩余时间'],
  holdRoom: [
    'The room stays open for 10 minutes. Keep this tab open.',
    '房间保留 10 分钟，请保持此页开启。',
  ],
  connection: ['Room unavailable', '无法连接房间'],
  network: [
    'Could not reach the connection service. Check your internet connection and try again.',
    '无法连接联机服务。请检查网络连接并重试。',
  ],
  replaced: ['This game is open in another tab. Continue there.', '已在另一个标签页接续游戏，请在那里继续。'],
  busy: ['This room is full. Ask the host for a new room code.', '房间已满。请让房主创建新房间。'],
  missing: [
    'No room found. Check the code and make sure the host is still online.',
    '找不到房间。请核对房间码，并确认房主仍在线。',
  ],
  expired: [
    'Time to reconnect ran out. Create a new room to play again.',
    '重连超时，请创建新房间。',
  ],
  left: ['The other player left the room.', '对方已离开房间。'],
  version: [
    'Your game versions differ. Both players should refresh the page.',
    '双方游戏版本不同。请两位玩家都刷新页面。',
  ],
  unsupported: [
    'This browser cannot open a peer connection. Try a recent version of Chrome or Safari.',
    '当前浏览器无法建立点对点连接。请使用新版 Chrome 或 Safari。',
  ],
  timeout: [
    'The players could not connect. Try another network or turn off a VPN, then retry.',
    '双方未能建立连接。请尝试切换网络或关闭 VPN 后重试。',
  ],
  graphics: [
    'Could not load the battlefield. Reload the page or try another browser.',
    '无法加载战场。请刷新页面或更换浏览器。',
  ],
  load: ['Preparing battlefield…', '正在准备战场…'],
  alert: ['Something went wrong', '发生错误'],
  auto: ['Auto-attack', '自动攻击'],
  autoHelp: [
    'Attack nearby enemies in front of you.',
    '自动攻击前方近敌。',
  ],
  quietField: ['Compact HUD', '精简战场界面'],
  quietFieldHelp: ['Hide extra hints until hover or focus. Skill names stay visible.', '悬停或聚焦时展开提示，技能名始终显示。'],
  reduced: ['Reduce motion', '减少动态效果'],
  reducedHelp: ['Disable screen shake and reduce particles.', '关闭画面震动并减少粒子效果。'],
  on: ['On', '开'],
  off: ['Off', '关'],
  keys: ['Controls', '操作'],
  tactics: ['Battle tips', '战斗技巧'],
  walk: ['Move & face', '移动与转向'],
  mouse: ['Mouse', '鼠标'],
  target: ['Aim independently', '独立瞄准'],
  leftClick: ['Left click', '左键'],
  rightClick: ['Right click', '右键'],
  scroll: ['Scroll', '滚轮'],
  space: ['Space', '空格'],
  zoom: ['Zoom', '缩放视角'],
  attack: ['Attack', '攻击'],
  attackInfo: ['Attack. Hold as commander for heavy.', '普通攻击，统帅长按可蓄力。'],
  block: ['Guard', '格挡'],
  blockInfo: ['Guard forward or time a parry', '正面格挡，抓准时机可招架'],
  dash: ['Dodge', '闪避'],
  dashInfo: ['Dodge through units', '闪避并穿过人群'],
  bash: ['Shield bash', '盾击'],
  bashInfo: ['Bash to interrupt a heavy attack', '盾击可打断重斩'],
  rush: ['Armored rush', '霸体突进'],
  rushInfo: ['Rush through a line of enemies', '突进并打击沿途敌人'],
  horn: ['Battle horn', '战斗号角'],
  hornInfo: ['Fight to charge. Faster attacks for 6s.', '参战充能，提高全军攻速 6 秒。'],
  march: ['Walk at infantry pace', '与步兵同速行军'],
  follow: ['Follow', '跟随'],
  hold: ['Hold here', '就地驻守'],
  charge: ['Charge', '冲锋'],
  explainOrders: ['Follow / Hold here / Charge', '跟随 / 就地驻守 / 冲锋'],
  following: ['Hold Shift to march', '按住 Shift 与步兵同行'],
  waveOrders: ['Orders for the next wave', '军令将对下波援军生效'],
  outOfTroops: ['Recruiting · Z for waves', '征兵中 · Z 查看增援'],
  defending: ['20% less damage from troops', '守旗中 · 受到的士兵伤害降低 20%'],
  advancing: ['Attacking the enemy camp', '向敌方主营进攻'],
  followInfo: [
    'The main force regroups and fights at normal speed. Hold 1 to recall squads. Hold Shift while moving to stay with them. Running or dashing leaves them behind.',
    '主力以正常速度跟随迎敌。长按 1 召回小队。移动时按住 Shift 与步兵同行，奔跑或闪避会拉开距离。',
  ],
  holdInfo: [
    'Plant a flag here. Soldiers defend the ring and take 20% less damage from enemy troops inside it. Press again to move the flag.',
    '在脚下插旗。士兵会守卫圈内区域，在圈内受到的敌军士兵伤害降低 20%。再次下令可将旗帜移到你脚下。',
  ],
  chargeInfo: [
    'Push to their camp. Press 3 again to override local regrouping. Pinned support stays put.',
    '主力向敌营推进。再次按 3 可中止局部整队。定点支援部队留在原地。',
  ],
  flagPlaced: ['Flag planted · 2 moves it', '已插旗 · 再按 2 移旗'],
  followSent: ['Guard my flank!', '跟我来，迎击附近的敌人！'],
  chargeSent: ['Charge! Scout ahead until the camp is found.', '全军突进！发现敌营后直取大本营。'],
  ordersTip: [
    'Tap 1 to gather the main force. Hold 1 to recall everyone. Shift marches. 2 holds here with 20% less damage from troop strikes. 3 charges. 4 pins ranged support while the front line advances.',
    '短按 1 召回主力，长按 1 全军归队。按住 Shift 与步兵同速行军。按 2 驻守，防区内来自士兵的伤害降低 20%。按 3 冲锋，按 4 让远程部队留守掩护。',
  ],
  orders: ['Army orders', '军令'],
  moveTip: [
    'Follow the gold arrow. Move to face a target or aim with the mouse. J or K restores keyboard aim. J fires ahead. Click to aim shells and spells.',
    '金色箭头指向你。移动时转向，也可用鼠标瞄准。按 J 或 K 切回键盘瞄准。J 向前行动，点击可指定炮击或法术落点。',
  ],
  autoTip: [
    'Click Auto-attack to target enemies ahead. Healers target wounded allies.',
    '点按「自动攻击」锁定前方敌人。医护会寻找受伤的友军。',
  ],
  guardTip: [
    'Parry just before impact to restore 15 stamina and stagger a melee attacker. Holding guard costs stamina on hits. Guard only covers the front.',
    '命中前一刻格挡可使近战对手硬直并恢复 15 点体力。持续格挡会在受击时消耗体力。背后受击无法格挡。',
  ],
  powerTip: [
    'Heavy swings cost 20 stamina. Bash a charging foe in the red fan. Dodge sideways out of a red lane for 25 stamina. A bash cannot stop an armored rush.',
    '重斩消耗 20 点体力。看到红色扇形时，可用盾击打断蓄力。红色长条代表霸体突进，无法用盾击打断，消耗 25 点体力向侧面闪避。',
  ],
  axeTip: [
    'An exclamation mark warns of a heavy axe swing. Cut the soldier down, bash, parry or step out of the fan.',
    '感叹号提示斧兵即将重劈。可以击倒斧兵、用盾击打断、招架或走出扇形区域。',
  ],
  campTip: [
    'Camps are exposed by enemy soldiers inside the ring, losing all ground troops or losing both the bastion and muster yard. Recruits join reserves first. Z shows production and waves.',
    '敌方地面士兵进入主营虚线圈、己方地面部队全灭，或同时失去堡垒和集结场，都会使主营暴露。新兵先进入预备兵池，按 Z 查看征兵与增援。',
  ],
  respawnTip: [
    'When you fall, control the nearest ground soldier until your commander returns in 30 seconds. Press I to see your new role. If nobody is left, watch your camp until a wave arrives. Only camp health decides the battle.',
    '统帅阵亡后，操控最近的地面士兵，30 秒后统帅回归。按 I 查看当前兵种技能。无兵可用时，在我方主营等待援军。军团战只看主营生命值判定胜负。',
  ],
  winTip: [
    'In the campaign, defeat the AI and keep playing. Losing your camp ends the run. Other army battles compare camp health at 20 minutes. Duels compare commander health at 10 minutes.',
    '战役中，攻破敌国主营后可继续玩。自己的主营失守则战役结束。其他军团战在 20 分钟时比较主营生命值，单挑在 10 分钟时比较统帅生命值。',
  ],
  combat: ['Combat', '战斗'],
  trackpad: ['Keyboard & trackpad', '键盘和触控板'],
  army: ['Armies', '军团'],
  parry: ['Parry!', '精准格挡！'],
  break: ['Guard broken', '破防！'],
  interrupt: ['Interrupted!', '已打断！'],
  perfect: ['Perfect dodge', '完美闪避'],
  tired: ['Out of stamina', '体力不足'],
  return: ['Commander returns', '统帅回归'],
  commander: ['Commander', '统帅'],
  soldier: ['Infantry', '步兵'],
  returns: ['Commander returns in', '统帅回归倒计时'],
  hp: ['Health', '生命'],
  stamina: ['Stamina', '体力'],
  camp: ['Camp', '主营'],
  soldiers: ['Soldiers', '士兵'],
  reserves: ['Reserves', '预备兵'],
  nextWave: ['Wave in', '增援倒计时'],
  reinforcements: ['Arrived', '增援'],
  exhausted: ['Recruiting', '征兵中'],
  youDied: ['You died', '你已阵亡'],
  waitingReturn: ['Wait for respawn', '等待复活'],
  openCamp: ['Enemy troops down · Strike their camp!', '敌方士兵已全灭，直取敌营！'],
  noGuard: ['Your camp is undefended', '我方主营无人守卫'],
  exposed: ['Exposed', '可攻击'],
  warn: ['Camp exposed · B → Camp → Defend ›', '主营暴露 · B → 主营 → 防守 ›'],
  strike: ['Strike the enemy camp!', '进攻敌方主营！'],
  bring: ['Bring your soldiers inside the ring', '带领士兵进入虚线圈'],
  fight: ['Fight!', '开战！'],
  victory: ['Victory', '胜利'],
  defeat: ['Defeat', '战败'],
  draw: ['Draw', '平局'],
  kills: ['Soldiers slain', '击败士兵'],
  downs: ['Commander losses', '统帅阵亡'],
  time: ['Battle time', '战斗时长'],
  victoryDuel: ['The enemy commander fell.', '敌方统帅已倒下。'],
  defeatDuel: ['Your commander fell.', '我方统帅已倒下。'],
  victoryArmy: ['The enemy camp fell.', '敌方主营已被摧毁。'],
  defeatArmy: ['Your camp fell.', '我方主营已被摧毁。'],
  timeUp: ['Time is up.', '时间到。'],
  tied: ['Both sides finished level.', '双方战成平局。'],
  again: ['Rematch', '再战一局'],
  againSolo: ['Play again', '再来一局'],
  changeSize: ['Change battle', '更换模式'],
  awaitAgain: ['Waiting for opponent…', '等待对手回应…'],
  accept: ['Accept rematch', '接受再战'],
  map: ['Battlefield map', '战场地图'],
  ms: ['ms', '毫秒'],
  sec: ['s', '秒'],
  lag: ['Connection delay', '网络延迟'],
  lagShort: ['Lag', '延迟'],
  slowLink: ['Slow link · waiting for current positions', '网络延迟，正在同步最新位置'],
  touchMove: ['Drag to move', '拖动摇杆移动'],
} as const

export type Word = keyof typeof phrases
export type Language = 'en' | 'zh-CN'

export function setting(key: string, fallback: string) {
  try {
    return localStorage.getItem('commander-' + key) ?? fallback
  } catch {
    return fallback
  }
}
export function save(key: string, value: string) {
  try {
    localStorage.setItem('commander-' + key, value)
  } catch {
    /* Private browsing */
  }
}

const localChapter = (import.meta.env?.DEV || import.meta.env?.MODE==='war') && typeof location!=='undefined'
  && new URLSearchParams(location.search).get('world')==='starAge'
const initial = (localChapter && new URLSearchParams(location.search).get('lang')) ||
  setting('language', navigator.language.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en')
export let zh = initial === 'zh-CN'
export const say = (en: string, cn: string) => zh ? cn : en
export const t = (word: Word): string => phrases[word][zh ? 1 : 0]
export const detail = (word: Word): string =>
  Object.hasOwn(details, word) ? details[word as keyof typeof details][zh ? 1 : 0] : ''
export const combatText = (word: string) => t(word as Word)
export function supplyText(n: number) {
  return zh
    ? `每方初始 ${reserveSize(n)} 名预备兵，每 ${WAVE_PERIOD} 秒最多增援 ${waveLimit(n)} 人。`
    : `${reserveSize(n)} reserves to start · Up to ${waveLimit(n)} every ${WAVE_PERIOD}s`
}
export function language(chinese: boolean) {
  zh = chinese
  document.documentElement.lang = chinese ? 'zh-CN' : 'en'
  document.title = t('title')
  save('language', document.documentElement.lang)
}
