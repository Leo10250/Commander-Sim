import type {Basin} from './basin'
import type {FrontierTown,FrontierWagon} from './frontier'
import type {Hybrid} from './diaspora'
import {Riches,type RichesView} from './riches'
import {Princes,type PrincesView} from './princes'
import {GoldRush,type RushView} from './goldrush'
import {Winterglass,type WinterView} from './winterglass'
import {Charters,type CrownTrade, type Decree} from './charters'
import {setIceFord} from './atlas'
import {TYPES} from './content'
import {placeWagon} from './kingsRoad'

export const wealthStarts=['arrow','fletcher','ice','bastion','treasure','prince','city','dragon','salvage','empire'] as const
export type WealthTrial=typeof wealthStarts[number]
export const wealthTrial=(id:string|null):id is WealthTrial=>wealthStarts.some(k=>k===id)

export const goods=['fruit','steel','glass','spores','storm','timber','scale','scrap','quiver'] as const
export type Good=typeof goods[number]
export type Exchange={
  town:number;stock:Partial<Record<Good,number>>;specialty:Good;teacher?:number;exports:number
  last?:{at:number;from:number;good:Good};craft?:Good;crafted?:number
}
export type WealthView={
  stores:Exchange[]
  riches:RichesView
  princes:PrincesView
  rush:RushView
  frost:WinterView
  crown:CrownTrade
  trial?:WealthTrial
}
export const needs:Record<Hybrid,Good>={
  ironwolf:'steel',skyaxe:'scale',ironwing:'scrap',steam:'steel',blink:'scrap',thunder:'storm',
  mercy:'fruit',garden:'spores',relic:'timber',glass:'glass',bolt:'scrap',warden:'timber'
}
const specialty={forge:'steel',raider:'storm',orc:'timber',orchard:'fruit'} as const
export const stock=(q:Exchange,g:Good)=>q.stock[g]??0
export function spend(q:Exchange,g:Good){
  if(!stock(q,g))return false
  if(!--q.stock[g]!)delete q.stock[g]
  return true
}

// Physical custody and learned skills are deliberately separate. The same
// unit of goods can leave a warehouse only once, even on an occupied road.
export class Nations {
  readonly view:WealthView
  readonly riches:Riches
  readonly princes:Princes
  readonly rush:GoldRush
  readonly frost:Winterglass
  readonly crown:Charters
  constructor(private b:Basin){
    this.riches=new Riches(b)
    this.princes=new Princes(b)
    this.rush=new GoldRush(b)
    this.frost=new Winterglass(b)
    this.crown=new Charters(b)
    this.view={
      stores:this.towns.map(t=>({town:t.id,stock:{[specialty[t.culture]]:4},specialty:specialty[t.culture],exports:0})),
      riches:this.riches.view,princes:this.princes.view,rush:this.rush.view,frost:this.frost.view,crown:this.crown.view,
    }
  }
  private get towns(){return this.b.frontier!.towns}
  private get j(){return this.b.journey!}
  private get now(){return this.b.game.tick}
  dawn(){
    setIceFord()
    this.riches.dawn()
    for(const w of this.b.frontier!.wagons)if(w.kind==='trade'){
      const q=this.view.stores[w.from]
      // Older caravans left before dawn, carrying the first harvest.
      w.cargo=q.specialty
    }
    this.princes.dawn()
    this.rush.dawn()
  }
  want(id:number,g:Good):number{
    const town=this.towns[id],q=this.view.stores[id]
    if(!q||this.crown.closed(id)||this.j.unliving.occupied(town))return 0
    if(this.crown.needs(id,g))return 5
    if(g==='quiver')return town.danger?5:3
    if(town.danger&&g==='fruit')return 5
    if(q.teacher!==undefined&&g==='glass'&&!stock(q,g))return 5
    if(!stock(q,g)&&this.j.civilization?.needs(id,g))return 5
    const house=this.j.guilds.house(id)
    const key=house&&needs[house.unit]===g
    const demand=key?5:q.specialty===g?1:town.culture==='forge'&&['scale','scrap','steel'].includes(g)?4:3
    return Math.min(5,Math.max(1,demand+Number(this.crown.view.charter===id)-stock(q,g)))
  }
  take(id:number,to?:number):Good|undefined{
    const q=this.view.stores[id]
    if(!q||this.crown.closed(id)||to!==undefined&&this.crown.closed(to))return
    const score=(g:Good)=>Math.min(stock(q,g),4)+(g===q.specialty?1:0)+(to===undefined?0:this.want(to,g))
    // Delivery of the blue quiver has a dedicated destination and escort.
    const g=goods.filter(g=>g!=='quiver'&&stock(q,g)&&!this.crown.needs(id,g)&&
      !(g==='glass'&&q.teacher!==undefined)&&
      !(stock(q,g)===1&&this.j.guilds.house(id)?.unit&&needs[this.j.guilds.house(id)!.unit]===g))
      .sort((a,c)=>score(c)-score(a))[0]
    if(g&&spend(q,g)){q.exports++;return g}
  }
  deliver(id:number,g:Good,from:number){
    const t=this.towns[id],q=this.view.stores[id]
    if(!q)return
    q.last={at:this.now,good:g,from}
    if(g==='quiver'){
      this.frost.arm(t,from)
      return
    }
    q.stock[g]=Math.min(9,stock(q,g)+1)
    if(t.owner===0&&from!==id)this.crown.receive(t,g,from)
    if(this.crown.needs(id,g))return
    if(g==='fruit'&&t.danger&&t.owner!==-1){
      this.b.game.army.nearby(t,230,u=>{
        if(u.hp&&!u.recovering&&u.side===t.owner)u.hp+=Math.min(35,Math.max(0,TYPES[u.kind].hp-u.hp))
      })
      spend(q,'fruit')
      this.j.stand.emit('mend',t,t,t,0,38,15,198,t.owner)
    }
    // A recovered part still needs a workshop and a living tradition.
    const k=this.j.guilds.house(id)
    if(!k||!k.established||this.j.unliving.occupied(t))return
    const craft=g==='scrap'&&k.crafts.includes('dragon')?'machine':
      g==='scale'&&k.crafts.includes('machine')?'dragon':
      g==='storm'&&k.crafts.includes('wolf')?'storm':undefined
    if(craft&&!k.crafts.includes(craft)&&spend(q,g)){
      this.j.guilds.receive(t,craft,k.legacy,from>=0?from:undefined)
      q.crafted=this.now
      q.craft=g
    }
  }
  // Founding graduates and surviving residents keep their gear. Only a
  // repeat commission draws from stock. No town loses ordinary recruits.
  canOutfit(id:number,kind:Hybrid){
    return !this.crown.needs(id,needs[kind])&&stock(this.view.stores[id],needs[kind])>0
  }
  outfit(id:number,kind:Hybrid){
    const q=this.view.stores[id],g=needs[kind]
    if(!q||this.crown.needs(id,g)||!spend(q,g))return false
    q.crafted=this.now
    q.craft=g
    return true
  }
  // Refused wagons return by their road. An occupied home holds the cart
  // outside its gates until they reopen, without creating a second load.
  arrive(w:FrontierWagon,t:FrontierTown,open:boolean){
    if(w.kind!=='trade'||!w.load||!w.cargo)return true
    if(w.returning){
      if(t.danger||this.j.unliving.occupied(t))return false
      this.deliver(t.id,w.cargo,t.id)
      w.load=0
      return true
    }
    if(this.crown.closed(t.id)||!open&&!(w.cargo==='quiver'&&t.owner!==1&&!t.orcs&&!this.j.unliving.occupied(t))){
      const dest=w.from
      w.from=w.to
      w.to=dest
      w.returning=true
      placeWagon(w,0)
      return false
    }
    this.deliver(t.id,w.cargo,w.from)
    return true
  }
  stolen(w:FrontierWagon,t:FrontierTown,id:number){
    if(w.cargo==='quiver')this.frost.robbed(t,id,w.from)
    else if(w.cargo)this.deliver(t.id,w.cargo,w.from)
  }
  advance(){
    this.riches.advance()
    this.rush.advance()
    this.princes.advance()
    this.crown.advance()
    this.frost.advance()
    if(!this.now||this.now%300)return
    for(const q of this.view.stores){
      const t=this.towns[q.town]
      if(t.danger||this.j.unliving.occupied(t))continue
      // Local produce keeps short routes alive while imported luxuries
      // depend on a real source. A charter puts more hands to work here.
      const g=q.specialty
      if(this.crown.view.charter===q.town||this.now%900===0){
        q.stock[g]=Math.min(9,stock(q,g)+(this.crown.view.charter===q.town?2:1))
      }
    }
  }
  act(){
    const h=this.b.game.heroes[0]
    if(!h.hp||h.back||h.slot!==-1||this.j.dragon.mounted||this.j.walking.aboard||this.j.harvest.flight!==undefined)return
    if(this.frost.divert()||this.rush.act()||this.princes.act())return
    this.frost.teach()
  }
  decree(cmd:Decree,id:number){this.crown.order(cmd,id)}
  trial(mode:WealthTrial){
    this.view.trial=mode
    if(mode==='dragon'||mode==='salvage')this.rush.trial(mode)
    else if(mode==='prince'||mode==='city')this.princes.trial(mode)
    else if(mode==='treasure')this.riches.trial(mode)
    else if(mode==='empire')this.crown.trial()
    else this.frost.trial(mode)
    this.b.constrain(this.b.game.heroes[0],0)
    this.b.survey[0].refresh(this.b,0)
  }
}
