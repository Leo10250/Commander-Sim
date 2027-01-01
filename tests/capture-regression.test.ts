import assert from 'node:assert/strict'
import test from 'node:test'
import {ECONOMY,MILESTONES} from '../src/game/content'
import {buildingRadius, choices, economicPoint, expectPlot, structuresAt, wallOffsets, workingTech, worksOrder, online, SAFE_SECONDS} from '../src/game/map'
import {CAMPS,MID,dist2,type Vec} from '../src/game/model'
import {inside,intersects,layout,portal,WALL_BODY} from '../src/game/rampart'
import {pack,unpack} from '../src/game/wire'
import {preview} from '../src/view/insight'
import {catalog} from '../src/view/worksList'
import {field} from './fixture'

function capture(two:boolean) {
  const fx=field(40,{},'merchant'), {b,hero,rival,left,right,tick}=fx
  b.creatures=[]
  const v=b.sites[0]
  v.owner=0
  Object.assign(fx.blue,{era:2,points:MILESTONES[2]})
  const pad=economicPoint(v,ECONOMY.indexOf('barracks'),false,0)
  b.land.add(0,0,'barracks',pad,true)
  if(two)b.land.add(0,0,'training',economicPoint(v,ECONOMY.indexOf('training'),false,0),true)
  assert.equal(structuresAt(b,0,0).length,two?2:1)
  Object.assign(hero,CAMPS[0])
  for(const u of left) Object.assign(u,{x:hero.x,y:hero.y})
  for (const fighter of [rival,...right.slice(0,8)]) Object.assign(fighter,{x:v.x,y:v.y})
  Object.assign(v,{raising:1,progress:.999})
  tick(6)
  assert.equal(v.owner,1)
  const [ruin]=structuresAt(b,1,0)
  assert.equal(ruin.kind,'barracks')
  assert.equal(ruin.hp,0)
  assert.deepEqual({x:ruin.x,y:ruin.y},pad)
  const mend=()=>choices(b,1).find(p=>p.action==='mend'&&p.target===b.buildings.indexOf(ruin))
  assert.equal(mend()?.blocked,'unsafe')
  tick(6) // Recheck the contested flag under its new owner.
  assert(!v.contested)
  tick(SAFE_SECONDS*60)
  const repair=mend()
  assert(repair && !repair.blocked)
  return fx
}
test('capture keeps the physical plots fixed and only legal ruins carry over',()=>{
  const {b,red,tick}=capture(false)
  assert(!choices(b,1).some(p=>p.target===0&&p.action==='tower'))
  red.points=MILESTONES[2]
  tick(8)
  assert.equal(red.era,2)
  const old=structuresAt(b,1,0)[0]
  const p=choices(b,1).find(p=>p.target===0&&p.action==='tower')!
  assert(p)
  assert(dist2(old,p)>80**2)
  assert.deepEqual({x:p.x,y:p.y},economicPoint(b.sites[0],ECONOMY.indexOf('tower'),false,0))
  const early=capture(true)
  assert.equal(early.red.era,0)
  assert.equal(structuresAt(early.b,1,0).length,1)
  assert.equal(choices(early.b,1).filter(p=>p.action==='mend').length,1)
})

function demolishTraining(keepBackup:boolean) {
  const {game,b,hero,blue,tick,input,left}=field()
  b.creatures=[]
  const index=ECONOMY.indexOf('training')
  const p=economicPoint(CAMPS[0],index,true,0)
  const plot=b.land.add(0,-1,'training',p,true)
  const slot=b.buildings.indexOf(plot)
  Object.assign(hero,p)
  tick(20)
  const check=(active:number,expected:string)=>{
    const f=unpack(pack(game))
    const v=f.basin!,team=v.teams[0]
    assert.equal(team.cap,48)
    assert.equal(team.supply.active,active)
    const row=catalog(f,0,-1,'build',slot).find(p=>p.key==='removePlot')
    assert(row)
    assert.equal(row.benefit,expected)
    if(team.editing===-1) {
      assert(row.task)
      assert.equal(row.task.works.action,'removePlot')
      assert.equal(row.task.works.slot,slot)
      assert.equal(row.task.works.serial,plot.serial)
      return row.task
    }
    assert.equal(team.editing,slot)
    assert.equal(row.task,undefined)
    assert(team.focus && team.focus.action==='removePlot')
    assert.equal(preview(f,0,team.focus).result,expected)
    const expect=expectPlot(v,team.focus)
    assert.equal(expect.replaces,slot)
    assert.equal(expect.serial,plot.serial)
    return {interact:true,expect}
  }
  const last='Recruitment 2.4 → 0.8 per min · Army cap 48 → 40'
  const first=check(1,last)
  assert('works' in first && first.works)
  // Exercise B with a live backup and X → F with a disabled backup.
  if(!keepBackup)input({edit:slot,editSerial:first.works.serial})
  tick(10)
  check(1,last)
  b.sites[0].owner=0
  const spare=b.land.add(0,0,'training',economicPoint(b.sites[0],index,false,0),true)
  tick(2)
  let order=check(2,'Recruitment 3.2 → 2.4 per min')
  if(!keepBackup) {
    b.land.disable(spare,30)
    tick(2)
    order=check(1,last)
  }
  assert.equal('works' in order,keepBackup)
  game.army.wave[0]=.001
  for(const u of left.slice(40))u.rest=0
  input(order)
  tick(12)
  assert(plot.vacant)
  return {game,hero,blue}
}

test('a due wave obeys a freshly demolished training ground and both previews count only real backups',()=>{
  const {game,hero,blue}=demolishTraining(false)
  assert.equal(blue.supply.active,0)
  assert.equal(blue.supply.sent,0)
  assert.equal(game.army.count(hero),40)
  assert.equal(blue.cap,40)
  assert.equal(game.army.reserves[0],20)
})

test('an operational village training ground preserves the cap and admits the due wave',()=>{
  const {game,hero,blue}=demolishTraining(true)
  assert.equal(blue.supply.active,1)
  assert.equal(blue.supply.sent,6)
  assert.equal(game.army.count(hero),46)
  assert.equal(blue.cap,48)
  assert.equal(game.army.reserves[0],14)
})

for(const kind of ['archer','scout','warrior','artillery'] as const) {
  test('crew eligibility and permanent specialist training with a sole '+kind,()=>{
    const {game,b,blue,tick,input,left}=field()
    b.creatures=[]
    Object.assign(blue,{era:2,points:MILESTONES[2],path:'modern',primary:'industry',phase:2})
    const post=b.land.add(0,-1,'barracks',economicPoint(CAMPS[0],ECONOMY.indexOf('barracks'),true,0),true)
    for(const u of left.slice(1))u.hp=0
    game.army.reserves[0]=0
    const u=left[0]
    b.train(u,kind)
    if(kind==='archer') input({pin:true})
    if(kind==='artillery') { b.land.hit(post,99999,1); blue.native=true }
    tick(12)
    assert.equal(blue.crew,kind==='warrior'?0:-1)
    blue.points=MILESTONES[3]
    tick(185)
    assert.equal(blue.era,3)
    assert.equal(blue.major,kind==='warrior'?0:-1)
    assert.equal(u.kind,kind==='warrior'?'tank':kind)
    if (kind==='artillery') assert.equal(workingTech(b,0),2)
    if (kind==='archer') {
      assert(blue.pin)
      input({pin:true})
      tick(6)
      assert.equal(blue.pin,null)
      assert.equal(blue.major,0)
      assert.equal(u.kind,'tank')
    }
  })
}

const approaches=[
  [{x:720,y:930},-1],
  [{x:720,y:530},4],
  [{x:1542,y:1620},4],
  ['the river gate',4],
] as const
for (const [origin,target] of approaches) {
  const label=typeof origin==='string'?origin:origin.x+','+origin.y
  test('lone worker completes remote order around friendly castles and gates from '+label,()=>{
    const {b,game,blue,tick,input,hero,left,right}=field(40,{},'merchant')
    b.creatures=[]
    // Sleeping wilderness guards can ambush the lone worker mid-march.
    for(const place of b.wilderness)place.guards=0
    b.sites[0].owner=b.sites[4].owner=0
    game.army.reserves=[0,0]
    Object.assign(blue,{era:2,points:MILESTONES[2]})
    for(const u of [...left.slice(1),...right])u.hp=0
    const wing=(at:Vec,site:number)=>{
      for(const dy of wallOffsets)b.land.add(0,site,'wall',{x:at.x,y:at.y+dy},true)
    }
    const castle=b.buildings.find(p=>p.owner===0&&p.site===-1&&p.kind==='bastion')!
    castle.kind='castle'
    wing(castle,-1)
    const outpost=b.sites[4]
    const fort=b.land.add(0,4,'fort',{x:outpost.x+(outpost.x<MID.x?148:-148),y:outpost.y-12},true)
    assert(inside(layout(4,0)!,fort))
    wing(fort,4)
    for(const site of [-1,0,4]){
      const at=site<0?CAMPS[0]:b.sites[site]
      b.land.add(0,site,'gate',economicPoint(at,ECONOMY.indexOf('gate'),site<0,0),true)
    }
    const ring=layout(target,0)!, worker=left[0]
    const riverGate=layout(4,0)!.gates.find(g=>Math.abs(g.x-MID.x)<Math.abs(outpost.x-MID.x))!
    const river=typeof origin==='string'
    const start=river?portal(riverGate,-1):origin
    assert(!inside(ring,start))
    Object.assign(worker,start)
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
    const gates=river?[riverGate]:ring.gates
    let before:Vec=start
    let crossed=false, detoured=false
    for(let i=0;i<60*60&&!online(barracks);i++){
      tick()
      assert(dist2(before,worker)<WALL_BODY**2)
      crossed ||= gates.some(g=>intersects(g,before,worker))
      // The river approach must pass around an end of the fort's wings.
      if(river && (before.x-fort.x)*(worker.x-fort.x)<=0) {
        assert(Math.abs(worker.y-fort.y)>wallOffsets[1]+buildingRadius('wall'))
        detoured=true
      }
      before={x:worker.x,y:worker.y}
    }
    assert(crossed)
    if(river)assert(detoured)
    assert(worker.hp && inside(ring,worker))
    assert(online(barracks))
    assert.equal(barracks.worker,-1)
  })
}
