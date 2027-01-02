import type {Basin} from './basin'
import type {Mob} from './content'
import type {FrontierTown,FrontierWagon} from './frontier'
import type {Hearth} from './heart'
import {linkRoad,placeWagon,roadLength,roadPoint} from './kingsRoad'
import {BANK,travelFactor} from './atlas'
import {obstaclesNear} from './landscape'
import {dist2,facing,FIELD,MID,type Fighter,type Vec} from './model'
import { healHero, maxHealth } from './vitals'
import {ground} from './raids'
import type {Merchant} from './princes'
import {spend} from './wealth'

type Party='Yara'|'Garrick'
type Rider=Vec & {dir:number;moving:boolean;hit:number;hp:number}
export type Pathfinder=Rider & {
  name:Party;home:number;hpMax:number;escort:Rider[];kills:number;saved:number
  duty:'escort'|'help'|'patrol'|'build'|'fallen'|'hunt';pact?:number;gift?:boolean;captain?:0|1
  target?:Vec;raised?:number;aid?:number;fell?:number
}
export type March=Vec & {
  town:number;founder:Party;built:number;families:number;visits:number;stage:number;ruined:boolean
  master:string;inherited?:number
}
export type Freeport=Vec & {
  town:number;thefts:number;raised?:number;tolls:number;paid?:number;fallen?:number
  shot?:Vec & {from:Vec;at:number}
}
export type FreeCrown={home:number;other:number;standard?:Vec;monument?:Vec;raised?:number;fallen?:number;visits:number}
export type TravelersView={parties:Pathfinder[];marches:March[];ports:Freeport[];crown?:FreeCrown;trial?:'exileRoad'|'order'|'freeport'|'secondCrown'}
const pos=(p:Vec)=>({x:p.x,y:p.y})
const around=(p:Vec,a:number,d:number)=>({x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d})
const rider=(p:Vec,hp=92):Rider=>({...pos(p),hp,dir:0,moving:false,hit:-300})
export function closestPact(v:TravelersView,h:Vec){
  return v.parties.filter(p=>p.hp&&p.pact===undefined&&dist2(p,h)<129**2).sort((a,b)=>dist2(a,h)-dist2(b,h))[0]
}

type Intent={convoy?:FrontierWagon;families:number;reach?:number;target?:Mob;refit:number;patrol?:Vec;patient?:Fighter;aidUntil:number}

// A caravan belongs to Frontier. The escort can lose it to an ambush,
// diversion or a walking city. Only a real arrival can found the March.
export class Travelers {
  readonly view:TravelersView={parties:[],marches:[],ports:[]}
  private jobs=new WeakMap<Pathfinder,Intent>()
  private halls=new Map<March,Hearth>()
  private petition?:FrontierWagon
  private rescuedFrom?:number
  constructor(private b:Basin){}
  private get f(){return this.b.frontier!}
  private get j(){return this.b.journey!}
  private get h(){return this.b.game.heroes[0]}
  private get now(){return this.b.game.tick}

  private company(name:Party,p:Vec,t:FrontierTown,size:number){
    const hpMax=name==='Yara'?395:570
    const u:Pathfinder={...rider(p,hpMax),hpMax,name,home:t.id,escort:[],kills:0,saved:0,duty:'patrol'}
    for(let i=0;i<size;i++)u.escort.push(rider(ground(this.b,around(p,i*2.4,45))))
    this.view.parties.push(u)
    this.jobs.set(u,{families:0,refit:0,aidUntil:0})
    return u
  }

  dawn(){
    const {towns,roads}=this.f
    const west=towns.find(t=>t.site===4)!,east=towns.find(t=>t.site===5)!
    // Exodus begins on an actual road, away from the opening rescue.
    const options=roads.filter(pair=>pair.includes(west.id))
      .map(pair=>towns[pair[0]===west.id?pair[1]:pair[0]])
      .filter(t=>t.population>=7&&t.owner===-1&&t.id>0&&roadLength(t.id,west.id))
      .sort((a,c)=>Number(a.orcs??false)-Number(c.orcs??false)||c.id-a.id)
    const origin=options[0]
    const scout=this.company('Yara',west,west,2)
    if(origin){
      const load=Math.min(5,origin.population-4)
      const w:FrontierWagon={...pos(origin),from:origin.id,to:west.id,kind:'refugees',load,dir:0}
      origin.population-=load
      placeWagon(w,roadLength(origin.id,west.id)!*.38)
      this.f.wagons.push(w)
      this.escort(scout,w)
    }
    this.company('Garrick',east,east,3)
  }
  // The earlier crossing snapshots predate Yara’s exodus. Restore the
  // household at the source rather than hiding a wagon partway through.
  legacyTrial(){
    for(const u of this.view.parties){
      const w=this.jobs.get(u)!.convoy
      if(!w)continue
      const i=this.f.wagons.indexOf(w)
      if(i<0)continue
      this.f.wagons.splice(i,1)
      this.f.towns[w.from].population+=w.load
    }
    this.view.parties.length=0
  }
  private gather(u:Pathfinder,p:Vec){
    Object.assign(u,ground(this.b,pos(p)))
    u.escort.forEach((s,i)=>Object.assign(s,ground(this.b,around(p,i*2.4,45))))
  }
  private escort(u:Pathfinder,w:FrontierWagon){
    const a=this.jobs.get(u)!
    a.convoy=w
    u.duty='escort'
    this.gather(u,around(w,w.dir+Math.PI/2,49))
  }
  private walk(u:Rider,p:Vec,speed:number){
    const goal=this.b.navigation.roam(u,p),d=Math.sqrt(dist2(goal,u))
    if(d<3)return
    u.moving=true
    u.dir=facing(u,goal)
    const step=Math.min(d,speed/30)
    u.x+=Math.cos(u.dir)*step
    u.y+=Math.sin(u.dir)*step
    ground(this.b,u)
  }
  private free(t:FrontierTown){
    return t.owner===-1&&!t.orcs&&!this.j.unliving.occupied(t)
  }
  private arrive(u:Pathfinder,a:Intent){
    const w=a.convoy
    if(!w)return
    if(this.f.wagons.includes(w)){
      if(w.load&&dist2(w,u)<280**2)a.reach=this.now
      return
    }
    delete a.convoy
    const t=this.f.towns[w.to]
    // Physical handoff to Frontier may happen before the escort clears
    // the last attackers. Allow a short delay for the rear guard.
    if(w.load&&a.reach!==undefined&&this.now-a.reach<=240&&dist2(w,t)<35**2&&
      t.source===w.from&&t.arrived>=this.now-6){
      u.saved+=w.load
      if(this.free(t)&&u.raised===undefined){
        a.families+=w.load
        u.home=t.id
        if(u.name==='Yara')this.rescuedFrom=w.from
      }
    }
    delete a.reach
  }
  private found(u:Pathfinder,a:Intent,t:FrontierTown){
    if(!this.free(t)||t.danger||dist2(t,u)>276**2)return
    const kind=u.name==='Yara'?'wolfRider':'armored'
    const local=this.j.heart.homes.filter(h=>h.town===t.id)
    if(local.length>=2||local.some(h=>h.kind===kind))return
    const hall=this.j.civilization.build(t,kind,false,1)
    hall.mentor=u.name
    hall.deeds=Math.min(4,u.kills+1)
    const march:March={...pos(hall),founder:u.name,master:hall.name,town:t.id,built:this.now,visits:t.visits,
      families:a.families,stage:1,ruined:false}
    this.view.marches.push(march)
    this.halls.set(march,hall)
    t.prosperity=Math.min(460,t.prosperity+24+6*a.families)
    if(a.families)t.sanctuary=this.now
    u.raised=this.now
    this.j.stand.emit('pledge',hall,u,hall,0,55,16,190,0)
    if(kind==='wolfRider')this.j.chronicle.tell(hall,'Yara’s refugees raised the Free March. Wolf riders guard their new home.','雅拉与难民一同建立了自由边城。狼骑兵守护新家园。')
    else this.j.chronicle.tell(hall,'Garrick founded the Order of the Last Shield. The watch rides out again.','加里克创立了坚盾骑士团。巡卫再度出征。')
  }
  // Keep the plinth off the cart tracks and out of the lodge doorway.
  private monument(m:March){
    const plots=[1,-1].flatMap(side=>[198,128,72,246].flatMap(dx=>
      [209,278,151].map(dy=>({x:m.x+side*dx,y:m.y+dy}))))
    return plots.find(p=>p.x>90&&p.x<FIELD.width-90&&p.y<FIELD.height-60&&Math.abs(p.x-MID.x)>BANK+64&&
      !obstaclesNear(p,54).length&&!this.f.towns.some(t=>dist2(t,p)<230**2)&&
      !this.j.heart.homes.some(t=>dist2(t,p)<158**2)&&
      [-46,0,46].every(dx=>travelFactor({x:p.x+dx,y:p.y})===1))??plots[0]
  }
  // Refugees' kin send their colours and a real gift down the same road.
  // The new realm is a compact between free towns. Their ordinary capture
  // flags remain available to both armies and the player's founding quest.
  private investiture(u:Pathfinder,a:Intent){
    const t=this.f.towns[u.home],from=this.f.towns[this.rescuedFrom!],v=this.view
    if(!from||u.raised===undefined)return
    const crown=v.crown
    if(crown?.fallen!==undefined)return
    if(!this.free(t)||!this.free(from)||!u.hp||v.marches.find(m=>m.founder===u.name)?.ruined){
      if(crown){
        crown.fallen=this.now
        delete crown.standard
        if(this.petition===a.convoy)delete a.convoy
        delete this.petition
        if(crown.raised!==undefined)this.j.chronicle.tell(t,'The two banners have fallen. The Wolf Queen’s road lies unprotected.','双旗倒下了。狼后守护的商路失去了庇护。')
      }
      return
    }
    if(!crown){
      if(this.now%60||this.now-u.raised<360||from.danger||t.danger||!roadLength(from.id,t.id))return
      const cargo=this.j.nations.take(from.id,t.id)
      if(!cargo)return
      const w:FrontierWagon={...pos(from),from:from.id,to:t.id,kind:'trade',load:1,dir:0,cargo}
      placeWagon(w,0)
      this.f.wagons.push(w)
      this.petition=a.convoy=w
      v.crown={home:t.id,other:from.id,standard:pos(w),visits:0}
      return
    }
    if(crown.raised!==undefined){
      if(this.now%60)return
      const total=t.visits+from.visits
      if(total>crown.visits){
        for(const town of [t,from])town.prosperity=Math.min(460,town.prosperity+(total-crown.visits)*5)
        crown.visits=total
      }
      if(!a.convoy)a.convoy=this.f.wagons.find(w=>w.load&&
        (w.to===t.id&&w.from===from.id||w.from===t.id&&w.to===from.id))
      return
    }
    const w=this.petition!
    crown.standard=pos(w)
    if(!w.load||w.returning||w.to!==t.id||!this.f.wagons.includes(w)&&
      (dist2(w,t)>35**2||t.source!==from.id||t.arrived<this.now-6||dist2(u,t)>295**2)){
      delete v.crown
      delete this.petition
      delete a.convoy
      return
    }
    if(this.f.wagons.includes(w))return
    delete crown.standard
    delete this.petition
    delete a.convoy
    crown.raised=this.now
    const seat=v.marches.find(m=>m.founder===u.name)
    if(seat)crown.monument=this.monument(seat)
    crown.visits=t.visits+from.visits
    this.j.stand.emit('pledge',u,t,u,0,72,22,214,0)
    if(this.b.survey[0].live(u))this.b.game.emit('horn',0,u)
    this.j.chronicle.tell(u,'The families crowned Yara. Her wolves guard both ends of the road.','两地的民众拥雅拉为狼后。狼骑兵从此守卫这条商路。')
  }
  private enemies(u:Pathfinder,m:Mob){
    if(!m.hp||m.militia||m.hardware||m.hybrid||m.citadel||m.divinity||
      m.id===this.f.horde?.view.mountain||m.id===this.f.horde?.drum||
      this.f.view.escape?.foes.includes(m.id))return false
    if(m.undead)return !m.undead.ally&&(m.undead.role==='ghoul'||m.undead.role==='revenant')&&!m.undead.memory?.name
    if(m.kind!=='raider'&&m.kind!=='invader'&&m.kind!=='wolf')return false
    if(dist2(m,u)>440**2)return false
    return !this.f.towns.some(t=>t.wild>=0&&dist2(t,m)<322**2)
  }
  private strike(u:Pathfinder,a:Intent,m:Mob){
    const wolf=u.name==='Yara',b=this.b,now=this.now
    const close=dist2(u,m)<(wolf?229:93)**2&&!b.wild.sheltered(u,m)
    if(!close){this.walk(u,m,wolf?218:239);return}
    u.dir=facing(u,m)
    if(now-u.hit<(wolf?49:68))return
    u.hit=now
    u.target=pos(m)
    const pack=u.escort.filter(s=>s.hp&&dist2(s,m)<148**2)
    const victims=wolf?[m]:[m,...b.creatures.filter(v=>v!==m&&dist2(v,m)<131**2&&this.enemies(u,v)).slice(0,4)]
    for(const v of victims){
      if(b.wild.sheltered(u,v))continue
      b.wild.clash(v,(wolf?33:51)+pack.length*(wolf?21:9),u)
      if(!v.hp)u.kills++
      else if(!wolf)b.wild.stagger(v)
    }
    if(!m.hp){delete a.target;return}
    // Independent parties trade blows like the ordinary road guards.
    const foe=pack.at(-1)??u
    foe.hp=Math.max(0,foe.hp-(m.max>190?53:32))
    if(u.hp)return
    u.duty='fallen'
    u.fell=now
    this.j.unliving.remember(u,wolf?'wolfRider':'knight',{name:u.name,town:u.home,drill:wolf?'sky':'iron',side:-1})
    this.j.chronicle.tell(u,u.name+' fell on the road. The company broke apart.',u.name+' 战死在路边，队伍溃散了。')
  }
  private dispatch(u:Pathfinder,a:Intent){
    const now=this.now
    // Keep riding to the same wounded captain even if the other crosses our path.
    if(a.patient&&(now>=a.aidUntil||!a.patient.hp||a.patient.back||a.patient.slot>=0||a.patient.hp>=maxHealth(a.patient)))
      delete a.patient
    if(now-(u.aid??-3000)>1820){
      const range=u.pact!==undefined?3200:u.name==='Garrick'?860:340
      const urgent=(h:Fighter)=>h.hp<maxHealth(h)*.5&&dist2(u,h)<range**2
      a.patient??=this.b.game.fighters
        .filter(h=>!h.side&&h.hp&&!h.back&&h.slot<0&&urgent(h)&&
          (u.captain===undefined||u.captain===this.b.game.ownerOf(h)))
        .sort((c,d)=>c.hp-d.hp||dist2(c,u)-dist2(d,u))[0]
      if(a.patient&&urgent(a.patient))a.aidUntil=now+600
    }
    if(!a.convoy&&!a.families&&u.raised===undefined){
      const w=this.f.wagons.find(v=>!v.flight&&v.kind!=='trade'&&v.load>0&&dist2(v,u)<645**2&&
        !this.view.parties.some(p=>this.jobs.get(p)?.convoy===v)&&this.free(this.f.towns[v.to]))
      if(w)a.convoy=w
    }
    const mark=a.patient??a.convoy??u
    const threat=this.b.creatures.filter(m=>dist2(m,mark)<315**2&&this.enemies(u,m))
      .sort((c,d)=>dist2(mark,c)-dist2(mark,d))[0]
    a.target=threat
  }
  private advanceParty(u:Pathfinder){
    const a=this.jobs.get(u)!,now=this.now
    u.moving=false
    this.arrive(u,a)
    const town=this.f.towns[u.home]
    if(now%12===0)this.dispatch(u,a)
    const attack=a.target?.hp?a.target:undefined,h=a.patient
    if(h&&a.aidUntil>now&&h.hp&&!h.back&&h.slot<0){
      u.duty='help'
      if(dist2(u,h)>82**2)this.walk(u,h,291)
      else{
        delete a.patient
        a.aidUntil=0
        if(h.hp<maxHealth(h)){
          u.aid=now
          healHero(h,235)
          h.invuln=Math.max(h.invuln,1.8)
          this.j.stand.emit('mend',u,u,h,0,55,16,122,0)
          this.b.game.asCaptain(this.b.game.ownerOf(h),()=>
            this.j.chronicle.tell(u,u.name+' rode into the fray to save you.',u.name+' 冲进战场救了你。'))
        }
      }
    }else if(attack){
      u.duty='hunt'
      this.strike(u,a,attack)
    }else if(a.convoy){
      const w=a.convoy
      u.duty='escort'
      this.walk(u,around(w,w.dir+Math.PI/2,46),174)
    }else if(u.raised===undefined&&(a.families||u.name==='Garrick'&&(u.aid!==undefined||u.kills>=2))&&this.free(town)){
      u.duty='build'
      if(dist2(town,u)>230**2)this.walk(u,town,187)
      else if(now%24===0)this.found(u,a,town)
    }else{
      u.duty='patrol'
      const field=this.view.marches.find(m=>m.founder===u.name&&!m.ruined)??town
      if(dist2(field,u)<220**2&&now%60===0){
        u.hp=Math.min(u.hpMax,u.hp+16)
        if(u.raised!==undefined&&now-a.refit>1150&&town.owner!==1&&u.escort.filter(s=>s.hp).length<4&&
          spend(this.j.wealth.stores[town.id],u.name==='Yara'?'fruit':'steel')){
          u.escort=u.escort.filter(s=>s.hp)
          u.escort.push(rider(u))
          a.refit=now
        }
      }
      if(!a.patrol||dist2(a.patrol,u)<48**2||now%295===0){
        const guests=this.f.wagons.filter(w=>w.load&&dist2(w,field)<920**2)
        a.patrol=guests[0]?pos(guests[0]):around(field,now/360,200)
      }
      this.walk(u,a.patrol,133)
    }
    u.escort.forEach((s,i)=>{
      s.moving=false
      if(!s.hp||!u.hp)return
      const mark=u.duty==='hunt'&&attack?around(attack,i*2.4,49):around(u,u.dir+Math.PI+((i%2?1:-1)*(.5+.15*i)),50+22*i)
      if(dist2(mark,s)>14**2)this.walk(s,mark,301)
      if(attack&&dist2(attack,s)<65**2){
        s.dir=facing(s,attack)
        s.hit=u.hit
      }
    })
  }
  // Only a thief who makes it back to the garrison can finance the stockade.
  // Merchants still lose their goods if the raiders cannot afford the walls.
  loot(t:FrontierTown){
    if(!this.free(t)||t.culture!=='raider')return
    let q=this.view.ports.find(a=>a.town===t.id)
    if(!q){
      q={...pos(t),town:t.id,thefts:0,tolls:0}
      this.view.ports.push(q)
    }
    q.thefts++
    if(q.thefts>=2&&q.raised===undefined)this.fortify(q,t)
  }
  private fortify(q:Freeport,t:FrontierTown){
    const store=this.j.wealth.stores[t.id],guards=this.b.wild.militia(t.wild)
    if(!this.free(t)||!guards.length)return
    // Timber and steel build the wall directly. A wealthy pirate can
    // instead sell storm crystals from the camp's own stores.
    if(!spend(store,'timber')&&!spend(store,'steel')&&!spend(store,'storm'))return
    q.raised=this.now
    for(const u of guards){u.hp+=80;u.max+=80}
    t.prosperity=Math.min(460,t.prosperity+70)
    this.j.stand.emit('pledge',t,t,t,0,49,24,198)
    this.j.chronicle.tell(t,'The raiders raised a palisade. Merchants now pay them for safe passage.','劫匪建起寨墙。商人如今向他们缴纳过路费换取保护。')
  }
  protects(town:number){
    const c=this.view.crown
    if(c?.raised!==undefined&&c.fallen===undefined&&(town===c.home||town===c.other))return true
    return this.guardedPort(town)
  }
  private guardedPort(town:number){
    const t=this.f.towns[town]
    return this.view.ports.some(q=>q.town===town&&q.raised!==undefined&&q.fallen===undefined)&&
      this.free(t)&&this.b.wilderness[t.wild].guards>0
  }
  toll(t:FrontierTown,w:Merchant){
    if(!w.purse||!this.guardedPort(t.id))return
    const q=this.view.ports.find(a=>a.town===t.id&&a.raised!==undefined&&a.fallen===undefined)
    if(!q)return
    q.tolls++
    q.paid=this.now
    w.purse--
    t.prosperity=Math.min(460,t.prosperity+9)
    // The toll buys one convoy escort from the local population.
    if(t.population>6&&w.guards.filter(h=>h>0).length<3){
      t.population--
      w.guards.push(86)
    }
  }
  private watch(q:Freeport){
    const t=this.f.towns[q.town]
    if(q.raised===undefined){
      if(q.thefts>=2)this.fortify(q,t)
      return
    }
    if(q.fallen!==undefined)return
    if(!this.guardedPort(t.id)){
      q.fallen=this.now
      this.j.chronicle.tell(q,'The toll guard has fallen. The road is free again.','收费哨卫已倒下。道路重新开放。')
      return
    }
    if(q.shot&&this.now-q.shot.at<50)return
    const guard=this.b.wild.militia(t.wild).find(m=>this.b.wild.free(m))
    if(!guard)return
    const intruder=this.b.creatures.find(m=>m.hp&&dist2(m,q)<490**2&&
      (m.kind==='invader'&&m.id!==this.f.horde?.drum||m.undead&&!m.undead.ally&&
       !m.undead.memory?.name&&(m.undead.role==='ghoul'||m.undead.role==='revenant')))
    if(!intruder||this.b.wild.sheltered(guard,intruder))return
    q.shot={...pos(intruder),from:pos(guard),at:this.now}
    this.b.wild.clash(intruder,64,guard)
  }
  advance(){
    const leader=this.view.parties[0]
    if(leader)this.investiture(leader,this.jobs.get(leader)!)
    for(const p of this.view.parties)if(p.hp)this.advanceParty(p)
    if(this.now%30)return
    for(const q of this.view.ports)this.watch(q)
    // An apprentice inherits the same hall even when the master flees.
    // A different school built later in the same town is not that hall.
    for(const [m,hall] of this.halls){
      const t=this.f.towns[m.town]
      m.ruined=!!t.orcs||this.j.unliving.occupied(t)||!this.j.heart.homes.includes(hall)
      if(m.ruined)continue
      if(m.master!==hall.name){
        const crown=this.view.crown
        if(m.founder==='Yara'&&crown?.raised!==undefined&&crown.fallen===undefined)
          this.j.chronicle.tell(hall,m.master+' fled. '+hall.name+' took over the lodge. Both towns still fly Yara’s banner.',
            m.master+' 离开后，'+hall.name+' 接掌了狼舍。两座城镇依然飘扬着雅拉的旗帜。')
        else this.j.chronicle.tell(hall,m.master+' fled with the families. '+hall.name+' took charge of the hall.',
          m.master+' 随难民离开了，'+hall.name+' 接掌了学堂。')
        m.master=hall.name
        m.inherited=this.now
      }
      m.stage=Math.min(3,1+Math.floor((t.visits-m.visits)/2))
    }
  }
  use(){
    const p=closestPact(this.view,this.h)
    if(!p||!this.h.hp||this.h.back)return false
    p.pact=this.now
    if(this.b.game.partner){
      p.captain=this.b.game.seatId
      delete this.jobs.get(p)!.patient
    }
    const rider=p.escort.find(s=>s.hp&&dist2(s,p)<215**2)
    if(rider&&this.j.join(rider,p.name==='Yara'?'wolfRider':'knight')){
      p.gift=true
      p.escort.splice(p.escort.indexOf(rider),1)
    }
    this.j.stand.emit('pledge',p,p,this.h,0,55,12,141,0)
    this.j.chronicle.tell(p,p.name+' has sworn to ride to your aid.',p.name+' 立誓在你危难时前来相救。')
    return true
  }
  trial(mode:NonNullable<TravelersView['trial']>){
    const [scout,shield]=this.view.parties,b=this.b,h=this.h
    this.view.trial=mode
    if(mode==='freeport'){
      const road=this.f.roads.flatMap(([i,k])=>[[i,k],[k,i]])
        .filter(([i,k])=>this.f.towns[i].culture==='raider'&&i>1&&this.free(this.f.towns[i])&&
          (roadLength(k,i)??0)>1100)
        .sort(([i,k],[m,n])=>Number(this.f.towns[n].culture==='raider')-Number(this.f.towns[k].culture==='raider')||
          Number(i>k)-Number(m>n)||m-i)[0]
      if(!road)return
      const [id,from]=road,t=this.f.towns[id]
      this.loot(t)
      this.j.nations.princes.freeport(t,this.f.towns[from])
      const wagon=this.j.wealth.princes.merchants[0]
      Object.assign(h,ground(b,around(t,facing(t,wagon)+.26,442)))
      h.dir=facing(h,t)
    }else if(mode==='secondCrown'){
      const mission=this.jobs.get(scout)!,w=mission.convoy!
      const dest=this.f.towns[w.to],line=linkRoad(w.from,w.to),d=roadLength(w.from,w.to)!
      // Start with a rescued household and their petition already en route.
      this.f.wagons.splice(this.f.wagons.indexOf(w),1)
      dest.population+=w.load
      this.rescuedFrom=w.from
      delete mission.convoy
      scout.saved=mission.families=w.load
      this.gather(scout,dest)
      this.found(scout,mission,dest)
      scout.raised=this.now-420
      this.investiture(scout,mission)
      if(!this.petition)return
      placeWagon(this.petition,d-478)
      this.gather(scout,roadPoint(line,d-400))
      Object.assign(h,ground(b,roadPoint(line,d-253)))
      h.y+=55
      b.constrain(h,0)
    }else if(mode==='exileRoad'){
      const w=this.jobs.get(scout)!.convoy
      if(!w)return
      const line=linkRoad(w.from,w.to),length=roadLength(w.from,w.to)!
      placeWagon(w,length-478)
      this.escort(scout,w)
      Object.assign(h,ground(b,roadPoint(line,length-420)))
    }else{
      const t=this.f.towns[shield.home]
      const line=linkRoad(t.id,1)
      const at=(d:number)=>line.length?roadPoint(line,d):{x:t.x+d,y:t.y,dir:0}
      Object.assign(h,ground(b,at(625)),{hp:228,invuln:2.4})
      this.gather(shield,at(52))
      for(let i=0;i<7;i++)this.j.unliving.spawn(i%2?'ghoul':'revenant',around(h,h.dir+(i-3)*.47,189+16*(i%3)),0)
    }
    b.survey[0].refresh(b,0)
  }
}
