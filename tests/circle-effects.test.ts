import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { TILT, type Frame, type Side } from '../src/game/model'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import type { Brush } from '../src/view/art'
import { playerColor } from '../src/view/playerColors'
import { gearFX, treasureFX } from '../src/view/treasureFX'
import { unlivingFX } from '../src/view/unlivingArt'

function field(seat?: Side) {
  const game = new Battle(40, 1, {
    seed:351, growth:true, adventure:true, opening:true, expedition:seat === undefined ? undefined : true,
    kingdoms:seat === undefined ? undefined : 'peace', plans:[defaultPlan(), defaultPlan()],
  }, true)
  const b=game.basin!, j=b.journey!, hero=game.captain(seat??0)
  const frame=(viewer:Side=seat??0)=>game.asCaptain(viewer,()=>
    game.partner?unpackExpedition(pack(game)):unpackSolo(pack(game)))
  return {game,b,j,hero,frame}
}

function strokes(draw:(g:Brush)=>void) {
  const lines:{color:string; opacity:number; dashed:boolean}[]=[]
  let dashed=false
  const stack:{dashed:boolean; alpha:number}[]=[]
  const g=new Proxy({globalAlpha:1} as Brush,{
    get(target,key) {
      if(key==='save')return ()=>stack.push({dashed,alpha:target.globalAlpha})
      if(key==='restore')return ()=>{
        const state=stack.pop()!
        dashed=state.dashed
        target.globalAlpha=state.alpha
      }
      if(key==='setLineDash')return (dash:number[])=>{dashed=dash.length>0}
      if(key==='stroke')return ()=>lines.push({color:String(target.strokeStyle),opacity:target.globalAlpha,dashed})
      return Reflect.get(target,key)??(()=>{})
    }
  })
  draw(g)
  assert.equal(stack.length,0)
  return lines
}

const rites=(f:Frame)=>strokes(g=>unlivingFX(g,f,0,f.heroes[0],0,0,1,f.tick,true))

for (const seat of [undefined,0,1] as const) {
  const name=seat===undefined?'solo':'captain '+seat
  test(name+' · a raised archer firing at our feet hurts only the enemy',()=>{
    const {game,b,j,hero,frame}=field(seat)
    const dead=j.unliving, {x,y}=hero
    hero.invuln=0
    if(game.partner)Object.assign(game.captain(seat?0:1),{x,y,invuln:0})
    const before=game.fighters.map(h=>h.hp)
    const enemy=b.wild.roamer('chief',{x,y},850)
    game.asCaptain(seat??0,()=>{
      dead.crown.take(hero)
      assert.ok(dead.rite(false,'throne'))
      dead.view.graves.length=0
      dead.remember({x:x-75,y},'archer')
      assert.ok(dead.crown.cast(false))
      const archer=dead.view.allies.at(-1)!
      dead.view.cues.length=0
      dead.guard.act(archer,hero)
      const shot=dead.view.cues.at(-1)!
      assert.equal(shot.kind,'volley')
      assert.ok(shot.ally)
      assert.equal(shot.captain,seat)
      game.tick+=2
      for(const viewer of game.partner?[0,1] as const:[0] as const){
        const lines=rites(frame(viewer))
        assert.ok(lines.some(s=>s.color===(seat===undefined?'#89ccff':playerColor(seat).light)))
        assert.ok(!lines.some(s=>s.color==='#ff302a'))
      }
      game.tick=shot.at+shot.wind
      dead.guard.act(archer,hero)
    })
    assert.ok(enemy.hp<enemy.max)
    assert.deepEqual(game.fighters.map(h=>h.hp),before)
  })

  test(name+' · friendly firebursts and drum beats use translucent dashed outlines',()=>{
    const {game,b,j,hero,frame}=field(seat)
    const gear=j.treasures, {x,y}=hero
    const target=b.wild.roamer('chief',{x:x+34,y},3000)
    const team=playerColor(seat??0)
    for(const item of ['fox','drumling','caldera','phoenix'] as const){
      game.asCaptain(seat??0,()=>{
        assert.ok(gear.award(item,hero))
        if(item==='caldera')gear.equip('weapon',item)
      })
      game.tick+=360
      const hp=hero.hp, life=target.hp
      game.asCaptain(seat??0,()=>{
        if(item==='phoenix')assert.equal(gear.struck(9999),0)
        else if(item==='caldera')gear.strike('light')
        else gear.advance()
      })
      if(item==='drumling')assert.ok(hero.buff>0)
      if(item==='phoenix')assert.ok(hero.hp>0 && hero.invuln>0)
      else assert.equal(hero.hp,hp)
      assert.equal(target.hp<life,item!=='drumling')
      game.tick+=8
      const f=frame()
      assert.equal(f.basin!.journey!.hoard.casts.at(-1)?.id,item)
      const lines=strokes(g=>treasureFX(g,f,p=>p,1,false))
      assert.ok(lines.some(s=>s.dashed && s.color===team.light && s.opacity>0 && s.opacity<1),item)
      assert.ok(!lines.some(s=>['#ff302a','#ff652f','#ff6921','#ff7228','#ec495b'].includes(s.color)),item)
    }
  })
}

test('a hostile ghoul marks a fixed spot in red and misses if the hero moves out',()=>{
  for(const dodge of [false,true]){
    const {game,j,hero,frame}=field()
    const dead=j.unliving, hp=hero.hp
    hero.invuln=0
    const ghoul=dead.spawn('ghoul',{x:hero.x+18,y:hero.y},-1)
    dead.guard.act(ghoul,hero)
    const q=dead.view.cues.at(-1)!
    assert.equal(q.kind,'grasp')
    assert.equal(q.ally,false)
    game.tick+=2
    assert.ok(rites(frame()).some(s=>s.color==='#ff302a'&&!s.dashed))
    if(dodge)hero.x-=q.radius+1
    game.tick=q.at+q.wind
    dead.guard.act(ghoul,hero)
    assert.equal(hero.hp<hp,!dodge)
  }
})

test('a Phoenix Plate claimed by an enemy keeps its own burst colour after transmission',()=>{
  const {game,j,frame}=field()
  const rival=game.heroes[1]
  assert.ok(j.relics.secure('phoenix',rival,rival))
  assert.ok(j.relics.rebirth(rival))
  const v=frame().basin!.journey!.hoard
  assert.equal(v.casts.at(-1)?.enemy,true)
  const lines=strokes(g=>gearFX(g,v,rival,8,false,TILT,undefined,()=>true,0))
  assert.ok(lines.some(s=>s.color==='#ff652f'))
  assert.ok(!lines.some(s=>s.dashed))
})
