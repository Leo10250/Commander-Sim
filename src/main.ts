import { FieldIntel } from './game/vision'
import { PassScreen } from './view/passScreen'
import { CampaignSession, gameWorker, type Resumed } from './campaignSession'
import { campaignContinue, campaignPause } from './view/campaignMenu'
import { roadFeed } from './view/roadReports'
import '@fontsource/press-start-2p/latin-400.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-700.css'
import '@fontsource/barlow/latin-800.css'
import '@fontsource/barlow/latin-900.css'
import './style.css'
import './hud.css'
import './basin.css'
import './skills.css'
import './office.css'
import './field.css'
import { worksOrder } from './game/map'
import { GUARD_ORDERS, WORKSHOPS, kindIndex } from './game/content'
import './library.css'
import './rooms.css'
import './legibility.css'
import './compact.css'
import './view/lineage.css'
import './view/planning.css'
import './view/kingdom.css'
import './view/workshops.css'
import { readGuide } from './menu'
import { library } from './view/library'
import {tactics} from './tactics'
import { defaultPlan, EVENTS, migratePlan, readPlan, type EventName } from './game/content'
import { canBuild, expectPlot, nearEdit, roadFind } from './game/map'
import { preview } from './view/insight'
import { ARMIES, FIELD, dist2, neutral, type Army, type Frame, type Input, type Order, type Side } from './game/model'
import { Outbox, type Packet } from './game/delivery'
import type { Control, FieldReply, WorksReply } from './game/runner'
import {campaignTrial,startsTown,worldTrial} from './game/worldTrial'
import { demoView, selectView, showDemoView, titanDemo } from './view/titanDemo'
import {encounter} from './view/worldRelics'
import {chosen,heartTrial} from './game/heart'
import {wealthTrial} from './game/wealth'
import {roadTrial,winch} from './game/crossing'
import {armyTrial,deadTrial,formationTrial,godTrial,harvestTrial,walkingTrial,type Trial} from './game/warTrial'
import { unpack, unpackSolo } from './game/wire'
import { combatText, language, save, say, setting, t, zh, type Word } from './i18n'
import { Controls } from './input'
import * as menu from './menu'
import { Room, codeFrom, type LinkState, type Message, type Reason } from './room'
import { Sound } from './sound'
import { guidance, imminent } from './view/guidance'
import { Hud } from './view/hud'
import { Command } from './view/command'
import { AdventureHud } from './view/adventure'
import { updateGauntlet } from './view/gauntletHUD'
import { updateOnslaught } from './view/onslaughtHUD'
import { prepareOnslaught } from './view/battleGuide'
import type { World } from './view/world'

const find = (selector: string) => document.querySelector<HTMLElement>(selector)!
const app = find('#app')
app.innerHTML = `<div id="landscape" aria-hidden="true"><div class="motes">${Array.from(
  { length: 22 },
  (_, i) =>
    `<i style="left:${(i * 43 + 3) % 93}%;bottom:${(i * 23 + 3) % 54}%;animation-delay:-${(i * 17) % 13}s;animation-duration:${9 + (i % 6)}s"></i>`,
).join('')}</div></div><div id="title"></div><div id="field" hidden></div><div id="hud" hidden></div>
  <div id="pass-screen" hidden></div><div id="count" hidden aria-live="polite"></div><div id="veil" hidden></div>
  <div id="tools"></div><output id="toast" aria-live="polite" hidden></output>`

const field = find('#field'),
  hudRoot = find('#hud'),
  titleRoot = find('#title'),
  veil = find('#veil')
const tools = find('#tools'),
  count = find('#count'),
  toast = find('#toast')
const sound = new Sound()
const outbox = new Outbox()
const hud = new Hud(hudRoot)
let world: World | undefined
let boot: Promise<void> | undefined
let engine: Worker | undefined
let room: Room | undefined
let side: Side = 0
let stage: 'home' | 'join' | 'lobby' | 'game' | 'end' | 'error' = 'home'
let overlay: 'menu' | 'help' | 'library' | 'leave' | 'reset' | null = null
let error: Reason | 'graphics' | null = null
let code = '',
  linked: LinkState = 'opening'
function savedPlan() {
  try {
    return migratePlan(JSON.parse(setting('plan', 'null')))
  } catch {
    return defaultPlan()
  }
}
let plan = savedPlan(),
  opponentPlan = defaultPlan()
save('plan', JSON.stringify(plan))
const intel = new FieldIntel()
const saves = new CampaignSession()
let openingSave=false
let drill: EventName | 'intro' | 'crisis' | undefined
let trial:Trial|undefined
let waitingForArena=false
let waitingForBriefing=false
function chooseTrial(id:string|null) {
  if((import.meta.env.DEV||import.meta.env.MODE==='war') &&
      (worldTrial(id)||heartTrial(id)||wealthTrial(id)||roadTrial(id)||armyTrial(id)||godTrial(id)||harvestTrial(id)||walkingTrial(id)||deadTrial(id)||formationTrial(id)||id==='ford'||id==='den'||id==='camp'||id==='stockade'||id==='company'||
       id==='nest'||id==='roost'||id==='crater'||id==='hatch'||id==='rider'))return id
}
let growth: true | undefined
let size: Army = 100,
  ready = false,
  again = false,
  otherAgain = false
let round = 0,
  frame: Frame | undefined,
  countdownAt = 0,
  endTimer = 0,
  fightUntil = 0
let finalPacket: ArrayBuffer | undefined
let lastFrameAt = 0
let pendingStart: { size: Army; growth?: true; round: number; at: number; latest?: ArrayBuffer; again?: boolean } | undefined
let countdownTimer = 0,
  toastTimer = 0,
  preparing = false,
  loop = 0
const settings: menu.Settings = {
  auto: setting('auto', matchMedia('(pointer: coarse)').matches ? '1' : '0') === '1',
  audio: setting('audio', '1') === '1',
  reduced: setting('reduced', matchMedia('(prefers-reduced-motion: reduce)').matches ? '1' : '0') === '1',
}
sound.enabled = settings.audio
language(zh)
const host = () => !room || room.host
const inMatch = () => stage === 'game' || stage === 'end'
type DecisionPanel = 'office' | 'lineage' | 'legends' | 'armory'
let decision: DecisionPanel | undefined
let nextWorksId = 0
const active = () =>
  stage === 'game' &&
  !overlay &&
  !preparing &&
  !countdownAt &&
  !!frame &&
  frame.outcome === null &&
  (!room || linked === 'connected')
const command = new Command(hudRoot, (open,live) => {
  if(open) {
    if (!active() || decision || road.open || room || !growth) return false
    hud.overview?.close()
    hud.finds?.close()
    hud.skills?.close()
    hud.supply?.close()
    library.close()
    controls.releaseField()
    if(live){
      controls.send()
      sound.click()
      return true
    }
    engineMessage({type:'pause',paused:true})
    engineMessage({type:'sync'})
  } else if (active()) engineMessage({type:'pause',paused:false})
  sound.click()
  return true
}, order => engineMessage({type:'field',round,order}), leap => {
  if (leap) {
    world?.centerHero()
    sound.thunder()
  } else sound.click()
})
function townDeskAvailable(){
  const j=frame?.basin?.journey
  return !!j?.stewards && !!j.opening?.offers.length
}
const road = new AdventureHud(hudRoot, open=>{
  if (open) {
    if (!active() || decision || room || command.open || command.paths?.open || command.realm?.active) return false
    hud.overview?.close()
    hud.skills?.close()
    hud.supply?.close()
    hud.finds?.close()
    library.close()
    controls.releaseField()
  }
  if(active()) engineMessage({type:'pause',paused:open})
  sound.click()
  return true
}, action=>{
  if (!active() || room || decision || !frame?.basin?.journey?.opening) return
  command.close()
  if(action.id==='command')command.launch()
  else if(action.id==='towns')road.towns(true)
  else if(action.id==='office')hud.office?.show(action.town!==undefined&&action.town>=0?action.town:undefined,'build')
  else if(action.track)command.paths?.followTownLead(action.track)
  else if (action.id==='gear') kitPress('toggle')
  else if (action.id==='journal' || action.id==='trade'||action.id==='workshops') {
    command.paths?.show()
    if (action.id==='trade') command.paths?.key('KeyW')
    if (action.id==='workshops') command.paths?.key('KeyA')
  } else if (action.message) engineMessage(action.message)
  else if (action.pickup) controls.action({interact:true,expect:action.pickup})
})
const mountain=new PassScreen(find('#pass-screen'),order=>engineMessage({type:'pass',round,order}),
  order=>order?controls.send(0,order):controls.action({interact:true}),sound)
function toggleDemoView(){
  if(!world||!titanDemo(trial))return
  world.battlefieldView=selectView()
  showDemoView(hudRoot,world.battlefieldView)
}
const controls = new Controls(field, {
  active: () => active() && !decision && !road.open && !command.open && !command.realm?.active && !command.paths?.open,
  planning: () => (!!decision || road.open || command.open || !!command.realm?.active || !!command.paths?.open) && active(),
  counting: () => stage === 'game' && !!countdownAt,
  auto: () => settings.auto,
  fieldOrder:order=>command.tactic(order),
  toggleAuto: () => toggle('auto'),
  escape,
  panelKey:(key,repeat,backwards)=>{
    const pass=frame?.basin?.journey?.pass
    if(pass?.panel||pass?.expedition)return mountain.key(key,repeat)
    if(road.open) {
      if(!repeat)road.key(key)
      return true
    }
    if(command.paths?.open) {
      if(!repeat)command.paths.key(key)
      return true
    }
    if(command.realm?.active) {
      if(!repeat)command.realm.key(key)
      return true
    }
    if(command.open) {
      if(key==='KeyB'&&frame?.basin?.journey?.opening){
        if(!repeat){command.close();road.towns(true)}
        return true
      }
      command.key(key,repeat)
      return true
    }
    if (decision==='armory') return hud.armory?.key(key,repeat,backwards) ?? false
    if (decision && key !== 'KeyM') {
      if (key === 'Escape' && repeat) return true
      // Switch directly. Closing the old panel first would briefly unpause
      // the simulation between two decisions.
      if (key === 'KeyB') return !!hud.office?.key(key, repeat)
      if (key === 'KeyC' && hud.lineage?.available) {
        if (!repeat) hud.lineage.toggle()
        return true
      }
      if (key === 'KeyH' && frame?.basin?.teams[side].relic) {
        if (!repeat) hud.legends?.press()
        return true
      }
      // While reading a decision, keep field shortcuts from closing the
      // panel and spending a combat action with the same keypress.
      if (['KeyF','KeyI','KeyT','KeyX','KeyZ','KeyL'].includes(key)) return true
      return hud[decision]?.key(key, repeat) ?? false
    }
    if(frame?.basin?.ford){
      if(key==='KeyM'||key==='KeyT'){
        if(!repeat)command.launch()
        return true
      }
      if(['KeyB','KeyG','KeyC','KeyN','KeyF','KeyZ','KeyV','KeyX','KeyL','Digit4','Numpad4'].includes(key))return true
    }
    if(titanDemo(trial)&&key==='Backslash'&&world){
      if(!repeat)toggleDemoView()
      return true
    }
    if(frame?.basin?.onslaught && ['BracketLeft','BracketRight','Backslash'].includes(key)){
      if(!repeat)engineMessage({type:'onslaught',round,toggle:key==='Backslash'?'frozen':key==='BracketLeft'?'swap':'slow'})
      return true
    }
    if(frame?.basin?.gauntlet && ['BracketLeft','BracketRight','Backslash'].includes(key)){
      if(!repeat)engineMessage({type:'practice',round,action:key==='Backslash'?'loop':key==='BracketLeft'?-1:1})
      return true
    }
    const adventure = !!frame?.basin?.journey?.opening
    if(adventure&&!hud.overview?.open&&/^(Digit|Numpad)0$/.test(key)){
      if(!repeat)command.pick('all')
      return true
    }
    if(adventure && key==='KeyF' && !hud.overview?.open && (repeat || road.interact(!review())))return true
    if(key==='KeyB' && !hud.overview?.open && !hud.office?.open && townDeskAvailable()){
      if(!repeat)road.towns(false)
      return true
    }
    if(!adventure && !hud.overview?.open && (key==='Enter'||key==='NumpadEnter')&&!room&&frame?.basin?.journey?.wealth){
      if(!repeat&&!hud.skills?.key(key))engineMessage({type:'barter',round})
      return true
    }
    const posting=frame?.basin?.journey?.posting
    if(!adventure&&key==='KeyF'&&!room&&posting?.offer&&(backwards||posting.trial)){
      if(!repeat)engineMessage({type:'watch',round})
      return true
    }
    if(!adventure&&key==='KeyF'&&!room&&frame?.basin&&winch(frame.heroes[0],frame.basin)&&encounter(frame)!=='relic'){
      if(!repeat)engineMessage({type:'crossing',round})
      return true
    }
    if(!adventure&&key==='KeyF'&&!room&&frame?.basin?.journey&&!frame.basin.journey.ready){
      const action=encounter(frame)
      if(action){
        if(!repeat)engineMessage({type:'encounter',round,action})
        return true
      }
    }
    if(!adventure && !room && frame?.basin?.journey?.diaspora && /^(Digit|Numpad)[90]$/.test(key)){
      if(!repeat)engineMessage({type:'guilds',round,lead:key.endsWith('0')})
      return true
    }
    if(!adventure && !room && frame?.basin?.journey?.forgotten && /^(Digit|Numpad)8$/.test(key)){
      if(!repeat)engineMessage({type:'gods',round})
      return true
    }
    const harvest=frame?.basin?.journey?.harvest
    if(!adventure && !room && harvest && /^(Digit|Numpad)[67]$/.test(key)){
      if(!repeat)engineMessage({type:'harvest',round,order:key.endsWith('7')})
      return true
    }
    const walk=frame?.basin?.journey?.walking
    if (!adventure && !room && !backwards && frame && walk?.hp && /^(Digit|Numpad)[45]$/.test(key) &&
        (walk.aboard || (walk.roaming && key.endsWith('5')) || dist2(walk,frame.heroes[0])<152**2)){
      if(!repeat)engineMessage({type:'citadel',round,alt:key.endsWith('5')})
      return true
    }
    const dead=frame?.basin?.journey?.afterlife
    // In the adventure, 1–4 always give army orders. Trials retain their original bindings.
    if (!adventure && !room && !backwards && dead && (dead.crown.stage||dead.choice!==undefined) && /^(Digit|Numpad)[23]$/.test(key)){
      if(!repeat)engineMessage({type:'rite',round,mercy:key.endsWith('3')})
      return true
    }
    if (!adventure && key==='KeyG' && frame?.basin?.journey?.challenge!==undefined && !room) {
      if(!repeat)engineMessage({type:'challenge',round})
      return true
    }
    if (!adventure && key==='KeyY' && frame?.basin?.journey?.dragon.stage==='grown' && !room) {
      if(!repeat)engineMessage({type:'ride',round})
      return true
    }
    if (key==='KeyU' && frame?.basin?.journey) {
      if(!repeat)kitPress('toggle')
      return true
    }
    if (key === 'KeyM' && size) {
      if (!repeat) openMap()
      return true
    }
    if (hud.overview?.key(key,repeat,backwards)) return true
    if (key==='KeyP' && frame?.basin?.journey && command.paths) {
      if(!repeat)command.paths.show()
      return true
    }
    if(frame?.basin && !canBuild(frame.basin,side) && ['KeyB','KeyG','KeyC','KeyZ','KeyX'].includes(key))return true
    if (key === 'KeyG' && frame?.basin) {
      if (!repeat) {
        const mode = frame.basin.teams[side].policy ?? 1
        controls.action({works:worksOrder(frame.basin, -1, GUARD_ORDERS[(mode+1)%3])})
      }
      return true
    }
    if (key==='KeyC' && hud.lineage?.available) {
      if (!repeat) {
        library.close()
        hud.office?.close()
        hud.finds?.close()
        hud.legends?.close()
        hud.lineage.toggle()
      }
      return true
    }
    if (hud.legends?.key(key,repeat)) return true
    if (hud.lineage?.key(key,repeat)) return true
    if(key==='KeyL'){hud.office?.close();hud.finds?.close()}
    if(size&&library.key(key,repeat))return true
    if(key==='KeyV')hud.office?.close()
    if(hud.finds?.key(key,repeat)||hud.office?.key(key,repeat)) return true
    if(key==='KeyN' && command.realm){
      if(!repeat)command.realm.action('watch')
      return true
    }
    if (key==='Tab' && !room && growth) {
      if(!repeat) command.launch()
      return true
    }
    return false
  },
  closePanels:()=>{road.close();command.close();closeDecision();hud.overview?.close();hud.office?.close();hud.finds?.close();library.close()},
  skillKey:key=>hud.skills?.key(key)??false,
  closeSkills:()=>hud.skills?.close(),
  supply:()=>hud.supply?.toggle(),
  closeSupply:()=>hud.supply?.close()??false,
  review,
  edit,
  editing: () => (frame?.basin?.teams[side].editing ?? -1)>=0,
  zoom: (by) => world?.zoomBy(by),
  point: (x, y) => world?.point(x, y),
  aim: (x, y) => frame?.basin?.journey?.pass?.expedition?
    mountain.aim(x,y):world?.aim(x, y) ?? 0,
  send: input,
  blur: () => {
    if (!room && active()) openMenu()
  },
})

function kitPress(what:string) {
  if (!active() || !frame?.basin?.journey || command.open || command.realm?.active ||
      command.paths?.open || tactics.active || controls.choosing || (decision && decision!=='armory')) return
  if (!decision) {
    library.close()
    hud.office?.close()
    hud.finds?.close()
  }
  hud.armory?.press(what)
  sound.click()
}
function closeDecision() {
  if (decision) hud[decision]?.close()
}
function planning(panel: DecisionPanel, open: boolean) {
  if (open) {
    if (!active() || decision === panel) return
    const before = decision
    decision = panel
    if (before) hud[before]?.close()
    else {
      controls.releaseField()
      engineMessage({ type: 'pause', paused: true })
    }
    if (panel === 'office' || panel === 'armory') engineMessage({ type: 'sync' })
    hudRoot.dataset.planning = panel
  } else if (decision === panel) {
    decision = undefined
    delete hudRoot.dataset.planning
    if (active()) engineMessage({ type: 'pause', paused: false })
  }
}

hud.issue = cmd => {
  if (!active() || tactics.active || controls.choosing) return
  if (decision === 'office' && !room && frame?.soloGrowth && 'works' in cmd && cmd.works) {
    const id = ++nextWorksId
    hud.office?.track(id, cmd.works)
    engineMessage({ type: 'works', round, id, life: frame.heroes[side].life, works: cmd.works })
    return
  }
  // Ordinary field input is accepted only after resuming combat.
  closeDecision()
  controls.action(cmd)
}
function openMap() {
  if (!active() || !hud.overview) return
  closeDecision()
  controls.disarmNavigation()
  controls.keyboardAim()
  if (hud.overview.open) {
    hud.overview.close()
    return
  }
  library.close()
  hud.skills?.close()
  hud.office?.close()
  hud.finds?.close()
  hud.supply?.close()
  if ((frame?.basin?.teams[side].editing ?? -1) >= 0) edit()
  hud.overview.launch()
}
function edit() {
  const v=frame?.basin
  if(!v||!frame||!canBuild(v,side)) return
  const editing=v.teams[side].editing>=0
  const index=editing ? -1 : nearEdit(v,side,frame.heroes[side])
  if(index>=0 || editing) controls.action({edit:index,editSerial:v.buildings[index]?.serial})
}
function review() {
  const j=frame?.basin?.journey
  if (frame && j?.ready && !j.opening) {
    // Releasing F at another banner must never switch the oath.
    const banner=j.town===j.seat && j.heart && chosen(j.heart.delegates,frame.heroes[0])
    return { action:'rally' as const, target:banner?kindIndex[banner.kind]:-1, raised:0, serial:0 }
  }
  if (frame?.basin && !canBuild(frame.basin,side)) {
    const find=roadFind(frame.basin,frame.heroes[side])
    return find && {action:find.kind, target:find.id, raised:0, serial:0}
  }
  const focus = frame?.basin?.teams[side].focus
  if (frame && focus && !preview(frame,side,focus).blocked) return expectPlot(frame.basin!,focus)
}

function engineMessage(msg: Control) {
  engine?.postMessage(msg)
}
function transmit(packet: Packet) {
  if (!packet.retry && packet.id && packet.cmd.dispatch) hud.overview?.track(packet.id)
  if (!packet.retry && packet.id && (packet.cmd.works || packet.cmd.project || packet.cmd.dispatch))
    hud.office?.track(packet.id)
  if (host()) engineMessage({ type: 'input', side: 0, ...packet })
  else room!.send({ type: 'input', ...packet })
}
function input(cmd: Input, clear = false) {
  const pass=frame?.basin?.journey?.pass
  if(pass?.panel||pass?.expedition){
    if(!pass.panel&&active())engineMessage({type:'mountainInput',round,cmd:clear?neutral():cmd})
    return
  }
  if(frame?.basin?.onslaught?.frozen)return
  if (stage !== 'game' || !frame || frame.outcome !== null || (room && linked !== 'connected')) return
  // F at an empty building pad is the local shortcut into the same decision
  // as B. Repairs, replacement, pickups and ferry actions stay direct.
  const p = cmd.expect
  if (cmd.interact && p && hud.office?.planning && p.replaces === undefined &&
      WORKSHOPS.some(kind => kind === p.action)) {
    hud.office.show(p.target)
    hud.office.press('pick/' + p.action)
    return
  }
  if (!outbox.issue(cmd, frame.tick, frame.heroes[side].life, performance.now(), transmit, clear) && !clear)
    notice('orderQueueFull')
}

function notice(msg: Word) {
  messageText(t(msg))
}
function messageText(text:string) {
  clearTimeout(toastTimer)
  toast.textContent = text
  toast.hidden = false
  toastTimer = window.setTimeout(() => {
    toast.hidden = true
  }, 1900)
}

function toolbar() {
  const help = stage === 'lobby' && !overlay ? menu.small('help', 'book', 'controls') : ''
  tools.innerHTML = help + menu.toolbar(settings.audio)
}
function draw() {
  const battle = inMatch()
  const main = stage === 'home' && !overlay
  app.dataset.stage = stage
  app.classList.toggle('reduced', settings.reduced)
  field.hidden = hudRoot.hidden = !battle
  titleRoot.hidden = !main
  find('#landscape').hidden = battle
  const current=()=>!room?campaignContinue(saves.info,saves.loading,saves.problem):''
  const savePanel=()=>saves.id?campaignPause(saves.info,saves.saving,saves.problem,saves.replacing):''
  if (main) titleRoot.innerHTML = menu.title(current())
  tools.hidden = battle && !overlay && stage !== 'end' && linked !== 'retrying'
  toolbar()
  let body = ''
  if (stage === 'error' && error) {
    const retry = !['left', 'graphics', 'unsupported', 'version', 'expired'].includes(error)
    body = menu.panel(
      error === 'graphics' ? 'alert' : 'connection',
      `<p>${t(error)}</p>${retry ? menu.btn('retry', 'retry', true) : ''}${menu.btn('home', 'home', !retry)}`,
    )
  } else if (linked === 'retrying' && room) {
    body = menu.panel(
      'reconnect',
      `<div class="loader"></div><p>${t('holdRoom')}</p>${menu.btn('home', 'leave')}`,
      '',
    )
  } else if (overlay === 'library') body=library.menu(stage==='end'?frame?.basin?.teams[side]:undefined)
  else if (overlay === 'help') body = menu.guide()
  else if (overlay === 'leave' || overlay === 'reset') body = menu.confirmLeave(!room, overlay === 'reset',savePanel())
  else if (overlay === 'menu') body = menu.pause(!room, settings, host(),savePanel())
  else if (stage === 'join') body = menu.joiner(code)
  else if (stage === 'lobby') {
    if (room && linked === 'opening') {
      body = menu.panel(
        host() ? 'creating' : 'connecting',
        `<div class="loader"></div>${menu.btn('home', 'cancel')}`,
      )
    } else if (preparing) {
      body = menu.panel('load', '<div class="loader"></div>')
    } else {
      body = trial && !room ? menu.warLobby(trial,startsTown(trial)?current():'') : menu.lobby(
        { plan, drill, host: host(), solo: !room, code: room?.code || '', size, growth, ready, linked },
        settings.auto,current(),
      )
    }
  } else if (stage === 'end' && frame) body = menu.results(frame, side, !room, again, otherAgain, host())
  veil.innerHTML = body
  veil.hidden = !body
  hudRoot.inert = !!body
  if (stage === 'join') {
    const input = document.querySelector<HTMLInputElement>('#code')!
    input.focus()
    input.select()
  }
  if (stage !== 'game') count.hidden = true
}

function toggle(id: keyof menu.Settings) {
  settings[id] = !settings[id]
  save(id, settings[id] ? '1' : '0')
  sound.enabled = settings.audio
  if (id === 'audio') {
    sound.unlock()
    toolbar()
    return
  }
  if (id === 'auto') {
    controls.keyboardAim()
    if (stage === 'game' && !overlay) {
      if (frame) hud.render(frame, room?.ping ?? 0, settings.auto)
      return
    }
  }
  draw()
}

function rebuildHud() {
  road.close()
  closeDecision()
  command.close()
  hud.build(side, size, !room)
  command.mount(!room && !!growth,trial==='ford')
  road.mount()
  if(titanDemo(trial)&&world)showDemoView(hudRoot,world.battlefieldView)
  if (!room && growth) {
    if(hud.armory)hud.armory.bestow=(id,serial)=>engineMessage({type:'bestow',round,id,serial})
    hud.wear=(slot,item)=>engineMessage({type:'equip',round,slot,item})
    for (const panel of ['office', 'lineage', 'legends', 'armory'] as const) {
      const picker = hud[panel]
      if (picker) picker.planning = open => planning(panel, open)
    }
  }
  if (frame) {
    hud.render(frame, room?.ping ?? 0, settings.auto)
    command.update(frame)
    road.update(frame,command.paths?.tracked)
    mountain.update(frame,settings.auto)
    if(frame.basin?.onslaught)updateOnslaught(hudRoot,frame,toggle=>engineMessage({type:'onslaught',round,toggle}))
  }
}

function animate(now: number) {
  if (!inMatch()) return
  if (stage === 'game' && frame && world) {
    if (room) {
      const stale = !countdownAt && frame.outcome === null && now - lastFrameAt > 280
      hud.connection(stale || room.slowUntil > now || room.ping > 180)
    }
    const office=hud.office
    const location=office?.takeLocation()
    if(location)world.highlight(location)
    world.locate(office?.locating && active() ? office.marker : undefined)
    if(frame.basin?.journey?.pass?.expedition)mountain.paint(frame,settings.reduced,world.zoomAt(now))
    else world.paint(
      now,
      active() && !frame.basin?.onslaught?.frozen ? controls.snapshot() : neutral(),
      side ? (room?.ping ?? 0) : 0,
      settings.reduced,
      combatText,
      !overlay && !preparing && linked!=='retrying',
      hud.sidebar,
      !!hud.overview?.open,
      hud.masks,
      frame.soloGrowth ? command : undefined,
    )
    // The first tank targets you immediately. Give the renderer time to
    // build the world before starting that first dodge window.
    if(waitingForArena && active()){
      waitingForArena=false
      countdown(0)
    }
    const left = countdownAt - performance.now()
    const label = frame?.basin?.journey ? '' : left > 0 ? String(Math.ceil(left / 1000)) : fightUntil > now ? t('fight') : ''
    if (label !== count.textContent) count.textContent = label
    count.hidden = !label || !!overlay || linked === 'retrying'
  }
  loop = requestAnimationFrame(animate)
}

function loadWorld() {
  if (!boot)
    boot = import('./view/world')
      .then(async ({ World }) => {
        const scene = new World()
        await scene.mount(field)
        world = scene
      })
      .catch((err) => {
        boot = undefined
        throw err
      })
  return boot
}

function present(data: ArrayBuffer, reconnect = data) {
  if ((stage !== 'game' && stage !== 'end') || !world) return
  let f: Frame
  try {
    f = !room && growth ? unpackSolo(data) : unpack(data)
  } catch {
    return
  }
  if (f.round !== round || f.size !== size || f.growth !== growth || (frame && f.tick < frame.tick)) return
  if (frame && frame.outcome !== null) {
    // Re-ack a retried terminal frame even after the debrief is open.
    if (side && f.tick === frame.tick && f.outcome === frame.outcome) room?.seen(f.round, f.tick)
    return
  }
  if (stage !== 'game') return
  if (side) room?.seen(f.round, f.tick)
  lastFrameAt = performance.now()
  const issued = f.heroes[side].orderTick
  if (issued && f.tick - issued < 5 && issued !== frame?.heroes[side].orderTick) sound.click()
  if (frame && frame.heroes[side].life !== f.heroes[side].life) controls.transfer()
  if (frame && f.ack.rejectedPress && f.ack.rejectedPress !== frame.ack.rejectedPress)
    notice('combatQueueFull')
  if (frame && f.ack.expiredPress && f.ack.expiredPress !== frame.ack.expiredPress)
    notice('expiredOrder')
  intel.project(f,side)
  if(f.basin?.onslaught)prepareOnslaught(f,frame)
  const prior=frame?.basin?.journey?.pass,pass=f.basin?.journey?.pass
  if(pass?.panel!==prior?.panel||!!pass?.expedition!==!!prior?.expedition||!!pass?.depth?.away!==!!prior?.depth?.away||
    pass?.expedition?.outcome!==prior?.expedition?.outcome)controls.reset()
  frame = f
  mountain.update(f,settings.auto)
  if (f.outcome === null && (!room || linked === 'connected')) {
    for (const [, , result] of outbox.reconcile(f.ack, performance.now(), transmit) ?? [])
      if (result === 'expiredOrder' || result === 'badOrder') notice(result)
  }
  const defeat = world.accept(f)
  if (defeat) sound.defeat(defeat)
  if (hud.overview?.open && f.heroes[side].hp > 0 && imminent(f,side)) {
    hud.overview.close(true)
    controls.disarmNavigation()
  }
  if (hud.office?.open && !hud.office.planning && imminent(f,side)) {
    hud.office.imminent()
    controls.disarmNavigation()
    if(f.basin && f.basin.teams[side].editing>=0)controls.action({edit:-1})
  }
  hud.render(f, room?.ping ?? 0, settings.auto)
  command.update(f)
  if(waitingForBriefing){
    waitingForBriefing=false
    const rival=f.basin?.journey?.conquest?.rival
    if(rival?.initiative?.rematchTrial||rival?.siege?.trial||rival?.tide?.trial)command.paths?.show()
    if(!command.paths?.open)countdown(0)
  }
  road.update(f,command.paths?.tracked)
  if(f.basin?.gauntlet)updateGauntlet(hudRoot,f.basin.gauntlet,action=>engineMessage({type:'practice',round,action}),f)
  if(f.basin?.onslaught)updateOnslaught(hudRoot,f,toggle=>engineMessage({type:'onslaught',round,toggle}))
  if(command.paths)command.paths.onTrade=(decree,town)=>engineMessage({type:'decree',round,decree,town})
  sound.frame(f, side)
  if(!room&&f.outcome===null&&f.tick>=saves.next&&!saves.replacing)void saveKingdom(false)
  if (f.outcome !== null) {
    finalPacket = reconnect
    controls.reset()
    endTimer = window.setTimeout(() => {
      stage = 'end'
      overlay = null
      cancelAnimationFrame(loop)
      draw()
      rematchIfReady()
    }, 650)
  }
}

function setupWorker(restored?:Worker) {
  if (engine&&!restored) return
  engine = restored??gameWorker()
  engine.onmessage = ({ data }: MessageEvent<ArrayBuffer | [ArrayBuffer, ArrayBuffer] | FieldReply | WorksReply | import('./game/runner').SaveReply>) => {
    if (stage !== 'game') return
    if ('type' in data) {
      if (data.type==='campaignData'||data.round !== round || room || !growth) return
      if (data.type === 'works') hud.office?.receipt(data)
      else command.receive(data.result)
      return
    }
    if (!Array.isArray(data)) return present(data)
    const [local,remote]=data
    present(local,remote)
    room?.send(remote,remote === finalPacket,frame?.tick)
  }
  engine.onerror = () => fail('graphics')
}

function clearCountdown() {
  clearTimeout(countdownTimer)
  countdownAt = 0
  fightUntil = 0
  count.hidden = true
}

function countdown(ms: number) {
  clearCountdown()
  const go = () => {
    countdownAt = 0
    if (host()) engineMessage({ type: 'pause', paused: !!room && linked !== 'connected' })
    controls.send()
    // A zero countdown restores an ongoing round, sometimes its result.
    // The connection already rang. Do not announce a second start.
    if (ms > 0) {
      fightUntil = performance.now() + 480
      sound.bell()
    }
  }
  if (!ms) {
    go()
    return
  }
  countdownAt = performance.now() + ms
  countdownTimer = window.setTimeout(go, ms)
}

function run(n: Army, id: number, ms: number, expand: true | undefined,restored?:Resumed) {
  if (!world) return
  clearTimeout(endTimer)
  cancelAnimationFrame(loop)
  controls.reset()
  side = host() ? 0 : 1
  round = id
  outbox.reset(id)
  size = n
  growth = expand
  saves.start(!room&&!!growth&&!drill&&(!trial||startsTown(trial)),restored)
  frame = undefined
  finalPacket = undefined
  overlay = null
  ready = again = otherAgain = preparing = false
  stage = 'game'
  guidance.start()
  library.begin()
  sound.reset()
  world.reset(side, !size)
  world.battlefieldView=titanDemo(trial)?demoView():'fixed'
  if(trial==='away'||trial==='pursuit'||trial==='bell')world.zoomBy(-.18)
  if(trial==='onslaught')world.zoomBy(.025)
  else if(titanDemo(trial))world.zoomBy(-.21)
  else if(startsTown(trial))world.zoomBy(.12)
  else if(trial==='allies')world.zoomBy(.34)
  else if(trial==='skyguard'||trial==='gauntlet')world.zoomBy(.48)
  else if(trial && worldTrial(trial))world.zoomBy(trial==='five'||trial==='sunbird'?.27:trial==='bequest'?.1:-.1)
  if(trial && heartTrial(trial))world.zoomBy(trial==='assembly'?.34:trial==='hunt'||trial==='rival'?.16:-.12)
  if(trial && deadTrial(trial))world.zoomBy(trial==='siege'||trial==='black'?.16:.34)
  if(trial && formationTrial(trial))world.zoomBy(trial==='line'||trial==='wings'?.45:.35)
  rebuildHud()
  if(restored){
    const {client}=restored.reply
    Object.assign(intel,client.intel)
    Object.assign(roadFeed,client.feed)
    if(client.journal)command.paths?.restore(client.journal)
  }
  draw()
  if(restored){
    setupWorker(restored.worker)
    engineMessage({type:'sync'})
  }else if (host()) {
    setupWorker()
    room?.send({ type: 'start', size, growth, round, countdown: ms })
    const bot = defaultPlan()
    const seed = !room && (trial || growthPreview) ? (trial==='succession'?903:351) : crypto.getRandomValues(new Uint32Array(1))[0]
    engineMessage({
      type: 'start',
      solo: !room,
      trial: room ? undefined : trial,
      round,
      size,
      paused: true,
      scenario: {
        plans: [plan, room ? opponentPlan : bot],
        adventure: !room && growth && !drill && trial!=='ford' ? true : undefined,
        opening: !room && growth && !drill && (!trial||trial==='teacher'||trial==='council'||trial==='glass'||campaignTrial(trial)) ? true : undefined,
        growth,
        seed, drill: room || drill==='intro' || drill==='crisis' ? undefined : drill,
        crisis: !room && drill==='crisis' ? true : undefined,
        intro: !room && drill==='intro',
      },
    })
    if (!room && size && drill==='intro') {
      save('intro','1')
      drill=undefined
    }
  }
  waitingForArena=!room&&(trial==='gauntlet'||trial==='allies'||trial==='onslaught')
  // Read the plan on the worker's first paused frame. Closing the journal
  // or giving a captain an order starts the battle.
  waitingForBriefing=!room&&!restored&&(trial==='rurik'||trial==='diversion'||trial==='standard'||trial==='brothers'||trial==='remembrance'||trial==='eyes'||trial==='price'||trial==='stags'||trial==='offensive'||trial==='tide')
  if(!waitingForArena&&!waitingForBriefing)countdown(ms)
  loop = requestAnimationFrame(animate)
}

async function begin() {
  if (!host() || preparing || (room && linked !== 'connected')) return
  const session = room
  const revision = room?.revision
  const which = stage
  preparing = true
  if (!world) draw()
  try {
    await loadWorld()
    if (room !== session || stage !== which || !preparing) return
    if (room && (linked !== 'connected' || revision !== room.revision || (which === 'lobby' && !ready))) {
      preparing = false
      draw()
      return
    }
    // Adventures show actionable prompts on the first frame. A hidden
    // countdown here swallowed the first F or Tab on a fast load.
    run(size, round + 1, room ? 3000 : growth && !drill ? 0 : 1300, growth)
  } catch {
    fail('graphics')
  }
}

function rematchIfReady() {
  if (host() && again && otherAgain && stage === 'end') void begin()
}

function message(msg: Message | ArrayBuffer) {
  if (msg instanceof ArrayBuffer) {
    if (pendingStart) pendingStart.latest = msg
    else present(msg)
    return
  }
  switch (msg.type) {
    case 'lobby':
      pendingStart = undefined
      if (inMatch()) toLobby()
      if (stage === 'lobby') {
        size = msg.size
        growth = msg.growth
        ready = false
        draw()
      }
      break
    case 'ready':
      if (stage === 'lobby' && size === msg.size && growth === msg.growth) {
        opponentPlan = msg.plan
        ready = msg.value
        if (ready) sound.bell()
        draw()
      }
      break
    case 'start':
      if ((inMatch() || (stage === 'lobby' && ready)) && (msg.size !== size || msg.growth !== growth)) break
      if (msg.round < round || (msg.round === round && (!inMatch() || msg.countdown > 0))) break
      if (!world) {
        pendingStart = {
          size: msg.size,
          growth: msg.growth,
          round: msg.round,
          at: performance.now() + msg.countdown,
        }
        const pending = pendingStart
        void loadWorld()
          .then(() => {
            if (pendingStart !== pending) return
            const { size, round, at, latest } = pendingStart
            pendingStart = undefined
            run(size, round, Math.max(0, at - performance.now()), pending.growth)
            if (latest) present(latest)
            if (pending.again) message({ type: 'again', round, size, growth })
          })
          .catch(() => fail('graphics'))
      } else run(msg.size, msg.round, msg.countdown, msg.growth)
      break
    case 'input':
      if (stage === 'game' && msg.round === round) engineMessage({ ...msg, side: 1 })
      break
    case 'again':
      if (pendingStart && pendingStart.round === msg.round) {
        if (pendingStart.size !== msg.size || pendingStart.growth !== msg.growth) break
        pendingStart.again = true
        break
      }
      if (msg.round !== round || msg.size !== size || msg.growth !== growth || !inMatch()) break
      // A vote from the authoritative host can precede a retried result.
      // It takes effect only in that round's result screen. Never bank a
      // premature vote from the guest on the host.
      if (host() && (!frame || frame.outcome === null)) break
      otherAgain = true
      if (stage === 'end') {
        draw()
        rematchIfReady()
      }
      break
  }
}

function onLink(status: LinkState, reason?: Reason) {
  linked = status
  if (status === 'error') {
    fail(reason || 'network')
    return
  }
  if (status === 'retrying') {
    outbox.reset(round)
    controls.reset()
    clearCountdown()
    if (host()) engineMessage({ type: 'pause', paused: true })
    ready = false
    overlay = null
  } else if (status === 'connected') {
    sound.bell()
    if (host()) {
      if (stage === 'lobby') room!.send({ type: 'lobby', size, growth })
      if (inMatch()) {
        room!.send({ type: 'start', size, growth, round, countdown: 0 })
        if (frame && frame.outcome !== null) {
          // The final frame is cached because the worker stops after a win.
          if (finalPacket) room!.send(finalPacket, true, frame.tick)
          if (again) room!.send({ type: 'again', round, size, growth })
        } else {
          engineMessage({ type: 'sync' })
          engineMessage({ type: 'pause', paused: false })
        }
      }
    }
  }
  draw()
}

function closeRound() {
  mountain.reset()
  saves.start(false)
  clearTimeout(endTimer)
  clearCountdown()
  cancelAnimationFrame(loop)
  controls.reset()
  engine?.terminate()
  engine = undefined
  outbox.reset()
  side = 0
  finalPacket = frame = undefined
  pendingStart = undefined
  overlay = null
  preparing = ready = again = otherAgain = false
}

function toLobby() {
  closeRound()
  stage = 'lobby'
  if (host()) room?.send({ type: 'lobby', size, growth })
  draw()
}

function stop() {
  closeRound()
  room?.close()
  room = undefined
  round = 0
  linked = 'opening'
  if (location.hash) history.replaceState({}, '', location.pathname + location.search)
}

function fail(reason: Reason | 'graphics') {
  stop()
  error = reason
  stage = 'error'
  draw()
}

function home() {
  if(trial)history.replaceState({},'',location.pathname)
  trial=undefined
  stop()
  stage = 'home'
  code = ''
  draw()
}

function setup(mode: 'solo' | 'create' | 'join', invite = '') {
  stop()
  code = invite
  stage = 'lobby'
  // This playtest opens on the growing tribe. Fixed sizes remain selectable.
  size = 40
  growth = true
  if (mode==='solo') {
    plan={...savedPlan(),weapon:'sword',armor:'lightArmor'}
    drill=undefined
  } else plan=savedPlan()
  if (mode !== 'solo') {
    if (invite) history.replaceState({}, '', '#join=' + invite)
    room = new Room(invite || null, { link: onLink, receive: message })
  }
  draw()
  void loadWorld().catch(() => {
    if (stage === 'lobby') fail('graphics')
  })
}

async function readyUp() {
  const session = room
  if (!session || host() || linked !== 'connected' || preparing) return
  const revision = session.revision
  if (!ready) {
    preparing = true
    if (!world) draw()
    try {
      await loadWorld()
    } catch {
      fail('graphics')
      return
    }
    preparing = false
    if (room !== session || linked !== 'connected' || stage !== 'lobby') return
    if (revision !== session.revision) {
      draw()
      return
    }
    if (!size) world!.prepare(true)
  }
  ready = !ready
  room!.send({ type: 'ready', size, growth, value: ready, plan })
  draw()
}

async function saveKingdom(manual:boolean,leave=false){
  if(!engine||!frame||room||!saves.id||saves.saving||!manual&&saves.replacing)return
  const worker=engine
  const saving=saves.save(worker,frame,trial,{intel,feed:roadFeed,journal:command.paths?.bookmark()},manual)
  if(overlay&&saves.saving)draw()
  const done=await saving
  if(engine!==worker||stage!=='game')return
  if(done&&leave){home();return}
  if(done&&manual)overlay='menu'
  if(overlay)draw()
  else if(!done&&saves.problem)messageText(saves.problem)
}

async function continueKingdom(){
  if(room||openingSave||preparing||saves.loading||!saves.info||(stage!=='lobby'&&stage!=='home'))return
  openingSave=true
  const opening=saves.open()
  draw()
  const restored=await opening
  if(!restored){openingSave=false;draw();return}
  try{
    await loadWorld()
    if(room||inMatch()){restored.worker.terminate();return}
    stop()
    const {reply}=restored
    plan=reply.scenario.plans[0]
    trial=reply.trial
    drill=undefined
    nextWorksId=0
    run(40,reply.round,0,true,restored)
    if(restored.recovered)messageText(say('Restored the previous save. The newest one could not be read.','最新存档无法读取，已恢复上一份存档。'))
    else messageText(say('Kingdom restored','王国进度已恢复'))
  }catch{
    restored.worker.terminate()
    fail('graphics')
  }finally{openingSave=false}
}

function openMenu() {
  if (!active()) return
  overlay = 'menu'
  controls.reset()
  if (!room) engineMessage({ type: 'pause', paused: true })
  draw()
}
function resume() {
  overlay = null
  if (!room) engineMessage({ type: 'pause', paused: false })
  draw()
}
function escape() {
  if(saves.manual||openingSave)return
  if(overlay==='library'){
    library.exitMenu()
    overlay=null
    draw()
    return
  }
  if (overlay === 'leave' || overlay === 'reset') {
    overlay = 'menu'
    draw()
  } else if (overlay === 'help') {
    overlay = stage === 'game' ? 'menu' : null
    draw()
  } else if (overlay === 'menu') resume()
  else if (stage === 'game') openMenu()
  else if (stage !== 'home' && stage !== 'end') home()
}

async function copy(link: boolean) {
  if (!room) return
  const value = link ? location.origin + location.pathname + '#join=' + room.code : room.code
  try {
    await navigator.clipboard.writeText(value)
    notice('copied')
  } catch {
    const box = document.createElement('input')
    box.value = value
    box.readOnly = true
    box.setAttribute('aria-label', t('manualCopy'))
    veil.querySelector('.roomcode')?.after(box)
    box.select()
    notice('manualCopy')
  }
}

function choose(key: string, value: string) {
  if (stage !== 'lobby' || (!host() && ready) || preparing) return
  if (key === 'matchEvent') {
    drill = value==='intro' || value==='crisis' ? value : EVENTS.find((k) => k === value)
  } else {
    const next = { ...plan, [key]: value }
    if (!['weapon', 'armor', 'specialty'].includes(key)) return
    const valid = readPlan(next)
    if (!valid) return
    plan = valid
    save('plan', JSON.stringify(plan))
  }
  draw()
  veil
    .querySelector<HTMLElement>('[data-pick="' + key + '"]')
    ?.focus({ preventScroll: true })
}
document.addEventListener('change', (e) => {
  const input = e.target
  if (input instanceof HTMLSelectElement && input.dataset.pick) choose(input.dataset.pick, input.value)
})
hudRoot.addEventListener('click', (e) => {
  if(e.target instanceof Element&&e.target.closest('#post-mara')&&!room&&active()&&!decision&&
    !controls.choosing&&frame?.basin?.journey?.posting?.offer){
    engineMessage({type:'watch',round})
    return
  }
  if (!(e.target instanceof HTMLCanvasElement) || !e.target.closest('.mini')) return
  const r = e.target.getBoundingClientRect()
  if(!active()||controls.choosing||decision)return
  const position={x:((e.clientX-r.left)/r.width)*FIELD.width,y:((e.clientY-r.top)/r.height)*FIELD.height}
  library.close()
  if(!tactics.active&&hud.office?.map(position)){
    hud.supply?.close()
    hud.skills?.close()
    hud.finds?.close()
    return
  }
  controls.dispatch(position)
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  if (stage !== 'join') return
  const raw = document.querySelector<HTMLInputElement>('#code')!.value
  const value = codeFrom(raw)
  if (value) setup('join', value)
  else find('#invalid').hidden = false
})

let reviewed: Input['expect']
window.addEventListener('pointerdown',(e)=>{
    reviewed=(e.target as HTMLElement).closest('[data-act=interact]')?review():undefined
    sound.unlock()
    const target=e.target as HTMLElement
    if(!decision && target.closest('#field,.team .supply,[data-act=inspect]')){
       library.close()
       hud.office?.close()
       hud.finds?.close()
    }
},{capture:true})
document.addEventListener('keydown',(e)=>{
  if(e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return
  if(overlay==='library'){
    if(e.code==='KeyL'&&!e.repeat){escape();e.preventDefault()}
    else if(library.key(e.code,e.repeat,true))e.preventDefault()
  }else if(!overlay&&(stage==='home'||stage==='end')&&e.code==='KeyL'&&!e.repeat){
    overlay='library';draw();e.preventDefault()
  }
})
window.addEventListener('keydown', () => sound.unlock(), { capture: true })
document.addEventListener('fullscreenchange', toolbar)
document.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest('button')
  if (!el || el.disabled || openingSave || saves.manual) return
  const act = el.dataset.act
  if (decision && !el.closest('#armory,#office,#lineage,#legend-choice,[data-act=pause],[data-atlas=open]') &&
      !(el.dataset.relic === 'skill' && frame?.basin?.teams[side].relic)) return
  if (el.dataset.kit) {
    el.blur()
    kitPress(el.dataset.kit)
    return
  }
  if (el.dataset.guard && frame?.basin) {
    if (!active() || controls.choosing || tactics.active) return
    const order = el.dataset.guard === 'returnHome' ? 'returnHome' : GUARD_ORDERS.find(k => k === el.dataset.guard)
    if (order) {
      el.blur()
      sound.click()
      controls.action({works:worksOrder(frame.basin, -1, order)})
    }
    return
  }
  if (el.dataset.lineage || el.dataset.civ) {
    if (!active() || controls.choosing || tactics.active) return
    if(e.detail) el.blur()
    sound.click()
    if(el.dataset.lineage) hud.lineage?.preview(el.dataset.lineage)
    else if(el.dataset.civ==='confirm') hud.lineage?.confirm()
    else {
      if (hud.lineage?.planning) {
        library.close()
        hud.skills?.close()
        hud.supply?.close()
        hud.finds?.close()
      }
      hud.lineage?.toggle()
    }
    return
  }
  if (el.dataset.relic || el.dataset.awaken) {
    if (!active() || controls.choosing || tactics.active) return
    if (e.detail) el.blur()
    sound.click()
    if (el.dataset.relic === 'skill') {
      if (frame?.basin?.teams[side].relic) {
        library.close()
        if (!decision) hud.office?.close()
        hud.finds?.close()
        hud.skills?.close()
        hud.supply?.close()
      }
      hud.legends?.press()
    } else if (el.dataset.relic === 'later') hud.legends?.close()
    else hud.legends?.choose(el.dataset.awaken)
    return
  }
  if (el.dataset.atlas) {
    if (el.dataset.atlas === 'open') openMap()
    return
  }
  if(el.dataset.manual){readGuide(el);sound.click();return}
  if(act==='library'||el.dataset.book){
    if(e.detail)el.blur()
    if(stage==='game'){
      if(!active()||controls.choosing)return
      if(el.dataset.book)library.press(el.dataset.book)
      else{
        tactics.cancel()
        hud.supply?.close()
        hud.skills?.close()
        hud.finds?.close()
        hud.office?.close()
        library.launch()
      }
    }else if(overlay==='library'){
      if(el.dataset.book==='close')escape()
      else if(el.dataset.book)library.press(el.dataset.book,true)
    }else if(!overlay&&(stage==='home'||stage==='end')){overlay='library';draw()}
    sound.click()
    return
  }
  if(el.dataset.office||el.dataset.find){
    library.close()
    if(!active()||controls.choosing)return
    // A build can receive its reply between the clicks of a double click.
    // The second click would otherwise construct it in a different town.
    if(decision==='office' && el.dataset.office==='submit' && e.detail>1)return
    if(e.detail)el.blur()
    tactics.cancel()
    hud.supply?.close()
    hud.skills?.close()
    sound.click()
    if(el.dataset.find){
      hud.office?.close()
      hud.finds?.press(el.dataset.find)
      return
    }
    hud.finds?.close()
    if(el.dataset.office==='supply')hud.supply?.toggle()
    else if(el.dataset.office==='open'&&!decision&&townDeskAvailable())road.towns(false)
    else if(el.dataset.office) hud.office?.press(el.dataset.office)
    return
  }
  if (el.dataset.order) {
    if (e.detail > 0) el.blur()
    // Campaign pointer presses issue Follow immediately, and can be held.
    // Keyboard and assistive clicks still use the regular click path.
    if (e.detail > 0 && el.matches('#hud.campaign [data-order=follow]')) return
    if(active()&&!decision&&!command.open&&command.tactic(el.dataset.order as Order))return
    controls.send(0, el.dataset.order as Order)
    return
  }
  if (!act) return
  sound.click()
  if (act === 'sound') {
    toggle('audio')
    return
  }
  if (act === 'screen') {
    const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    void p.catch(() => {})
    return
  }
  if (act === 'language') {
    if (stage === 'join') code = codeFrom(document.querySelector<HTMLInputElement>('#code')!.value)
    language(!zh)
    if (inMatch()) rebuildHud()
    draw()
    return
  }
  switch (act) {
    case 'continueKingdom':
      void continueKingdom()
      break
    case 'saveKingdom':
    case 'saveLeave':
      void saveKingdom(true,act==='saveLeave')
      break
    case 'skipTip':
      guidance.skip()
      if (frame) hud.render(frame,room?.ping??0, settings.auto)
      break
    case 'resetTips':
    case 'guidance':
      if (act==='guidance') guidance.toggle()
      else guidance.reset()
      draw()
      break
    case 'pin':
      controls.action({ pin: true })
      break
    case 'squadslot':
    case 'dispatch':
      controls.dispatch(undefined,Number(el.dataset.squad)||undefined)
      break
    case 'edit':
      edit()
      break
    case 'interact': {
      const expect=e.detail ? reviewed : review()
      reviewed=undefined
      if(expect)controls.action({interact:true,expect})
      break
    }
    case 'join':
      stage = 'join'
      draw()
      break
    case 'land':
    case 'rescue':
      if(active() && !room && frame?.basin?.journey?.walking?.aboard && !decision && !command.open && !command.realm?.active && !command.paths?.open){
        el.blur()
        engineMessage({type:'citadel',round,alt:el.dataset.act==='rescue'})
      }
      break
    case 'ride':
      if(active() && !room && !decision && !command.open && !command.realm?.active && !command.paths?.open){
        el.blur()
        engineMessage({type:'ride',round})
      }
      break
    case 'rank-view':
      if(titanDemo(trial)&&stage==='lobby'){
        selectView(el.dataset.view)
        draw()
      }else if(active()){
        el.blur()
        toggleDemoView()
      }
      break
    case 'trial':
      if(trial && stage==='lobby'){
        trial=chooseTrial(el.dataset.trial??null)
        const key=trial && worldTrial(trial)?'world':trial && heartTrial(trial)?'heart':trial && wealthTrial(trial)?'wealth':trial && roadTrial(trial)?'road':trial && armyTrial(trial)?'army':trial && godTrial(trial)?'gods':trial && harvestTrial(trial)?'harvest':trial && walkingTrial(trial)?'walking':trial && deadTrial(trial)?'unliving':trial && formationTrial(trial)?'formation':new URLSearchParams(location.search).has('dragon')?'dragon':'war'
        const ranks=titanDemo(trial)?'&ranks='+demoView():''
        history.replaceState({},'',location.pathname+'?'+key+'='+trial+ranks)
        draw()
      }
      break
    case 'ford':
      if(stage==='home' && chooseTrial('ford')){
        trial='ford'
        history.replaceState({},'',location.pathname+'?world=ford')
        setup('solo')
      }
      break
    case 'solo':
    case 'create':
      setup(act)
      break
    case 'change':
      if (host() && stage === 'end') toLobby()
      else if (host() && stage === 'game') {
        overlay = 'reset'
        draw()
      }
      break
    case 'endRound':
      if (host()) toLobby()
      break
    case 'retry':
      if (code) {
        stage = 'join'
        draw()
      } else setup('create')
      break
    case 'home':
      home()
      break
    case 'help':
      overlay = 'help'
      draw()
      break
    case 'closeHelp':
    case 'cancel':
      escape()
      break
    case 'leave':
      overlay = 'leave'
      draw()
      break
    case 'pause':
      openMenu()
      break
    case 'resume':
      resume()
      break
    case 'copyLink':
    case 'copyCode':
      void copy(act === 'copyLink')
      break
    case 'auto':
    case 'reduced':
      toggle(act)
      break
    case 'size': {
      const expand = el.dataset.n === 'growth' ? true : undefined
      const n = expand ? 40 : Number(el.dataset.n) as Army
      if ((n === size && expand === growth) || !host() || !ARMIES.includes(n)) break
      size = n
      growth = expand
      ready = false
      room?.send({ type: 'lobby', size, growth })
      draw()
      if (!e.detail) veil.querySelector<HTMLButtonElement>('.segments [aria-pressed=true]')?.focus({ preventScroll: true })
      break
    }
    case 'ready':
      void readyUp()
      break
    case 'start':
      if (stage === 'lobby' && (!room || ready)) void begin()
      break
    case 'again':
      if (stage !== 'end') break
      if (!room) void begin()
      else {
        again = true
        room.send({ type: 'again', round, size, growth })
        draw()
        rematchIfReady()
      }
      break
  }
})

function openInvite() {
  const value = codeFrom(new URLSearchParams(location.hash.slice(1)).get('join') || '')
  if (!value || inMatch()) return
  let returning = false
  try {
    returning = !!sessionStorage.getItem('alder-seat-' + value)
  } catch {
    /* private window */
  }
  if (returning) setup('join', value)
  else {
    code = value
    stage = 'join'
    draw()
  }
}
window.addEventListener('hashchange', openInvite)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&stage==='game'&&saves.id&&!saves.replacing&&frame?.tick!==saves.info?.tick)
    void saveKingdom(false)
})
void saves.check().then(()=>{if(!room&&(stage==='home'||stage==='lobby'))draw()})
const params = new URLSearchParams(location.search)
const growthPreview = (import.meta.env.DEV || import.meta.env.MODE==='war') && !location.hash && params.get('world')==='growth'
trial = !location.hash ? chooseTrial(params.get('world')??params.get('heart')??params.get('wealth')??params.get('road')??params.get('army')??params.get('gods')??params.get('harvest')??params.get('walking')??params.get('unliving')??params.get('formation')??params.get('dragon')??params.get('war')) : undefined
if(trial || growthPreview)setup('solo')
else {
  draw()
  openInvite()
}
