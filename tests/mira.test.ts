import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import type {FrontierWagon} from '../src/game/frontier'
import {foundingSeason} from '../src/game/heart'
import {medicName} from '../src/game/mira'
import {dist2} from '../src/game/model'
import {deployTrial} from '../src/game/warTrial'
import {pack,unpackSolo} from '../src/game/wire'

function start(){
  const g=new Battle(40,1,{growth:true,adventure:true,seed:351,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,f=b.frontier!,j=b.journey!,h=g.heroes[0],v=j.heart,m=v.mira
  const flight=f.view.escape!,w=flight.wagon,t=f.towns[w.to]
  function step(n=1){for(let i=0;i<n;i++)g.advance()}
  function rescue(assist=true){
    for(const enemy of b.creatures.filter(a=>flight.foes.includes(a.id))){
      if(assist){
        f.roadsfolk!.aid(enemy,0)
        b.wild.damage(enemy,3000,0,true,true)
      }else enemy.hp=0
    }
    step(6)
  }
  function lodge(){
    b.land.occupy(t.site,0)
    t.owner=0
    j.founded=true
    j.foundedAt=g.tick
    j.seat=t.id
    j.schools.push('wolfRider')
    b.raiseCamp(0)
    return j.civilization.build(t,'wolfRider',true)
  }
  const ward=()=>v.homes.find(a=>a.kind==='healer'&&a.town===t.id)
  return {g,b,f,j,h,v,m,w,t,step,rescue,lodge,ward}
}

test('Only the opening wagon can deliver Mira. The escort victory and other arrivals are separate events',()=>{
  const {g,f,j,h,m,w,t,step,rescue}=start()
  const decoy={...w,stopped:false,x:t.x,y:t.y}
  f.wagons.push(decoy)
  rescue()
  assert.ok(!f.wagons.includes(decoy)&&j.escort&&m.rescued!==undefined)
  assert.equal(m.stage,'wagon')
  assert.equal(dist2(m,w),0)
  assert.equal(m.arrived,undefined)
  w.stopped=true
  Object.assign(h,{x:t.x,y:t.y})
  step(210)
  assert.equal(m.stage,'wagon')
  w.stopped=false
  while(f.wagons.includes(w)&&g.tick<500)step()
  assert.equal(m.arrived,g.tick)
  assert.equal(m.stage,'apprentice')
  assert.ok(m.rescued<m.arrived)
  assert.ok(j.history.heard.some(a=>a.en.includes('Mira')&&a.town===t.id))
  const snapshot=unpackSolo(pack(g)).basin!.journey!.heart!.mira
  assert.equal(snapshot.arrived,m.arrived)
  assert.equal(snapshot.from,w.from)
})

test('With no healing school, an actual treatment and a veteran local lodge can sponsor one garden',()=>{
  const {g,f,h,t,j,v,m,step,rescue,lodge,ward}=start()
  rescue()
  step(300)
  const stores=j.wealth.stores[t.id]
  delete stores.stock.fruit
  step(90)
  assert.equal(m.lessons,0)
  stores.stock.fruit=1
  step(30)
  assert.equal(m.lessons,1)
  assert.equal(stores.stock.fruit,undefined)
  Object.assign(h,{x:m.x+30,y:m.y,hp:450})
  step(30)
  assert.ok(h.hp>=508&&m.trained!==undefined)
  const local=lodge()
  step(30)
  assert.equal(ward(),undefined)
  local.deeds=5
  step(599-g.tick)
  h.hp=400
  step()
  assert.ok(h.hp>=458)
  assert.equal(m.lessons,2)
  assert.equal(ward(),undefined)
  local.born=-foundingSeason
  while(g.tick<920&&m.active===undefined)step()
  const home=ward()!
  assert.equal(home?.name,m.name)
  assert.equal(m.stage,'medic')
  assert.ok(m.active!>m.trained)
  assert.equal(home.lantern,undefined)
  assert.ok(!j.schools.includes('healer'))
  assert.ok(v.gardens.gardens.find(q=>q.town===t.id)!.doses>=1)

  // A displaced founder travels with the household. Her former ward
  // can keep treating people under a successor without cloning her.
  home.deeds=5
  home.student='Ada'
  const destination=f.towns.find(a=>a.site===4)!
  const cart:FrontierWagon={x:t.x,y:t.y,kind:'refugees',load:3,dir:0,from:t.id,to:destination.id}
  f.wagons.push(cart)
  j.civilization.board(cart)
  step(6)
  assert.equal(m.stage,'away')
  assert.equal(home.name,'Ada')
  assert.equal(medicName(home,m),'Ada')
  assert.equal(v.travelers.filter(a=>a.name===m.name).length,1)
  Object.assign(cart,{x:destination.x,y:destination.y})
  step(16)
  assert.equal(m.stage,'medic')
  assert.equal(m.town,destination.id)
  assert.equal(v.homes.filter(a=>a.name===m.name).length,1)
  assert.ok(!v.travelers.some(a=>a.name===m.name))
})

test('An independent rescue gives no founding credit. Mira can serve an existing teacher without displacing them',()=>{
  const {t,j,v,m,step,rescue,lodge,ward}=start()
  rescue(false)
  step(240)
  assert.equal(m.rescued,undefined)
  Object.assign(lodge(),{deeds:5,born:-foundingSeason})
  step(990)
  assert.ok(m.trained!==undefined)
  assert.equal(ward(),undefined)
  const garden=j.civilization.build(t,'healer'),teacher=garden.name
  assert.notEqual(teacher,m.name)
  step(290)
  assert.equal(garden.name,teacher)
  assert.equal(medicName(garden,m),m.name)
  assert.equal(dist2(m,v.gardens.teams.find(a=>a.town===t.id)!),0)
})

function crowded(){
  const s=start(),{b,f,j,t,h,m,rescue,lodge,step}=s
  rescue()
  step(410)
  Object.assign(h,{x:m.x+30,y:m.y,hp:450})
  step(40)
  assert.ok(m.trained!==undefined)
  lodge()
  j.civilization.build(t,'pike')
  const dest=f.towns.find(a=>a.site===4)!
  b.land.occupy(dest.site,0)
  dest.owner=0
  const host=j.civilization.build(dest,'wolfRider')
  host.deeds=2
  host.born=s.g.tick
  return {...s,dest,host}
}

test('A crowded orchard sends Mira on foot to an allied garden without displacing its founder',()=>{
  const {g,j,t,v,m,dest,ward,step}=crowded()
  const host=j.civilization.build(dest,'healer'),master=host.name,start={...m}
  step(210)
  assert.ok(dist2(start,m)>120**2&&dist2(m,dest)>700**2)
  assert.equal(m.town,t.id)
  assert.equal(m.active,undefined)
  assert.equal(medicName(host,m),master)
  assert.ok(!j.history.chapters?.some(a=>a.chapter==='medic'))
  while(m.active===undefined&&g.tick<3200)step()
  assert.equal(m.stage,'medic')
  assert.equal(m.town,dest.id)
  assert.equal(dist2(m,v.gardens.teams.find(a=>a.town===dest.id)!),0)
  assert.equal(host.name,master)
  assert.equal(medicName(host,m),'Mira')
  assert.equal(ward(),undefined)
  step(270)
  const report=j.history.chapters?.find(a=>a.chapter==='medic')
  assert.ok(report&&report.town===dest.id&&report.en.includes(master))
})

test('A distant lodge must earn sponsorship, and a captured posting cannot receive Mira',()=>{
  const {g,j,v,t,m,dest,host,step}=crowded()
  const bench={...m}
  step(180)
  assert.equal(dist2(m,bench),0)
  host.born=-foundingSeason
  step(180)
  assert.ok(dist2(m,bench)>220**2)
  assert.equal(m.town,t.id)
  const here={...m}
  dest.danger=true
  j.civilization.mira.advance()
  assert.equal(dist2(here,m),0)
  // Keep other simulation systems still to isolate the change of hands.
  dest.owner=1
  dest.danger=false
  const advance=()=>{g.tick+=2;j.civilization.advance()}
  for(let i=0;i<200;i++)advance()
  assert.ok(dist2(m,bench)<24**2)
  assert.ok(!v.homes.some(a=>a.name==='Mira'))
  dest.owner=0
  for(let i=0;i<680&&m.active===undefined;i++)advance()
  const garden=v.homes.filter(a=>a.name==='Mira')
  assert.equal(garden.length,1)
  assert.equal(garden[0].town,dest.id)
  assert.equal(garden[0].lantern,undefined)
  assert.equal(m.stage,'medic')
  assert.equal(m.town,dest.id)
})

test('Mira learns on foot, earns Lantern Wolves in a relay and rides to rescue the next casualty',()=>{
  const {g,b,j,v,m,t,step,ward}=start()
  deployTrial(g,'mira')
  assert.equal(m.stage,'apprentice')
  const [knight,rider]=b.units(0),max=knight.hp
  let walked=false,handoff=false
  while(g.tick<1200&&!ward()?.lantern){
    step()
    if(m.trained!==undefined&&m.moving)walked=true
    if(v.gardens.teams.find(a=>a.town===t.id)?.relay){
      handoff=true
      assert.equal(m.stage,'medic')
      assert.equal(ward()?.lantern,undefined)
      assert.ok(knight.hp>0&&knight.hp<=max*.4)
      assert.ok(dist2(m,knight)>140**2)
    }
  }
  assert.ok(walked&&handoff)
  assert.equal(knight.hp,max)
  assert.equal(rider.rescues,1)
  const lesson=ward()?.lantern
  assert.ok(lesson&&lesson.at>m.active!&&lesson.teacher===m.name&&lesson.partner)
  assert.equal(lesson.rescue,'relay')
  assert.ok(j.history.heard.some(a=>a.en.includes('Mira')&&a.en.includes('Lantern Wolves')))
  const scout=b.units(0)[2],serial=scout.serial
  while(g.tick<1620)step()
  assert.equal(scout.hp,0)
  const team=v.gardens.teams.find(a=>a.town===t.id)!
  assert.ok(team.lantern&&team.call&&dist2(m,team)===0)
  step(60)
  assert.notEqual(team.carrying,undefined)
  step(120)
  assert.ok(scout.hp>0&&scout.serial===serial)
  assert.equal(ward()?.lantern,lesson)
})
