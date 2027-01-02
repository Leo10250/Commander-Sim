import type {Basin} from './basin'
import type {Kind} from './content'
import type {FrontierTown,FrontierWagon} from './frontier'
import {foundingSeason,outskirts,type HeartTrial} from './heart'
import {sendFieldOrder} from './fieldCommand'
import {placeWagon,roadLength,trunk} from './kingsRoad'
import {MID,reserveSize} from './model'

// These are snapshots of a frontier, not scripts. After this point the
// same dispatch, damage, occupation and succession rules run in every mode.
export function startHeart(b:Basin,mode:HeartTrial){
  const j=b.journey!,f=b.frontier!,g=b.game,h=g.heroes[0],v=j.heart,people=j.civilization
  const road=trunk()
  if(!road)return
  v.trial=mode
  const ash=f.towns[road.to],forge=f.towns[road.from],west=f.towns.find(t=>t.site===4)!
  const supply=(t:FrontierTown)=>{
    Object.assign(j.wealth.stores[t.id].stock,{steel:4,scale:2,fruit:6,timber:3})
  }
  const own=(t:FrontierTown)=>{
    if(t.site>=0)b.land.occupy(t.site,0)
    else Object.assign(b.wilderness[t.wild],{owner:0,guards:0,claim:-1,progress:1})
    t.owner=0
    t.orcs=false
    supply(t)
  }
  const throne=(t:FrontierTown,k:Kind)=>{
    own(t)
    j.seat=t.id
    j.founded=true
    j.foundedAt=-600
    j.schools.push(k)
    b.raiseCamp(0)
    b.teams[0].available=true
    g.army.reserves[0]=reserveSize(g.size)
  }
  // The families whose approval brought us here have already reached town.
  const flight=f.view.escape
  if(flight){
    for(const m of b.creatures)if(flight.foes.includes(m.id))m.hp=0
    flight.wagon.x=ash.x
    flight.wagon.y=ash.y
    f.roadsfolk!.rescued=true
    j.escort=true
  }
  if(mode==='assembly'||mode==='oaths'){
    own(ash)
    own(west)
    j.seat=ash.id
    j.schools.push('wolfRider','healer','fireDrake')
    j.envoy={x:ash.x+54,y:ash.y-60,arrived:true,from:west.id}
    h.x=ash.x;h.y=ash.y
    people.gather()
  }else if(mode==='mira'&&flight){
    // The wagon has made it to Ashwick. A veteran lodge can sponsor the
    // apprentice, but the field crew must still make its first rescue.
    throne(ash,'wolfRider')
    j.foundedAt=-foundingSeason
    v.coronation={town:ash.id,kind:'wolfRider',at:j.foundedAt}
    const lodge=people.build(ash,'wolfRider',true,2)
    lodge.born=j.foundedAt
    lodge.deeds=2
    people.mira.arrive(flight.wagon,ash)
    const p=outskirts(ash,'healer',b,v.homes).door
    people.mira.station=p
    const watch={x:p.x-121,y:p.y+146},relay={x:p.x-65,y:p.y+79}
    Object.assign(h,{x:p.x+35,y:p.y+163,dir:-Math.PI/2})
    const first=b.teams[0].muster!.entered
    j.join(watch,'knight')
    j.join(relay,'wolfRider')
    const rider=b.units(0)[first+1]
    j.legion.feat(rider,'rush')
    sendFieldOrder(b,0,[first],{...watch,site:-1,post:-1,mission:'guard'})
    sendFieldOrder(b,0,[first+1],{...relay,site:-1,post:-1,mission:'guard'})
    // Close to fatal for the knight, who is out of the garden's reach.
    b.fight.warn('volley',-1,{x:p.x+320,y:p.y-140},watch,48,17.75,86)
    // A second patrol shows how the garden answers the next call.
    const scout={x:p.x+230,y:p.y+382}
    j.join(scout,'archer')
    sendFieldOrder(b,0,[first+2],{...scout,site:-1,post:-1,mission:'guard'})
    b.fight.warn('volley',-1,{x:p.x+390,y:p.y+660},scout,75,26,160)
  }else if(mode==='hunt'||mode==='sanctuary'){
    const k=mode==='hunt'?'wolfRider':'healer'
    throne(ash,k)
    const home=people.build(ash,k,true,3)
    h.x=home.x;h.y=home.y+70
    if(mode==='hunt')people.wolves.trial(home)
    else people.gardens.trial(home)
  }else if(mode==='skycall'){
    throne(ash,'fireDrake')
    j.schools.push('pike')
    const clan=f.towns.find(t=>t.culture==='orc'&&t.x<MID.x)!
    for(const t of [ash,west,clan]){
      if(t!==ash)own(t)
      people.build(t,'fireDrake',t===ash,3)
    }
    h.x=ash.x+450;h.y=ash.y-288
    b.teams[0].horn=100
    for(let i=0;i<16;i++)j.unliving.spawn(i%5?'revenant':'giant',{x:h.x+240+20*(i%4),y:h.y+(i-8)*32},0)
    for(let i=0;i<7;i++)j.join({x:h.x+54,y:h.y+(i-3)*38},i%2?'shield':'archer')
  }else if(mode==='pilgrim'){
    throne(ash,'healer')
    people.build(ash,'healer',true,3)
    j.citadel.trial('pilgrim')
    b.teams[0].horn=100
  }else if(mode==='pupil'){
    throne(west,'demolisher')
    own(ash)
    const master=people.build(west,'demolisher',true,3)
    master.name='Bryn'
    master.deeds=5
    master.student='Jun'
    const from=west.id,to=ash.id
    west.population-=3
    j.wealth.stores[to].stock.storm=3
    const wagon:FrontierWagon={x:west.x,y:west.y,from,to,kind:'settlers',load:3,dir:0}
    placeWagon(wagon,roadLength(from,to)!-324)
    f.wagons.push(wagon)
    people.board(wagon)
    h.x=ash.x+91;h.y=ash.y+149
    for(let i=0;i<6;i++)j.unliving.spawn(i?'revenant':'giant',{x:ash.x+425+25*i,y:ash.y+152+i*21},0)
  }else if(mode==='exile'){
    throne(ash,'pike')
    people.build(ash,'pike',true,2)
    const from=west.id,to=ash.id,q=j.wealth.stores[from]
    q.teacher=0
    v.fletchers.push({name:'Iris',town:from,at:0})
    j.wealth.stores[to].stock.glass=3
    west.population-=4
    const wagon:FrontierWagon={x:west.x,y:west.y,from,to,kind:'refugees',load:4,dir:0}
    placeWagon(wagon,roadLength(from,to)!-685)
    f.wagons.push(wagon)
    people.board(wagon)
    h.x=wagon.x-91;h.y=wagon.y+44
    for(let i=0;i<3;i++)b.wild.roamer('raider',{x:wagon.x+92+i*39,y:wagon.y-106},105)
  }else if(mode==='rival'){
    const t=f.towns.find(a=>a.owner===1)!
    v.homes=v.homes.filter(a=>a.town!==t.id)
    v.rival='fireDrake'
    supply(t)
    const roost=people.build(t,'fireDrake',true,3)
    h.x=roost.x+Math.sign(roost.x-t.x)*109;h.y=roost.y+50
    for(let i=0;i<5;i++)j.join({x:h.x+36,y:h.y+i*25},i%2?'archer':'shield')
  }else{
    const k=mode==='wolf'?'wolfRider':mode==='ember'?'fireDrake':'healer'
    throne(forge,k)
    if(mode==='lantern')j.schools.push('wolfRider')
    j.crossing.trial('crossing')
    const home=people.build(forge,k,true,2,undefined,{x:MID.x+370,y:road.bridge-106})
    if(mode==='lantern')home.lantern={at:-600,teacher:home.name}
    if(k==='healer')people.gardens.trial(home)
  }
  b.constrain(h,0)
  b.survey[0].refresh(b,0)
}
