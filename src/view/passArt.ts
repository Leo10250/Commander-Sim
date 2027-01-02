import { isWinding, PARRY, STEP, type Frame, type Side, type Vec } from '../game/model'
import type { Worn } from '../game/treasures'
import { CLINIC_RADIUS, SITES, facingHammer, warningCovers, type PassActor, type PassBattle, type PassBoss, type PassEffect, type PassFoe, type PassHero, type PassTroop, type PassWarning } from '../game/passBattle'
import { INFIRMARY } from '../game/passRegion'
import { mountainCart } from '../game/mountainRoad'
import { canvas, rect, oval, stamp, type Brush, type Pose } from './art'
import { figureScale, mountedDragon, outlined, sprite } from './basinArt'
import { commanderPose, gait, troopPose, weaponPitch } from './fieldPose'
import { chargeTrail, cleaveArc, commanderPointer, commanderRing } from './fieldMarks'
import { bodyMotion } from './hitArt'
import { EnemyRanks, wound } from './enemyHealth'
import { bashFootprint, readyMarks } from './masteryArt'
import { oathBadge } from './oathBadge'
import { companionBadge, companionCast } from './fellowshipArt'
import { expeditionView, passMarkerVisible } from './passActor'
import { playerAim } from './playerAim'
import { gather, weaponArc } from './weaponArc'
import { rallyBurst } from './supportArt'
import type { Attire } from './livery'
import { uniform } from './regalia'
import { brazier, camp, drawPassGround, glow, habitation, tower } from './passTerrain'
import { drawMountainCart } from './mountainTradeArt'
import { kingdomFlag, localSeat, mountainSeat, partnerSeat, playerColor, townSeat } from './playerColors'
import { partnerMark } from './partnerArt'
import { companyCloth, companyMark } from './companyArt'
import { allyOpacity } from './crowdVisibility'
import { dangerRim } from './groundRing'
import { memorial, roadMarket, tradeLabels } from './passMarket'
import { ballista, frosthaven, pen, ruins, supply } from './frosthavenArt'
import { aura, engine, forgeEffect, gatehouse, marshal, mine, signal, silentTower, standard } from './citadelArt'
import { ammoWagon, drawSkadiOrders } from './skadiArt'
import { drawWild, market } from './passWildArt'
import { passGearFX } from './passGearArt'
import { crownEffects } from './crown'
import { carriedRelics } from './forgottenArt'
import { say } from '../i18n'
export { drawGate, drawPassForge } from './passTerrain'
export { campaignScale as passZoom } from './fieldPose'
export { aura }

type View=Vec & {width:number;height:number}
const tau=Math.PI*2
const ink='#1b1935'
const pieces=new Map<string,HTMLCanvasElement>()
const flashes=new WeakMap<HTMLCanvasElement,HTMLCanvasElement>()
let landmark:Brush|undefined
let village:Brush|undefined
let rim:Brush|undefined

function circle(g:Brush,p:Vec,r:number,width:number,color:string,from=0,to=tau){
  g.beginPath()
  g.arc(p.x,p.y,r,from,to)
  g.strokeStyle=color
  g.lineWidth=width
  g.stroke()
}

export function bar(g:Brush,u:PassActor,h:number,enemy:boolean,w=28){
  const x=u.x-w/2, y=u.y-h
  rect(g,ink,x-1,y-1,w+2,6)
  rect(g,'#913345',x,y,w,4)
  rect(g,enemy?'#ff8956':'#43edc8',x,y,Math.ceil(w*u.hp/u.max),4)
}

const pointerLift=(zoom:number,team:Attire|undefined,t:number)=>
  Math.max(26,(team?.legend?45:32)*zoom)+(t?4+2*Math.sin(t*5):3)

// The other wearer's clock can differ from both the room and our clock.
// Mark the actual, untilted blast footprint on both floors until a truce.
export function rivalWarnings(g:Brush,p:PassBattle){
  function casts(units:PassTroop[],hostile:boolean){
    for(const u of units){
      const q=u.cast
      if(!q||!u.hp||q.impact<=p.tick)continue
      const danger=hostile&&q.duel
      const z=g.getTransform().a,time=(q.impact-p.tick)/(q.impact-q.at)
      g.save()
      if(q.kind==='beam'||q.kind==='charge'){
        g.translate(q.x,q.y)
        g.rotate(Math.atan2(q.to.y-q.y,q.to.x-q.x))
        const length=Math.hypot(q.to.x-q.x,q.to.y-q.y)
        g.fillStyle=danger?'#ff332040':'#7deeff20'
        g.fillRect(0,-q.radius,length,q.radius*2)
        g.strokeStyle=danger?'#ff593c':'#86e9fa'
        g.lineWidth=2/z
        g.strokeRect(0,-q.radius,length,q.radius*2)
        g.restore()
        if(q.kind==='beam')continue
        g.save()
      }
      if(danger){
        g.translate(q.to.x,q.to.y)
        dangerRim(g,q.radius,z,1-time,(q.impact-p.tick)*STEP,q.kind==='dive')
      }else{
        circle(g,q.to,q.radius,2/z,'#85f4ff77')
        circle(g,q.to,q.radius,3/z,'#a4fff7',-Math.PI/2,tau*(1-time)-Math.PI/2)
      }
      g.restore()
    }
  }
  casts(p.troops,false)
  if(p.companion)casts(p.companion.troops,p.companion.rival)
  const gear=p.companion?.rival&&p.companion.hero?.gear
  if(!gear||!gear.relics)return
  for(const q of gear.relics.signs){
    if(q.kind!=='meteor'||q.noDuel)continue
    const left=q.at+q.wind-gear.tick
    if(left<=0||left>q.wind)continue
    g.save()
    g.translate(q.to.x,q.to.y)
    dangerRim(g,q.radius,g.getTransform().a,1-left/q.wind,left*STEP)
    g.restore()
  }
}

export function passMarks(g:Brush,p:PassBattle,f:Frame,reduced:boolean){
  const view=expeditionView(f,p),b=view.basin!,hero=view.heroes[0]
  const m=g.getTransform(),z=m.a
  const {skills,gear}=p.hero
  if(skills?.crown)crownEffects(g,hero,skills.crown,skills.now,z,reduced,1)
  const rival=p.companion?.rival&&p.companion.hero?.gear
  if(rival&&rival.relics&&(rival.relics.signs.length||rival.relics.towers.length))
    carriedRelics(g,{...view,tick:rival.tick},{...rival.relics,signs:rival.relics.signs.filter(q=>!q.noDuel),earned:[]},reduced)
  if(gear?.relics)carriedRelics(g,{...view,tick:gear.tick},gear.relics,reduced)
  const x=hero.x*z+m.e,y=hero.y*z+m.f-pointerLift(z,b.teams[0],reduced?0:p.tick/60)
  const parry=p.warnings.some(w=>parryReady(w,p.tick)&&warningCovers(w,hero)&&facingHammer(p))
  if(parry)counter(g,p.hero)
  g.save()
  g.resetTransform()
  const screen=(u:Vec)=>({x:u.x*z+m.e,y:u.y*z+m.f})
  const other=p.companion?.hero
  if(other?.hp&&f.partner&&passMarkerVisible(p,other)){
    const remote={...f.partner,x:other.x,y:other.y,hp:other.hp}
    partnerMark(g,remote,p.hero,m.e,m.f,z,g.canvas.width,g.canvas.height,
      undefined,false,b.journey?.realms?.mode,partnerSeat(f),false,other.max)
  }
  for(const u of p.troops){
    if(!u.hp||!u.name)continue
    const c=u.friend??b.frontier?.fellowship?.find(c=>c.index===u.slot)
    if(!c)continue
    if(u.friend?.cast)companionCast(g,c,screen,z,p.tick,reduced)
    if(z>.68)companionBadge(g,c,screen(u),z,f.tick,reduced)
  }
  readyMarks(g,b.teams[0],f.tick,hero,view.heroes[1],true,x,y)
  if(!parry)oathBadge(g,view,x,y,reduced)
  g.restore()
}

export function figure(g:Brush,u:PassHero|PassTroop|PassFoe,t:number,i:number,team?:Attire,worn?:Worn,
  seat?:Side,fade?:ReturnType<typeof allyOpacity>,remote?:'ally'|'rival'){
  const enemy='site' in u,hero='weapon' in u
  if(hero)worn=u.gear?.worn??worn
  const actor=hero&&u.skills?{...u.skills,x:u.x,y:u.y,dir:u.dir,moving:u.moving}:undefined
  const outfit=enemy?undefined:team
  const kind=hero?u.weapon:mountedDragon(u.kind,i,outfit)?'mountedDragon':u.kind
  const phase=hero?0:gait(u.kind,i,t*1000,u.moving,!t)
  const moving=u.moving&&!!t
  const pose:Pose=actor?commanderPose(actor,t*1000):
    hero&&u.dash?'sprint':hero&&u.guard?'guard':u.hurt>=6?'recoil':
    troopPose(u.swing/60,moving,phase)
  const pitch=hero?weaponPitch(pose,u.dir,1):0
  const leader=enemy&&u.marshal,local='local' in u&&u.local
  const dye=seat===undefined||enemy||local?undefined:playerColor(seat)
  const key=[kind,pose,pitch,hero,enemy,leader,local,phase,dye?.seat,uniform(outfit),outfit?.gear,outfit?.era,outfit?.legend?.id,
    hero&&outfit?.mastery,hero&&outfit?.plan.armor,hero&&worn?.weapon,hero&&worn?.armor,actor?.look,hero&&outfit?.adventurer].join('/')
  let cell=pieces.get(key)
  if(!cell){
    const f=canvas(80,80)
    f.translate(40,60)
    if(leader)marshal(f,pose,phase,false)
    if(local)stamp(f,['kkk...','kakk..','kaawk.','kawwak','kaawk.','kakk..','kkk...','kk....','kk....','kk....','kk....'],-10,-23,
      {k:ink,a:'#30debf',w:'#eaffff'})
    if(dye)f.palette=companyCloth[dye.seat]
    sprite(f,kind,enemy?1:0,pose,hero,false,outfit?.era??1,outfit,hero?worn:undefined,phase,actor?.look,pitch)
    if(dye&&!hero)companyMark(f,dye.seat,kind)
    if(leader)marshal(f,pose,phase,true)
    if(hero){
      const marked=canvas(80,80)
      marked.translate(40,60)
      outlined(marked,f,rim??=canvas(80,80),dye?.base)
      cell=marked.canvas
    }else cell=f.canvas
    if(pieces.size>720)pieces.clear()
    pieces.set(key,cell)
  }
  const {x,y}=u
  const big=kind==='frostColossus'
  const scale=figureScale(kind)
  if(actor){
    if(actor.act==='heavy'||actor.act==='windup')gather(g,actor,!!actor.crown,!t,1)
    else if(isWinding(actor)){
      g.save()
      const z=g.getTransform().a
      g.translate(x,y)
      g.rotate(actor.dir)
      if(actor.act==='bash')bashFootprint(g,actor.style??'standard',true,z,true)
      else playerAim(g,actor)
      g.restore()
    }
  }
  g.save()
  g.imageSmoothingEnabled=false
  // Ease allies behind the commander without fading an attacker mid-swing.
  if(fade&&!enemy&&remote!=='rival')g.globalAlpha*=fade(u,seat,11*scale,30*scale)
  g.translate(x,y)
  if(t&&actor){
    const motion={x:0,y:0,rotation:0}
    bodyMotion(actor,motion,1,0)
    g.translate(motion.x,motion.y)
    g.rotate(motion.rotation)
  }
  g.scale(Math.cos(u.dir)<0?-scale:scale,scale)
  if(big||leader){
    oval(g,ink,0,0,15,5)
    oval(g,enemy?'#ff5137':'#57edff',0,0,14,4)
    oval(g,'#495571',0,0,12,3)
  }
  // Cache the overworld's hit tint for a whole formation struck at once.
  if(u.hurt>=6){
    let flash=flashes.get(cell)
    if(!flash){
      const f=canvas(cell.width,cell.height)
      f.drawImage(cell,0,0)
      f.globalCompositeOperation='multiply'
      rect(f,'#ff9891',0,0,cell.width,cell.height)
      f.globalCompositeOperation='destination-in'
      f.drawImage(cell,0,0)
      flash=f.canvas
      flashes.set(cell,flash)
    }
    cell=flash
  }
  g.drawImage(cell,-40,-60)
  g.restore()
  if(hero){
    if(!remote){
      const m=g.getTransform()
      g.save()
      g.translate(x,y)
      commanderRing(g,m.a,dye?.base)
      g.resetTransform()
      const top=pointerLift(m.d,team,t)
      commanderPointer(g,Math.round(x*m.a+m.e),Math.round(y*m.d+m.f-top),dye)
      g.restore()
    }
    if(u.guard)circle(g,u,23,u.parry?4.5:2.8,u.parry?'#fff8ce':'#91f3ff',u.dir-1.2,u.dir+1.2)
  }else if(!enemy&&wound(u.hp,u.max)!==undefined){
    const tall=big||kind==='cavalry'||kind==='horseBow'||kind==='wolfRider'
    bar(g,u,tall?45:32,remote==='rival',big?36:22)
  }
}

// The pass and the mine draw feet without the overworld's vertical tilt.
// Keep Skadi's host quiet until wounded, and major foes individually legible.
export function drawPassRanks(g:Brush,crowd:(PassTroop|PassFoe)[],player?:Vec){
  const {a:z,e:ox,f:oy}=g.getTransform()
  const ranks=new EnemyRanks(z,{ox,oy,w:g.canvas.width,h:g.canvas.height},1)
  for(const u of crowd){
    if(!('site' in u)||u.marshal||wound(u.hp,u.max)===undefined)continue
    if(u.kind==='frostColossus'){
      bar(g,u,45,true,36)
      continue
    }
    const tall=u.kind==='cavalry'||u.kind==='horseBow'||u.kind==='wolfRider'
    ranks.add(u,tall?38:29,u.hp/u.max)
  }
  ranks.draw(g,player)
}

// Labels stay in screen pixels, as they do on the road. Round the final
// projection once so camera movement never changes the shape of the text.
export function companion(g:Brush,u:PassTroop){
  if(!u.name)return
  const m=g.getTransform()
  const x=Math.round(u.x*m.a+m.e)
  const lift=u.kind==='horseBow'||u.kind==='cavalry'?52:36
  const y=Math.round((u.y-lift)*m.d+m.f)-(u.hp<u.max?7:0)
  g.save()
  g.resetTransform()
  g.font='800 14px Barlow, "Microsoft YaHei", sans-serif'
  g.textAlign='center'
  g.lineWidth=3.5
  g.lineJoin='round'
  g.strokeStyle='#10152a'
  g.strokeText(u.name,x,y)
  g.fillStyle='#89f5ff'
  g.fillText(u.name,x,y)
  g.restore()
}

// Forge-welded plates, rivets and a brass lip on a chamfered edge.
function plate(g:Brush,x:number,y:number,w:number,h:number){
  for(let i=0;i<h;i++){
    const d=Math.max(3-i,i-h+4,0)
    rect(g,ink,x+d,y+i,w-d*2,1)
    if(i>1&&i<h-2)rect(g,i===2?'#a9b5c5':i<5?'#797996':i<h*.7?'#4a4765':'#31304b',x+d+2,y+i,w-d*2-4,1)
  }
  for(const k of [x+3,x+w-5]){
    rect(g,'#fca54e',k,y+4,2,2)
    rect(g,'#ad5341',k,y+6,2,1)
  }
}

type Stance=Pick<PassBoss,'hp'|'active'|'open'|'enraged'|'dir'|'moving'|'swing'|'hurt'>
function master(g:Brush,b:Stance,swell:number,t:number){
  const heat=b.open?'#71fff5':b.enraged?'#ff3641':'#ffa038',white='#ffffc0'
  const step=b.moving?Math.round(Math.sin(t*10)*3):0
  oval(g,'#17182c77',0,1,36,10)
  if(!b.hp){
    for(let i=0;i<13;i++)plate(g,Math.cos(i*2.2)*36,-4+Math.sin(i)*6,14,9)
    brazier(g,0,0,t)
    return
  }
  g.save()
  if(Math.cos(b.dir)<0)g.scale(-1,1)
  for(const s of [-1,1]){
    const foot=step*s
    plate(g,-8+s*12,-19+foot,16,18)
    plate(g,-9+s*12,-7+foot,19,9)
    rect(g,'#bc6538',-6+s*12,-3+foot,13,1)
  }
  const raise=b.open?5:b.swing?4:swell?-3:Math.round(Math.sin(t*3))
  g.translate(0,raise)
  for(const s of [-1,1]){
    plate(g,-5+s*17,-62,10,25)
    rect(g,'#f9ac53',s*17-4,-57,8,2)
    if(b.active)brazier(g,s*17,-62,t)
  }
  plate(g,-16,-42,32,31)
  for(let i=0;i<3;i++)plate(g,-16+i,-29+i*6,32-2*i,8)
  plate(g,-19,-48,38,24)
  for(const s of [-1,1]){
    const lift=s===1?Math.round(swell*9):0
    plate(g,s*24-7,-38-lift,14,21)
    plate(g,s*22-12,-48-lift,24,18)
    rect(g,'#e47831',s*22-10,-35-lift,20,2)
    for(let i=0;i<3;i++)rect(g,heat,s*22-6+5*i,-41-lift,2,4)
    for(let i=0;i<13;i++){
      rect(g,'#ac4d32',s*(4+i),-33-i*.6,2,5)
      rect(g,'#ffbd58',s*(4+i),-33-i*.6,2,2)
    }
  }
  const core=b.open?12:9
  oval(g,ink,0,-32,core+2,core+2)
  oval(g,'#d88b49',0,-32,core,core)
  oval(g,ink,0,-32,core-2,core-2)
  oval(g,b.active?heat:'#633442',0,-32,core-4,core-4)
  if(b.active){
    glow(g,0,-32,b.open?36:18,heat+'ee')
    rect(g,white,-1,-core+3-32,3,2*core-6)
    rect(g,white,-core+4,-33,2*core-7,3)
  }
  // Recessed visor underneath the twin horns.
  plate(g,-11,-61,22,18)
  for(const s of [-1,1]){
    for(let i=0;i<12;i++){
      rect(g,ink,s*(9+i*.6)-2,-51-i,5,1)
      rect(g,i<6?'#dd803b':'#ffde8c',s*(9+i*.6)-1,-51-i,3,1)
    }
    for(let i=0;i<6;i++){
      rect(g,ink,s*i,-53-i*.44,2,5)
      rect(g,b.active?heat:'#9f4537',s*i,-52-i*.44,2,2)
    }
  }
  rect(g,ink,-2,-64,5,13)
  rect(g,'#ffd580',-1,-63,3,11)
  plate(g,-36,-27,18,17)
  for(let i=0;i<3;i++)rect(g,'#ccc6b4',-32+i*4,-22,2,7)
  g.save()
  g.translate(27,-18-Math.round(swell*11))
  g.rotate(b.swing?1.59:b.open?1.78:1.08-.98*Math.min(1,swell*1.85))
  rect(g,ink,-4,-40,8,56)
  rect(g,'#b2693c',-2,-40,4,56)
  for(let i=0;i<6;i++)rect(g,'#f3bd59',-3,-26+i*7,6,2)
  plate(g,-20,-46,40,22)
  for(const s of [-1,1]){
    plate(g,s*16-4,-48,8,26)
    rect(g,'#e07937',s*16-2,-44,4,17)
    rect(g,heat,s*16-1,-43,2,15)
  }
  for(let i=-7;i<=7;i++)rect(g,heat,i,-42+Math.abs(i),1,15-Math.abs(i)*2)
  if(swell)glow(g,0,-35,18+24*swell,'#ff651bcc')
  rect(g,white,-1,-39,3,9)
  g.restore()
  const hand=-18-Math.round(swell*11)
  plate(g,19,hand-7,16,14)
  for(let i=0;i<3;i++)rect(g,'#ccc6b4',24+i*3,hand-2,2,6)
  if(b.hurt>5)glow(g,0,-32,42,'#fff7c7e8')
  g.restore()
}

export function masterPortrait(g:Brush){
  master(g,{hp:1,active:true,open:0,enraged:false,dir:Math.PI,moving:false,swing:0,hurt:0},.44,5)
}

function counter(g:Brush,h:PassHero){
  const m=g.getTransform()
  g.save()
  g.resetTransform()
  g.translate(Math.round(h.x*m.a+m.e),Math.round(h.y*m.d+m.f-Math.max(26,45*m.d))-45)
  g.scale(2,2)
  stamp(g,['.###########.','#ddddddddddd#','#dyyyyyyyyyd#','#dyywyyywyyd#','#dyywyywyyyd#','#dyywywyyyyd#','#dyywwyyyyyd#','.dyywywyyyyd.','..dywyywyyd..','...dwyyywd...','....dyyyd....','.....###.....'],-6,0,{'#':ink,d:'#cc7532',y:'#473648',w:'#fff7ca'})
  g.restore()
}

export function parryReady(w:PassWarning,tick:number){
  return (w.kind==='sweep'||w.kind==='slam')&&w.impact-tick<=PARRY*60
}

export function warning(g:Brush,w:PassWarning,tick:number,boss:Vec=SITES.boss){
  const q=(tick-w.at)/(w.impact-w.at),a=w.dir-w.arc/2,b=w.dir+w.arc/2
  const strike=w.kind==='sweep'||w.kind==='slam'
  const ready=parryReady(w,tick)
  g.beginPath()
  if(w.kind==='sweep')g.moveTo(w.x,w.y)
  g.arc(w.x,w.y,w.radius,a,b)
  g.closePath()
  g.fillStyle=ready?'#ffcf3916':'#e525390d'
  g.fill()
  g.strokeStyle=ink
  g.lineWidth=5
  g.stroke()
  g.strokeStyle=ready?'#ffef8b':'#ff3934'
  g.lineWidth=3
  g.stroke()
  circle(g,w,w.radius-1,1.6,ready?'#fffcd2':'#ffbe53',a,a+(b-a)*q)
  if(!strike){
    // Steam rises from the marked floor. The Warden's own volleys
    // launch from its current position, even after it has given chase.
    if(w.source==='vent'){
      glow(g,w.x,w.y,14+q*26,'#ff631645')
      for(let i=-2;i<=2;i++){
        const rise=(q*3+i*.41+1)%1
        rect(g,'#ffce72',w.x+i*8,w.y-rise*(12+q*37),3,4+q*5)
      }
      return
    }
    const start=w.source?SITES[w.source]:boss
    const u=Math.max(0,(q-.4)/.6)
    const arc=w.kind==='ballista'?52:132
    const x=start.x+(w.x-start.x)*u,y=start.y+(w.y-start.y)*u-arc*(1-u)-arc*1.3*Math.sin(u*Math.PI)
    glow(g,x,y,46,'#ff6316f0')
    oval(g,'#ed4222',x,y,10,10)
    oval(g,'#fff08f',x,y,7,7)
    rect(g,'#a02a38',w.x-12,w.y-2,24,4)
    rect(g,'#a02a38',w.x-2,w.y-12,4,24)
  }
}

export function effect(g:Brush,f:PassEffect,tick:number,reduced=false){
  const q=(tick-f.at)/(f.until-f.at),d=f.radius,dx=f.to.x-f.x,dy=f.to.y-f.y
  if(f.kind==='nova'||f.kind==='breach'||f.kind==='shell')return forgeEffect(g,f,q)
  if(f.weapon&&f.kind==='slash'){
    weaponArc(g,{x:f.x,y:f.y,dir:Math.atan2(dy,dx),side:0,weapon:f.weapon,
      kind:f.skill==='heavy'?'heavy':'light',amount:f.amount??0},(tick-f.at)*1000/60,reduced,true,1)
    return
  }
  if(f.skill==='cleave'||f.skill==='whirlwind'||f.skill==='horn'||f.skill==='bash'||f.skill==='rush'||f.kind==='dash'){
    const dir=Math.atan2(dy,dx),scale=g.getTransform().a
    g.save()
    g.translate(f.x,f.y)
    if(f.skill==='horn')rallyBurst(g,q,reduced)
    else if(f.skill==='cleave'||f.skill==='whirlwind'){
      cleaveArc(g,d,q,f.skill==='whirlwind',true,dir,scale,reduced)
    }else{
      g.rotate(dir)
      if(f.skill==='bash'){
        g.globalAlpha=Math.min(1,2-2*q)
        bashFootprint(g,f.style??'standard',true,scale,false)
      }else{
        const level=f.amount??0
        g.globalAlpha=1-q
        chargeTrail(g,Math.hypot(dx,dy),f.skill==='rush',level,level>=3?'#ffe570':level>=2?'#75ffe4':'#89e5ff',q)
      }
    }
    g.restore()
    return
  }
  const color=f.enemy?'#ff723f':f.kind==='parry'?'#ffda50':f.kind==='heal'?'#32ffb0':f.attack==='shot'?'#fff2a8':'#89f8ff'
  g.save()
  g.globalAlpha=Math.min(1,2-2*q)
  if(f.kind==='arrow'){
    const u=Math.max(0,q-(f.attack==='shot'?.85:.28))
    g.beginPath()
    g.moveTo(f.x+u*dx,f.y-12+u*dy)
    g.lineTo(f.x+q*dx,f.y-12+q*dy)
    g.lineWidth=4
    g.strokeStyle=f.enemy?'#c22e1a':'#1d5684'
    g.stroke()
    g.lineWidth=2
    g.strokeStyle=color
    g.stroke()
  }else if(f.kind==='slash'){
    const dir=Math.atan2(dy,dx)-.75+1.5*q
    const p={x:f.x,y:f.y-11}
    circle(g,p,d,6,color,dir-.72,dir)
    circle(g,p,d+3,3,'#ffffff',dir-.55,dir)
  }else{
    const heal=f.kind==='heal',pos=heal?f.to:f
    const s=d*Math.sqrt(q)
    circle(g,pos,s,heal?3:8,color)
    if(heal){
      rect(g,'#33df93',pos.x-8,pos.y-21-40*q,16,6)
      rect(g,'#33df93',pos.x-3,pos.y-26-40*q,6,16)
    }else{
      glow(g,pos.x,pos.y,d*.75,color+'af')
      for(let i=0;i<29;i++){
        const a=i*tau/29,rad=s*(i%2?.75:1.1)
        rect(g,i%2?color:'#fffcec',pos.x+Math.cos(a)*rad,pos.y+Math.sin(a)*rad,4,9)
      }
    }
  }
  g.restore()
}

export function drawPass(g:Brush,p:PassBattle,view:View,t:number,team?:Attire,worn?:Worn,hideHero=false,f?:Frame){
  const {x,y,width,height}=view
  const visible=(v:Vec,r=170)=>v.x>x-r&&v.x<x+width+r&&v.y>y-r&&v.y<y+height+r
  // Assemble animated landmarks on a native pixel grid. A scaled canvas
  // otherwise antialiases every join between two adjacent brick columns.
  const at=(v:Vec,paint:(pen:Brush)=>void,wide=false)=>{
    if(!visible(v,wide?430:350))return
    const pen=wide?(village??=canvas(440,340)):(landmark??=canvas(336,304))
    const {width:w,height:h}=pen.canvas
    const base=wide?208:176
    pen.clearRect(0,0,w,h)
    pen.save()
    pen.translate(w/2,base)
    paint(pen)
    pen.restore()
    g.drawImage(pen.canvas,Math.round(v.x)-w,Math.round(v.y)-base*2,w*2,h*2)
  }
  g.save()
  g.imageSmoothingEnabled=false
  const s=p.siege,road=p.peace
  drawPassGround(g,view,t,!!s||!!road,!!p.explore,!!road)
  if(road){
    if(visible(SITES.gate,530))gatehouse(g,{...SITES.gate,hp:0,hurt:0},t,true)
    at(SITES.mine,g=>mine(g,t,true))
    at(SITES.ridge,g=>signal(g,t,true))
    at(SITES.boss,g=>memorial(g,t))
  }else if(s){
    if(visible(s.gate,530)){
      gatehouse(g,s.gate,t)
      if(s.gate.hp)bar(g,s.gate,143,true,127)
    }
    at(SITES.mine,g=>mine(g,t,s.mine))
    at(SITES.ridge,g=>signal(g,t,s.ridge))
    if(p.village&&s.started===undefined)at(SITES.line,g=>standard(g,t))
  }
  if(p.village&&visible(INFIRMARY,CLINIC_RADIUS)&&
    (p.hero.hp<p.hero.max||p.troops.some(u=>u.hp&&u.hp<u.max&&visible(u)))){
    g.save()
    g.setLineDash([10,7])
    circle(g,INFIRMARY,CLINIC_RADIUS,3,'#148976b0')
    g.restore()
  }
  at(SITES.camp,g=>camp(g,t))
  at(SITES.outpost,g=>habitation(g,true,t,p.outpost))
  at(SITES.ruins,g=>ruins(g,t,p.ruins))
  if(road)at(SITES.pen,g=>habitation(g,false,t,true))
  else at(SITES.bridge,g=>{
    ballista(g,p,t)
    if(p.ballista.hp)bar(g,{...p.ballista,x:0,y:0},77,true,55)
  })
  if(!road)at(SITES.pen,g=>pen(g,p,t))
  at(SITES.village,g=>{
    frosthaven(g,p,t)
    market(g,p,t)
    if(road)roadMarket(g,road,t)
  },true)
  drawWild(at,p,t)
  const relief=p.support
  if(relief&&(relief.crew.length||relief.medicine)){
    const seat=townSeat(f?.basin?.frontier?.towns[relief.town],f?.basin?.journey)
    at(relief,g=>supply(g,relief,t,seat,seat===undefined?undefined:kingdomFlag(f?.basin?.journey,seat)))
  }
  for(const u of p.towers)at(u,g=>{
    if(road||u.hp&&(s?.ridge||s?.breach!==undefined))return silentTower(g,t)
    tower(g,t,u.hp,u.hurt)
    if(u.hp)bar(g,{...u,x:0,y:0},90,true,50)
  })
  at(SITES.boss,g=>{
    for(const i of [-1,1])brazier(g,i*51,-131,t)
  })
  if(p.order==='hold'){
    circle(g,p.hold,154,2,'#347bdc99')
    circle(g,p.hold,26,3,'#317bce')
  }
  for(const q of Object.values(p.orders))if(q.order==='hold'&&visible(q.hold)){
    circle(g,q.hold,154,2,'#0c57926e')
    circle(g,q.hold,26,3,'#167fa5')
  }
  for(const w of p.warnings)warning(g,w,p.tick,p.boss)
  rivalWarnings(g,p)
  const b=p.boss
  if(b.active&&b.hp){
    if(b.open)circle(g,b,76,5,'#5cfff3')
    else circle(g,b,76,6,'#ffa852',b.dir-1.72,b.dir+1.72)
  }
  const own=f?.partner?localSeat(f):undefined,other=f?.partner?partnerSeat(f):undefined
  const peer=p.companion,remote=peer?.rival?'rival':'ally'
  const guests=peer&&new Set(peer.troops)
  const fade=hideHero?undefined:allyOpacity(p.hero,peer?.rival?other:undefined,1)
  const crowd=[...p.troops,...(peer?.troops??[]),...p.foes].filter(u=>u.hp&&!u.below&&visible(u)).sort((a,b)=>a.y-b.y)
  if(relief?.phase==='march')for(const u of relief.crew)if(visible(u)){
    figure(g,{...u,hp:1,max:1,kills:0,moving:true,hurt:0,swing:0,cooldown:0},t,u.slot,team,undefined,own,fade)
  }
  const wind=p.warnings.find(w=>!w.source&&w.kind!=='tower'&&w.kind!=='ballista')
  const boss=()=>{if(!road)at(b,g=>master(g,b,wind?(p.tick-wind.at)/(wind.impact-wind.at):0,t))}
  const machine=s?.engine
  const train=s?.command?.train
  const caravan=road&&mountainCart(road)
  let cart=train?.phase==='moving'&&visible(train)?train:undefined
  const drawCart=(u:PassActor)=>at(u,g=>ammoWagon(g,u,t))
  const drawTrade=()=>{
    if(!road||!caravan)return
    const docked=road.phase==='waiting'||road.phase==='rest'
    const seat=f&&mountainSeat(f,road)
    at(caravan,g=>drawMountainCart(g,road,docked?Math.PI:caravan.dir,road.progress/2,docked||!t,
      seat,seat===undefined?undefined:kingdomFlag(f?.basin?.journey,seat)))
  }
  let trade=caravan&&visible(caravan)
  const drawEngine=()=>{
    if(!machine?.hp)return
    at(machine,g=>engine(g,machine,t))
    if(machine.hp<machine.max)bar(g,machine,108,false,73)
  }
  let placed=false
  let rolling=!!machine?.hp&&visible(machine)
  for(const u of crowd){
    if(!placed&&u.y>b.y){boss();placed=true}
    if(rolling&&u.y>machine!.y){drawEngine();rolling=false}
    if(cart&&u.y>cart.y){drawCart(cart);cart=undefined}
    if(trade&&u.y>caravan!.y){drawTrade();trade=false}
    const guest='slot' in u&&guests?.has(u)
    figure(g,u,t,'slot' in u?u.slot:Math.round(u.home.x),team,undefined,guest?other:own,fade,guest?remote:undefined)
  }
  if(!placed)boss()
  if(rolling)drawEngine()
  if(cart)drawCart(cart)
  if(trade)drawTrade()
  drawPassRanks(g,crowd,hideHero?undefined:p.hero)
  if(road)tradeLabels(g,road,caravan)
  if(s?.command)drawSkadiOrders(g,p)
  for(const u of crowd)if('slot' in u&&u.name)companion(g,u)
  for(const u of crowd)if('marshal' in u&&u.marshal){
    const x=Math.round(u.x),y=Math.round(u.y)-70
    rect(g,'#30182f',x-38,y,76,22)
    g.textAlign='center'
    g.font='900 16px Barlow, sans-serif'
    g.fillStyle='#ffb56e'
    g.fillText(say('Skadi','斯卡蒂'),x,y+16)
    bar(g,u,48,true,76)
  }
  if(peer?.hero?.hp&&visible(peer.hero)){
    const kit=team&&peer.hero.skills?{...team,...peer.hero.skills.team}:team
    figure(g,peer.hero,t,0,kit,f?.basin?.journey?.partnerWorn,other,fade,remote)
  }
  if(!hideHero){
    if(s?.heart)aura(g,p.hero,s,t)
    figure(g,p.hero,t,0,team,worn,own)
    passGearFX(g,p,!t)
  }
  for(const f of p.effects)effect(g,f,p.tick,!t)
  // Two depths of windblown snow drifting across the scene.
  for(let i=0;i<118;i++){
    const size=i%4?2:4
    const xx=((i*47.31+t*size*11-x*size*.18)%width+width)%width
    const yy=((i*133.71+t*size*15-y*size*.18)%height+height)%height
    rect(g,size===2?'#ffffffc4':'#ffffff9a',x+xx,y+yy,size,size)
  }
  g.restore()
}
