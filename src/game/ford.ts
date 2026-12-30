import type { Basin } from './basin'
import type { Infantry } from './army'
import type { Kind } from './content'
import { MID, SIDES, sign, dist2, type Side, type Vec } from './model'
import { FORD_ARMY, FORD_DEPART, FORD_GENERAL, FORD_HOLD, FORD_RADIUS, FORD_RESERVE, FORD_TIME, type FordView, type Reserves } from './fordRules'

// A battle on the actual valley map. Both forces have a finite muster and
// their last contingent must march from its own forge town to reach the ford.
const deployment=(side:Side,slot:number)=>{
  const file=Math.floor(slot/15), row=slot%15-7
  return {x:MID.x-sign(side)*(280+file*32+Math.abs(row)*2),y:MID.y+row*31+(file%2?8:-8)}
}
function role(i:number):Kind{
  const file=Math.floor(i/15),wing=Math.abs(i%15-7)>=5
  if(wing && file<4)return 'cavalry'
  if(file<2)return 'shield'
  if(file===2)return 'pike'
  if(file===3)return 'knight'
  if(file===4)return 'armored'
  if(file<7)return 'archer'
  return i%4===0?'catapult':i%2===0?'healer':'pike'
}

export class Kingsford {
  readonly view:FordView
  private held=[0,0]
  private present=[0,0]
  constructor(private b:Basin){
    const g=b.game, towns=b.frontier!.towns
    const reserve=(s:Side):Reserves=>{
      const town=towns.find(t=>t.culture==='forge' && (t.x<MID.x)===(s===0))!
      const site=b.sites[town.site]
      town.owner=site.owner=s
      town.rank=3
      town.prosperity=site.prosperity=320
      town.population=54
      town.built=1
      b.land.add(s,town.site,'barracks',{x:town.x-sign(s)*114,y:town.y+44},true)
      return {town:town.id,sent:false,arrived:false,count:FORD_RESERVE,center:{x:town.x,y:town.y}}
    }
    this.view={pressure:[0,0],score:[0,0],inside:[0,0],general:[false,false],control:-1,
      field:[FORD_ARMY,FORD_ARMY],losses:[0,0],reserves:[reserve(0),reserve(1)]}
    // Scenario time runs only the field battle, not the adventure calendar.
    b.creatures.length=0
    b.frontier!.view.wagons.length=0
    for(const s of SIDES){
      const h=g.heroes[s],t=b.teams[s]
      t.era=2
      t.points=240
      t.mastery=3
      t.renown=240
      t.plan=s?{weapon:'spear',armor:'plate',specialty:'guardian'}:
        {weapon:'greatsword',armor:'plate',specialty:'warlord'}
      t.horn=100
      t.available=false
      t.muster!.entered=FORD_ARMY
      t.cap=150
      h.weapon=t.plan.weapon
      h.x=MID.x-sign(s)*364
      h.y=MID.y
      h.dir=s?Math.PI:0
      for(let i=0;i<FORD_ARMY;i++){
        const u=b.units(s)[i]
        b.enlist(u,deployment(s,i))
        b.train(u,role(i))
      }
      g.army.command(h,'hold',0)
      b.strengths[s]=t.ground=FORD_ARMY
      g.army.reserves[s]=0
    }
  }
  start(){
    const b=this.b
    b.game.army.refreshRoster(b)
    for(const s of SIDES)b.survey[s].refresh(b,s)
  }
  private send(s:Side){
    const b=this.b,r=this.view.reserves[s],t=b.frontier!.towns[r.town]
    r.sent=true
    if(t.owner!==s || b.sites[t.site].owner!==s){r.count=0;return}
    r.count=Math.min(r.count,Math.max(0,t.population-6))
    t.population-=r.count
    for(let i=0;i<r.count;i++){
      const u=b.units(s)[b.teams[s].muster!.entered++]
      b.enlist(u,{x:t.x+sign(s)*(76+i%4*25),y:t.y+(Math.floor(i/4)-2.5)*25})
      b.train(u,i%3===0?'knight':'cavalry')
      b.constrain(u,s)
    }
    b.game.army.refreshRoster(b)
  }
  get target(){return MID}
  returnPoint(s:Side):Vec {return {x:MID.x-sign(s)*345,y:MID.y}}
  // While the original ranks are waiting, keep pikemen ahead of bows.
  // An explicit hold in the field uses the ordinary defensive formation.
  waiting(u:Infantry){
    const h=this.b.game.heroes[u.side]
    return h.order==='hold' && !h.orderTick && u.slot<FORD_ARMY
  }
  relief(u:Infantry){
    return u.slot>=FORD_ARMY && !this.view.reserves[u.side].arrived && !u.group
  }
  station(u:Infantry):Vec{
    if(this.waiting(u))return deployment(u.side,u.slot)
    const i=u.slot,d=sign(u.side),row=i%15-7
    // The mounts take the edges, archers stop behind the melee ranks.
    const rear=u.kind==='archer'||u.kind==='healer'||u.kind==='catapult'
    const lane=u.kind==='cavalry'?(row>=0?1:-1)*(95+i%4*12):row*17
    return {x:MID.x-d*(rear?135+i%3*18:i%4*22-38),y:MID.y+lane}
  }
  before(){
    const b=this.b,g=b.game
    for(const s of SIDES){
      const r=this.view.reserves[s]
      if(!r.sent && g.tick>=FORD_DEPART[s]*60)this.send(s)
      if(g.tick%12===0)b.survey[s].refresh(b,s)
      b.strengths[s]=g.army.count(g.heroes[s])
      b.cohesion.update(s)
    }
    b.plots.refresh(b.buildings)
    b.targets.refresh(b.creatures)
    b.navigation.refresh()
    b.fight.update()
  }
  // Record pressure after movement. Soldier takeover still counts for one,
  // never once for the body and five more for its absent commander.
  settle(){
    const b=this.b,g=b.game,v=this.view
    for(const s of SIDES){
      const h=g.heroes[s],r=v.reserves[s]
      let x=0,y=0,n=0,men=0,pressure=0
      const here=h.hp>0&&dist2(h,MID)<=FORD_RADIUS**2
      v.general[s]=here && !h.back && h.slot<0
      if(v.general[s])this.present[s]++
      v.inside[s]=Math.floor(this.present[s]/60)
      if(here)pressure=v.general[s]?FORD_GENERAL:1
      for(const u of b.units(s)){
        const p=u.hp?u:h.slot===u.slot&&h.hp?h:undefined
        if(!p)continue
        men++
        if(u.hp&&dist2(u,MID)<=FORD_RADIUS**2)pressure++
        if(u.slot>=FORD_ARMY){x+=p.x;y+=p.y;n++}
      }
      if(r.sent){
        r.count=n
        if(n){
          r.center={x:x/n,y:y/n}
          if(dist2(r.center,MID)<305**2)r.arrived=true
        }
      }
      v.field[s]=men
      v.losses[s]=b.teams[s].muster!.entered-men
      v.pressure[s]=pressure
    }
    const [us,them]=v.pressure
    v.control=us===them?-1:us>them?0:1
    if(v.control!==-1){
      const s=v.control
      v.score[s]=++this.held[s]/60
      if(this.held[s]>=FORD_HOLD*60){
        v.cause='hold'
        g.outcome=s
        return
      }
    }
    const routed=(s:Side)=>v.reserves[s].sent&&!v.field[s]&&(!g.heroes[s].hp||g.heroes[s].back>0)
    if(routed(0)||routed(1)){
      v.cause='rout'
      g.outcome=routed(0)&&routed(1)?'draw':routed(0)?1:0
    }else if(g.tick>=FORD_TIME*60){
      v.cause='time'
      g.outcome=v.score[0]===v.score[1]?'draw':v.score[0]>v.score[1]?0:1
    }
  }
}
