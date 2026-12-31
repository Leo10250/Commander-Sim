import { TYPES,type Kind } from './content'
import { dist2,facing,type Vec } from './model'
import { SITES,type PassSite } from './passRegion'
import type { PassActor,PassBattle,PassFoe,PassHero,PassTroop } from './passBattle'
import { hostCount,type SkadiCommand } from './skadi'

export type SiegePlan='ram'|'mortar'|'assault'
export type ExpeditionWorks={ mine:boolean; ridge:boolean; plan?:SiegePlan; built?:'ram'|'mortar'; ember?:true }
export type Siege=ExpeditionWorks & {
  command?:SkadiCommand
  gate:PassActor
  engine?:PassActor & {kind:'ram'|'mortar'}
  oath?:number;prepared?:number;started?:number;fallen?:number;breach?:number
  heart:0|1|2|3; charged?:true; embers:number; fired?:number
  shell?:Vec & {impact:number}
  flank?:number
}
type Strike=(p:PassBattle,from:PassHero|PassTroop,enemy:PassActor,power:number)=>void
const actor=(q:Vec,hp:number):PassActor=>({x:q.x,y:q.y,hp,max:hp,moving:false,swing:0,hurt:0,cooldown:0,dir:Math.PI/2})
export const MILITIA=24
export const HOST=120
export function citadel(works?:ExpeditionWorks):Siege{
  return {mine:false,ridge:false,...works,gate:actor(SITES.gate,29800),heart:0,embers:0}
}
export function siegeGoal(p:PassBattle):PassSite{
  const s=p.siege!
  if(s.started!==undefined)return s.breach!==undefined&&s.fallen!==undefined?'boss':'gate'
  if(!s.plan)return 'village'
  if(s.plan==='ram'&&!s.mine)return 'mine'
  if(s.plan==='mortar'&&!s.ridge)return 'ridge'
  return 'line'
}

function pulse(p:PassBattle,at:Vec,kind:'nova'|'breach'|'blast',radius:number){
  p.effects.push({kind,x:at.x,y:at.y,to:{x:at.x,y:at.y},radius,enemy:false,at:p.tick,until:p.tick+(kind==='breach'?74:37)})
}

export function awaken(p:PassBattle,stage:1|2|3){
  const s=p.siege!
  if(s.heart>=stage)return
  s.heart=stage
  s.embers=0
  s.charged=true
  p.hero.stamina=p.hero.cap
  pulse(p,p.hero,'nova',stage===3?295:135)
}

// The survivors answer Tova's call for this battle only. A regional militia
// member never occupies a campaign roster slot or takes a reserved seat.
export function planSiege(p:PassBattle,plan:SiegePlan){
  const s=p.siege
  if(!s||!p.village||p.outcome||s.started!==undefined)return false
  s.plan=plan
  if(s.heart)return true
  s.oath=p.tick
  awaken(p,1)
  for(let i=0;i<MILITIA;i++){
    const kind=i<10?'armored':i<15?'pike':i<22?'archer':'healer'
    const home={x:SITES.village.x+(i%8-3.5)*36,y:SITES.village.y+170+Math.floor(i/8)*33}
    p.troops.push({...actor(home,TYPES[kind].hp),kind,local:true,slot:1000+i,kills:0})
  }
  return true
}

function engine(p:PassBattle,kind:'ram'|'mortar',q:Vec){
  const s=p.siege!
  s.built=kind
  s.engine={...actor({x:q.x,y:q.y+110},kind==='ram'?2750:1400),kind}
  s.prepared=p.tick
  awaken(p,2)
}

function enemy(p:PassBattle,site:PassSite,kind:Kind,hp:number,x:number,y:number){
  const f:PassFoe={...actor({x,y},hp),site,kind,home:{x,y}}
  p.foes.push(f)
  return f
}
export function musterHost(p:PassBattle){
  if(p.foes.some(u=>u.marshal))return
  const gate=SITES.gate
  for(let i=0;i<HOST;i++){
    const file=i%20,row=Math.floor(i/20),wing=file<2||file>=18
    const kind=wing?'wolfRider':row<2?'archer':row===4&&file%4===0?'frostColossus':row===5?'shield':'armored'
    const x=gate.x+(file-9.5)*43+(wing?(file<2?-128:128):0)
    enemy(p,'gate',kind,kind==='frostColossus'?780:kind==='archer'?145:kind==='wolfRider'?172:269,x,gate.y+98+row*49)
  }
  enemy(p,'gate','wolfRider',4270,gate.x,gate.y+77).marshal=true
}

export function muster(p:PassBattle){
  const s=p.siege!
  musterHost(p)
  for(const site of ['mine','ridge'] as const)if(!s[site]){
    const q=SITES[site]
    for(let i=0;i<20;i++){
      const r=i<8?125:212,a=i*2.4
      const giant=i===0||i===5
      enemy(p,site,giant?'frostColossus':i<8?'archer':site==='mine'?'armored':'wolfRider',
        giant?790:i<8?130:195,q.x+r*Math.cos(a),q.y+r*Math.sin(a))
    }
  }
  // A liberated foothold retains the sites and smiths, never the old
  // engine's projectiles, fallen invaders or a duplicated militia.
  if(s.plan)planSiege(p,s.plan)
  if(s.built)engine(p,s.built,SITES.village)
  if(s.ember)awaken(p,3)
  p.boss.max=p.boss.hp=21600
}

export function secureSite(p:PassBattle,site:'mine'|'ridge'){
  const s=p.siege!,choice=site==='mine'?'ram':'mortar'
  if(s[site]||s.started!==undefined)return
  s[site]=true
  planSiege(p,choice)
  if(!s.engine)engine(p,choice,SITES[site])
  else s.prepared=p.tick
  if(site==='ridge')p.warnings=p.warnings.filter(w=>w.kind!=='tower')
  for(const u of [p.hero,...p.troops])if(u.hp)u.hp=u.max
  pulse(p,SITES[site],'nova',180)
}

export function launchSiege(p:PassBattle){
  const s=p.siege!
  if(s.started!==undefined)return
  if(!s.plan)planSiege(p,'assault')
  s.started=p.tick
  if(s.command){
    s.command.valleyLosses=HOST-hostCount(p).alive
    delete s.command.force
  }
  awaken(p,2)
  s.charged=true
  // The charge is the player's to order. The center advances on the
  // muster field while the wolves circle both sides to reach the rear.
  for(const f of p.foes)if(f.site==='gate'){
    delete f.detached
    const dx=f.home.x-SITES.gate.x,flank=f.kind==='wolfRider'&&!f.marshal
    f.home=f.marshal?{x:SITES.gate.x,y:SITES.gate.y+100}:
      {x:SITES.line.x+dx*(flank?1.18:.90),y:SITES.line.y+(flank?160:f.kind==='archer'?-210:0)}
  }
}

export function breakGate(p:PassBattle){
  const s=p.siege!
  s.breach=p.tick
  pulse(p,s.gate,'breach',329)
  p.warnings=p.warnings.filter(w=>w.kind!=='tower')
}

// Until the horn the ward protects both sides. Once committed the two
// wings turn inward behind the shield line. Skadi hunts the commander.
export function defendGate(p:PassBattle,f:PassFoe){
  const s=p.siege!
  if(s.started===undefined)return
  const elapsed=p.tick-s.started
  if(f.marshal)return elapsed<960&&s.gate.hp?f.home:p.hero
  if(f.kind==='wolfRider'&&elapsed>=560){
    s.flank??=p.tick
    return p.hero
  }
  if(elapsed>720&&s.fallen===undefined)return p.hero
  return f.home
}

export function heartCost(s:Siege){return s.heart===3?6:18}

export function fireHeart(p:PassBattle,targets:PassActor[],hit:Strike){
  const s=p.siege!,h=p.hero
  const radius=[0,155,188,305][s.heart]
  if(!s.charged||!targets.some(f=>f.hp&&dist2(f,h)<=radius*radius))return
  delete s.charged
  s.fired=p.tick
  s.embers=0
  pulse(p,h,'nova',radius)
  for(const f of targets)if(f.hp&&dist2(f,h)<=radius*radius){
    if(f===p.boss)p.boss.open=Math.max(p.boss.open,100)
    const power=f===s.gate?2650:f===p.boss?815:[0,55,79,205][s.heart]
    hit(p,h,f,power)
  }
}

export function siegeKill(p:PassBattle,f:PassActor){
  const s=p.siege!
  if(f===s.gate){breakGate(p);return}
  if('marshal' in f&&f.marshal){
    s.fallen=p.tick
    if(s.command?.train?.phase==='moving')delete s.command.train
    awaken(p,3)
    s.charged=true
    for(const u of [p.hero,...p.troops])if(u.hp)u.hp=Math.min(u.max,u.hp+Math.ceil(.35*u.max))
    pulse(p,f,'breach',190)
  }else if(s.heart&&!s.charged&&s.fired!==p.tick)s.embers=Math.min(heartCost(s),s.embers+1)
}

export function advanceSiege(p:PassBattle,hit:Strike){
  const s=p.siege!,e=s.engine,g=s.gate
  if(s.heart&&!s.charged&&s.embers>=heartCost(s)&&p.tick-(s.fired??0)>=240)s.charged=true
  // Skadi directs salvos against the actual attacking ranks. Taking the
  // signal station denies the spotters their second and third targets.
  if(s.started!==undefined&&!s.fallen&&(!s.command||s.command.train?.phase==='delivered')&&(p.tick-s.started)%435===145){
    const archers=p.troops.filter(u=>u.hp&&TYPES[u.kind].reach>100)
    const targets=s.ridge?[p.hero]:[p.hero,archers[0],archers.at(-1)]
    for(const u of targets)if(u)p.warnings.push({x:u.x,y:u.y,dir:0,arc:2*Math.PI,kind:'volley',source:'gate',
      at:p.tick,impact:p.tick+118,radius:123})
  }
  if(g.hurt)g.hurt--
  if(s.shell&&p.tick>=s.shell.impact){
    const q=s.shell
    delete s.shell
    pulse(p,q,'blast',158)
    if(g.hp&&dist2(q,g)<158**2)hit(p,p.hero,g,1650)
    for(const f of p.foes)if(f.hp&&dist2(q,f)<158**2)hit(p,p.hero,f,132)
  }
  if(!e||!e.hp)return
  if(e.swing)e.swing--
  if(e.hurt)e.hurt--
  if(e.cooldown)e.cooldown--
  e.moving=false
  const battle=s.started!==undefined&&!!g.hp
  const ram=e.kind==='ram'
  const dest=battle?g:p.hero
  const reach=battle?(ram?96:655):138
  if(dist2(e,dest)>reach**2){
    e.moving=true
    e.dir=facing(e,dest)
    const speed=battle?1.38:3.35
    e.x+=Math.cos(e.dir)*speed
    e.y+=Math.sin(e.dir)*speed
  }
  if(!battle||e.cooldown)return
  if(ram){
    const atGate=dist2(e,g)<115**2
    const line=p.foes.filter(f=>f.hp&&f.site==='gate'&&dist2(f,e)<134**2)
    if(!atGate&&!line.length)return
    if(atGate)hit(p,p.hero,g,2750)
    for(const f of line)hit(p,p.hero,f,125)
    e.cooldown=atGate?120:78
    pulse(p,e,'blast',134)
  }else{
    const aim=p.foes.find(f=>f.hp&&f.site==='gate'&&dist2(f,e)<735**2)??g
    if(dist2(aim,e)>735**2)return
    const to={x:aim.x,y:aim.y}
    s.shell={...to,impact:p.tick+48}
    p.effects.push({kind:'shell',x:e.x,y:e.y,to,at:p.tick,until:s.shell.impact,radius:158,enemy:false})
    e.cooldown=130
  }
  e.swing=22
}
