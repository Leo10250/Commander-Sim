import type { BashStyle, Weapon } from './content'
import type { ForgottenView, God, Omen } from './forgotten'
import { dist2, facing, type Strike, type Vec } from './model'
import type { Worn } from './treasures'
import { attackShape } from './weapons'

type Actor=Vec & {dir:number;weapon?:Weapon}
type Field<T extends Vec>={
  now:number
  captain?:0|1
  act?:(captain:0|1,hit:()=>void)=>void
  view:Pick<ForgottenView,'signs'|'towers'>
  targets:(from:Vec,radius:number)=>T[]
  hit:(v:T,origin:Vec,power:number)=>void
  armored:(v:T)=>boolean
  land:(v:Vec)=>Vec
}
const xy=({x,y}:Vec)=>({x,y})
const offset=(p:Vec,a:number,r:number)=>({x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r})
export const conducting=(kind:string)=>['shield','knight','armored','pike','gunner','orcHunter'].includes(kind)

export function imprint(move:Strike,hero:Actor,style:BashStyle|undefined,blades:number|undefined,worn:Worn){
  return {move,weapon:hero.weapon??'sword' as Weapon,style,
    blades:move==='heavy'||move==='light'?blades:undefined,
    worn:{weapon:worn.weapon,armor:worn.armor}}
}

export function chainLightning<T extends Vec>(at:Vec,radius:number,ally:boolean,
    field:Pick<Field<T>,'targets'|'armored'>,strike:(a:Vec,b:T,power:number)=>void){
  let p=at
  const used=new Set<T>()
  for(let i=0;i<(ally?12:7);i++){
    const candidates=field.targets(p,i?145:radius).filter(v=>!used.has(v))
    const weight=(v:T)=>dist2(v,p)*(field.armored(v) ? .22 : 1)
    const next=candidates.sort((a,b)=>weight(a)-weight(b))[0]
    if(!next)break
    used.add(next)
    strike(p,next,ally?111:i?19:41)
    p=next
  }
  return p
}

// Only the actors, terrain and clock come from the current map. The same
// spells create the same marks and cast on the same schedule everywhere.
export class RelicPowers<T extends Vec>{
  constructor(private field:Field<T>){}
  private sign(kind:Omen['kind'],god:God,from:Vec,to:Vec,wind:number,live:number,radius:number){
    const q:Omen={...xy(from),kind,god,at:this.field.now,wind,live,to:xy(to),radius,ally:true}
    if(this.field.captain!==undefined)q.captain=this.field.captain
    this.field.view.signs.push(q)
    return q
  }
  echo(h:Actor,kit:ReturnType<typeof imprint>){
    const spec=attackShape({back:0,weapon:kit.weapon},kit.move,kit.style)
    const q=this.sign('echo','mirror',h,offset(h,h.dir,spec.reach),19,20,spec.reach)
    return Object.assign(q,kit,{dir:h.dir})
  }
  storm(h:Vec){
    chainLightning(h,448,true,this.field,(from,next,power)=>{
      this.sign('bolt','storm',from,next,0,27,0)
      this.field.hit(next,h,power)
    })
  }
  decoy(h:Actor){
    const q=this.sign('decoy','sorcerer',h,h,0,210,0)
    q.weapon=h.weapon??'sword'
    q.dir=h.dir
    return q
  }
  private nearest(p:Vec,r:number){
    return this.field.targets(p,r).sort((a,b)=>dist2(p,a)-dist2(p,b))[0]
  }
  shadow(q:Omen){
    const mark=this.nearest(q,377)
    if(!mark)return this.field.now+10
    q.dir=facing(q,mark)
    this.sign('bolt','sorcerer',q,mark,0,21,0)
    this.field.hit(mark,q,48)
    return this.field.now+54
  }
  towers(h:Actor){
    for(const d of [-1,1]){
      const p=this.field.land(offset(h,h.dir+Math.PI/2*d,80))
      this.field.view.towers.push({...p,until:this.field.now+720,captain:this.field.captain})
      this.sign('rise','architect',p,p,0,30,51)
    }
  }
  defend(){
    const {now,view}=this.field
    view.towers=view.towers.filter(t=>t.until>now)
    if(now%42)return
    for(const p of view.towers){
      const shoot=()=>{
        const mark=this.nearest(p,296)
        if(!mark)return
        const q=this.sign('bolt','architect',p,mark,0,19,0)
        q.captain=p.captain
        this.field.hit(mark,p,84)
      }
      if(this.field.act&&p.captain!==undefined)this.field.act(p.captain,shoot)
      else shoot()
    }
  }
  meteors(h:Actor){
    const marks:Vec[]=[]
    for(const v of this.field.targets(h,516)){
      if(marks.every(p=>dist2(p,v)>87**2))marks.push(xy(v))
      if(marks.length>=10)break
    }
    if(!marks.length)marks.push(offset(h,h.dir,169))
    return marks.map((p,i)=>this.sign('meteor','overlord',h,p,32+i*4,38,111))
  }
  impact(q:Omen){
    for(const v of this.field.targets(q.to,q.radius))this.field.hit(v,q,185)
  }
}
