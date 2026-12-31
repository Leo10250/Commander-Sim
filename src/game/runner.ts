import type { Decision, Packet } from './delivery'
import { Battle } from './battle'
import { deployTrial, type Trial } from './warTrial'
import { choosePattern, type PracticeAction } from './gauntlet'
import type { Scenario, WorksOrder } from './content'
import { sendFieldOrder, type FieldGoal } from './fieldCommand'
import type { TacticalOrder } from './fieldTactics'
import { thunderstep } from './thunderstep'
import { neutral, STEP, type Army, type Side } from './model'
import { cleanInput, pack, packSeats } from './wire'
import type { Find, Slot } from './treasures'

export type Control =
  | { type: 'start'; size: Army; solo: boolean; round: number; scenario: Scenario; paused?: boolean; trial?: Trial }
  | ({ type: 'input'; side: Side } & Packet)
  | { type: 'pause'; paused: boolean }
  | { type: 'practice'; round:number; action:PracticeAction }
  | { type: 'onslaught'; round:number; toggle:import('./onslaught').BattleSwitch }
  | { type: 'works'; round: number; id: number; life: number; works: WorksOrder }
  | { type: 'field'; round: number; order: { slots: number[]; goal: FieldGoal } | { leap: number } | {banners:import('./bannerRules').BannerOrder} | TacticalOrder }
  | { type:'bestow'; round:number; id:import('./relics').RelicId; serial:number }
  | { type:'encounter'; round:number; action:'relic'|'travelers'|'history' }
  | { type: 'equip'; round: number; slot: Slot; item: Find | null }
  | { type: 'ride'|'challenge'|'crossing'|'barter'|'watch'; round:number }
  | { type: 'greet'; round:number }
  | { type: 'invite'; round:number; actor:number }
  | { type:'commission'; round:number; town:number; kind:import('./opening').ProjectKind; cost?:import('./wealth').Good; site:import('./model').Vec }
  | { type:'shipment'; round:number; town:number; from:number; cargo:import('./wealth').Good }
  | { type: 'pledge'; round:number; town:number; banner:number }
  | { type: 'escort'; round:number; merchant:number; town:number; cargo:import('./wealth').Good }
  | { type:'decree'; round:number; decree:import('./charters').Decree; town:number }
  | { type:'rite'; round:number; mercy:boolean }
  | { type:'citadel'; round:number; alt:boolean; expect?:import('./walkingRealm').CitadelOrder }
  | { type:'guilds'; round:number; lead:boolean; target?:string }
  | { type:'gods'; round:number }
  | { type:'harvest'; round:number; order:boolean }
  | { type: 'sync' }

export type FieldReply = {
  type: 'field'
  round: number
  result: ReturnType<typeof sendFieldOrder> | 'leap' | 'blocked' | 'banners' | 'tactic'
}
export type WorksReply = { type: 'works'; round: number; id: number; result: Decision }

let battle: Battle | undefined,
  trialStep: (() => void) | undefined,
  solo = false,
  paused = false,
  prev = 0,
  lag = 0
const last = [0, 0]
let lastWorks = 0
function send() {
  if(solo) {
    const data=pack(battle!)
    self.postMessage(data,{transfer:[data]})
    return
  }
  const seats=packSeats(battle!)
  self.postMessage(seats,{transfer:seats})
}

self.onmessage = ({ data: msg }: MessageEvent<Control>) => {
  switch (msg.type) {
    case 'start':
      battle = new Battle(msg.size, msg.round, msg.scenario, msg.solo)
      solo = msg.solo
      trialStep = undefined
      if ((import.meta.env.DEV || import.meta.env.MODE==='war') && msg.trial) {
        const step = deployTrial(battle,msg.trial)
        if (typeof step === 'function') trialStep = step
      }
      lastWorks = 0
      last.fill(0)
      paused = msg.paused ?? false
      prev = performance.now()
      lag = 0
      send()
      break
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
    case 'practice': {
      const circuit=battle?.basin?.gauntlet
      if(!solo||!circuit||battle?.round!==msg.round)return
      choosePattern(circuit,msg.action)
      break
    }
    case 'input': {
      if (battle && !paused && battle.receive(msg.side, msg, cleanInput(msg.cmd, solo && battle.growth))) {
        last[msg.side] = performance.now()
      }
      break
    }
    case 'pause':
      paused = msg.paused
      battle?.release(0)
      battle?.release(1)
      prev = performance.now()
      lag = 0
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
    case 'field': {
      const action = msg.order
      if (!solo || (!paused && !('tactic' in action)) || !battle?.basin || !battle.growth || battle.outcome !== null || battle.round !== msg.round) return
      const result = 'tactic' in action
        ? battle.basin.journey?.banners?.tactics.issue(action)??'blocked'
        : 'banners' in action
        ? battle.basin.journey?.banners?.order(action.banners) ? 'banners' : 'blocked'
        : 'leap' in action
        ? thunderstep(battle.basin, action.leap) ? 'leap' : 'blocked'
        : sendFieldOrder(battle.basin, 0, action.slots, action.goal)
      // Thunderstep resumes combat. Settle impact casualties before sending
      // the landing frame. Ordinary orders stay on the paused tick.
      if (result === 'leap') battle.advance(true)
      if(typeof result==='number')battle.basin.journey?.banners?.refresh()
      send()
      self.postMessage({type: 'field', round: msg.round, result} satisfies FieldReply)
      break
    }
    case 'bestow':
      if(solo&&paused&&battle?.basin?.journey&&battle.outcome===null&&battle.round===msg.round){
        battle.basin.journey.relics.exchange(msg.id,msg.serial)
        send()
      }
      break
    case 'encounter':
      if(solo&&!paused&&battle?.basin?.journey&&battle.outcome===null&&battle.round===msg.round){
        const j=battle.basin.journey
        if(msg.action==='travelers')j.travelers.use()
        if(msg.action==='history')j.chronicle.use()
        if(msg.action==='relic')j.relics.use()
      }
      break
    case 'equip':
      if (solo && paused && battle?.basin?.journey && battle.outcome===null && battle.round===msg.round) {
        battle.basin.journey.treasures.equip(msg.slot,msg.item)
        send()
      }
      break
    case 'challenge':
      if (solo && battle && !paused && battle.round===msg.round && battle.outcome===null)
        battle.basin?.journey?.stand.challengeForge()
      break
    case 'decree':
      if(solo&&battle&&paused&&battle.round===msg.round&&battle.outcome===null){
        battle.basin?.journey?.nations.decree(msg.decree,msg.town)
        send()
      }
      break
    case 'greet':
    case 'invite':
    case 'escort':
    case 'pledge':
    case 'shipment':
    case 'commission':
      if (solo && battle && !paused && battle.round===msg.round && battle.outcome===null) {
        const b=battle.basin, j=b?.journey
        if (!b || !j?.opening) break
        const done=msg.type==='greet' ? b.frontier?.roadsfolk?.acceptEscort() :
          msg.type==='invite' ? b.frontier?.roadsfolk?.invite(msg.actor) :
          msg.type==='escort' ? j.nations.princes.sign(msg.merchant,msg.town,msg.cargo) :
          msg.type==='pledge' ? j.town===msg.town && j.found(msg.banner) :
          msg.type==='shipment' ? b.frontier?.request(msg.from,msg.town,msg.cargo,b) :
          j.opening.offers.some(o=>o.kind===msg.kind && o.town===msg.town && !o.reason &&
            o.cost===msg.cost && o.site.x===msg.site.x && o.site.y===msg.site.y) && j.opening.build(msg.kind,msg.town)
        if(!done)j.report({kind:msg.type==='pledge'&&msg.banner>=0?'councilChanged':'changed'})
      }
      break
    case 'barter':
      if(solo&&battle&&!paused&&battle.round===msg.round&&battle.outcome===null)
        battle.basin?.journey?.nations.act()
      break
    case 'watch':
      if(solo && battle && !paused && battle.round===msg.round && battle.outcome===null)
        battle.basin?.journey?.patrol.dispatch()
      break
    case 'crossing':
      if(solo && battle && !paused && battle.round===msg.round && battle.outcome===null)
        battle.basin?.journey?.crossing.act()
      break
    case 'guilds':
      if(solo && battle && !paused && battle.round===msg.round && battle.outcome===null)
        battle.basin?.journey?.guilds.act(msg.lead,msg.target)
      break
    case 'gods':
      if(solo && battle && !paused && battle.round===msg.round && battle.outcome===null)
        battle.basin?.journey?.gods.act()
      break
    case 'harvest':
      if(solo && battle && !paused && battle.round===msg.round && battle.outcome===null)
        battle.basin?.journey?.harvesters.act(msg.order)
      break
    case 'citadel':
      if(solo && battle && !paused && battle.round===msg.round && battle.outcome===null){
        const j=battle.basin?.journey
        if(j){
          const done=j.harvest.flight===undefined && j.citadel.act(msg.alt,msg.expect)
          if(!done && msg.expect)j.report({kind:'changed'})
        }
      }
      break
    case 'rite':
      if (solo && battle && !paused && battle.round===msg.round && battle.outcome===null)
        battle.basin?.journey?.unliving.rite(msg.mercy)
      break
    case 'ride':
      if (solo && battle && !paused && battle.round===msg.round && battle.outcome===null &&
          !battle.basin?.journey?.walking.aboard && battle.basin?.journey?.harvest.flight===undefined)
        battle.basin?.journey?.roost.rider.toggle()
      break
    case 'sync':
      if (battle) send()
  }
}

// Never fast-forward through a long browser suspension. Expire stale movement
// if a player's tab stops sending input while an online round is in progress.
setInterval(() => {
  if (!battle || paused || battle.outcome !== null || battle.basin?.onslaught?.frozen) return
  const now = performance.now()
  lag += Math.min(100, now - prev) / (battle.basin?.onslaught?.slow?4000:1000)
  prev = now
  for (const side of [0, 1] as const) {
    if (last[side] && now - last[side] > 600) {
      battle.clearHeld(side)
      last[side] = 0
    }
  }
  let due = false
  while (lag >= STEP && battle.outcome === null) {
    lag -= STEP
    battle.advance(solo)
    trialStep?.()
    if (battle.tick % 2 === 0 || battle.outcome !== null) due = true
  }
  if (due) send()
}, 8)
