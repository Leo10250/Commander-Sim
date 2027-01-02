import type { Basin } from './basin'
import { advancePreparations } from './buildQueue'
import { isEmbargoed } from './reprisals'
import { dist2, facing, type Vec } from './model'
import { obstaclesNear } from './landscape'
import type { FrontierTown } from './frontier'
import { plot } from './townWorks'
import { stock, spend, STORE_LIMIT } from './wealth'
import { supplyLocal } from './settlementService'
import { advanceCrews, dispatchCrew } from './supplyCrews'
import { tradeWithMerchant } from './merchantTrade'
import { healHero, maxHealth } from './vitals'
import { HERO_HP } from './model'
import {
  FIELD_REACH, TOOL_REACH, materials, options, specs, wares, growSeconds, eggSeconds,
  farmCost, priceAt, hasHenhouse, preferredCrop, volume, worksite, yieldCount,
  type Estate, type EstateOrder, type Farm, type FarmTask, type HarvestOrder, type Improvement,
  type Price, type Ware, type Upgrade,
} from './estateRules'

// Created after the save graph's seed pass. Saves made before this feature
// have no estate, and keep the same service IDs, world seed and town plots.
export function estate(b:Basin):Estate {
  return b.journey!.opening!.estate??={pack:{},farms:[],rocks:{},serial:0}
}
const held=(b:Basin,t:FrontierTown)=>b.journey!.opening!.construction.held(t)
function onFoot(b:Basin) {
  const h=b.game.heroes[0],j=b.journey!
  return !!h.hp && !h.back && h.slot===-1 && !j.dragon.mounted && !j.walking.aboard &&
    j.harvest.flight===undefined && !j.pass?.expedition
}
function gather(b:Basin,good:Ware) {
  const j=b.journey!,a=estate(b),n=volume(a.pack)
  a.pack[good]=(a.pack[good]??0)+1
  a.serial++
  j.report({kind:'forage',good,count:n+1})
  return true
}

// A direct strike and a targeted field interaction share one yield. The bridge beam is
// separate, so spending a log on a tower can never strand the player.
export function strikeResource(b:Basin,kind:'tree'|'rock',id:number,at:Vec) {
  if(!b.journey?.opening||!onFoot(b))return
  if(kind==='tree'){gather(b,'timber');return}
  const a=estate(b),now=b.game.tick
  if((a.rocks[id]??0)>now)return
  if(gather(b,'steel')){
    a.rocks[id]=now+24*60
    b.game.emit('cleave',0,at,b.game.heroes[0].dir)
  }
}
export function crewBusy(b:Basin,id:number) {
  const o=b.journey!.opening!
  return [...o.works,...o.estate?.farms??[]].some(p=>p.town===id &&
    (p.done>b.game.tick || p.paused!==undefined || !!p.job))
}

export function carried(b:Basin,t:FrontierTown) {
  const a=b.journey!.opening!.estate
  if(a&&onFoot(b)&&worksite(b.game.heroes[0],t,a.farms.find(p=>p.town===t.id)))return a.pack
}

// Deduct only after checking every ingredient. Materials in the pack can
// supplement the town stores only when the ruler is physically present.
export function pay(b:Basin,t:FrontierTown,cost:Price,storesOnly=false) {
  const n=b.journey!.nations,q=n.view.stores[t.id],bag=storesOnly?undefined:carried(b,t)
  const reserved=(g:Ware)=>n.crown.needs(t.id,g)
  const prices=materials.map(g=>{
    const need=cost[g]??0, local=reserved(g)?0:Math.min(need,stock(q,g))
    return {g,local,extra:need-local}
  })
  if(prices.some(p=>p.extra>(bag?.[p.g]??0)))return false
  for(const {g,local,extra} of prices){
    for(let i=0;i<local;i++)spend(q,g)
    if(extra){
      bag![g]!-=extra
      if(!bag![g])delete bag![g]
    }
  }
  return true
}

function farmTask(b:Basin,t:FrontierTown,p:Farm,task:FarmTask) {
  const j=b.journey!,n=j.nations,h=b.game.heroes[0]
  if(p.done>b.game.tick||p.paused!==undefined)return false
  let amount=1
  const crop=p.crop?.plant
  switch(task){
    case 'greens':case 'fruit':
      if(preferredCrop(p)===task)return false
      // A change applies to the next planting. Never destroy a growing crop.
      p.preferred=task
      break
    case 'henhouse':
      if(hasHenhouse(p))return false
      p.henhouse=true
      break
    case 'sell':
      if(!p.eggs||n.crown.closed(t.id))return false
      amount=p.eggs*2
      n.crown.view.coins+=amount
      p.eggs=0
      break
    case 'meal':
      if(!p.eggs||!p.greens||!onFoot(b)||!worksite(h,t,p)||h.hp>=maxHealth(h))return false
      amount=healHero(h,Math.ceil(HERO_HP*.45))
      p.eggs--
      p.greens--
      break
    default:return false
  }
  j.report({kind:'farm',town:t.id,task,amount,crop})
  return true
}

function harvest(b:Basin,a:Estate,cmd:HarvestOrder){
  if(!onFoot(b))return false
  const j=b.journey!,h=b.game.heroes[0],now=b.game.tick
  if(cmd.action==='extract'){
    // A moving player or another captain can change the scene mid-selection.
    // Never redirect a tool to a neighbouring tree, rock or combat target.
    const p=obstaclesNear(h,TOOL_REACH).find(o=>o.id===cmd.id&&o.kind===cmd.kind)
    if(!p||!b.survey[0].live(p)||p.kind==='rock'&&(a.rocks[p.id]??0)>now)return false
    const serial=a.serial
    j.crossing.collect(p,facing(h,p))
    return a.serial!==serial
  }
  const field=j.nations.riches.view.fields[cmd.field]
  if(!field||field.good!==cmd.good||field.sealed!==undefined||(field.pickedUntil??0)>now||
    dist2(h,field)>FIELD_REACH**2||!b.survey[0].live(field))return false
  if(!gather(b,cmd.good))return false
  field.pickedUntil=now+18*60
  j.stand.emit('pledge',field,h,h,0,39,12,44,0)
  return true
}

function order(b:Basin,a:Estate,cmd:EstateOrder,queued=false):boolean {
  const j=b.journey!,n=j.nations,o=j.opening!,h=b.game.heroes[0],now=b.game.tick
  if(cmd.action==='caravanBuy'||cmd.action==='caravanSell')return onFoot(b)&&tradeWithMerchant(b,a,cmd)
  if(cmd.action==='extract'||cmd.action==='gather')return harvest(b,a,cmd)
  if(cmd.action==='harvestNearby'){
    let collected=false
    // Another ruler can take a source first. Each remaining source still
    // applies its own reach, sight and cooldown checks.
    for(const source of cmd.sources)if(harvest(b,a,source))collected=true
    return collected
  }
  const t=b.frontier!.towns[cmd.town]
  if(!t||t.danger||t.orcs||j.unliving.occupied(t))return false
  const town=t.id,q=n.view.stores[town],farm=a.farms.find(p=>p.town===town)
  const present=onFoot(b)&&worksite(h,t,farm)
  if(cmd.action==='buy'){
    const good=cmd.good
    if(!present||t.owner===1||(t.owner===0&&!held(b,t))||!wares.includes(good)||
      n.crown.closed(town)||isEmbargoed(b,town))return false
    const paid=priceAt(good,q.specialty)
    if(paid!==cmd.price||paid>n.crown.view.coins||!n.take(town,undefined,good))return false
    n.crown.view.coins-=paid
    a.pack[good]=(a.pack[good]??0)+1
    j.report({kind:'market',town,paid,good,count:1})
    return true
  }
  if(!held(b,t))return false
  if(cmd.action==='dispatch')return dispatchCrew(b,a,t,cmd)
  if(cmd.action==='deposit'){
    if(!present)return false
    let count=0
    for(const good of wares){
      const units=Math.min(a.pack[good]??0,STORE_LIMIT-stock(q,good))
      if(units<=0)continue
      for(let i=0;i<units;i++)supplyLocal(b,t,good)
      count+=units
      a.pack[good]!-=units
      if(!a.pack[good])delete a.pack[good]
    }
    if(!count)return false
    j.report({kind:'market',town,paid:0,count})
    return true
  }
  if(cmd.action==='work')return !!farm&&farmTask(b,t,farm,cmd.task)
  if(!o.project||crewBusy(b,town)||(!queued&&o.queue?.towns[town]?.items.length))return false
  if(cmd.action==='place'){
    if(farm)return false
    const site=plot(b,t,[...o.works,...j.stewards??[],...j.memory?.districts??[]],true,
      [[-300,173],[320,163],[-345,-80],[333,-149]],'farm')
    if(!site||!pay(b,t,farmCost,queued))return false
    a.farms.push({...site,town,kind:'farm',start:now,done:now+6*60,greens:0,eggs:0})
    j.report({kind:'farm',town,task:'place',amount:1})
    return true
  }
  if(cmd.action!=='upgrade'||!Object.hasOwn(specs,cmd.target))return false
  const target=cmd.target,spec=specs[target]
  const p=spec.kind==='farm'?farm:o.works.find(x=>x.town===town&&x.kind===spec.kind)
  if(!p||!options(p).includes(target)||!pay(b,t,spec.cost,queued))return false
  p.job={target,start:now,done:now+spec.seconds*60}
  j.report({kind:'upgrade',town,target,ready:false})
  j.stand.emit('pledge',p,t,p,0,54,24,75,0)
  return true
}

export function startQueuedWork(b:Basin,town:number,target?:Upgrade) {
  const a=estate(b),serial=a.serial
  return order(b,a,target?{action:'upgrade',town,target,serial}:{action:'place',town,serial},true)
}

export function estateOrder(b:Basin,cmd:EstateOrder) {
  if(!b.journey?.opening||b.journey.pass?.expedition||b.game.outcome!==null)return false
  const a=estate(b)
  if(a.serial!==cmd.serial||!order(b,a,cmd))return false
  a.serial=cmd.serial+1
  return true
}

export function advanceUpgrade(b:Basin,p:Improvement&Vec,open:boolean) {
  const job=p.job,now=b.game.tick
  if(!job)return false
  if(!open){job.paused??=now;return false}
  if(job.paused!==undefined){
    job.start+=now-job.paused
    job.done+=now-job.paused
    delete job.paused
  }
  if(now<job.done)return false
  p.level=job.target
  delete p.job
  b.journey!.report({kind:'upgrade',town:p.town,target:p.level,ready:true})
  b.journey!.stand.emit('pledge',p,p,p,0,80,22,112,0)
  return true
}

// The simulation owns every harvest. Neither a second client nor opening the
// menu should cost feed, collect a second crop or invalidate another order.
function tendFarm(b:Basin,t:FrontierTown,p:Farm) {
  const store=b.journey!.wealth.stores[t.id]
  p.preferred??=preferredCrop(p)
  if(hasHenhouse(p))p.henhouse=true

  if(p.crop){
    p.crop.left=Math.max(0,p.crop.left-6)
    if(!p.crop.left){
      if(p.crop.plant==='greens')p.greens+=p.crop.yield
      else p.pendingFruit=(p.pendingFruit??0)+p.crop.yield
      delete p.crop
    }
  }
  // Deliver even partial orchard yields. Keep the remainder at the farm
  // until space opens and grow vegetables in the meantime.
  while(p.pendingFruit&&supplyLocal(b,t,'fruit')){
    if(!--p.pendingFruit)delete p.pendingFruit
  }
  if(p.coop){
    p.coop.left=Math.max(0,p.coop.left-6)
    if(p.coop.left<=p.coop.total/2)p.hen=true
    if(!p.coop.left){
      p.eggs+=p.coop.yield
      delete p.coop
    }
  }
  if(p.henhouse&&!p.coop&&p.greens>0){
    const total=60*eggSeconds(!p.hen,p.level)
    p.greens--
    p.coop={total,left:total,yield:yieldCount(p.level==='hatchery')}
  }
  if(!p.crop){
    const needsFeed=p.henhouse&&!p.greens
    const plant=p.preferred==='fruit'&&!needsFeed&&stock(store,'fruit')<STORE_LIMIT?'fruit':'greens'
    const total=60*growSeconds(plant,p.level)
    p.crop={plant,total,left:total,yield:yieldCount(p.level==='orchard')*(plant==='greens'?2:1)}
  }
}

// Opening advances every six simulation ticks. Never catch up with wall time.
export function advanceFarms(b:Basin,a:Estate) {
  const queue=b.journey!.opening!.queue
  if(queue)advancePreparations(b,a,queue)
  if(a.crews?.length)advanceCrews(b,a)
  const now=b.game.tick
  for(const p of a.farms){
    const t=b.frontier!.towns[p.town],safe=held(b,t)&&!t.danger&&!t.orcs&&!b.journey!.unliving.occupied(t)
    advanceUpgrade(b,p,safe)
    if(!safe){p.paused??=now;continue}
    if(p.paused!==undefined){
      if(p.paused<p.done){p.start+=now-p.paused;p.done+=now-p.paused}
      delete p.paused
    }
    if(now<p.done)continue
    if(now-p.done<6)b.journey!.report({kind:'farm',town:t.id,task:'ready',amount:0})
    tendFarm(b,t,p)
  }
}
