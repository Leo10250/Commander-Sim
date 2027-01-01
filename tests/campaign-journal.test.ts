import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { cityRelation, diplomacy, provokeCity } from '../src/game/cityStates'
import { defaultPlan } from '../src/game/content'
import type { LegionView } from '../src/game/legion'
import { SIDES, type Side } from '../src/game/model'
import type { MountainPass } from '../src/game/mountainPass'
import type { Offensive } from '../src/game/offensive'
import { pack, unpackExpedition } from '../src/game/wire'
import { cityActions, cityBook, cityQuote, cityRoutes } from '../src/view/cityDiplomacy'
import { supportRoutes, sharedLegion } from '../src/view/legionSupport'
import { offensiveBlock } from '../src/view/offensiveBook'
import { passCard } from '../src/view/passCards'
import { pastTrail, tales, TrailTracker } from '../src/view/trails'
import { withEscorts } from './fieldParty'

function campaign(kingdoms?:'peace'|'war',borderlands?:true){
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    plans:[defaultPlan(),defaultPlan()],kingdoms,borderlands},true)
  withEscorts(game)
  const frame=(seat:Side)=>game.asCaptain(seat,()=>{
    const f=unpackExpedition(pack(game))
    if(seat)f.visiting=true
    return f
  })
  for(const seat of SIDES)game.asCaptain(seat,()=>{
    const b=game.basin!,captain=b.units(0).find(u=>u.hp&&(u.captain??0)===seat)!
    const l:LegionView={captain:captain.slot,name:seat?'Juno':'Tarin',color:0,members:[captain.slot],
      raised:0,drills:['iron'],towns:[],sparks:[],first:'iron',previous:[],cause:'block',story:[]}
    b.journey!.legion.view=l
  })
  return {game,frame}
}

test('city orders are bound to one set of terms, including a simultaneous co-ruler reply',()=>{
  const {game,frame}=campaign(undefined,true)
  const b=game.basin!,j=b.journey!,city=b.frontier!.towns.find(t=>t.city?.kind==='harbor')!
  const state=cityRelation(city,0)!
  assert.equal(cityBook(frame(0)),'')
  assert.deepEqual(cityRoutes(frame(1)),[])
  state.known=true
  assert.deepEqual(cityActions(frame(1),city),[],'a neutral city cannot be attacked before founding')
  const tracker=new TrailTracker()
  tracker.select(cityRoutes(frame(1))[0])
  j.founded=true
  j.nations.crown.view.coins=24
  const declaration=cityActions(frame(0),city)[0]
  assert.equal(cityRoutes(frame(1))[0].action,declaration.id)
  assert.ok(declaration.warning)
  assert.equal(declaration.message?.type,'diplomacy')
  assert.ok(provokeCity(b,city.id,0))
  assert.equal(cityQuote(frame(1),declaration.id),undefined)
  const pay=cityActions(frame(1),city)[0]
  assert.equal(cityRoutes(frame(1))[0].action,pay.id)
  assert.equal(pay.message?.type,'diplomacy')
  const quote=cityQuote(frame(1),pay.id)!
  assert.equal(quote.order.price,8)
  assert.ok(diplomacy(b,quote.order))
  assert.equal(cityQuote(frame(1),pay.id),undefined)
  game.asCaptain(1,()=>diplomacy(b,quote.order))
  assert.equal(j.nations.crown.view.coins,16)
  assert.equal(state.state,'neutral')
  const [offer]=cityActions(frame(0),city)
  assert.equal(cityRoutes(frame(1))[0].action,offer.id)
  assert.notEqual(offer.id,declaration.id)
  assert.ok(diplomacy(b,cityQuote(frame(0),offer.id)!.order))
  assert.equal(state.state,'war')
  const [treaty]=cityActions(frame(1),city)
  assert.match(treaty.id,/\/truce\//)
  assert.ok(diplomacy(b,cityQuote(frame(1),treaty.id)!.order))
  assert.equal(state.state,'neutral')
  assert.equal(j.nations.crown.view.coins,0)
  tracker.update(frame(1))
  assert.equal(tracker.pinned,'city/'+city.id)
  city.owner=0
  tracker.update(frame(1))
  assert.equal(tracker.pinned,undefined)
})

for(const mode of ['peace','war'] as const)test(mode+' · each kingdom discovers its own diplomatic offers',()=>{
  const {game,frame}=campaign(mode,true)
  const b=game.basin!,city=b.frontier!.towns.find(t=>t.city?.kind==='citadel')!
  assert.ok(provokeCity(b,city.id,0))
  assert.match(cityBook(frame(0)),/class="city-talk claim"/)
  assert.equal(cityBook(frame(1)),'')
  assert.equal(cityRoutes(frame(1)).length,0)
  cityRelation(city,1)!.known=true
  const guest=frame(1)
  assert.match(cityBook(guest),/class="city-talk neutral"/)
  const claim=cityActions(frame(0),city)[0]
  assert.equal(claim.unavailable,true)
  assert.equal(claim.message,undefined)
  assert.match(claim.detail!,/8 coins|8 金币/)
  assert.equal(cityQuote(guest,claim.id),undefined)
})

test('co-rulers can track a same-colour partner company without giving it an order',()=>{
  const {frame}=campaign()
  for(const seat of SIDES){
    const f=frame(seat),j=f.basin!.journey!,other=sharedLegion(f)!
    assert.equal(j.standard?.name,seat?'Juno':'Tarin')
    assert.equal(other.name,seat?'Tarin':'Juno')
    const [route]=supportRoutes(f)
    assert.equal(route.mark,other.name)
    const u=f.armies[0][other.captain]
    assert.deepEqual(route.place,{x:u.x,y:u.y})
    const tracker=new TrailTracker()
    tracker.select(route)
    other.fallen={x:307,y:819,at:11}
    other.carried=true
    tracker.update(f)
    assert.deepEqual(tracker.tracked?.place,{x:307,y:819})
    assert.equal(tracker.pinned,route.target)
    j.carryingPartnerStandard=true
    j.partnerCompany=[other.captain]
    u.kind='shield'
    tracker.update(f)
    assert.deepEqual(tracker.tracked?.place,{x:u.x,y:u.y},'give the carried banner to an eligible partner soldier')
    delete j.carryingPartnerStandard
    delete j.partnerLegion
    tracker.update(f)
    assert.equal(tracker.pinned,undefined)
  }
})

test('a live offensive requires two free squads for launch, but no extra slot to redirect',()=>{
  const {frame}=campaign()
  for(const seat of SIDES){
    const f=frame(seat),squads=f.basin!.teams[0].squads
    const o:Offensive={main:0,flank:1,lead:'Tarin',support:'Nia',leadColor:0,supportColor:1,
      mainCount:14,leadCount:14,supportCount:8,phase:'ready'}
    assert.equal(offensiveBlock(f,o),undefined)
    squads.splice(0,2)
    assert.match(offensiveBlock(f,o)!,/1 available|现有 1 个/)
    o.phase='active'
    assert.equal(offensiveBlock(f,o),undefined)
  }
})

for(const mode of ['peace','war'] as const)test(mode+' · separate kingdoms never expose the other legion through journal routes',()=>{
  const {frame}=campaign(mode)
  for(const seat of SIDES){
    const f=frame(seat),j=f.basin!.journey!
    assert.equal(j.partnerLegion,undefined)
    // A stale shared snapshot must remain private even during a transition.
    j.partnerLegion=j.standard
    assert.equal(sharedLegion(f),undefined)
    assert.deepEqual(supportRoutes(f),[])
  }
})

test('homecoming offers a trade-only site, a fallback when ownership changes and no second forge',()=>{
  const {frame}=campaign('peace')
  const f=frame(1),j=f.basin!.journey!,town=f.basin!.frontier!.towns[0]
  j.pledged=[town.id]
  town.owner=0
  delete town.orcs
  const s:MountainPass={gate:{x:0,y:0},revealed:0,panel:'home',tradeOnly:true,
    log:{started:0,before:[],after:[{town:town.id,rank:1,population:1,recruits:0,prosperity:0,stage:0,projects:[]}],
      village:true,outcome:'won',took:0,returned:0}}
  let card=passCard(f,s)
  assert.match(card,/trading post|商站/)
  assert.match(card,/data-pass="forge\//)
  assert.match(card,/data-pass="finish"/)
  assert.doesNotMatch(card,/armored infantry|重甲步兵/)
  j.pledged=[]
  card=passCard(f,s)
  assert.doesNotMatch(card,/data-pass="forge\//)
  assert.match(card,/data-pass="finish"/)
  delete s.tradeOnly
  s.forge={town:town.id,trained:2,built:3,x:0,y:0}
  card=passCard(f,s)
  assert.doesNotMatch(card,/data-pass="forge\//)
  assert.match(card,/now holds the ancient forge|已建成远古锻炉/)
})

test('journal groups completed leads by world state and restores a dropped crown to the live map',()=>{
  const {frame}=campaign()
  const f=frame(0),j=f.basin!.journey!
  j.discoveries=['blades','dragon','harvest']
  j.regalia.holder='you'
  j.dragon.stage='carried'
  delete j.harvest!.trail
  delete j.harvest!.flight
  const route=(kind:'blades'|'dragon'|'harvest')=>tales(f).find(p=>p.kind===kind)!
  assert.equal(pastTrail(f,route('blades')),true)
  assert.equal(pastTrail(f,route('harvest')),true)
  assert.equal(route('dragon').place,undefined)
  assert.equal(pastTrail(f,route('dragon')),false,'a carried egg still needs warmth, without a destination')
  j.dragon.stage='grown'
  j.dragon.ally={x:10,y:20,dir:0}
  assert.equal(pastTrail(f,route('dragon')),true)
  j.regalia.holder='ground'
  const dropped=route('blades')
  assert.equal(pastTrail(f,dropped),false)
  assert.equal(dropped.place,j.regalia)
  const tracker=new TrailTracker()
  tracker.select(dropped)
  tracker.update(f)
  assert.equal(tracker.tracked?.kind,'blades')
  j.regalia.holder='you'
  tracker.update(f)
  assert.notEqual(tracker.tracked?.kind,'blades')
})

test('an unfinished shrine search and a sealed Crown are still live without a map pin',()=>{
  const f=campaign().frame(0),j=f.basin!.journey!,sites=j.forgotten!.shrines
  j.discoveries=['gods','unliving']
  const route=(kind:'gods'|'unliving')=>tales(f).find(p=>p.kind===kind)!
  for(const site of sites)site.seen=false
  sites[0].seen=true
  sites[0].earned=0
  assert.equal(route('gods').place,undefined)
  assert.equal(pastTrail(f,route('gods')),false)
  for(const site of sites)Object.assign(site,{seen:true,earned:0})
  assert.equal(pastTrail(f,route('gods')),true)
  const a=j.afterlife!
  delete a.hunt
  delete a.anchor
  delete a.relic
  for(const bell of a.bells)bell.known=false
  f.basin!.creatures=[]
  a.crown.path='sealed'
  assert.equal(route('unliving').place,undefined)
  assert.equal(pastTrail(f,route('unliving')),false)
  a.crown.path='mercy'
  a.crown.stage=5
  assert.equal(pastTrail(f,route('unliving')),true)
  a.choice=0
  assert.equal(pastTrail(f,route('unliving')),false)
})
