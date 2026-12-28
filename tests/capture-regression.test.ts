import assert from 'node:assert/strict'
import test from 'node:test'
import {choices, economicPoint, structuresAt, wallOffsets, workingTech, worksOrder, online} from '../src/game/map'
import {CAMPS,dist2,type Vec} from '../src/game/model'
import {pack,unpack} from '../src/game/wire'
import {preview} from '../src/view/insight'
import {field} from './fixture'

function capture(two:boolean) {
  const fx=field(40,{},'merchant'), {b,hero,rival,left,right,tick}=fx
  b.creatures=[]
  const v=b.sites[0]
  v.owner=0
  b.land.add(0,0,'barracks',economicPoint(v,0,false,0),true)
  if(two)b.land.add(0,0,'range',economicPoint(v,1,false,0),true)
  Object.assign(hero,{x:300,y:1300})
  for(const u of left) Object.assign(u,{x:hero.x,y:hero.y})
  for (const fighter of [rival,...right.slice(0,8)]) Object.assign(fighter,{x:v.x,y:v.y})
  Object.assign(v,{raising:1,progress:.999})
  tick(387)
  assert.equal(v.owner,1)
  return fx
}
test('capture keeps the physical plots fixed and only legal ruins carry over',()=>{
  const {b,red,tick}=capture(false)
  red.points=162
  tick(8)
  const old=structuresAt(b,1,0)[0]
  const p=choices(b,1).find(p=>p.target===0&&p.action==='tower')!
  assert(p)
  assert(dist2(old,p)>80**2)
  const early=capture(true)
  assert.equal(early.red.era,0)
  assert.equal(structuresAt(early.b,1,0).length,1)
  assert(choices(early.b,1).some(p=>p.action==='mend'))
})

test('a due wave obeys a freshly demolished training ground and both previews count only real backups',()=>{
  const {game,b,hero,blue,tick,input,left}=field()
  b.creatures=[]
  const p=economicPoint(CAMPS[0],3,true,0)
  const plot=b.land.add(0,-1,'training',p,true)
  Object.assign(hero,p)
  tick(20)
  input({edit:b.buildings.indexOf(plot)})
  tick(10)
  const read=()=>{
    const f=unpack(pack(game))
    return preview(f,0,f.basin!.teams[0].focus!).result
  }
  assert.match(read(),/48 → 40/)
  const spare=b.land.add(0,0,'training',economicPoint(b.sites[0],3,false,0),true)
  assert.match(read(),/Backup/)
  b.land.disable(spare,30)
  assert.match(read(),/48 → 40/)
  game.army.wave[0]=.001
  for(const u of left.slice(40))u.rest=0
  input({interact:true,expect:blue.focus!})
  tick(12)
  assert.equal(game.army.count(hero),40)
  assert.equal(blue.cap,40)
  assert.equal(game.army.reserves[0],20)
})

for(const kind of ['archer','scout','warrior','artillery'] as const) {
  test('crew eligibility and permanent specialist training with a sole '+kind,()=>{
    const {game,b,blue,tick,input,left}=field()
    b.creatures=[]
    Object.assign(blue,{era:2,points:170,path:'modern',primary:'industry',phase:2})
    const post=b.land.add(0,-1,'barracks',{x:220,y:600},true)
    for(const u of left.slice(1))u.hp=0
    game.army.reserves[0]=0
    const u=left[0]
    b.train(u,kind)
    if(kind==='archer') input({pin:true})
    if(kind==='artillery') { b.land.hit(post,99999,1); blue.native=true }
    tick(12)
    assert.equal(blue.crew,kind==='warrior'?0:-1)
    blue.points=229
    tick(185)
    assert.equal(u.kind,kind==='warrior'?'tank':kind)
    if (kind==='artillery') assert.equal(workingTech(b,0),2)
    if (kind==='archer') {
      assert.equal(blue.major,-1)
      input({pin:true})
      tick(6)
      assert.equal(blue.major,0)
    }
  })
}

for (const [start,target] of [[{x:720,y:930},-1],[{x:720,y:530},4],[{x:1542,y:1620},4]] as const) {
  test('lone worker completes remote order around friendly castles and gates from '+start.x+','+start.y,()=>{
    const {b,game,blue,tick,input,hero,left,right}=field(40,{},'merchant')
    b.creatures=[]
    b.sites[0].owner=b.sites[4].owner=0
    game.army.reserves=[0,0]
    Object.assign(blue,{era:2,points:170})
    for(const u of [...left.slice(1),...right])u.hp=0
    const wing=(at:Vec,site:number)=>{
      for(const dy of wallOffsets)b.land.add(0,site,'wall',{x:at.x,y:at.y+dy},true)
    }
    const fort=b.buildings[1]
    fort.kind='castle'
    wing(fort,-1)
    wing(b.land.add(0,4,'fort',{x:1348,y:1138},true),4)
    for(const site of [-1,0,4]){
      const at=site<0?CAMPS[0]:b.sites[site]
      b.land.add(0,site,'gate',economicPoint(at,5,site<0,0),true)
    }
    Object.assign(left[0],start)
    Object.assign(hero,{x:720,y:1660})
    input({works:worksOrder(b,target,'barracks')})
    tick()
    const barracks=structuresAt(b,0,target).find(p=>p.kind==='barracks')!
    assert.equal(barracks.worker,0)
    input({lineage:'savage'})
    tick()
    assert.equal(blue.phase,1)
    assert.equal(blue.primary,'savage')
    assert.equal(barracks.worker,0)
    for(let i=0;i<60&&!online(barracks);i++)tick(60)
    assert(online(barracks))
    assert.equal(barracks.worker,-1)
  })
}
