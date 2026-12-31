import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Zone } from '../src/game/content'
import { Button, DASH, dist2, neutral, type Vec } from '../src/game/model'
import { startOnslaught } from '../src/game/onslaught'
import { affected, flight } from '../src/game/skirmish'
import { pack, unpackSolo } from '../src/game/wire'
import { dodgeLanding } from '../src/view/dodgeLanding'

function arena(){
  const game=new Battle(40,1,{
    seed:351,growth:true,adventure:true,opening:true,staged:true,plans:[defaultPlan(),defaultPlan()],
  },true)
  const b=game.basin!,step=startOnslaught(b)
  function advanceTo(tick:number){
    while(game.tick<tick){
      game.advance(true)
      step()
    }
  }
  return {game,b,advanceTo,frame:()=>unpackSolo(pack(game))}
}

test('the opening suggestion survives overlapping strikes and matches the actual roll into the ward',()=>{
  const {game,b,advanceTo,frame}=arena()
  advanceTo(36)
  game.input(0,{...neutral(),press:Button.horn})
  advanceTo(60)
  game.input(0,{...neutral(),press:Button.bash})
  advanceTo(110)
  const f=frame(),h=f.heroes[0],p=dodgeLanding(f,0)
  assert.ok(f.basin!.zones.filter(z=>z.owner===1&&!flight(z.kind)&&affected(z,h)).length>=2)
  assert.deepEqual(p,{x:h.x,y:h.y-DASH})
  game.input(0,{...neutral(),dy:-1,press:Button.dash})
  advanceTo(121)
  const at=game.heroes[0]
  assert.ok(dist2(at,p)<.01)
  assert.ok(b.zones.some(z=>z.owner===0&&z.kind==='ward'&&affected(z,at)))
  assert.ok(!b.zones.some(z=>z.owner!==0&&z.kind!=='ward'&&!flight(z.kind)&&affected(z,at)))
})

function isolated(){
  const f=arena().frame(),v=f.basin!,h=f.heroes[0]
  v.zones=[]
  v.journey=undefined
  const north={x:h.x,y:h.y-DASH}
  function warn(kind:Zone['kind'],owner:Zone['owner'],p:Vec=north,radius=30){
    v.zones.push({x:h.x,y:h.y,kind,owner,source:-1,tx:p.x,ty:p.y,radius,left:1,total:1})
  }
  return {f,h,north,warn}
}

test('retain a clear heading, immediately veto a threatened ward and never suggest a covered fallback',()=>{
  const {f,h,north,warn}=isolated()
  const east={x:h.x+DASH,y:h.y}
  warn('ward',0,east)
  warn('shell',0,east)
  assert.deepEqual(dodgeLanding(f,0),east)
  assert.deepEqual(dodgeLanding(f,0,{x:0,y:-50}),north)
  warn('beam',1,east)
  assert.deepEqual(dodgeLanding(f,0,{x:1,y:0}),north)
  warn('trap',1)
  assert.notDeepEqual(dodgeLanding(f,0),north)
  warn('fire',-1,h,DASH+1)
  assert.equal(dodgeLanding(f,0),undefined)
})

test('avoid melee windups, axe arcs and routes deflected by ground majors',()=>{
  const {f,h,north}=isolated()
  const e=f.heroes[1],u=f.armies[1][0]
  Object.assign(e,{...north,x:h.x-35,dir:0,time:0,act:'heavy'})
  assert.notDeepEqual(dodgeLanding(f,0),north)
  e.act='idle'
  Object.assign(u,{...north,x:h.x-30,kind:'troll'})
  f.chops[1]={slot:0,dir:0,time:.3}
  assert.notDeepEqual(dodgeLanding(f,0),north)
  f.chops[1]=null
  assert.deepEqual(dodgeLanding(f,0),north)
  f.basin!.teams[1].major=0
  Object.assign(u,{x:h.x,y:h.y-DASH/2})
  assert.notDeepEqual(dodgeLanding(f,0),north)
})
