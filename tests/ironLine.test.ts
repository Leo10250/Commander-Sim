import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Kind } from '../src/game/content'
import { dist2 } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'

function field(missile:Kind='archer'){
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=game.basin!, j=b.journey!, hero=game.heroes[0]
  Object.assign(hero,{x:j.dragon.nest.x-425,y:j.dragon.nest.y})
  const add=(x:number,y:number,kind:Kind)=>{
    assert.ok(j.join({x:hero.x+x,y:hero.y+y},kind))
  }
  for(const y of [-22,0,22])add(60,y,'knight')
  for(const y of [-12,12])add(37,y,'pike')
  for(const y of [-32,32])add(0,y,missile)
  const target=b.wild.roamer('invader',{x:hero.x+197,y:hero.y},900)
  const run=(ticks:number)=>{for(let i=0;i<ticks;i++)game.advance()}
  return {b,hero,target,run,j}
}

test('A physical wall protects a commander from the front, opens on a flank, and breaks when the shields fall',()=>{
  const {b,j,hero,target,run}=field()
  run(12)
  assert.ok(j.stand.cues.some(c=>c.kind==='lock'))
  assert.ok(j.stand.cues.some(c=>c.kind==='brace'))
  assert.ok(j.iron.protect(hero,50,target)<20)
  assert.equal(j.iron.protect(hero,50,{x:hero.x,y:hero.y-150}),50)
  for(const u of b.units(0))if(u.kind==='knight')u.hp=0
  assert.equal(j.iron.protect(hero,50,target),50)
})

test('The volley marks real ground before impact, then a drumbeat sends the front into a countercharge',()=>{
  const {b,j,target,run}=field()
  run(40)
  assert.equal(j.stand.cues.filter(c=>c.kind==='salvo' && !c.ally).length,2)
  assert.equal(target.hp,target.max)
  run(44)
  assert.ok(j.stand.cues.some(c=>c.kind==='beat'))
  assert.equal(target.hp,target.max-46)
  const front=b.units(0)[0],before={x:front.x,y:front.y}
  run(29)
  assert.ok(j.stand.cues.some(c=>c.kind==='rush'))
  assert.ok(dist2(front,before)>54**2)
  assert.ok(target.hp<target.max-46)
})

test('Stepping clear after arrows launch avoids the salvo, and a distant follow order releases the line',()=>{
  const {j,hero,target,run}=field()
  run(60)
  target.y+=150
  run(22)
  assert.equal(target.hp,target.max)
  hero.x-=485
  run(24)
  assert.equal(j.stand.cues.some(c=>c.kind==='lock' || c.kind==='rush'),false)
})

test('A forge turns its line against a challenger, while friendly archers fight on after losing the shield rank',()=>{
  for(const friendly of [false,true]){
    const game=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
    const b=game.basin!,stand=b.journey!.stand,h=game.heroes[0]
    const town=b.frontier!.towns.find(t=>t.culture==='forge')!
    Object.assign(h,{x:town.x-308,y:town.y,invuln:0})
    stand.raise(town,friendly,h)
    const target=friendly ? b.wild.roamer('invader',{x:h.x+24,y:h.y},400) : h
    if(friendly)for(const m of stand.guards(town.id))if(m.militia!.slot<5)m.hp=0
    const hp=h.hp,before=target.hp
    for(let i=0;i<84;i++)game.advance()
    assert.equal(stand.cues.filter(c=>c.kind==='salvo' && c.ally===(friendly?0:-1)).length,3)
    assert.ok(target.hp<before)
    if(friendly)assert.equal(h.hp,hp)
    else assert.ok(stand.cues.some(c=>c.kind==='beat'))
  }
})

test('Forge archers defend their own square against drakes and colossi without hitting the adventurer',()=>{
  for(const kind of ['drake','colossus'] as const){
    const game=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
    const b=game.basin!,stand=b.journey!.stand,h=game.heroes[0]
    const town=b.frontier!.towns.find(t=>t.culture==='forge')!
    Object.assign(h,{x:town.x-290,y:town.y,invuln:0})
    const target=b.wild.roamer(kind,h,880)
    stand.raise(town,true,h)
    const hp=h.hp
    for(let i=0;i<84;i++)game.advance()
    assert.ok(target.hp<target.max,kind)
    assert.equal(h.hp,hp)
  }
})

test('A wolf at the shield edge teaches the second pike to sweep the pursuing ranks',()=>{
  const {hero,b,j,target,run}=field()
  const wolf=b.wild.roamer('wolf',{x:hero.x+96,y:hero.y},700)
  target.x=hero.x+115
  const pursuer=b.wild.roamer('invader',{x:target.x,y:target.y-13},700)
  run(10)
  assert.ok(wolf.hp<wolf.max && target.hp<target.max && pursuer.hp<pursuer.max)
  assert.ok(j.legion.view?.drills.includes('iron'))
  assert.ok(j.stand.cues.some(c=>c.kind==='deflect' && c.flavor==='iron'))
})

test('A volley and the knight charge both carry the bonuses from an actual smith and barracks',()=>{
  const attacks=([smith,barracks]:boolean[])=>{
    const {hero,b,target,run}=field()
    for(const kind of ['smith','barracks'] as const)if(kind==='smith'?smith:barracks)
      b.buildings.push({x:hero.x-158,y:hero.y+(kind==='smith'?192:-192),kind,owner:0,
        site:-1,hp:200,max:200,progress:1,down:0,worker:-1,upgrade:null})
    run(84)
    const arrows=target.max-target.hp
    run(28)
    return [arrows,target.max-target.hp-arrows]
  }
  const basic=attacks([false,false]),smith=attacks([true,false]),both=attacks([true,true])
  for(const i of [0,1])assert.ok(basic[i]>0 && basic[i]<smith[i] && smith[i]<both[i])
})

test('Rifle files fire in turns and punch through a second rank. Fire arrows walk the flames across it.',()=>{
  const rifles=field('rifle')
  const rear=rifles.b.wild.roamer('invader',{x:rifles.target.x+52,y:rifles.target.y},900)
  rifles.run(48)
  const first=rifles.target.hp
  assert.ok(first<rifles.target.max && rear.hp<rear.max)
  rifles.run(24)
  assert.ok(rifles.target.hp<first)
  const {target,b,run}=field('fireBow')
  run(60)
  const victim=b.wild.roamer('invader',{x:target.x+68,y:target.y},900)
  run(24)
  assert.ok(b.zones.some(z=>z.kind==='fire' && z.owner===0))
  assert.equal(victim.hp,victim.max)
  run(30)
  assert.ok(victim.hp<victim.max)
})

test('The first grounded drake is actually struck in the rush. Its mate faces the new sky drill.',()=>{
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(game,'wings')
  const b=game.basin!, j=b.journey!, damage=b.wild.damage.bind(b.wild)
  let first:number|undefined, hit=false, highVolley=false
  b.wild.damage=(m,amount,s,interrupt,hero,u,personal)=>{
    const before=m.hp
    const killed=damage(m,amount,s,interrupt,hero,u,personal)
    if(m.id===first && u && before>m.hp &&
      j.sky.cues.some(c=>c.kind==='stagger' && c.source===-2-m.id && game.tick<c.at+c.live) &&
      j.stand.cues.some(c=>c.kind==='rush' && !c.ally && c.source===u.slot && game.tick<c.at+c.live))hit=true
    return killed
  }
  for(let i=0;i<195;i++){
    game.advance()
    const down=j.sky.cues.find(c=>c.kind==='stagger')
    if(down)first??=-2-down.source
    if(j.stand.cues.some(c=>c.kind==='salvo' && c.flavor==='sky'))highVolley=true
  }
  assert.ok(hit)
  assert.ok(highVolley && j.legion.view?.drills.includes('sky'))
})
