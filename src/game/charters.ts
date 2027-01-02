import type {Basin} from './basin'
import type {FrontierTown,FrontierWagon} from './frontier'
import {advanceWagon,placeWagon,trunk} from './kingsRoad'
import {dist2,facing,type Vec} from './model'
import {spend,stock,type Good} from './wealth'
import {defendRoad} from './winterglass'
import {isEmbargoed} from './reprisals'
import {stormStops} from './stormRules'

export type Decree='guard'|'charter'|'embargo'|'sponsor'|'wonder'
export const tribute=['steel','timber','storm'] as const
type Rider=Vec & {town:number;dir:number;shot?:Vec & {at:number}}
export type CrownTrade={
  coins:number;charter?:number;embargo?:number
  patrol?:Rider;expedition?:Rider & {dest:number;good:Good;load:boolean}
  gate?:{town:number;ordered:number;lit?:number;fire?:{at:number;targets:Vec[]}}
  event?:{at:number;town:number;kind:'built'|'return'|'failed'|'supplied'}
}
const point=({x,y}:Vec)=>({x,y})
export class Charters {
  readonly view:CrownTrade={coins:0}
  private started=false
  private courier?:FrontierWagon
  private route:number[]=[]
  constructor(private b:Basin){}
  private get j(){return this.b.journey!}
  private get now(){return this.b.game.tick}
  private get f(){return this.b.frontier!}
  private get stores(){return this.j.nations.view.stores}
  closed(id:number){return this.view.embargo===id}
  private owned(id:number){
    const t=this.f.towns[id]
    return !!t&&t.owner===0&&(!this.b.realms || this.b.realms.held(t))&&!t.orcs&&!this.j.unliving.occupied(t)
  }
  needs(id:number,g:Good){
    const gate=this.view.gate
    return !!gate&&gate.town===id&&gate.lit===undefined&&tribute.some(k=>k===g)
  }
  receive(t:FrontierTown,g:Good,from:number){
    if(!this.j.founded||from<0||!this.owned(t.id))return
    this.view.coins+=this.view.charter===t.id?3:1
    if(this.needs(t.id,g))this.view.event={at:this.now,town:t.id,kind:'supplied'}
  }
  // Keep an itinerary instead of steering a rider into the back of a
  // fortress. Outbound and inbound legs both obey a broken crossing.
  private leg(from:number,to:number){
    const t=this.f.towns[from]
    this.courier={...point(t),from,to,kind:'trade',dir:0,load:0}
    placeWagon(this.courier,0)
  }
  order(cmd:Decree,id:number):import('./actionFeedback').ActionIssue|undefined {
    const v=this.view,t=this.f.towns[id]
    if(!this.j.founded)return 'kingdom'
    if(!t)return 'control'
    if(cmd==='embargo'){
      if(!this.b.survey[0].known(t)&&!this.owned(id))return 'scout'
      v.embargo=v.embargo===id?undefined:id
      if(this.closed(id)&&v.charter===id)delete v.charter
      return
    }
    if(!this.owned(id))return 'control'
    if(cmd==='charter'){
      if(this.closed(id))delete v.embargo
      v.charter=v.charter===id?undefined:id
    }
    if(cmd==='guard'){
      if(v.patrol?.town===id)delete v.patrol
      else v.patrol={...point(v.patrol??t),town:id,dir:0}
    }
    if(cmd==='wonder'){
      if(v.gate)return 'gate'
      v.gate={town:id,ordered:this.now}
    }
    if(cmd==='sponsor'){
      if(v.expedition)return 'courier'
      if(v.coins<3)return 'fare'
      // Buy the most urgently needed cargo at a real source. Pay the
      // riders up front. A rival can still clear the warehouse first.
      if(this.closed(id)||isEmbargoed(this.b,id))return 'embargo'
      const paths=new Map([[id,[id]]])
      for(const [u,path] of paths)for(const [a,d] of this.f.roads){
        if(a!==u&&d!==u)continue
        const far=u===a?d:a,town=this.f.towns[far]
        if(paths.has(far)||this.closed(far)||isEmbargoed(this.b,far)||town.owner===1||this.j.unliving.occupied(town))continue
        paths.set(far,[...path,far])
      }
      const options=this.stores.filter(q=>q.town!==id&&paths.has(q.town)).flatMap(q=>
        (Object.keys(q.stock) as Good[]).filter(k=>!this.needs(q.town,k)&&!(k==='glass'&&q.teacher!==undefined))
        .map(good=>({good,dest:q.town,bid:this.j.nations.want(id,good)+
          (this.needs(id,good)&&!stock(this.stores[id],good)?20:0)-Math.sqrt(dist2(t,this.f.towns[q.town]))/5200})))
      const pick=options.sort((a,c)=>c.bid-a.bid)[0]
      if(!pick){v.event={at:this.now,town:id,kind:'failed'};return 'tradeRoute'}
      this.route=paths.get(pick.dest)!
      this.leg(id,this.route[1])
      v.coins-=3
      v.expedition={...point(t),town:id,dest:pick.dest,good:pick.good,dir:0,load:false}
    }
  }
  private move(u:Rider,to:Vec){
    const p=this.b.navigation.roam(u,to),d=Math.sqrt(dist2(u,p))
    if(d<2)return
    u.dir=facing(u,p)
    const step=Math.min(14,d)
    u.x+=Math.cos(u.dir)*step;u.y+=Math.sin(u.dir)*step
    this.b.constrain(u,0)
  }
  private mission(){
    const v=this.view,u=v.expedition
    if(!u)return
    const w=this.courier!,goal=this.f.towns[w.to]
    if(stormStops(this.b.event,w.from,w.to))return
    if(dist2(w,goal)>15**2){
      advanceWagon(w,15,this.j.walking.breaches,this.b.starAge)
      u.x=w.x;u.y=w.y;u.dir=w.dir
      return
    }
    if(this.owned(u.town)&&!this.closed(goal.id)&&!isEmbargoed(this.b,goal.id)&&goal.owner!==1&&!this.j.unliving.occupied(goal)){
      const next=this.route[this.route.indexOf(w.to)+(u.load?-1:1)]
      if(next!==undefined){this.leg(w.to,next);return}
      if(u.load){
        this.j.nations.deliver(u.town,u.good,u.dest)
        v.event={at:this.now,town:u.town,kind:'return'}
        delete v.expedition
        return
      }
      if(!this.needs(u.dest,u.good)&&spend(this.stores[u.dest],u.good)){
        this.leg(w.to,w.from)
        u.load=true
        this.stores[u.dest].exports++
        return
      }
    }
    // If the road closes after pickup the rider deposits the load
    // with the previous town. Never fabricate a second shipment.
    if(u.load)this.j.nations.deliver(w.from,u.good,w.from)
    v.event={at:this.now,town:u.town,kind:'failed'}
    delete v.expedition
  }
  private guard(){
    const v=this.view,u=v.patrol
    if(!u)return
    if(!this.owned(u.town)){delete v.patrol;return}
    const wagons=[...this.f.wagons,...this.j.nations.view.princes.merchants]
    const target=wagons.filter(w=>w.load&&(w.to===u.town||w.from===u.town)).sort((a,c)=>
      Number(!!c.blue)-Number(!!a.blue)||dist2(u,a)-dist2(u,c))[0]??this.f.towns[u.town]
    if(dist2(u,target)>48**2)this.move(u,target)
    if(u.shot&&this.now-u.shot.at<48)return
    const targetHit=defendRoad(this.b,u,220,46,1,true)[0]
    if(targetHit)u.shot={...targetHit,at:this.now}
  }
  private gate(){
    const v=this.view,z=v.gate
    if(!z||!this.owned(z.town))return
    const t=this.f.towns[z.town],q=this.stores[z.town],now=this.now
    if(z.lit===undefined){
      if(!tribute.every(k=>stock(q,k)))return
      for(const k of tribute)spend(q,k)
      z.lit=now
      v.event={at:now,town:t.id,kind:'built'}
      this.j.stand.emit('pledge',t,t,t,0,88,42,290,0)
      this.b.game.emit('horn',0,t)
    }
    if(now-z.lit<84||z.fire&&now-z.fire.at<480)return
    const targets=defendRoad(this.b,t,610,195,12,true)
    if(!targets.length)return
    z.fire={at:now,targets}
    this.j.stand.emit('mend',t,t,t,0,65,34,320,0)
    this.b.game.emit('cleave',0,t)
  }
  advance(){
    if(!this.j.founded||this.now%6)return
    const v=this.view
    if(!this.started){v.coins+=6;this.started=true}
    if(v.charter!==undefined&&!this.owned(v.charter))delete v.charter
    if(v.gate&&!this.owned(v.gate.town)&&v.gate.lit===undefined)delete v.gate
    this.mission()
    this.guard()
    this.gate()
  }
  trial(){
    const road=trunk()
    if(!road)return
    const b=this.b,j=this.j,h=b.game.heroes[0],t=this.f.towns[road.from]
    j.founded=true;j.seat=t.id
    b.raiseCamp(0)
    b.teams[0].available=true
    for(const town of [t,this.f.towns[road.to]]){
      b.land.occupy(town.site,0)
      town.owner=0
    }
    h.x=t.x;h.y=t.y+126
    Object.assign(this.stores[t.id].stock,{timber:3,storm:2,steel:4})
    for(let i=0;i<14;i++)j.unliving.spawn(i%6?'revenant':'giant',{x:t.x+350+i%2*40,y:t.y+40*(i-7)},0)
    for(let i=0;i<9;i++)j.join({x:t.x+119,y:t.y+35*(i-4)},i%2?'shield':'archer')
  }
}
