import type { Basin } from './basin'
import type { Control } from './runner'
import type { RoadEvent } from './roadRecord'
import type { TownOffer } from './townWorks'
import { nearbyScar, chroniclePrompt } from './chronicle'
import { closestPact } from './travelers'
import { loose } from './relics'
import { nearArrows, teacher } from './winterglass'
import { priceAt, worksite } from './estateRules'
import { crewBusy } from './estates'
import { rosterLimit } from './muster'

export type ActionIssue=NonNullable<TownOffer['reason']>
  | 'kingdom'|'scout'|'gate'|'courier'|'fare'|'embargo'|'tradeRoute'
  | 'wounded'|'foot'|'held'|'changed'|'pass'|'guards'|'invite'|'pledge'|'contract'|'escort'|'shipment'
  | 'control'|'quote'|'source'|'coins'|'market'|'deposit'|'farm'|'people'|'square'|'plan'
  | 'challenge'|'watch'|'shrine'|'guide'|'bridge'|'fuse'|'mending'|'timber'|'relic'|'travelers'|'history'
  | 'machine'|'relay'|'citadel'|'ride'|'bell'|'cooldown'|'graves'|'crown'|'trade'|'port'|'ice'|'teach'
  | 'armyFull'|'crownChoice'|'mercy'

type FieldOrder=Extract<Control,{type:'barter'|'watch'|'challenge'|'crossing'|'encounter'|'gods'|'harvest'|'citadel'|'rite'|'ride'}>
type TownOrder=Extract<Control,{type:'people'|'estate'|'greet'|'invite'|'pledge'|'escort'|'shipment'|'commission'}>
type Failure=Extract<RoadEvent,{kind:'changed'}>

// The menu can outlive its offer in co-op. Compare the confirmed target before
// any fallback can spend a different resource, cut a repaired bridge or wake a god.
export function attemptFieldAction(b:Basin,m:FieldOrder):ActionIssue|undefined {
  const j=b.journey!,g=b.game,h=g.heroes[0]
  const intent='intent' in m?m.intent:undefined
  const matches=(key:string)=>intent===undefined||intent===key
  if(!h.hp||h.back)return 'wounded'
  if(h.slot!==-1)return 'foot'
  if(m.type==='ride'){
    if(j.walking.aboard||j.harvest.flight!==undefined)return 'foot'
    if(j.sky.held(h))return 'held'
    if(!matches(j.dragon.mounted?'land':'mount'))return 'ride'
    const mounted=!!j.dragon.mounted
    j.roost.rider.toggle()
    return !!j.dragon.mounted===mounted?'ride':undefined
  }
  if(m.type==='citadel'){
    if(j.harvest.flight!==undefined||j.dragon.mounted)return 'foot'
    if(j.citadel.act(m.alt,m.expect))return
    return j.sky.held(h)?'held':'citadel'
  }
  if(m.type==='harvest'){
    if(j.harvesters.act(m.order,intent))return
    if(j.sky.held(h)||j.war.held(h))return 'held'
    if(intent==='harvest:forge'&&j.harvest.machines.some(q=>q.hp&&q.role==='relay'))return 'relay'
    return 'machine'
  }
  if(j.dragon.mounted||j.walking.aboard||j.harvest.flight!==undefined)return 'foot'
  switch(m.type){
    case 'gods':return j.gods.act(intent)
    case 'crossing':return j.crossing.act(intent)
    case 'challenge':return matches(String(j.stand.challenge?.id))&&j.stand.challengeForge()?undefined:'challenge'
    case 'watch':return j.patrol.dispatch(intent)?undefined:'watch'
    case 'encounter':{
      switch(m.action){
        case 'relic':{
          const item=loose(j.relic,h)
          return item&&matches(item.id)&&j.relics.use()?undefined:'relic'
        }
        case 'travelers':{
          const p=closestPact(j.wanderers,h)
          return p&&matches(p.name)&&j.travelers.use()?undefined:'travelers'
        }
        case 'history':{
          const site=nearbyScar(j.history,h)
          return site&&matches(chroniclePrompt(j.history,h,!!j.opening)+':'+site.id)&&j.chronicle.use()?undefined:'history'
        }
      }
      break
    }
    case 'rite':{
      if(j.unliving.rite(m.mercy,m.expect,m.graves,m.convert))return
      const v=j.unliving.snapshot()
      if(v.crown.path==='sealed'||m.expect==='throne')return 'crownChoice'
      if(!m.mercy&&v.crown.path==='mercy')return 'mercy'
      if(typeof m.expect==='number'||v.choice!==undefined)return 'bell'
      if(!v.crown.stage)return 'crown'
      if(!m.mercy&&!j.unliving.vacancies())return 'armyFull'
      return v.crown.cooldown>g.tick?'cooldown':'graves'
    }
    case 'barter':{
      const n=j.nations
      // GoldRush already reports a lost offer or a full roster to this seat.
      if(m.target!==undefined){
        if(!matches(m.target))return 'changed'
        n.act(m.target)
        return
      }
      if(intent===undefined)return n.frost.divert()||n.rush.act()||n.princes.act()||n.frost.teach()?undefined:'trade'
      if(intent.startsWith('barter:ice:')){
        const cart=nearArrows(h,b.frontier!.wagons,j.road.log)
        return cart&&matches('barter:ice:'+cart.from+':'+cart.to)&&n.frost.divert()?undefined:'ice'
      }
      if(intent.startsWith('barter:teach:')){
        const t=teacher(h,b.frontier!.towns)
        return t&&matches('barter:teach:'+t.id)&&n.frost.teach()?undefined:'teach'
      }
      if(n.princes.act(intent))return
      return intent.startsWith('barter:escort:')?'escort':'port'
    }
  }
}

// Call only after the simulation declined a valid order. Use the live quote,
// not the town menu frozen when the player began reading it.
export function explainOrder(b:Basin,m:TownOrder):Failure {
  const j=b.journey!,o=j.opening!,h=b.game.heroes[0]
  const fail=(issue:ActionIssue,good?:TownOffer['cost']):Failure=>({kind:'changed',issue,good})
  if(m.type==='commission'){
    const live=o.offers.find(a=>a.town===m.town&&a.kind===m.kind)
    if(!live)return fail('control')
    return fail(live.reason??'quote',live.cost)
  }
  if(m.type==='shipment')return fail('shipment',m.cargo)
  if(!h.hp||h.back)return fail('wounded')
  const away=h.slot!==-1||j.dragon.mounted||j.walking.aboard||j.harvest.flight!==undefined
  if(away&&m.type!=='estate')return fail('foot')
  switch(m.type){
    case 'greet':
    case 'invite':{
      const team=b.teams[0],muster=team.muster!
      if(b.realms?!b.realms.canRecruit:!j.unliving.vacancies()||muster.entered>=rosterLimit(team.era,muster))
        return {kind:'changed',hireIssue:b.realms?'company':'roster'}
      return fail(m.type==='greet'?'guards':'invite')
    }
    case 'pledge':return fail(b.frontier!.towns[m.town]?.danger?'danger':'pledge')
    case 'escort':return fail(j.wealth.princes.merchants.some(w=>w.contract!==undefined)?'contract':'escort')
    case 'people':return fail('people')
    case 'estate':{
      const q=m.order,a=o.estate
      if(q.action==='extract'||q.action==='gather'||q.action==='harvestNearby'||q.action==='buy'){
        if(away)return fail('foot')
      }
      if((a?.serial??0)!==q.serial)return fail('changed')
      if(q.action==='caravanBuy'||q.action==='caravanSell'){
        if(away)return fail('foot')
        if(j.sky.held(h)||j.war.held(h))return fail('held')
        if(q.action==='caravanBuy'&&q.price>j.wealth.crown.coins)return fail('coins')
        return fail('trade')
      }
      if(q.action==='extract'||q.action==='gather'||q.action==='harvestNearby')return fail('source')
      const town=b.frontier!.towns[q.town]
      if(!town)return fail('control')
      if(town.danger)return fail('danger')
      if(q.action!=='buy'&&!o.construction.held(town))return fail('control')
      if(q.action==='dispatch')return fail(q.price>j.wealth.crown.coins?'coins':'source',q.good)
      if(q.action==='deposit'||q.action==='buy'){
        if(away)return fail('foot')
        if(!worksite(h,town,a?.farms.find(p=>p.town===q.town)))return fail('square')
        if(q.action==='deposit')return fail('deposit')
        const price=priceAt(q.good,j.wealth.stores[q.town].specialty)
        if(price>j.wealth.crown.coins)return fail('coins')
        return fail('market')
      }
      if(q.action==='work')return fail('farm')
      if(!o.project)return fail('first')
      return fail(crewBusy(b,q.town)?'busy':'plan')
    }
  }
}
