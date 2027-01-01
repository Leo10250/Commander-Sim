import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { advanceCities, cityChoices, diplomacy, provokeCity, takeCity } from '../src/game/cityStates'
import { defaultPlan } from '../src/game/content'
import { dist2, FIELD, type Side } from '../src/game/model'
import { FieldIntel, visibility } from '../src/game/vision'
import { pack, unpackExpedition } from '../src/game/wire'
import { CampaignMap, mapPoints } from '../src/view/cartography'
import { cityAlert, knownTown, relations } from '../src/view/citySigns'
import { cityAnchor } from '../src/view/mapPlayers'

function court(shared=false){
  const g=new Battle(40,1,{seed:351,borderlands:true,growth:true,adventure:true,opening:true,expedition:true,
    kingdoms:shared?undefined:'peace',plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,t=b.frontier!.towns.find(p=>p.city?.kind==='harbor')!
  const intel=[new FieldIntel(),new FieldIntel()]
  g.tick=120
  advanceCities(b)
  const view=(seat:Side)=>g.asCaptain(seat,()=>{
    const f=unpackExpedition(pack(g))
    intel[seat].project(f,0)
    const town=f.basin!.frontier!.towns[t.id],j=f.basin!.journey!
    const pinned=mapPoints(f,0).some(p=>dist2(p,town)<1)
    return {f,town,pinned,seen:visibility(f,0,town),known:knownTown(f,town),alert:cityAlert(town,j),
      relation:relations(town,j),offers:cityChoices(f,town)}
  })
  return {g,b,t,view}
}

for(const shared of [false,true])test((shared?'Co-rulers':'Independent kingdoms')+' · an ultimatum reveals a city only to the addressed realm, never its defences',()=>{
  const {b,t,view}=court(shared)
  for(const seat of [0,1] as const){
    const {known,pinned,seen}=view(seat)
    assert.deepEqual({known,pinned,seen},{known:false,pinned:false,seen:0})
  }
  assert.ok(provokeCity(b,t.id,1))
  const guest=view(1),host=view(0)
  assert.equal(guest.alert,'claim')
  assert.equal(guest.known,true)
  assert.equal(guest.pinned,true)
  assert.equal(guest.seen,0)
  assert.equal(guest.town.city!.guards,0)
  assert.equal(guest.town.city!.watch,undefined)
  assert.equal(guest.f.basin!.creatures.some(m=>m.cityGuard===t.id),false)
  assert.equal(host.known,shared)
  assert.equal(host.pinned,shared)
  assert.equal(host.alert,shared?'claim':undefined)
  assert.equal(host.town.city!.relations[1].known,false)
  assert.equal(t.city!.guards,8)
})

test('Both captains can occupy one city without hiding its crest or moving the map destination',()=>{
  const {g,t,view}=court()
  for(const seat of [0,1] as const)Object.assign(g.captain(seat),{x:t.x,y:t.y})
  const {f,town}=view(1)
  const w=914,h=494
  const center={x:town.x*w/FIELD.width,y:town.y*h/FIELD.height},crest=cityAnchor(f,town,w,h)
  assert.ok(dist2(center,crest)>=30**2)
  const el={getContext:()=>({}),getBoundingClientRect:()=>({x:10,y:30,width:w,height:h})}
  const chart=new CampaignMap(el as unknown as HTMLCanvasElement,0)
  for(const p of [center,crest]){
    const hit=chart.locate({clientX:p.x+10,clientY:p.y+30} as MouseEvent,f)
    assert.ok(dist2(hit,town)<1)
  }
})

test('A scout’s old sighting cannot override new demands, war, peace or annexation',()=>{
  const {g,b,t,view}=court()
  const hero=g.captain(0),home={x:hero.x,y:hero.y}
  Object.assign(hero,{x:t.x,y:t.y})
  b.survey[0].refresh(b,0)
  advanceCities(b)
  const live=view(0)
  assert.equal(live.seen,2)
  assert.equal(live.town.city!.guards,8)
  assert.equal(live.relation?.state,'neutral')
  Object.assign(hero,home)
  b.survey[0].refresh(b,0)
  assert.ok(provokeCity(b,t.id,0))
  const claim=view(0)
  assert.equal(claim.seen,1)
  assert.equal(claim.alert,'claim')
  assert.equal(claim.town.city!.guards,0)
  assert.ok(diplomacy(b,claim.offers.find(o=>o.action==='refuse')!))
  const war=view(0)
  assert.equal(war.alert,'war')
  b.journey!.nations.crown.view.coins=100
  assert.ok(diplomacy(b,war.offers.find(o=>o.action==='truce')!))
  assert.equal(view(0).relation?.state,'neutral')
  assert.ok(provokeCity(b,t.id,0))
  assert.equal(view(0).alert,'war')
  g.asCaptain(1,()=>takeCity(b,t))
  const lost=view(0)
  assert.equal(lost.alert,undefined)
  assert.deepEqual(lost.offers,[])
  assert.equal(lost.relation?.known??false,false)
})
