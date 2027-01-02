import { queueOrder, type QueueOrder } from './buildQueue'
import type { Decision, Packet } from './delivery'
import { attemptFieldAction, explainOrder, type ActionIssue } from './actionFeedback'
import { peopleOrder } from './people'
import { diplomacy } from './cityStates'
import { answerDecision, requestConversion, requestPledge } from './sharedDecision'
import { isRequestOrder } from './peopleRules'
import { startRaid } from './highway'
import { settleDispute } from './reprisals'
import { estateOrder } from './estates'
import { Battle } from './battle'
import { ageOrder, type AgePath, type AgeOrder } from './firstAge'
import { starOrder, type StarOrder, type StarStart } from './starAge'
import { learn, type Learn } from './talents'
import { remember } from './memorial'
import { passOrder, type PassOrder } from './mountainPass'
import { guestOrder } from './adventureOrders'
import { GuestCadence } from './frame-window'
import { deployTrial, type Trial } from './warTrial'
import { startsTown } from './worldTrial'
import { CampaignSave, canSave, DamagedCampaign, type ClientMemory, type SaveScope } from './campaignSave'
import { choosePattern, type PracticeAction } from './gauntlet'
import type { Scenario, WorksOrder } from './content'
import { sendFieldOrder, type FieldGoal } from './fieldCommand'
import type { TacticalOrder } from './fieldTactics'
import { thunderstep } from './thunderstep'
import { neutral, STEP, type Army, type Frame, type Kingdoms, type Side } from './model'
import { cleanInput, pack, packSeats, unpackSolo } from './wire'
import type { Find, Slot } from './treasures'

export type Control =
  | {type:'people';round:number;order:import('./peopleRules').PeopleOrder}
  | Learn
  | {type:'townQueue';round:number;order:QueueOrder}
  | {type:'diplomacy';round:number;order:import('./cityStates').CityOrder}
  | {type:'highway';round:number;order:import('./highwayRules').HighwayOrder}
  | import('./weaponChoice').WeaponDecision
  | {type:'estate';round:number;order:import('./estateRules').EstateOrder}
  | {type:'remember';round:number;id:string;serial:number}
  | {type:'pass';round:number;order:PassOrder}
  | {type:'mountainInput';round:number;cmd:import('./model').Input}
  | { type:'setKingdoms'; round:number; mode:Kingdoms }
  | { type:'journal'; round:number; requestId:number }
  | { type:'saveCampaign'; round:number; requestId:number; client:ClientMemory; scope?:SaveScope }
  | { type:'loadCampaign'; data:ArrayBuffer; preview?:true; scope?:SaveScope }
  | { type: 'adventure'; round: number; action: unknown }
  | { type: 'start'; size: Army; solo: boolean; round: number; scenario: Scenario; paused?: boolean; trial?: Trial; firstPath?:AgePath; starStart?:StarStart }
  | { type: 'starAge'; round:number; order:StarOrder }
  | { type: 'firstAge'; round:number; order:AgeOrder }
  | ({ type: 'input'; side: Side } & Packet)
  | { type: 'guestSeen'; round: number; tick: number }
  | { type: 'pause'; paused: boolean }
  | { type: 'visibility'; hidden: boolean }
  | { type: 'practice'; round:number; action:PracticeAction }
  | { type: 'onslaught'; round:number; toggle:import('./onslaught').BattleSwitch }
  | { type: 'works'; round: number; id: number; life: number; works: WorksOrder }
  | { type: 'field'; round: number; order: { slots: number[]; summons?:number[]; goal: FieldGoal } | { leap: number } | {banners:import('./bannerRules').BannerOrder} | TacticalOrder }
  | { type:'bestow'; round:number; id:import('./relics').RelicId; serial:number; action:'lend'|'recover' }
  | { type:'encounter'; round:number; action:'relic'|'travelers'|'history'; intent?:string }
  | { type: 'equip'; round: number; slot: Slot; item: Find | null }
  | { type: 'ride'|'challenge'|'crossing'|'watch'; round:number; intent?:string }
  | { type: 'barter'; round:number; target?:string; intent?:string }
  | { type: 'greet'; round:number }
  | { type: 'invite'; round:number; actor:number }
  | { type:'commission'; round:number; town:number; kind:import('./opening').ProjectKind; cost?:import('./wealth').Good; site:import('./model').Vec }
  | { type:'shipment'; round:number; town:number; from:number; cargo:import('./wealth').Good; protection?:import('./convoy').Protection }
  | { type: 'pledge'; round:number; town:number; banner:number; flag?:import('./flagDesign').FlagDesign }
  | { type: 'vote'; round:number; id:number; accept:boolean }
  | { type: 'escort'; round:number; merchant:number; town:number; cargo:import('./wealth').Good }
  | { type:'decree'; round:number; decree:import('./charters').Decree; town:number }
  | { type:'rite'; round:number; mercy:boolean; expect?:number|'crown'|'throne'; graves?:number[];convert?:boolean }
  | { type:'citadel'; round:number; alt:boolean; expect?:import('./walkingRealm').CitadelOrder }
  | { type:'guilds'; round:number; lead:boolean; target?:string }
  | { type:'gods'; round:number; intent?:string }
  | { type:'harvest'; round:number; order:boolean; intent?:string }
  | { type: 'sync' }

export type ActionReply = { type:'actionIssue'; round:number; issue:ActionIssue }
export type FieldReply = {
  type: 'field'
  guest?: boolean
  round: number
  result: ReturnType<typeof sendFieldOrder> | 'leap' | 'blocked' | 'banners' | 'tactic'
}
export type WorksReply = { type: 'works'; round: number; id: number; result: Decision }
export type JournalReply={type:'journal';round:number;requestId:number;diagnostics?:import('./journalHistory').JournalDiagnostics}
export type SaveReply={type:'campaignData';round:number;requestId:number;tick:number;expedition?:Kingdoms|'shared';data?:ArrayBuffer}
export type LoadReply={type:'loaded';round:number;tick:number;scenario:Scenario;trial?:Trial;client:ClientMemory;preview?:Frame}

let campaignSave:CampaignSave|undefined

async function saveCampaign({round,requestId,client,scope}:Extract<Control,{type:'saveCampaign'}>){
  const tick=battle?.tick??0
  const expedition=battle?.partner?(battle.kingdoms??'shared'):undefined
  try{
    if(!campaignSave||!battle||battle.round!==round)throw new Error('No active kingdom')
    const writing=campaignSave.write(client,scope)
    // Do not charge the player simulation time spent taking the snapshot.
    prev=performance.now()
    const data=await writing
    self.postMessage({type:'campaignData',round,requestId,tick,expedition,data} satisfies SaveReply,{transfer:[data]})
  }catch(error){
    console.error('Campaign save failed',error)
    self.postMessage({type:'campaignData',round,requestId,tick} satisfies SaveReply)
  }
}

// Always import in a fresh worker. A failed load cannot mutate the running
// game or leave terrain or controller state in the recovery attempt.
async function loadCampaign({data,preview,scope}:Extract<Control,{type:'loadCampaign'}>){
  try{
    const {save,client}=await CampaignSave.read(data,preview,scope)
    battle=save.battle
    paused=solo=true
    campaignSave=save
    if(battle.partner){
      // A new room has new clients. Never replay pending key presses,
      // construction requests or held movement from either old connection.
      battle.release(0)
      battle.releasePartner()
    }else battle.clearHeld(0)
    const {round,tick}=battle
    // Imports must also produce a real playable frame. Do all of this in
    // the disposable worker, without touching the active map or local save.
    const frame=preview?unpackSolo(pack(battle)):undefined
    self.postMessage({type:'loaded',round,tick,scenario:save.scenario,trial:save.trial,client,preview:frame} satisfies LoadReply)
  }catch(error){
    if(!preview)console.error('Campaign load failed',error)
    self.postMessage({type:'loadFailed',corrupt:error instanceof DamagedCampaign})
  }
}
export type GuestFrame = { type:'guestFrame'; round:number; tick:number; data:ArrayBuffer }

let battle: Battle | undefined,
  trialStep: (() => void) | undefined,
  solo = false,
  paused = false,
  prev = 0,
  lag = 0
const last = [0, 0]
let lastWorks = 0
let lastRemoteTick = -4
let guestCadence = new GuestCadence()
let hidden = false
const guestEffects: Battle['fx'] = []
const guestContacts: Battle['contacts'] = []
function send(force = true) {
  const game = battle!
  if (game.partner) {
    // Consume the effect queue once. The guest shares the blue kingdom
    // but sees the nearby actions and input receipts of their own hero.
    const between = !force && game.tick - lastRemoteTick < guestCadence.interval(performance.now()) && game.outcome === null
    // A hidden host still runs the game, but has no use for a second packed
    // view or HUD work. Always deliver both views for sync, rejoin and defeat.
    const guestOnly = hidden && !force && game.outcome === null
    if (between && guestOnly) return
    const view = guestOnly ? undefined : game.summary()
    const local = view && pack(game, 0, view)
    if (between && view && local) {
      // Preserve one-shot hits and flashes between the guest's slower snapshots.
      guestEffects.push(...view.fx)
      if (view.contacts) guestContacts.push(...view.contacts)
      self.postMessage(local, {transfer:[local]})
      return
    }
    // A busy worker can catch up to an odd tick in one wake-up. Count
    // from the last publication boundary so this does not skip the next one.
    lastRemoteTick = game.tick - game.tick % 2
    const remote = game.withPartner(() => {
      const guest = view ? {
        ...view, heroes:game.heroes, partner:game.partner, ack:game.seats[0].ack, basin:game.basin!.snapshot(),
        friendlyLives:game.kingdoms?game.friendlyLives():view.friendlyLives,
      } : game.summary()
      if (guestEffects.length) guest.fx = guestEffects.concat(guest.fx).slice(-96)
      if (guestContacts.length) guest.contacts = guestContacts.concat(guest.contacts ?? [])
      return pack(game, 0, guest)
    })
    guestEffects.length = guestContacts.length = 0
    // Start network compression before the main thread decodes the host's
    // frame and updates its HUD. Keep terminal results paired for reconnect.
    if (local && game.outcome !== null) self.postMessage([local, remote], {transfer:[local, remote]})
    else {
      guestCadence.published(game.tick, performance.now())
      self.postMessage({type:'guestFrame',round:game.round,tick:game.tick,data:remote} satisfies GuestFrame, {transfer:[remote]})
      if (local) self.postMessage(local, {transfer:[local]})
    }
    return
  }
  if(solo) {
    const data=pack(battle!)
    self.postMessage(data,{transfer:[data]})
    return
  }
  const seats=packSeats(battle!)
  self.postMessage(seats,{transfer:seats})
}

self.onmessage = ({ data }: MessageEvent<Control>) => {
  // Receipt timing never advances the simulation or extends held input.
  if (data.type === 'guestSeen') {
    if (battle?.partner && data.round === battle.round && Number.isSafeInteger(data.tick))
      guestCadence.received(data.tick, performance.now())
    return
  }
  // A background browser can throttle the host's interval to 1 Hz. The
  // guest's existing movement heartbeat also wakes the same monotonic clock.
  // Only elapsed host time can advance the game, never the number of packets.
  if (battle?.partner && (data.type === 'input' && data.side === 1 ||
      data.type==='adventure'&&(data.action as {type?:string}|null)?.type==='mountainInput'))advanceClock()
  // A checkpoint must not capture the temporary actor used for player orders.
  if (battle?.partner && data.type !== 'start' && data.type !== 'adventure' && data.type !== 'saveCampaign' && data.type !== 'journal')
    battle.acting(() => handle(data))
  else handle(data)
}

function handle(msg: Control, guest = false) {
  switch (msg.type) {
    case 'adventure': {
      const game = battle
      if (!game?.partner || paused || game.outcome !== null || game.round !== msg.round) return
      const action = msg.action
      const admitted=guestOrder(action, game)
      if (!admitted || (game.partner.away?!(action.type==='pass'||action.type==='mountainInput'):
          !game.partner.hp || !!game.partner.back)) {
        if (action && typeof action==='object' && 'type' in action && action.type === 'field')
          self.postMessage({type:'field', round:game.round, guest:true, result:'blocked'} satisfies FieldReply)
        else if(admitted)game.asCaptain(1,()=>game.basin!.journey!.report({kind:'changed',issue:'wounded'}))
        return
      }
      game.asCaptain(1, () => handle(action, true))
      break
    }
    case 'pass':
      if(paused||!solo||battle?.round!==msg.round||!battle.basin)return
      if(!passOrder(battle.basin,msg.order)){
        battle.basin.journey?.report({kind:'changed',issue:'pass'})
        return
      }
      if(!battle.partner){
        prev=performance.now()
        lag=0
        send()
      }
      break
    case 'mountainInput': {
      const pass=battle?.basin?.journey?.pass
      if(!paused&&solo&&battle?.round===msg.round&&pass?.expedition&&!pass.panel&&!pass.expedition.outcome){
        const c=battle.inputs[0]
        const {dx,dy,aim,held,press,order,interact,auto}=msg.cmd
        // Coalesce held state, keeping each edge until the next region step.
        battle.inputs[0]={dx,dy,aim,held,auto,press:c.press|press,order:order??c.order,interact:interact||c.interact}
        last[guest?1:0]=performance.now()
      }
      break
    }
    case 'setKingdoms':
      // Host control, never admitted through the guest adventure channel.
      // Both clients learn the rule from the same authoritative world frame.
      if(!guest&&battle?.partner&&battle.round===msg.round&&battle.setKingdoms(msg.mode))send()
      break
    case 'journal':
      if(!guest&&battle?.round===msg.round)self.postMessage({
        type:'journal',round:msg.round,requestId:msg.requestId,diagnostics:campaignSave?.diagnostics.exportLog(),
      } satisfies JournalReply)
      break
    case 'saveCampaign':
      if(!guest)void saveCampaign(msg)
      break
    case 'loadCampaign':
      if(!battle)void loadCampaign(msg)
      break
    case 'start': {
      // Staged battle labs supply their own ranks, equipment and health pools.
      const campaign=!msg.trial || startsTown(msg.trial)
      battle = new Battle(msg.size, msg.round, campaign ? msg.scenario : {...msg.scenario, staged:true}, msg.solo)
      hidden = false
      solo = msg.solo
      campaignSave=solo&&canSave(msg.scenario,msg.trial,battle.partner?'expedition':'solo')?
        new CampaignSave(battle,msg.scenario,startsTown(msg.trial)?msg.trial:undefined):undefined
      trialStep = undefined
      if ((import.meta.env.DEV || import.meta.env.MODE==='war') && msg.trial) {
        const step = deployTrial(battle,msg.trial,msg.firstPath,msg.starStart)
        if (typeof step === 'function') trialStep = step
      }
      lastWorks = 0
      guestCadence = new GuestCadence()
      guestEffects.length = guestContacts.length = 0
      last.fill(0)
      paused = msg.paused ?? false
      prev = performance.now()
      lag = 0
      send()
      break
    }
    case 'onslaught': {
      const v=battle?.basin?.onslaught
      if(!solo||!v||battle?.round!==msg.round)return
      if(msg.toggle==='frozen'||msg.toggle==='slow')v[msg.toggle]=!v[msg.toggle]
      else if(msg.toggle==='swap')v.mode=v.mode==='auto'?'simple':'auto'
      else v.mode=msg.toggle
      if(msg.toggle==='frozen'){
        prev=performance.now()
        lag=0
        if(!v.frozen)battle.release(0)
      }
      send()
      break
    }
    case 'starAge':
      if(solo && battle?.round===msg.round && battle.outcome===null && battle.basin?.starAge){
        starOrder(battle.basin,msg.order)
        send()
      }
      break
    case 'firstAge':
      if(solo && !paused && battle?.round===msg.round && battle.outcome===null && battle.basin?.firstAge)
        ageOrder(battle.basin,msg.order)
      break
    case 'practice': {
      const circuit=battle?.basin?.gauntlet
      if(!solo||!circuit||battle?.round!==msg.round)return
      choosePattern(circuit,msg.action)
      break
    }
    case 'input': {
      if (!battle || paused || (battle.partner?battle.captain(msg.side).away:battle.basin?.journey?.pass?.expedition)) return
      const cmd = cleanInput(msg.cmd, solo && battle.growth)
      const accepted = battle.partner && msg.side === 1
        ? battle.receivePartner(msg,cmd)
        : battle.receive(msg.side,msg,cmd)
      if (accepted) {
        last[msg.side] = performance.now()
        if (battle.partner && msg.side === 1) guestCadence.received(msg.tick, last[1])
      }
      break
    }
    case 'visibility':
      if (battle?.partner && hidden !== msg.hidden) {
        hidden = msg.hidden
        if (!hidden) send()
      }
      break
    case 'pause':
      // The first unpause after loading already has neutral physical
      // controls. Keep any orders accepted just before an autosave.
      if(campaignSave && !msg.paused && !prev){
        paused=false
        prev=performance.now()
        break
      }
      paused = msg.paused
      battle?.release(0)
      battle?.release(1)
      battle?.releasePartner()
      prev = performance.now()
      lag = 0
      // The regular 30 Hz feed may still show the preceding simulation tick.
      // Flush the final position and any new reports before a manual save.
      if(paused && campaignSave)send()
      break
    case 'works': {
      if (!solo || !battle?.basin || !battle.growth || battle.round !== msg.round || msg.id <= lastWorks) return
      lastWorks = msg.id
      const hero = battle.heroes[0]
      const cmd = cleanInput({ ...neutral(), works: msg.works }, true)
      let result: Decision = cmd?.works ? 'expiredOrder' : 'badOrder'
      if (paused && battle.outcome === null && hero.life === msg.life && hero.hp && cmd?.works) {
        // Assign the actual plot and worker, but spend no simulation time.
        // The next order must see both reservations before it can be sent.
        battle.basin.command(hero, cmd, hero.dir)
        battle.basin.refreshWorks(0)
        result = battle.basin.reply[0] ?? 'ok'
      }
      send()
      self.postMessage({ type: 'works', round: msg.round, id: msg.id, result } satisfies WorksReply)
      break
    }
    case 'remember': {
      if(solo&&paused&&battle?.basin&&battle.round===msg.round&&battle.outcome===null&&
        remember(battle.basin,msg.id,msg.serial))send()
      break
    }
    case 'field': {
      const action = msg.order
      if (!solo || !battle?.basin || (!paused && !battle.partner && !('tactic' in action)) || !battle.growth || battle.outcome !== null || battle.round !== msg.round) return
      const result = 'tactic' in action
        ? battle.basin.journey?.banners?.tactics.issue(action)??'blocked'
        : 'banners' in action
        ? battle.basin.journey?.banners?.order(action.banners) ? 'banners' : 'blocked'
        : 'leap' in action
        ? thunderstep(battle.basin, action.leap) ? 'leap' : 'blocked'
        : sendFieldOrder(battle.basin, 0, action.slots, action.goal, action.summons)
      // Thunderstep resumes combat. Settle impact casualties before sending
      // the landing frame. Ordinary orders stay on the paused tick.
      if (result === 'leap' && !battle.partner) battle.advance(true)
      if(typeof result==='number')battle.basin.journey?.banners?.refresh()
      if (!battle.partner) send()
      self.postMessage({type: 'field', round: msg.round, result, guest} satisfies FieldReply)
      break
    }
    case 'bestow':
      if(solo&&battle?.basin?.journey&&(paused || battle.partner)&&battle.outcome===null&&battle.round===msg.round){
        battle.basin.journey.relics.exchange(msg.id,msg.serial,msg.action)
        if (!battle.partner) send()
      }
      break
    case 'talent':
      if (solo && battle?.basin?.deeds && (paused || battle.partner) && battle.outcome === null &&
          battle.round === msg.round && !battle.basin.journey?.pass?.expedition) {
        learn(battle.heroes[0], msg)
        if (!battle.partner) send()
      }
      break
    case 'weaponChoice':
      if(solo && battle?.basin?.journey && battle.outcome===null &&
        battle.basin.journey.treasures.chooseWeapon(msg) && !battle.partner)send()
      break
    case 'equip':
      if (solo && battle?.basin?.journey && (paused || battle.partner) && battle.outcome===null && battle.round===msg.round) {
        battle.basin.journey.treasures.equip(msg.slot,msg.item)
        if (!battle.partner) send()
      }
      break
    case 'decree':
      if(solo&&battle&&(paused || battle.partner)&&battle.round===msg.round&&battle.outcome===null){
        const j=battle.basin?.journey
        const issue=j?.nations.decree(msg.decree,msg.town)
        if(issue)j?.report({kind:'changed',issue})
        if (!battle.partner) send()
      }
      break
    case 'vote':
      if(battle?.partner&&!paused&&battle.outcome===null&&battle.round===msg.round)
        answerDecision(battle.basin!,msg.id,msg.accept)
      break
    case 'greet':
    case 'invite':
    case 'escort':
    case 'pledge':
    case 'shipment':
    case 'commission':
      if (solo && battle && (!paused||msg.type==='commission') && battle.round===msg.round && battle.outcome===null) {
        const b=battle.basin, j=b?.journey
        if (!b || !j?.opening) break
        const done=msg.type==='greet' ? b.frontier?.roadsfolk?.acceptEscort() :
          msg.type==='invite' ? b.frontier?.roadsfolk?.invite(msg.actor) :
          msg.type==='escort' ? j.nations.princes.sign(msg.merchant,msg.town,msg.cargo) :
          msg.type==='pledge' ? requestPledge(b,msg.town,msg.banner,msg.flag) :
          msg.type==='shipment' ? b.frontier?.request(msg.from,msg.town,msg.cargo,b,msg.protection) :
          j.opening.offers.some(o=>o.kind===msg.kind && o.town===msg.town && !o.reason &&
            o.cost===msg.cost && o.site.x===msg.site.x && o.site.y===msg.site.y) && j.opening.build(msg.kind,msg.town)
        if(!done)j.report(msg.type==='pledge'&&msg.banner>=0?{kind:'councilChanged'}:explainOrder(b,msg))
        if(paused)send()
      }
      break
    case 'people':
      if(solo&&battle&&(!paused||isRequestOrder(msg.order))&&battle.round===msg.round&&battle.outcome===null&&battle.basin?.journey?.opening){
        const j=battle.basin.journey
        if(!peopleOrder(battle.basin,msg.order))j.report(explainOrder(battle.basin,msg))
        if(paused)send()
      }
      break
    case 'diplomacy': {
      if(!solo||!battle||battle.outcome!==null||battle.round!==msg.round)break
      const b=battle.basin,j=b?.journey
      if(!b||!j?.opening)break
      if(!diplomacy(b,msg.order))j.report({kind:'changed',issue:!battle.heroes[0].hp?'wounded':'changed'})
      if(!battle.partner)send()
      break
    }
    case 'highway': {
      if(!solo||!battle||paused||battle.outcome!==null||battle.round!==msg.round)break
      const b=battle.basin, j=b?.journey
      if(!b||!j?.opening)break
      const order=msg.order
      const done=order.action==='raid'?startRaid(b,order):settleDispute(b,order)
      if(!done)j.report({kind:'changed',issue:!battle.heroes[0].hp?'wounded':'changed'})
      if(!battle.partner)send()
      break
    }
    case 'townQueue':
      if(solo&&battle&&battle.round===msg.round&&battle.outcome===null&&battle.basin?.journey?.opening){
        if(!queueOrder(battle.basin,msg.order))battle.basin.journey.report({kind:'changed'})
        if(!battle.partner)send()
      }
      break
    case 'estate':
      if(solo&&battle&&(!paused||'town' in msg.order)&&battle.round===msg.round&&battle.outcome===null&&battle.basin?.journey?.opening){
        const j=battle.basin.journey
        const prior=j.reports.at(-1)
        if(!estateOrder(battle.basin,msg.order)&&prior===j.reports.at(-1))j.report(explainOrder(battle.basin,msg))
        if(paused)send()
      }
      break
    case 'guilds':
      if(solo && battle && (!paused||msg.target?.startsWith('guilds:train:')) && battle.round===msg.round && battle.outcome===null){
        battle.basin?.journey?.guilds.act(msg.lead,msg.target)
        if(paused)send()
      }
      break
    case 'barter':
    case 'watch':
    case 'crossing':
    case 'encounter':
    case 'challenge':
    case 'gods':
    case 'harvest':
    case 'citadel':
    case 'rite':
    case 'ride':
      if(solo&&!paused&&battle?.basin?.journey&&battle.outcome===null&&battle.round===msg.round){
        const j=battle.basin.journey
        const proposed=msg.type==='rite'?requestConversion(battle.basin,msg):undefined
        const issue=proposed===undefined?attemptFieldAction(battle.basin,msg):proposed?undefined:'changed'
        if(issue){
          if(j.opening)j.report({kind:'changed',issue})
          else self.postMessage({type:'actionIssue',round:msg.round,issue} satisfies ActionReply)
        }
      }
      break
    case 'sync':
      if (battle) send()
  }
}

// Never fast-forward through a long browser suspension. Expire stale movement
// if a player's tab stops sending input while an online round is in progress.
function advanceClock() {
  if (!battle || paused || battle.outcome !== null || battle.basin?.onslaught?.frozen) return
  const now = performance.now()
  lag += Math.min(100, now - prev) / (battle.basin?.onslaught?.slow?4000:1000)
  prev = now
  for (const side of [0, 1] as const) {
    if (last[side] && now - last[side] > 600) {
      if (battle.partner && side === 1) battle.clearPartner()
      else battle.clearHeld(side)
      last[side] = 0
    }
  }
  let due = false
  while (lag >= STEP && battle.outcome === null) {
    lag -= STEP
    const s=battle.basin?.journey?.pass
    if(!battle.partner&&(s?.panel||s?.expedition?.outcome))continue
    battle.advance(solo)
    trialStep?.()
    if (!battle.partner&&s?.expedition ? s.expedition.tick%2===0||!!s.expedition.outcome : battle.tick % 2 === 0 || battle.outcome !== null) due = true
  }
  if (due) send(false)
}
setInterval(advanceClock, 8)
