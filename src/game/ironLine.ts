import type { Infantry } from './army'
import { wingHit } from './aerie'
import { captainFocus } from './breach'
import type { Basin } from './basin'
import { TYPES, type Mob, type Owner } from './content'
import type { SkyCue } from './dragonFlight'
import type { FrontierTown } from './frontier'
import { activeTechnique, contain } from './map'
import { clamp, dist2, facing, foe, SIDES, type Fighter, type Side, type Vec } from './model'
import { legion, type StandCue } from './stand'

type Soldier = Infantry | Mob
type Target = Soldier | Fighter
type Rank = 'wall' | 'point' | 'bow'
type File = { body: Soldier; rank: Rank }
type Step = { goal:Vec; speed:number; angle:number }
type Wall = { body:Soldier; side:Owner; angle:number; town?:number }
type Company = {
  angle:number; nextBeat:number; nextVolley:number; last:number
  heldFrom?:number; released?:number
  push?:{at:number; officer:Soldier; from:Vec; hit:Set<Target>; reach:number; duration:number}
}
type Shot = { archer:Soldier; serial?:number; side:Owner; target:Vec; cue:StandCue; power:number }
type Fireline={ tip:Vec; angle:number; side:Side; power:number; pulses:number; next:number }

const forward=(p:Vec,a:number,x:number,y=0)=>({
  x:p.x+x*Math.cos(a)-y*Math.sin(a),
  y:p.y+x*Math.sin(a)+y*Math.cos(a)
})
const rankOf=(u:Infantry):Rank|undefined=>{
  switch(u.kind){
    case 'shield': case 'knight': case 'armored': case 'drakeGuard': return 'wall'
    case 'pike':return 'point'
    case 'archer': case 'fireBow': case 'rifle': return 'bow'
  }
}
const place=(p:Vec)=>({x:p.x,y:p.y})
const troop=(body:Soldier)=>'id' in body ? legion[body.militia!.slot] : body.kind
const massive=(u:Target)=>u.kind==='giant'||u.kind==='colossus'||u.kind==='frostColossus'||u.kind==='behemoth'
const charge=(u:Target)=>u.kind==='wolf'||u.kind==='wolfRider'||u.kind==='beast'||u.kind==='cavalry'||u.kind==='chief'||massive(u)

// A line is made from a company already in contact. Every shield has
// a real position. Killing or flanking the guard opens a gap immediately.
export class IronLine {
  private companies=new Map<string,Company>()
  private steps=new Map<Soldier,Step>()
  private walls:Wall[]=[]
  private arrows:Shot[]=[]
  private fires:Fireline[]=[]
  private intercepted=new WeakSet<SkyCue>()
  private struck=new WeakMap<Soldier,number>()
  private nextThrust=new WeakMap<Soldier,number>()

  constructor(private b:Basin){}
  private get now(){return this.b.game.tick}
  private get stand(){return this.b.journey!.stand}

  // A volley can fold a dragon's wing. The pikes get their opening only
  // for the same short window the player sees the creature on the ground.
  private flying(u:Target) {
    if(!('id' in u))return u.kind && TYPES[u.kind].air
    if(u.kind!=='drake')return u.kind==='saucer'
    if(u.undead)return !u.undead.shattered
    return !this.b.journey!.sky.cues.some(c=>c.kind==='stagger' && c.source===-2-u.id && this.now<c.at+c.live)
  }

  private able(u:Soldier) {
    const j=this.b.journey!
    if(!u.hp || j.war.held(u) || j.sky.held(u) || j.grove.held(u))return false
    if('id' in u)return !!u.militia?.friendly || this.b.wild.free(u)
    return !u.guard && !u.duty && !u.rotation && !u.recovering &&
      u.stun<=0 && !this.b.fight.locked(u) && (u.returnedUntil??0)<=this.now
  }

  private enemies(center:Vec,r:number,side:Owner,guard=false) {
    const b=this.b, targets:Target[]=[]
    const add=(v:Target)=>{
      if(v.hp && dist2(center,v)<=r*r)targets.push(v)
    }
    for(const h of b.game.fighters)if(h.side!==side)add(h)
    b.game.army.nearby(center,r,add,side===-1?undefined:foe(side))
    for(const m of b.creatures) {
      // Town defenders respect other garrisons. Old Mountain becomes
      // harmless to an allied town after the drummer falls.
      if(guard && m.kind==='guard')continue
      if(side===0 && m.kind==='colossus' && m.id===b.frontier?.horde?.mountain && b.frontier.horde.drum===undefined)continue
      add(m)
    }
    return targets
  }

  private blocked(from:Vec,to:Vec,side:Owner){
    return side===-1 ? this.b.wild.sheltered(from,to) : this.b.blocked(from,to,side)
  }

  private power(u:Soldier,scale:number) {
    const weapon=TYPES[troop(u)]
    const fury='formation' in u && activeTechnique(this.b,u.side)==='savage' && u.hp<weapon.hp*.7
    const gear='formation' in u ? this.b.arms.attack(u) : 1
    return Math.round(weapon.damage*scale*gear*(fury?1.28:1))
  }

  private strike(attacker:Soldier, victim:Target, power:number, projectile=false){
    if(!victim.hp)return false
    const b=this.b, j=b.journey!, before=victim.hp
    const drake='id' in victim && victim.kind==='drake'
    const crossing=drake && j.sky.cues.some(c=>c.source===-2-victim.id &&
      (c.kind==='strafe'||c.kind==='fall'||c.kind==='snatch'||c.kind==='stagger') && this.now<c.at+c.wind+c.live)
    if('id' in victim){
      if('id' in attacker){
        // The forge can fold a wing without crediting the player for the kill.
        if(drake && !victim.undead && victim.id!==j.dragon.mother)power=wingHit(b,victim,power,false,false)
        b.wild.clash(victim,power,attacker)
      }
      else if(b.wild.damage(victim,power,attacker.side,false,false,attacker))attacker.merit+=2
    }else if('formation' in victim){
      if(b.fight.hurt(victim,power*.52,attacker) && 'formation' in attacker)attacker.merit++
    }else{
      const result=b.game.hitHero(victim,attacker,power,projectile?2:11,projectile?'projectile':undefined)
      if(result==='parry' && 'id' in attacker)b.wild.stagger(attacker)
    }
    if(victim.hp>=before)return false
    if(crossing || drake && !this.flying(victim))j.legion.feat(attacker,'sky')
    if(massive(victim))j.legion.feat(attacker,'giant')
    return true
  }

  // The rear rank fires through lanes, leaving a second file to fire as
  // the first reloads. A bullet can hit a second target beyond its mark.
  private pierce({archer,target,side,cue,power}:Shot){
    const end={x:cue.tx,y:cue.ty}, a=facing(cue,end), length=Math.sqrt(dist2(cue,end))
    const center=forward(cue,a,length/2)
    for(const v of this.enemies(center,length/2+16,side)){
      const dx=v.x-cue.x,dy=v.y-cue.y
      const offset=dx*Math.sin(a)-dy*Math.cos(a),depth=dx*Math.cos(a)+dy*Math.sin(a)
      if(Math.abs(offset)>cue.radius || depth<0 || depth>length || this.blocked(cue,v,side))continue
      this.strike(archer,v,depth>Math.sqrt(dist2(cue,target))+16?Math.round(power*.65):power,true)
    }
  }

  // After a fire arrow lands its flames run forward across the ground.
  // Every burning patch is a real hazard. Stone walls stop the chain.
  private spread(){
    for(let i=this.fires.length-1;i>=0;i--){
      const f=this.fires[i]
      if(this.now<f.next)continue
      const to=forward(f.tip,f.angle,34)
      if(this.blocked(f.tip,to,f.side)){this.fires.splice(i,1);continue}
      this.b.fight.warn('fire',f.side,f.tip,to,27,1.35,f.power)
      f.tip=to;f.next=this.now+12
      if(!--f.pulses)this.fires.splice(i,1)
    }
  }

  // Last chance to interrupt is before the string goes loose. Snapshot
  // the launch position and weapon bonus, even if the company moves on.
  private resolveShots(){
    this.spread()
    for(let i=this.arrows.length-1;i>=0;i--){
      const shot=this.arrows[i],{archer,target,side,cue}=shot
      const launch=cue.at+cue.wind
      if(this.now<=launch){
        if(!this.able(archer) || ('formation' in archer && archer.serial!==shot.serial)){
          const index=this.stand.cues.indexOf(cue)
          if(index>=0)this.stand.cues.splice(index,1)
          this.arrows.splice(i,1)
        }else if(this.now===launch){
          this.swing(archer)
          cue.x=archer.x;cue.y=archer.y
          shot.power=this.power(archer,cue.flavor==='sky'?2.8:2.3)
          if(cue.flavor==='rifle'){
            const tip=forward(target,facing(archer,target),76)
            cue.tx=tip.x;cue.ty=tip.y
          }
        }
      }
      if(this.now<launch+cue.live)continue
      this.arrows.splice(i,1)
      if(cue.flavor==='rifle'){
        this.pierce(shot)
        continue
      }
      if(this.blocked(cue,target,side))continue
      for(const v of this.enemies(target,cue.radius,side,'id' in archer)){
        if(cue.flavor==='sky' && !this.flying(v) || this.blocked(cue,v,side))continue
        this.strike(archer,v,shot.power,true)
      }
      if(cue.flavor==='flame' && side!==-1){
        const power=Math.round(shot.power*.24)
        this.b.fight.warn('fire',side,cue,target,32,1.6,power)
        this.fires.push({tip:target,angle:facing(cue,target),side,power,pulses:2,next:this.now+12})
      }
    }
  }

  // Veteran archers listen for a wingbeat. They can loose a second,
  // high volley across a dive or snatch to rescue the soldier in its claws.
  rain(rank:Infantry[],captain:Infantry){
    const marks=this.enemies(captain,380,0).sort((a,b)=>Number(!!this.flying(b))-Number(!!this.flying(a)) ||
      dist2(captain,a)-dist2(captain,b))
    if(!marks.length)return
    let count=0
    for(const archer of rank){
      if(rankOf(archer)!=='bow' || !this.able(archer) || count>=8)continue
      const target=marks[count%marks.length]
      if(this.blocked(archer,target,0))continue
      for(const lane of [-1,0,1]){
        const p=forward(target,facing(archer,target),0,lane*33)
        const cue=this.stand.emit('salvo',archer,archer,p,6+count*2,14,12,46,0)
        if(this.flying(target))cue.flavor='sky'
        this.arrows.push({archer,side:0,serial:archer.serial,target:p,power:0,cue})
      }
      count++
    }
  }

  private volley(bows:File[],targets:Target[],line:Company,side:Owner){
    const now=this.now
    const pass=this.b.journey!.sky.cues.find(c=>
      (c.kind==='strafe'||c.kind==='fall'||c.kind==='snatch') && now+20<=c.at+c.wind+c.live &&
      targets.some(v=>'id' in v && v.kind==='drake' && c.source===-2-v.id))
    const regular=now>=line.nextVolley && !line.push
    const cover=pass && !regular && !this.intercepted.has(pass)
    if(!regular && !cover)return
    if(regular)line.nextVolley=now+142
    let rifles=0
    for(const [i,{body}] of bows.entries()){
      if(!regular && !this.b.journey!.legion.knows(body,'sky'))continue
      if(this.arrows.some(shot=>shot.archer===body && shot.cue.at+shot.cue.wind>=now))continue
      const kind=troop(body)
      const flavor=cover?'sky':kind==='rifle'?'rifle':kind==='fireBow'?'flame':undefined
      const wind=cover?8:flavor==='rifle'?14+24*(rifles++%2):30
      const flight=cover?12:flavor==='rifle'?6:22
      const aim=now+wind+flight-2
      const v=targets[i%targets.length]
      const lane=i-(bows.length-1)/2
      const t=pass ? clamp((aim-pass.at-pass.wind)/pass.live,0,1) : 0
      const p=pass && aim<=pass.at+pass.wind+pass.live+4
        ? forward({x:pass.x+(pass.tx-pass.x)*t,y:pass.y+(pass.ty-pass.y)*t},line.angle,0,lane*9)
        : forward(v,line.angle,0,flavor==='rifle'?0:lane*31)
      if(dist2(p,body)>399**2 || this.blocked(body,p,side))continue
      const cue=this.stand.emit('salvo',body,body,p,wind,flight,12,flavor==='rifle'?15:cover?57:41,side)
      if(flavor)cue.flavor=flavor
      if(pass)this.intercepted.add(pass)
      this.arrows.push({archer:body,side,serial:'formation' in body?body.serial:undefined,target:p,power:0,cue})
    }
  }

  private swing(u:Soldier){
    if('formation' in u){u.actionAt=this.now;u.swing=.22;u.wait=.58}
    else u.hit=.18
  }

  private battle(key:string,files:File[],side:Owner,anchor:Vec,leash:number,town?:FrontierTown) {
    const shields=files.filter(s=>s.rank==='wall')
    if(shields.length<2 && !town)return
    const here=shields.length ? shields.reduce((p,{body})=>({x:p.x+body.x/shields.length,y:p.y+body.y/shields.length}),{x:0,y:0}) : anchor
    const targets=this.enemies(town??here,town?leash:353,side,!!town).filter(t=>dist2(t,anchor)<leash**2 && !this.blocked(here,t,side))
    // The hero's own raised shield is the signal. Detached squads keep
    // their orders and can still countercharge on a different front.
    const h=this.b.game.heroes[0]
    const escort=key==='0/0'||key==='0/0/guest'
    const steering=escort && h.order==='follow' && h.hp>0 && h.slot<0 && !h.back && h.act==='block'
    if(!targets.length && !steering)return
    const call=escort && !steering && h.order!=='hold' && dist2(h,here)<=400**2 ? captainFocus(this.b,h) : undefined
    const preferred=call && targets.find(t=>t===call)
    // A line can swing at a body, but only the individual weapons can
    // batter a wall. Keep an already announced charge on its original lane.
    if(call && !preferred && !this.companies.get(key)?.push)return
    targets.sort((a,b)=>Number(b===preferred)-Number(a===preferred)||dist2(here,a)-dist2(here,b))
    const exposed=!preferred ? targets.find(t=>t.kind==='drake' && !this.flying(t) && dist2(t,here)<219**2) : undefined
    const enemy=preferred??exposed??targets.find(t=>!this.flying(t))??targets[0]
    const now=this.now,dist=enemy?Math.sqrt(dist2(here,enemy)):Infinity
    const toward=steering?h.dir:facing(here,enemy)
    let line=this.companies.get(key)
    if(!line || now-line.last>8){
      line={angle:toward,nextBeat:now+64,nextVolley:now+24,last:now}
      this.companies.set(key,line)
    }
    line.last=now
    if(steering)line.heldFrom??=now
    else if(line.heldFrom!==undefined){
      if(now-line.heldFrom>=22 && h.hp && h.slot<0 && h.order==='follow' && h.act!=='stagger' &&
          (line.released===undefined || now-line.released>=100)){
        line.released=now
        line.nextBeat=now
      }
      line.heldFrom=undefined
    }
    const release=line.released===now
    const push=line.push
    if(push && (now>=push.at+28+push.duration || shields.length<2 || !shields.some(s=>s.body===push.officer))){
      if(now<push.at+28)this.stand.cancel(push.officer,'beat')
      line.push=undefined
    }
    if(!line.push && !release && (dist>18 || steering)){
      const delta=toward-line.angle
      const turn=exposed && !steering?.145:.055
      line.angle+=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-turn,turn)
    }
    const a=line.angle
    const locked=shields.filter(s=>shields.some(q=>s!==q && dist2(s.body,q.body)<=38**2))
    if(!steering && now>=line.nextBeat && !line.push && locked.length){
      // A diving dragon can land *behind* the company. Wheel all the
      // way around before sounding the horn. Once committed the line
      // never homes in, so a moving opponent can still sidestep it.
      const mark=exposed && !release
        ? Math.cos(facing(here,exposed)-a)>.99 ? exposed : undefined
        : targets.find(t=>{
            if(this.flying(t) || dist2(t,here)>(release?240:173)**2)return false
            const delta=facing(here,t)-a
            return Math.cos(delta)>.23 && Math.abs(Math.sin(delta))*Math.sqrt(dist2(t,here))<22+shields.length*10
          })
      if(mark){
        const officer=(locked.find(s=>troop(s.body)==='knight')??locked[0]).body
        const reach=clamp(Math.sqrt(dist2(mark,here))+7,112,220)
        const duration=Math.max(28,Math.ceil(reach*30/255)*2)
        line.push={officer,at:now,from:place(here),hit:new Set(),reach,duration}
        line.nextBeat=now+174
        this.stand.emit('beat',officer,officer,forward(officer,a,reach),0,28,0,72,side)
      }
    }
    const bows=files.filter(s=>s.rank==='bow')
    if(bows.length && targets.length)this.volley(bows,preferred?[preferred]:targets,line,side)
    // Advance by walking the whole rank, then brace in place. During a
    // rush the direction and endpoint stay fixed even if the prey turns.
    const drive=line.push, rush=drive && now>=drive.at+28
    const center=drive ? forward(drive.from,a,rush?drive.reach:0) : steering ? forward(h,a,56) :
      town && shields.length<2 ? forward(town,facing(town,enemy),clamp(Math.sqrt(dist2(town,enemy))-22,35,145)) :
      forward(here,a,clamp(dist-31,-.8,1.85))
    for(const rank of ['wall','point','bow'] as const){
      const row=files.filter(s=>s.rank===rank)
      const cross=(v:Vec)=>v.y*Math.cos(a)-v.x*Math.sin(a)
      row.sort((p,q)=>cross(p.body)-cross(q.body))
      for(const [i,{body}] of row.entries()){
        const later=(i-(row.length-1)/2)*(rank==='bow'?32:22)
        const depth=rank==='wall'?0:rank==='point'?-23:steering?-96:-62
        const goal=forward(center,a,depth,later)
        const speed=rush && rank!=='bow'?255:steering?202:dist2(body,goal)>60**2?147:102
        this.steps.set(body,{goal,speed,angle:a})
        if(rank==='bow')continue
        const wall=rank==='wall'
        const firm=wall ? locked.some(q=>q.body===body) : locked.some(q=>dist2(q.body,body)<57**2)
        const iron=firm && !wall && this.b.journey!.legion.knows(body,'iron')
        if(firm && !rush && wall)this.walls.push({body,side,angle:a,town:town?.id})
        if(now%10===0 && firm && !rush){
          const kind=wall?'lock':'brace'
          this.stand.cancel(body,kind)
          const cue=this.stand.emit(kind,body,body,forward(body,a,40),0,12,0,wall?16:47,side)
          if(iron)cue.flavor='iron'
        }
        if(drive && rush) {
          if(now===drive.at+28)this.stand.emit('rush',body,body,goal,0,drive.duration,8,27,side)
          for(const v of targets){
            if(drive.hit.has(v) || dist2(v,body)>(wall?32:53)**2 || this.flying(v) || this.blocked(body,v,side))continue
            drive.hit.add(v)
            this.swing(body)
            if(!this.strike(body,v,this.power(body,wall?3.1:3.5)))continue
            this.b.journey!.legion.feat(body,'rush')
            if(!v.hp || 'act' in v)continue
            if('formation' in v && TYPES[v.kind].major)continue
            if('id' in v && v.max>1000)continue
            this.b.journey!.sky.carry(v,forward(v,a,33))
          }
          continue
        }
        if((this.nextThrust.get(body)??0)>now)continue
        // A trained hedge of pikes sweeps across the charging front.
        let strikes=iron?3:1
        for(const prey of targets){
          if(!prey.hp || dist2(prey,body)>(wall?36:iron?88:66)**2 || this.flying(prey) ||
            Math.cos(facing(body,prey)-a)<.14 || this.blocked(body,prey,side))continue
          const impale=!wall && firm && charge(prey)
          this.nextThrust.set(body,now+58)
          this.swing(body)
          if(this.strike(body,prey,this.power(body,impale?3.8:wall?1.25:1.45)) && (impale || iron)){
            if(impale)this.b.journey!.legion.feat(body,'impale')
            const cue=this.stand.emit('deflect',body,prey,body,0,12,0,26,side)
            if(iron)cue.flavor='iron'
            if(prey.hp && !('act' in prey) && !massive(prey)){
              if('id' in prey)this.b.wild.stagger(prey)
              else {
                if(iron && TYPES[prey.kind].attack==='charge')this.b.fight.stop(prey)
                prey.stun=Math.max(iron?.72:.38,prey.stun)
              }
            }
          }
          if(!--strikes)break
        }
      }
    }
  }

  private companiesOf(side:Side){
    const b=this.b,hero=b.game.armyLeader(side),team=b.teams[side]
    const watch=!side && b.starAge?.works?.defense?.guard
    const groups=new Map<number,File[]>()
    for(const u of b.units(side)){
      if(!u.hp)continue
      if(!side&&b.game.partner&&u.captain!==b.game.seatId)continue
      // The town watch has its own gate orders and coordinated volley.
      if(watch && u.group===watch.id && watch.slots.includes(u.slot))continue
      // A formation's automatic countercharge can carry the entire rank
      // hundreds of units past an explicit Hold, or off the road home.
      if(!side&&b.game.partner&&!u.group){
        const banners=b.journey!.banners!
        if(banners.target(u)||(banners.tactics.directive(u)??hero.order)==='hold')continue
      }
      const rank=rankOf(u)
      if(!rank || !this.able(u))continue
      const squad=u.group ? team.squads[u.group-1] : null
      if(squad && (squad.scout || squad.mission==='return' || dist2(u,squad)>238**2))continue
      if(!squad && (hero.order!=='charge' && dist2(u,hero.post??hero)>(hero.moving?153:244)**2 || team.pin && rank==='bow'))continue
      let files=groups.get(u.group)
      if(!files)groups.set(u.group,files=[])
      files.push({body:u,rank})
    }
    for(const [id,files] of groups){
      const leader=files.find(f=>f.rank==='wall')?.body
      if(!leader)continue
      const counts={wall:0,point:0,bow:0}
      const formation=files.filter(({body,rank})=>dist2(leader,body)<231**2 && ++counts[rank]<=6)
      const order=id?team.squads[id-1]:null
      const anchor=order??(hero.order==='charge'?leader:hero.post??hero)
      this.battle(side+'/'+id+(b.game.visitingPartner?'/guest':''),formation,side,anchor,order?296:hero.order==='hold'?260:386)
    }
  }

  advance(){
    this.walls.length=0
    this.steps.clear()
    for(const s of SIDES)this.companiesOf(s)
    if(this.b.game.partner)this.b.game.withPartner(()=>this.companiesOf(0))
    for(const town of this.b.frontier!.towns){
      if(town.culture!=='forge')continue
      const defenders=this.stand.guards(town.id).filter(m=>this.able(m))
      if(!defenders.length)continue
      const side=defenders[0].militia?.friendly ? 0 : -1
      const files=defenders.map((body):File=>{
        const slot=body.militia!.slot
        return {body,rank:slot<3?'wall':slot<5?'point':'bow'}
      })
      this.battle('forge'+town.id,files,side,town,375,town)
    }
    this.resolveShots()
  }

  engaged(u:Infantry){
    return this.steps.has(u)||this.arrows.some(q=>q.archer===u&&q.serial===u.serial)
  }
  move(u:Infantry){
    const order=this.steps.get(u)
    if(!order || !this.able(u))return false
    const goal=this.b.navigation.roam(u,order.goal)
    const dx=goal.x-u.x,dy=goal.y-u.y
    const k=Math.min(30,order.speed/Math.max(1,Math.hypot(dx,dy)))
    u.vx=dx*k;u.vy=dy*k;u.moving=dx*dx+dy*dy>2
    u.dir=order.angle
    return true
  }

  defend(m:Mob,_town:FrontierTown,_slot:number){
    const order=this.steps.get(m)
    if(!order || !this.able(m))return false
    const goal=this.b.navigation.roam(m,order.goal)
    const dx=goal.x-m.x,dy=goal.y-m.y
    const k=Math.min(1,order.speed/(30*Math.max(1,Math.hypot(dx,dy))))
    m.x+=dx*k;m.y+=dy*k;m.dir=order.angle
    contain(m,this.b,-1)
    return true
  }

  // Test an actual ray against live shields, including shots at the hero
  // or a wounded ally retreating between the ranks. A flank bypasses it.
  protect(target:Target,amount:number,source?:Vec) {
    if(amount<=0 || !source || !this.walls.length || this.flying(target))return amount
    const side='id' in target ? target.militia?.friendly?0:-1 : target.side
    if(side===-1 && !('id' in target && target.militia))return amount
    const dx=source.x-target.x,dy=source.y-target.y,length=Math.hypot(dx,dy)
    if(length<1)return amount
    for(const wall of this.walls){
      const u=wall.body
      if(side!==wall.side || !this.able(u) || dist2(target,u)>148**2)continue
      if(side===-1 && 'id' in target && wall.town!==target.militia?.town)continue
      if((dx*Math.cos(wall.angle)+dy*Math.sin(wall.angle))/length<.43)continue
      const x=u.x-target.x,y=u.y-target.y,along=(x*dx+y*dy)/length
      const wide=troop(u)==='shield'
      if(along<0 || along>=length || Math.abs(x*dy-y*dx)>(wide?21:16)*length)continue
      if((this.struck.get(u)??-1)<this.now){
        this.stand.emit('deflect',u,forward(u,wall.angle,11),source,0,12,0,21,side)
        this.struck.set(u,this.now+10)
        if(amount>1)this.b.journey!.legion.feat(u,'block')
      }
      return Math.max(1,Math.round(amount*(u===target ? wide?.31:.4 : .21)))
    }
    return amount
  }
}
