import type { Basin } from './basin'
import { TYPES } from './content'
import { SETTLEMENTS } from './kingdom'
import { dist2, type Vec } from './model'
import { healHero } from './vitals'
import { stock, STORE_LIMIT } from './wealth'

// A local checkpoint. The two workshops are places outside the crown town,
// not two new towns or military lineage choices. All time is simulation time.
export const agePaths = ['magic','clan','titan'] as const
export type AgePath = typeof agePaths[number]
type Station = 'left'|'right'
type Job = Station|'build'|'use'
export type AgeOrder = Job|'drop'|'delegate'|'manual'|'switch'
type Yield = 'fruit'|'timber'|'steel'
export type FirstAge = Vec & {
  town:number
  path:AgePath
  era:1|2
  stage:'study'|'building'|'ready'|'running'|'failed'|'complete'
  left:boolean
  right:boolean
  auto:boolean
  mode:'harvest'|'heal'|'timber'|'steel'
  job?:{kind:Job;start:number;duration:number}
  escort?:Vec
  lost?:boolean
  uses:number
  ascended?:number
  result?:{good?:Yield;added:number;healed:number;at:number}
}

export const ageSite=(v:FirstAge,where:Station|'center'):Vec=>({
  x:v.x+(where==='left'?-180:where==='right'?180:0),y:v.y+(where==='center'?0:54),
})
export const jobProgress=(v:FirstAge,tick:number)=>v.job?
  Math.max(0,Math.min(1,(tick-v.job.start)/v.job.duration)):0
export function gateWindow(v:FirstAge,tick:number) {
  const p=jobProgress(v,tick)
  return p<.5?'wait':p<.95?'drop':'late'
}
export const inReach=(v:FirstAge,h:Vec,where:Station)=>dist2(h,ageSite(v,where))<=94**2
export const awaitingPatient=(v:FirstAge,tick:number)=>v.job?.kind==='use'&&v.mode==='heal'&&jobProgress(v,tick)>=1

// Shared by the field shortcut and the simulation. An old button cannot
// advance a different job or accept a charter before both trials have worked.
export function ageAction(v:FirstAge,h:Vec,tick:number):Job|'drop'|undefined {
  if(v.lost)return
  if(v.job)return v.path==='clan'&&v.job.kind==='use'&&gateWindow(v,tick)==='drop'?'drop':undefined
  if(v.stage==='study'){
    if(v.left&&v.right)return 'build'
    if(!v.left&&inReach(v,h,'left'))return 'left'
    if(!v.right&&inReach(v,h,'right'))return 'right'
  }else if(v.stage!=='building'&&v.stage!=='running')return 'use'
}

export function startFirstAge(b:Basin,path:AgePath='magic') {
  const j=b.journey!
  if(!j.founded||b.game.partner||!agePaths.includes(path))return
  const t=b.frontier!.towns[j.seat]
  // Seed 351 has an open stretch along the south-west road. Leave the
  // existing market, tower, and crystal nodes clear of both work sites.
  const v:FirstAge={x:t.x-455,y:t.y+285,town:t.id,path,era:1,stage:'study',auto:false,
    left:false,right:false,uses:0,mode:path==='titan'?'timber':'harvest'}
  b.firstAge=v
  for(const m of b.creatures)if(m.hp&&m.kind==='invader'&&dist2(m,v)<290**2)
    b.wild.damage(m,3000,0,true,true)
  Object.assign(b.game.heroes[0],{x:v.x,y:v.y+64})
  b.survey[0].refresh(b,0)
  return ()=>advance(b,v)
}

function begin(v:FirstAge,kind:Job,now:number) {
  const duration=kind==='build'?300:kind==='use'?(v.path==='clan'?480:210):v.auto?270:135
  v.job={kind,start:now,duration}
  if(kind==='build')v.stage='building'
  if(kind==='use')v.stage='running'
  if(kind==='left'&&v.path==='titan')v.escort=ageSite(v,'left')
}

export function ageOrder(b:Basin,order:AgeOrder) {
  const v=b.firstAge,h=b.game.heroes[0],now=b.game.tick
  if(!v||!h.hp||h.back||v.lost||b.frontier!.towns[v.town].owner!==0||b.game.outcome!==null)return
  if(order==='delegate'||order==='manual'){
    if(v.era===1)v.auto=order==='delegate'
    return
  }
  if(order==='switch'){
    if((v.job&&!awaitingPatient(v,now))||v.stage==='study')return
    if(v.job)begin(v,'use',now)
    if(v.path==='magic')v.mode=v.mode==='harvest'?'heal':'harvest'
    if(v.path==='titan')v.mode=v.mode==='timber'?'steel':'timber'
    return
  }
  if(order!==ageAction(v,h,now))return
  if(order==='drop')return deliver(b,v)
  begin(v,order,now)
}

// Local production only. Importing through Wealth.deliver would wrongly
// create a trade partner and trigger caravan/contract credit for this yield.
function deposit(b:Basin,v:FirstAge,good:Yield,amount:number) {
  const store=b.journey!.nations.view.stores[v.town]
  const before=stock(store,good)
  const added=Math.max(0,Math.min(amount,STORE_LIMIT-before))
  if(added)store.stock[good]=before+added
  return added
}

function mend(b:Basin,v:FirstAge) {
  const h=b.game.heroes[0]
  let total=dist2(h,v)<380**2?healHero(h,150):0
  for(const u of b.units(0))if(u.hp>0&&!u.recovering&&dist2(u,v)<380**2){
    const n=Math.max(0,Math.min(80,TYPES[u.kind].hp-u.hp))
    u.hp+=n
    total+=n
  }
  return total
}

function deliver(b:Basin,v:FirstAge) {
  const now=b.game.tick
  let healed=0,good:Yield|undefined
  if(v.path==='magic'&&v.mode==='heal'){
    healed=mend(b,v)
    // A failed healing spell cannot serve as evidence. The channel stays
    // armed until someone needs it, or the player diverts it to the fields.
    if(!healed)return
  }else if(v.path==='clan'){
    good='fruit'
    // The returning escort sounds a real rally for the player's soldiers.
    const h=b.game.heroes[0]
    h.buff=Math.max(h.buff,10)
    const trap={x:v.x-82,y:v.y+24}
    b.fight.warn('trap',0,trap,trap,48,8,30)
  }else good=v.mode==='timber'||v.mode==='steel'?v.mode:'fruit'
  const added=good?deposit(b,v,good,2):0
  // Even a full store can feed new households. Surplus is spent locally.
  const town=b.frontier!.towns[v.town]
  if(good&&added<2)town.prosperity=Math.min(SETTLEMENTS[4],town.prosperity+(2-added)*4)
  v.result={good,added,healed,at:now}
  v.stage='complete'
  v.job=undefined
  v.auto=false
  v.uses++
  if(v.era===1){
    v.era=2
    v.ascended=now
    b.game.emit('return',0,v)
  }
}

function advance(b:Basin,v:FirstAge) {
  const now=b.game.tick,hero=b.game.heroes[0]
  if(b.game.outcome!==null||b.journey?.pass?.expedition)return
  if(b.frontier!.towns[v.town].owner!==0){
    v.lost=true
    v.auto=false
    if(v.job?.kind==='build')v.stage='study'
    if(v.job?.kind==='use')v.stage=v.uses?'complete':'ready'
    v.job=v.escort=undefined
    return
  }
  if(v.lost)v.lost=false
  if(v.auto&&v.mode==='heal')v.mode='harvest'
  const job=v.job
  if(!job){
    if(v.auto&&v.era===1){
      begin(v,!v.left?'left':!v.right?'right':v.stage==='study'?'build':'use',now)
    }
    return
  }
  // A heavy log follows the whistle all the way to the worksite. Walking
  // away from the site or waiting at the forest cannot complete this job.
  if(v.escort){
    const p=v.escort,target=v.auto?v:hero
    const d=Math.sqrt(dist2(p,target))
    if(!v.auto&&(!hero.hp||hero.back||d>320))return
    if(d>12){
      const k=Math.min(1,(v.auto ? .93 : 1.66)/d)
      p.x+=(target.x-p.x)*k
      p.y+=(target.y-p.y)*k
    }
    // The unloading bay spans the path in front of the flag. Leading the
    // animal across the site must work without walking through the flag.
    if(Math.abs(p.x-v.x)>58||Math.abs(p.y-v.y-30)>78)return
    v.escort=undefined
  }else if(v.path==='clan'&&job.kind==='use'){
    const gate=gateWindow(v,now)
    if(gate==='drop'&&v.auto)return deliver(b,v)
    if(gate==='late'){
      v.stage='failed'
      v.job=undefined
    }
    return
  }else if(jobProgress(v,now)<1)return
  if(job.kind==='use')return deliver(b,v)
  if(job.kind==='build')v.stage='ready'
  else {
    // The eastern station protects the actual road during construction.
    // If combat has exhausted the effect pool, wait for a free slot.
    if(job.kind==='right'&&v.path!=='titan'){
      const here=ageSite(v,'right')
      const placed=v.path==='magic'?b.fight.warn('ward',0,here,here,108,12,0):
        b.fight.warn('trap',0,here,here,52,12,30)
      if(!placed)return
    }
    v[job.kind]=true
    if(v.path==='titan')deposit(b,v,'timber',1)
    else if(job.kind==='left')deposit(b,v,'fruit',1)
  }
  v.job=undefined
}
