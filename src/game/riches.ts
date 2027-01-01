import { atlas, BANK, stream, travelFactor } from './atlas'
import type { Basin } from './basin'
import type { FrontierTown } from './frontier'
import { obstaclesNear, terrainBlocked } from './landscape'
import { CAMPS, FIELD, MID, dist2, facing, type Vec } from './model'
import { layout } from './rampart'
import { region, type Region } from './regions'
import { wildPlaces } from './wilderness'
import type { Good } from './wealth'

// Keep the original deposit selection and RNG sequence. Only the public
// drop-off moves. It uses the same street as before, just beyond the gate.
export function fieldGates(fields:Deposit[],towns:FrontierTown[]){
  for(const field of fields){
    const t=towns[field.town]
    if(t.site<0)continue
    const g=layout(t.site,0)?.gates.find(p=>(p.x-t.x)*(field.gate.x-t.x)>0)
    if(!g)continue
    const gate={x:g.x-28*g.nx,y:g.y-28*g.ny}
    if(terrainBlocked(gate,field,12))continue
    const remaining=Math.min(1,Math.sqrt(dist2(field.worker,field)/dist2(field.gate,field)))
    field.worker.x+=(gate.x-field.gate.x)*remaining
    field.worker.y+=(gate.y-field.gate.y)*remaining
    Object.assign(field.gate,gate)
  }
}

export const harvest = {
  vale:'timber', badlands:'steel', taiga:'glass', orchard:'fruit', fen:'spores', copper:'storm',
} as const satisfies Record<Region,Good>
export type Raw = typeof harvest[Region]
export type Deposit = Vec & {
  town:number; good:Raw
  worker:Vec; gate:Vec; load:boolean; returning:boolean; wait:number
  pickedUntil?:number; sealed?:number; freed?:number; via?:Vec; crossed?:boolean
}
export type RichesView = {
  fields:Deposit[]
  caches:{wild:number;rare:boolean;rich:boolean}[]
  fletcher?:{town:number;until:number}
}
const point=({x,y}:Vec)=>({x,y})

export class Riches {
  readonly view:RichesView={fields:[],caches:[]}
  private guided=false
  private revision=-1
  constructor(private b:Basin){}
  private get towns(){return this.b.frontier!.towns}
  private get j(){return this.b.journey!}
  private get now(){return this.b.game.tick}

  dawn(){
    const rng=stream(this.b.worldSeed^0x1add05), places=wildPlaces()
    const fields=this.view.fields
    const options:Deposit[]=[]
    for(const t of this.towns){
      const gates=t.site<0?undefined:layout(t.site,0,false)?.gates
      const start=rng()*Math.PI*2
      for(let i=0;i<72;i++){
        const a=start+i*2.4,r=395+rng()*430
        const p={x:Math.round(t.x+Math.cos(a)*r),y:Math.round(t.y+Math.sin(a)*r)}
        if(p.x<125||p.x>FIELD.width-125||p.y<125||p.y>FIELD.height-125||
          Math.sign(t.x-MID.x)*(p.x-MID.x)<BANK+128||travelFactor(p)>1||
          this.towns.some(s=>dist2(s,p)<344**2)||places.some(s=>dist2(s,p)<172**2)||
          atlas.sites.some(s=>dist2(s,p)<290**2)||CAMPS.some(s=>dist2(s,p)<500**2)||
          obstaclesNear(p,67).length)continue
        // Keep the delivery point on the public side of the actual gate.
        // Only choose clear stretches on this bank, even before walls go up.
        let gate:Vec=t
        if(gates?.length){
          const g=gates.reduce((a,b)=>dist2(a,p)<dist2(b,p)?a:b)
          const d=Math.sqrt(dist2(g,t))||1
          gate={x:g.x+28*(g.x-t.x)/d,y:g.y+28*(g.y-t.y)/d}
          if((p.x-g.x)*(g.x-t.x)+(p.y-g.y)*(g.y-t.y)<0)continue
        }
        if(dist2(gate,p)<200**2||terrainBlocked(gate,p,12))continue
        options.push({...p,town:t.id,good:harvest[region(p.x,p.y)],gate:point(gate),worker:point(gate),
          wait:0,load:false,returning:false})
      }
    }
    // Prefer a new local industry over the third grove in a row. A second
    // crew can work a rarer seam on the far side of the same town.
    const clear=(site:Deposit)=>fields.every(q=>dist2(q,site)>240**2)
    const used=(site:Deposit)=>fields.some(q=>q.good===site.good)
    for(const t of this.towns){
      const near=options.filter(s=>s.town===t.id&&clear(s))
      const site=near.find(s=>!used(s))??near[0]
      if(site)fields.push(site)
    }
    for(const s of options)if(!used(s)&&clear(s))fields.push(s)
    for(const s of fields){
      const u=rng()
      s.worker.x+=(s.x-s.gate.x)*u
      s.worker.y+=(s.y-s.gate.y)*u
      s.load=s.returning=rng()<.45
    }
    this.markCaches()
    this.frozenMine()
    fieldGates(fields,this.towns)
  }
  // The Winterglass chest may hold a mine under its spell. The first
  // miner is trapped inside the crystal until someone breaks the seal.
  // Try one bend in the path to get round a cliff, never through it.
  private frozenMine(){
    const places=wildPlaces()
    const wild=places.findIndex((_,i)=>this.j.treasures.cache(i).includes('glacier'))
    const c=places[wild]
    if(!c||region(c.x,c.y)!=='taiga')return
    const nearby=this.towns.filter(t=>t.site<0&&dist2(t,c)<1550**2)
      .sort((a,b)=>dist2(a,c)-dist2(b,c))
    for(const t of nearby){
      for(let i=0;i<50;i++){
        const a=i*2.4,r=190+i%10*18
        const x=Math.round(c.x+Math.cos(a)*r),y=Math.round(c.y+Math.sin(a)*r),p={x,y}
        if(x<125||x>FIELD.width-125||y<125||y>FIELD.height-125||
          Math.sign(t.x-MID.x)*(x-MID.x)<BANK+100||travelFactor(p)>1||region(x,y)!=='taiga'||
          obstaclesNear(p,67).length||places.some(q=>dist2(p,q)<170**2)||
          this.towns.some(q=>dist2(p,q)<344**2)||this.view.fields.some(q=>dist2(p,q)<242**2))continue
        let via:Vec|undefined
        if(terrainBlocked(t,p,12)){
          for(let j=0;j<120;j++){
            const angle=j*2.4,len=200+j%12*50
            const q={x:Math.round(t.x+Math.cos(angle)*len),y:Math.round(t.y+Math.sin(angle)*len)}
            if(q.x<90||q.x>FIELD.width-90||q.y<90||q.y>FIELD.height-90||
              Math.sign(t.x-MID.x)*(q.x-MID.x)<BANK+48||terrainBlocked(t,q,12)||terrainBlocked(q,p,12))continue
            via=q
            break
          }
          if(!via)continue
        }
        this.view.fields.push({...p,town:t.id,good:'glass',gate:point(t),worker:p,via,sealed:wild,
          wait:95,load:false,returning:false,crossed:true})
        return
      }
    }
  }
  private markCaches(){
    const guide=!this.guided&&this.j.relics.bearer('glacier')
    if(this.revision===this.j.treasures.revision&&!guide)return
    this.revision=this.j.treasures.revision
    const v=this.view
    v.caches=[]
    wildPlaces().forEach((p,wild)=>{
      if(p.kind!=='cache'||this.b.wilderness[wild].owner===0)return
      const ids=this.j.treasures.cache(wild)
      if(ids.length)v.caches.push({wild,rich:ids.length>1,rare:ids.some(k=>k==='glacier'||k==='vein'||k==='mooncap'||k==='phoenix')})
    })
    if(guide){
      this.guided=true
      const orchard=this.towns.filter(t=>t.culture==='orchard'&&!t.orcs&&t.owner!==1&&!this.j.unliving.occupied(t))
        .sort((a,b)=>dist2(guide,a)-dist2(guide,b))[0]
      if(orchard)v.fletcher={town:orchard.id,until:this.now+2400}
    }
  }
  private work(s:Deposit,t:FrontierTown){
    if(s.sealed!==undefined){
      if(this.b.wilderness[s.sealed].owner===-1&&this.j.treasures.cache(s.sealed).includes('glacier'))return
      delete s.sealed
      s.freed=this.now
      if(this.j.wealth.trial==='treasure'){
        const h=this.b.game.heroes[0],angle=facing(h,s)
        for(const da of [-.26,0,.26]){
          const p={x:h.x+307*Math.cos(angle+da),y:h.y+307*Math.sin(angle+da)}
          if(p.x>=52&&p.y>=52&&p.x<FIELD.width-52&&p.y<FIELD.height-52&&!obstaclesNear(p,17).length)
            this.b.wild.wakeWolf(p)
        }
      }
    }
    const danger=t.danger||this.j.unliving.occupied(t)
    if(danger&&!s.returning){
      s.returning=true
      s.wait=0
    }
    if(s.wait){
      if(--s.wait===0&&!s.returning)s.load=s.returning=true
      return
    }
    const p=s.worker, turn=s.via&&!!s.crossed===s.returning
    const goal=turn?s.via!:s.returning?s.gate:s
    const d=Math.sqrt(dist2(p,goal)),speed=danger?2.35:s.load?1.36:1.77
    if(d>speed){
      p.x+=speed*(goal.x-p.x)/d
      p.y+=speed*(goal.y-p.y)/d
    }else if(turn)s.crossed=!s.crossed
    else if(!s.returning)s.wait=142
    else if(!danger){
      if(s.load)this.j.nations.deliver(s.town,s.good,-1)
      s.load=s.returning=false
    }
  }
  advance(){
    this.markCaches()
    const guide=this.view.fletcher
    if(guide&&(!this.j.relics.bearer('glacier')||this.now>=guide.until||this.j.wealth.stores[guide.town]?.teacher!==undefined))
      delete this.view.fletcher
    for(const s of this.view.fields)this.work(s,this.towns[s.town])
  }
  trial(_mode:'treasure'){
    const c=wildPlaces().find((p,i)=>p.kind==='cache'&&this.j.treasures.cache(i).includes('glacier'))
    if(!c)return
    const h=this.b.game.heroes[0]
    for(let i=0;i<16;i++){
      const a=2.7+i*Math.PI/8,p={x:c.x+213*Math.cos(a),y:c.y+213*Math.sin(a)}
      if(p.x<48||p.y<48||p.x>FIELD.width-48||p.y>FIELD.height-48||terrainBlocked(p,c,16))continue
      h.x=p.x
      h.y=p.y
      h.dir=facing(h,c)
      break
    }
  }
}
