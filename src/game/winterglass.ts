import {BANK,setIceFord} from './atlas'
import type {Basin} from './basin'
import type {FrontierTown,FrontierWagon} from './frontier'
import {trunk,placeWagon,roadLength} from './kingsRoad'
import {dist2,MID,type Vec} from './model'
import {spend} from './wealth'

type Cache={town:number;from:number;thief?:number;at:number}
export type WinterView={
  stores:Cache[]
  ice?:{y:number;at:number;until:number;saved:number;mercy?:Vec & {town:number;name?:string}}
  salvo?:Vec & {at:number;enemy:boolean;targets:Vec[]}
  lesson?:{town:number;at:number}
  convoy?:Vec & {to:number;stolen:boolean}
}
const point=(p:Vec)=>({x:p.x,y:p.y})
export const teacher=(h:Vec,towns:FrontierTown[])=>towns.find(t=>t.culture==='orchard'&&t.owner!==1&&!t.orcs&&dist2(t,h)<265**2)
export function nearArrows(h:Vec,wagons:FrontierWagon[],y?:number){
  return y!==undefined && Math.abs(h.y-y)<770 && Math.abs(h.x-MID.x)<566 ?
    wagons.find(w=>w.load&&w.cargo==='quiver'&&dist2(w,h)<535**2):undefined
}
function enemies(b:Basin,p:Vec,r:number){
  const j=b.journey!,h=b.frontier?.view.horde
  return b.creatures.filter(m=>m.hp&&!m.militia?.friendly&&!m.undead?.ally&&m.id!==j.dragon.mother&&
    !(m.id===h?.mountain&&h.drum===undefined)&&dist2(p,m)<r*r)
    .sort((a,c)=>dist2(a,p)-dist2(c,p))
}

// Settlement weapons can fight rival armies and wild creatures. A free
// town defending itself grants neither kill credit nor an automatic pledge.
export function defendRoad(b:Basin,origin:Vec,range:number,power:number,limit:number,owned:boolean,frost=false){
  const targets:Vec[]=[]
  for(const m of enemies(b,origin,range)){
    if(!owned&&m.militia)continue
    targets.push(point(m))
    if(owned)b.wild.damage(m,power,0,true,false,undefined,false,true,origin)
    else b.wild.clash(m,power,origin)
    if(frost&&m.hp&&!m.divinity&&!m.citadel&&!m.hardware)b.wild.stagger(m)
    if(targets.length===limit)return targets
  }
  if(!owned)return targets
  b.game.army.nearby(origin,range,u=>{
    if(targets.length===limit||!u.hp||u.captive||u.recovering)return
    targets.push(point(u))
    b.fight.hurt(u,power,origin,true)
    if(frost&&u.hp)u.stun=Math.max(u.stun,1.45)
  },1)
  const h=b.game.heroes[1]
  if(targets.length<limit&&h.hp&&!h.back&&dist2(h,origin)<range**2){
    targets.push(point(h))
    b.game.hitHero(h,origin,power,5,'projectile')
  }
  return targets
}

// The workshop keeps the pattern. Each physical quiver gets exactly one
// fate, even when the carrier changes hands on the way to the forge.
export class Winterglass {
  readonly view:WinterView={stores:[]}
  private next=0
  constructor(private b:Basin){}
  private get j(){return this.b.journey!}
  private get f(){return this.b.frontier!}
  private get h(){return this.b.game.heroes[0]}
  private get now(){return this.b.game.tick}
  private get stores(){return this.j.nations.view.stores}
  arm(t:FrontierTown,from:number){
    this.view.stores.push({town:t.id,from,at:this.now})
    this.j.stand.emit('pledge',t,t,t,0,42,18,122,0)
  }
  robbed(t:FrontierTown,id:number,from:number){
    this.view.stores.push({town:t.id,from,thief:id,at:this.now})
  }
  teach(){
    if(this.j.relic.bow.holder==='you')return this.visit(this.h)
  }
  // A merchant or a field captain can show the original to an orchard
  // workshop too. The bow leaves with the visitor. Only the pattern stays.
  visit(bearer:Vec){
    const t=teacher(bearer,this.f.towns)
    if(!t||this.j.unliving.occupied(t)||this.b.realms&&t.owner===0&&!this.b.realms.held(t))return
    const q=this.stores[t.id]
    if(q.teacher!==undefined)return
    q.teacher=this.now
    q.stock.glass=(q.stock.glass??0)+1
    this.view.lesson={town:t.id,at:this.now}
    if(bearer===this.h||this.b.survey[0].live(t)){
      this.j.stand.emit('pledge',bearer,bearer,t,0,56,36,230,0)
      this.b.game.emit('horn',0,t)
    }
    if(bearer!==this.h)this.j.chronicle.tell(t,'Winterglass passed through the orchard. Its fletcher learned to make frost arrows.','冰川长弓路过果园，制箭师学会了制作冰箭。')
    this.dispatch(t)
    return true
  }
  // A delivered blue quiver can still be fired in defence until the
  // rescue team reaches the bank. No ammunition is reserved at dispatch.
  canBridge(town:number){return this.view.stores.some(c=>c.town===town&&c.thief===undefined)}
  rescue(town:number,at:Vec,name?:string){
    const y=this.j.road.log,v=this.view
    const index=v.stores.findIndex(c=>c.town===town&&c.thief===undefined)
    if(y===undefined||v.ice||index<0)return false
    v.stores.splice(index,1)
    setIceFord(y)
    v.ice={y,at:this.now,until:this.now+1320,saved:0,mercy:{...point(at),town,name}}
    this.j.chronicle.tell(at,'A fletcher froze the river to let the healers through.','制箭师冻结了河面，为医师开道。')
    if(this.b.survey[0].live(at))this.b.game.emit('cleave',0,{x:MID.x,y})
    return true
  }
  private dispatch(t:FrontierTown){
    const road=trunk(),q=this.stores[t.id],j=this.j
    if(!road||this.now<this.next||!q.stock.glass||t.owner===1||t.orcs||j.unliving.occupied(t)||
       j.nations.crown.closed(t.id)||j.nations.crown.closed(road.from)||
       this.f.wagons.some(w=>w.cargo==='quiver'&&w.load)||this.view.stores.length>=3)return
    if(!spend(q,'glass'))return
    // An orchard off the main road arms its own militia instead of
    // conjuring a wagon with no route to the forge.
    if(roadLength(t.id,road.from)){
      const w:FrontierWagon={...point(t),dir:0,kind:'trade',from:t.id,to:road.from,blue:true,cargo:'quiver',load:1}
      placeWagon(w,0)
      this.f.wagons.push(w)
      q.exports++
      if(t.id===road.to)j.crossing.intercept(road.bridge)
    }else this.arm(t,t.id)
    q.crafted=this.now
    q.craft='quiver'
    this.next=this.now+1800
  }
  divert(){
    const y=this.j.road.log,w=nearArrows(this.h,this.f.wagons,y)
    if(!w||y===undefined||this.view.ice)return false
    const dest=this.f.towns[w.to]
    if(this.b.realms&&dest.owner===0&&!this.b.realms.held(dest))return false
    this.f.wagons.splice(this.f.wagons.indexOf(w),1)
    const home=this.f.towns[w.to],sign=Math.sign(home.x-MID.x)
    const load=Math.min(5,Math.max(0,home.population-2))
    // The evacuees join ordinary frontier traffic and must reach the
    // destination before they can settle or share their craft.
    if(load){
      home.population-=load
      this.f.wagons.push({from:w.to,to:w.from,kind:'refugees',load,flight:true,ford:y,
        x:MID.x+sign*(BANK+104),y,dir:sign>0?Math.PI:0})
    }
    delete this.view.convoy
    setIceFord(y)
    this.view.ice={y,at:this.now,until:this.now+1320,saved:load}
    this.b.game.emit('cleave',0,{x:MID.x,y})
    return true
  }
  private fire(c:Cache){
    const b=this.b,t=this.f.towns[c.town]
    if(t.orcs||this.j.unliving.occupied(t))return false
    const enemy=t.owner===1||c.thief!==undefined&&t.owner!==0
    const origin=(c.thief!==undefined&&b.creatures.find(m=>m.hp&&m.id===c.thief))||t
    const targets:Vec[]=[]
    if(enemy){
      for(const h of b.game.fighters)if(!h.side&&h.hp&&!h.back&&dist2(h,origin)<415**2){
        targets.push(point(h))
        b.game.hitHero(h,origin,70,6,'projectile')
      }
      for(const u of b.units(0)){
        if(!u.hp||u.recovering||dist2(origin,u)>415**2)continue
        targets.push(point(u))
        b.fight.hurt(u,48,origin)
        u.stun=Math.max(u.stun,1.45)
        if(targets.length>=12)break
      }
    }else targets.push(...defendRoad(b,t,475,116,14,t.owner===0,true))
    if(!targets.length)return false
    b.game.emit('horn',0,origin)
    this.view.salvo={...point(origin),targets,enemy,at:this.now}
    return true
  }
  advance(){
    const v=this.view
    if(v.ice&&this.now>=v.ice.until){delete v.ice;setIceFord()}
    if(this.now%6)return
    // Report only our shipment. This survives ordinary fog filtering
    // without revealing the road, the destination garrison or its scouts.
    const blue=this.f.wagons.find(w=>w.blue&&(w.load||w.stopped))
    const thief=blue&&!blue.load?this.b.creatures.find(m=>m.hp&&m.id===this.j.road.watch?.thief):undefined
    if(blue)v.convoy={...point(thief??blue),to:blue.to,stolen:!!thief}
    else delete v.convoy
    if(this.now%12)return
    if(this.now%90===0)for(const q of this.stores)if(q.teacher!==undefined)this.dispatch(this.f.towns[q.town])
    if(!v.salvo||this.now-v.salvo.at>180){
      const i=v.stores.findIndex(c=>this.fire(c))
      if(i>=0)v.stores.splice(i,1)
    }
  }
  trial(mode:'arrow'|'ice'|'fletcher'|'bastion'){
    const road=trunk()
    if(!road)return
    const j=this.j,f=this.f,h=this.h,a=f.towns[road.to],z=f.towns[road.from]
    j.treasures.award('glacier',h)
    if(mode==='fletcher'){
      h.x=a.x+36;h.y=a.y+126
      return
    }
    if(mode!=='bastion')j.crossing.trial('crossing',true)
    const w=f.wagons.find(w=>w.from===a.id&&w.to===z.id||w.from===z.id&&w.to===a.id)!
    w.from=a.id;w.to=z.id;w.cargo='quiver';w.load=1;w.blue=true
    this.stores[a.id].teacher=0
    this.next=1800
    if(mode==='bastion'){
      placeWagon(w,road.length-316)
      h.x=z.x-44;h.y=z.y+113
      for(let i=0;i<10;i++)j.unliving.spawn(i?'revenant':'giant',{x:z.x+220+(i%3)*37,y:z.y+(i-4)*46},0)
      for(const k of ['shield','archer','pike'] as const)j.join({x:h.x+32,y:h.y-23},k)
    }else{
      placeWagon(w,road.length-road.mid-264)
      if(mode==='ice'&&j.road.log)h.y=j.road.log-45
    }
  }
}
