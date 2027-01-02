import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, TYPES } from '../src/game/content'
import { wingLife, type EmberView } from '../src/game/emberCrown'
import { type Frame, type Side } from '../src/game/model'
import { pack, unpackExpedition } from '../src/game/wire'
import { EnemyRanks, wound } from '../src/view/enemyHealth'
import { beginFieldLabels, finishFieldLabels, priorityLabel, quietLabel } from '../src/view/fieldLabels'
import { siegeHealth } from '../src/view/siegeTargets'

const view={ox:400,oy:300,w:800,h:600}
function canvas(){
  const bars:string[]=[],titles:string[]=[]
  const brush={
    fillStyle:'',save(){},restore(){},scale(){},
    fillText(name:string){titles.push(name)},measureText(name:string){return {width:7*name.length}},
    fillRect(_x:number,_y:number,_w:number,height:number){
      if(height===8||height===6||height===5)bars.push(this.fillStyle)
    },
  }
  return {g:brush as unknown as CanvasRenderingContext2D,bars,titles}
}

test('a veteran and a flying soldier only show injuries in both network seats',()=>{
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,
    expedition:true,kingdoms:'war',plans:[defaultPlan(),defaultPlan()]},true)
  const b=game.basin!,host=game.heroes[0],town=b.frontier!.towns[1]
  Object.assign(host,{x:town.x,y:town.y})
  assert.ok(b.journey!.found(-1))
  const slot=b.units(0).findIndex(u=>u.hp&&!u.captain)
  assert.ok(slot>=0)
  function paint(f:Frame){
    const {g,bars}=canvas(),ranks=new EnemyRanks(1,view)
    ranks.unit(f,0,0,slot,{x:0,y:0})
    ranks.draw(g)
    return bars
  }
  for(const kind of ['shield','fireDrake','graveKnight'] as const){
    const max=TYPES[kind].hp
    for(const hp of [max,max-1,max,0]){
      Object.assign(b.units(0)[slot],{kind,hp,veteran:2})
      for(const seat of [0,1] as Side[]){
        const f=game.asCaptain(seat,()=>unpackExpedition(pack(game)))
        assert.equal(f.armies[0][slot].hp,hp)
        assert.deepEqual(paint(f),hp===max-1?[seat?'#251427':'#0d1a30']:[])
      }
    }
  }
})

test('an upgraded skyforge rider can be wounded above the normal life cap',()=>{
  const wing:EmberView['wings'][number]={gear:'saddle',hp:355,owner:0,town:1,
    x:0,y:0,dir:0,alt:4,resting:false}
  assert.equal(wound(wing.hp,wingLife(wing)),undefined)
  wing.gear='skyforge'
  assert.equal(wound(wing.hp,wingLife(wing)),355/625)
  assert.equal(wound(624,wingLife(wing)),624/625)
  for(const hp of [0,625,626])assert.equal(wound(hp,wingLife(wing)),undefined)
})

test('the last town guard keeps a name when full and a fort keeps its durability',()=>{
  for(const hp of [190,189,190]){
    const {g,bars,titles}=canvas()
    const mark={at:{x:-110,y:0},color:'#fc4338',max:190,dy:-30}
    siegeHealth(g,[{...mark,name:'Watch',defender:true,hp},
      {...mark,at:{x:110,y:0},name:'Tower',hp:190}],1,view)
    assert.deepEqual(titles,[hp===190?'Watch':'Watch  99%','Tower  100%'])
    assert.equal(bars.filter(v=>v==='#473248').length,hp===190?1:2)
  }
})

test('the capture readout reserves space before the market and paints above the crowd',()=>{
  const {g,titles}=canvas(),box={left:110,right:270,top:115,bottom:170}
  beginFieldLabels(g)
  quietLabel(g,box,()=>titles.push('market'))
  assert.ok(priorityLabel(g,box,()=>titles.push('capture')))
  assert.ok(!priorityLabel(g,box,()=>titles.push('echo')))
  titles.push('troops')
  finishFieldLabels(g)
  assert.deepEqual(titles,['troops','capture'])
})
