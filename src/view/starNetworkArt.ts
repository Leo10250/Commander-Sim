import { Container, Sprite, Texture } from 'pixi.js'
import { TILT, type Frame, type Side, type Vec } from '../game/model'
import { streetUnits, villageSites } from '../game/starStreet'
import type { StarAge } from '../game/starAge'
import { drawFort } from './starWalls'
import { FortSignals, fortAlert, fortPoint } from './starDefenseArt'
import { linkRoad } from '../game/kingsRoad'
import type { NetworkTown } from '../game/starNetwork'
import { visibility } from '../game/vision'
import { canvas, oval, rect, type Brush } from './art'
import { crop, farmLayers, scaffold } from './moonArt'
import { behindCover, revealBehind, streetDepth } from './streetDepth'
import { streetPerson, type StreetRole } from './streetPeople'
import { drawCargo, ingot } from './starCargo'
import { appleTree, depot, foundry, localGround } from './starDistrictArt'

const {min,max,round,floor,sin,cos,PI}=Math
type Draw=()=>Sprite
type Tile={key:string;image:HTMLCanvasElement}
type Facing='left'|'right'|'down'|'up'
const citizens=new Map<string,HTMLCanvasElement>()
function inhabitant(role:StreetRole,face:Facing,action:'walk'|'idle'|'hammer',time:number,tier:number){
  const i=floor(time*(action==='idle'?4:11))&7
  const key=role+face+action+i+tier
  let a=citizens.get(key)
  if(!a){
    const g=canvas(64,56)
    oval(g,'#221a3966',32,42,10,3)
    streetPerson(g,role,32,42,face,(i+.1)*PI/4,(i+.1)/(action==='idle'?4:11),action,tier)
    a=g.canvas
    citizens.set(key,a)
  }
  return a
}

function effects(g:Brush,t:NetworkTown,time:number,lesson:number,seat:boolean){
  if(t.built.includes('foundry')){
    for(let i=0;i<12;i++){
      const f=(time*.64+i/12)%1
      const x=141+f*19+sin(time*3+i)*3,y=-172-f*51
      g.globalAlpha=.85*(1-f)
      oval(g,'#59465f',x,y,4+f*7,5+f*6)
      oval(g,'#b3a4a8',x-1,y-2,4+f*6,3+f*6)
    }
    g.globalAlpha=1
    for(let i=0;i<13;i++){
      const f=(i*.37+time*1.2)%1
      rect(g,i%2?'#ffbc36':'#ffec96',147+sin(i*7)*15*f,-72-18*f,2,3)
    }
  }
  if(t.built.includes('clinic'))for(let i=0;i<6;i++){
    const x=165+sin(i*3.32+time)*46,y=-62-((i/6+time*.43)%1)*75
    rect(g,'#90ffdd',x-4,y-1,9,3)
    rect(g,'#e2ffbb',x-1,y-4,3,9)
  }
  if(t.tech.includes('flow')&&!seat){
    for(let i=0;i<25;i++){
      const x=round(32+(i*41+time*41)%194)
      rect(g,'#ecffff',x*(i%2?-1:1),139+sin(x*.018)*9,6,2)
    }
  }
  if(t.tech.includes('rivets')&&seat)for(let i=0;i<4;i++)ingot(g,168+i%2*15,28-floor(i/2)*6)
  if(lesson>=0){
    const x=seat?-106:0,y=seat?83:87
    for(let j=0;j<28;j++){
      const a=j*PI/14+time
      rect(g,j%2?'#fff1a6':'#9affff',x+cos(a)*46,y+sin(a)*17,3,3)
    }
    // The glowing open book and filling bookmark belong to the lesson.
    oval(g,'#5f258aa1',x,y-63,20,15)
    for(const side of [-1,1])for(let j=0;j<13;j++){
      const u=x+side*j,v=y-69-round(3*sin(j*.17))
      rect(g,'#361b50',u,v-2,2,20)
      rect(g,'#e2a240',u,v,2,16)
      if(j<11)rect(g,'#fff6bd',u,v,2,14)
      if(j>1&&j<10)for(const k of [4,8])rect(g,'#ae6b56',u,v+k,2,1)
    }
    rect(g,'#251838',x-28,y-48,58,7)
    rect(g,'#97fff2',x-26,y-46,54*lesson,3)
  }
}

class Hamlet{
  readonly floor=new Sprite()
  readonly rear=new Container()
  private signals?:FortSignals
  private land?:Tile
  private course?:Tile
  private fx=canvas(560,410)
  private frame=-1
  private cuts=new Map<string,{g:Brush;art?:HTMLCanvasElement;feet?:string}>()
  private replace(old:Tile|undefined,key:string,image:HTMLCanvasElement){
    if(old)Texture.from(old.image).destroy(true)
    return {key,image}
  }
  draw(next:Draw,actors:Sprite[],t:NetworkTown,x:number,y:number,z:number,tick:number,quiet:boolean,v:StarAge,giant:number){
    const royal=v.era===2
    const seat=t.role==='seat',orchard=t.role==='orchard'
    const clock=quiet?0:tick/60
    const tier=royal?3:t.tech.length?2:1
    const feet:Vec[]=[]
    const put=(art:HTMLCanvasElement,dx:number,dy:number,width:number,anchor=1,depth=dy,soft=false,solid=false)=>{
      const sp=next()
      sp.texture=Texture.from(art)
      sp.texture.source.scaleMode=soft?'linear':'nearest'
      sp.anchor.set(.5,anchor)
      sp.tint=0xffffff
      sp.alpha=1
      sp.scale.set(width*z/art.width)
      sp.position.set(round(x+dx*z),round(y+dy*z))
      sp.zIndex=3000+streetDepth(round(y+depth*z),solid)
      return sp
    }
    const cover=(key:string,art:HTMLCanvasElement,dx:number,dy:number,width:number,soft=true,inset=0)=>{
      const height=width*art.height/art.width
      const behind=behindCover(feet,dx,dy-inset,width*.5,height-inset)
      if(behind.length){
        let cut=this.cuts.get(key)
        const w=round(width*2),h=round(height*2)
        if(!cut||cut.g.canvas.width!==w||cut.g.canvas.height!==h){
          if(cut)Texture.from(cut.g.canvas).destroy(true)
          cut={g:canvas(w,h)}
          this.cuts.set(key,cut)
        }
        const positions=behind.map(p=>round(p.x)+','+round(p.y)).join('/')
        if(cut.art!==art||cut.feet!==positions){
          const g=cut.g
          g.clearRect(0,0,w,h)
          g.imageSmoothingEnabled=soft
          g.drawImage(art,0,0,w,h)
          // Moonwell cutouts are measured in native pixels. Keep their
          // effective diameter the same in these world-sized districts.
          const native=behind.map(p=>({x:(p.x-dx+width/2)/1.9,y:(p.y-dy+height)/1.9}))
          revealBehind(g,native,0,0,3.8)
          Texture.from(g.canvas).source.update()
          cut.art=art
          cut.feet=positions
        }
        art=cut.g.canvas
      }
      put(art,dx,dy,width,1,dy-inset,soft,true)
    }
    const person=(role:StreetRole,dx:number,dy:number,face:Facing,action:'walk'|'idle'|'hammer')=>{
      const art=inhabitant(role,face,action,clock,tier)
      const unit=put(art,dx,dy,role==='farmer'||role==='mage'?108:112,.75)
      feet.push({x:dx,y:dy})
      actors.push(unit)
    }
    const lesson=t.lesson?min(1,max(0,(tick-t.lesson.start)/(t.lesson.end-t.lesson.start))):-1
    const fort=v.forts?.towns.find(a=>a.id===t.id)
    if(!seat||fort){
      const rx=fort?775:360,ry=fort?500:240
      for(const actor of actors)if(actor.visible&&actor.alpha>0&&Math.abs(actor.x-x)<rx*z&&Math.abs(actor.y-y)<ry*z)
        feet.push({x:(actor.x-x)/z,y:(actor.y-y)/z})
    }
    if(fort){
      const k=streetUnits,alert=fortAlert(v,fort)
      let count=0
      if(fort.repair&&t.owned&&(!v.works!.raiders.length||v.forts!.focus!==t.id)){
        const part=fort.parts[fort.repair.part],m=fortPoint(fort,part)
        for(const sign of [-1,1]){
          const dx=part.dx*sign*27+part.nx*30,dy=part.dy*sign*27+part.ny*30
          person('worker',m.x*k+dx,m.y*k+dy*TILT,dx>0?'left':'right','hammer')
        }
      }
      drawFort(fort,v.era,tick,alert,
        (id,art,u,h,w,bottom)=>{
          const inset=bottom*k*w/art.width
          // The campaign lodges on the north side still teach and heal.
          // Keep their roofs and workers in front of the rear parapet.
          if(!seat&&h*k<-178){
            let sp=this.rear.children[count++] as Sprite|undefined
            if(!sp)this.rear.addChild(sp=new Sprite())
            sp.visible=true
            sp.texture=Texture.from(art)
            sp.texture.source.scaleMode='linear'
            sp.anchor.set(.5,1)
            sp.position.set(round(x+u*k*z),round(y+(h*k+inset)*z))
            sp.scale.set(w*k*z/art.width)
            return
          }
          cover(id,art,u*k,h*k+inset,w*k,true,inset)
        },
        (_,art,u,h,w,bottom)=>put(art,u*k,h*k+bottom*k*w/art.width,w*k,1,-989,true),quiet)
      for(let i=count;i<this.rear.children.length;i++)this.rear.children[i].visible=false
      this.rear.visible=count>0
      this.signals??=new FortSignals()
      this.signals.draw(v,fort,tick,quiet,giant,(art,u,h,w,anchor,depth,soft)=>put(art,u*k,h*k,w*k,anchor,depth*k,soft))
    }
    if(seat&&!t.lesson&&!t.tech.some(k=>k!=='flow'))return
    if(t.lesson){
      const q=seat?-106:0,u=seat?83:87
      person('mage',q-22,u,'right','idle')
      person('worker',q+22,u,'left','idle')
    }
    if(!seat){
      const main=crop(orchard?'halls':'works',orchard?(royal?1:0):(royal?4:1))
      const cottage=orchard?(royal?crop('homes',5):crop('watch',2)):crop('homes',royal?1:4)
      if(!main||!cottage)return
      const key=[t.role,royal,...t.tech,...t.built,t.job?.kind,!!crop('paving',0),!!crop('river',0)].join('/')
      if(this.land?.key!==key)this.land=this.replace(this.land,key,localGround(t,royal))
      this.floor.visible=true
      this.floor.texture=Texture.from(this.land.image)
      this.floor.texture.source.scaleMode='linear'
      this.floor.anchor.set(.5,214/400)
      this.floor.position.set(round(x),round(y))
      this.floor.scale.set(z/2)
      if(!t.activeTeacher&&t.owned)person(orchard?'farmer':'worker',-128,-35,'right','idle')
      for(let i=0;i<min(4,1+floor(t.population/5));i++){
        const a=clock*(.28+i*.025)+i*2.27
        const dx=sin(a)*(i%2?126:190)
        person(i===2?'guard':i===1?'mage':orchard?'farmer':'worker',dx,[-21,32,9,51][i],
          cos(a)<0?'left':'right',quiet||Math.abs(cos(a))<.15?'idle':'walk')
      }
      const {hall,cottage:house,workshop}=villageSites
      const job=t.job, kind=job?.kind
      if(job){
        const [u,h]=kind==='garden'?[-125,117]:kind==='depot'?[125,115]:[workshop.x,workshop.y*TILT+6]
        for(const side of [-1,1])person('worker',u+side*52,h+2,side>0?'left':'right','hammer')
      }
      cover('main',main,hall.x,hall.y*TILT,orchard?216:198)
      cover('cottage',cottage,house.x,house.y*TILT,108)
      const special=orchard?'clinic':'foundry'
      if(t.built.includes(special)||kind===special){
        const art=orchard?crop('works',royal?5:2):foundry(royal)
        if(art)this.build(cover,t,special,art,workshop.x,workshop.y*TILT,136,tick)
      }
      if(t.built.includes('depot')||kind==='depot')this.build(cover,t,'depot',depot(royal),125,115,145,tick)
      if(t.built.includes('garden')||kind==='garden'){
        const stage=job?.kind==='garden'?Number(tick>(job.start+job.end)/2):2
        const patch=farmLayers(stage)
        if(patch){
          const seam=117-patch.rail.height*174/patch.rail.width
          put(patch.bed,-125,seam,174,1,-998,true)
          put(patch.rail,-125,seam,174,0,117,true)
        }
      }
      if(orchard||t.tech.includes('graft')){
        const graft=t.tech.includes('graft')
        cover('apple',appleTree(graft,1),-238,-28,98,false)
        if(orchard){
          cover('apple2',appleTree(graft,2),202,108,113,false)
          cover('apple3',appleTree(graft,3),127,124,101,false)
        }
      }
      if(t.owned){
        const flag=crop('paving',4)
        if(flag)cover('flag',flag,63,74,32)
      }
      const lamp=crop('paving',5)
      if(lamp&&royal)for(const k of [-1,1])cover('lamp'+k,lamp,k*115,-24,15)
    }else if(t.tech.includes('graft'))cover('grafted',appleTree(true,4),148,144,94,false)
    const frame=floor(tick/(quiet?15:5))
    if(frame!==this.frame){
      this.frame=frame
      const g=this.fx
      g.clearRect(0,0,560,410)
      g.save()
      g.translate(280,240)
      effects(g,t,clock,lesson,seat)
      g.restore()
      Texture.from(g.canvas).source.update()
    }
    put(this.fx.canvas,0,170,560,1,285)
  }
  private build(cover:(k:string,g:HTMLCanvasElement,x:number,y:number,w:number,soft?:boolean)=>void,
    t:NetworkTown,kind:string,source:HTMLCanvasElement,x:number,y:number,w:number,tick:number){
    if(t.job?.kind!==kind){cover(kind,source,x,y,w,source.width>220);return}
    const f=min(1,max(0,(tick-t.job.start)/(t.job.end-t.job.start)))
    const step=floor(f*20),key=kind+step
    if(this.course?.key!==key){
      const g=canvas(w*2,320)
      g.scale(2,2)
      g.translate(w/2,0)
      const h=w*source.height/source.width
      g.imageSmoothingEnabled=source.width>220
      g.save()
      g.beginPath()
      g.rect(-w/2,160-h*(step+1)/21,w,h)
      g.clip()
      g.drawImage(source,-w/2,160-h,w,h)
      g.restore()
      g.translate(0,151)
      g.scale(w/75,1.37)
      scaffold(g,(step+1)/22,true)
      this.course=this.replace(this.course,key,g.canvas)
    }
    cover('works',this.course.image,x,y,w)
  }
}

export class NetworkArt {
  private plots=new Map<number,Hamlet>()
  readonly floors=new Container()
  readonly rear=new Container()
  hide(){this.floors.visible=this.rear.visible=false}
  private approach?:{road:Vec[];lane:Sprite;x:number;y:number}
  // Only the short spur from the orchard road to the new market gate
  // is missing from the old terrain. Follow the wagon survey here too.
  private drawApproach(road:Vec[],ox:number,oy:number,z:number){
    if(this.approach?.road!==road){
      if(this.approach){
        this.approach.lane.destroy({texture:true,textureSource:true})
        delete this.approach
      }
      const original=linkRoad(0,1)
      const join=road.findIndex((p,i)=>i>0&&original.includes(p))
      if(join<3)return
      const a=road[join-2],b=road[join-1],c=road[join]
      const d=max(1,Math.hypot(a.x-b.x,a.y-b.y))
      const points=[{x:b.x+(a.x-b.x)*115/d,y:b.y+(a.y-b.y)*115/d},b,c]
      const xx=points.map(p=>p.x),yy=points.map(p=>p.y*TILT)
      const x=min(...xx)-28,y=min(...yy)-28
      const g=canvas(Math.ceil((max(...xx)-x+28)/2),Math.ceil((max(...yy)-y+28)/2))
      g.lineJoin=g.lineCap='round'
      g.beginPath()
      for(let i=0;i<3;i++)g.lineTo(round((xx[i]-x)/2),round((yy[i]-y)/2))
      for(const [i,color] of ['#a97848','#ce9652','#e5aa65','#edb875'].entries()){
        g.strokeStyle=color
        g.lineWidth=24-2*i
        g.stroke()
      }
      const lane=new Sprite(Texture.from(g.canvas))
      lane.texture.source.scaleMode='nearest'
      this.floors.addChildAt(lane,0)
      this.approach={road,lane,x,y}
    }
    const {lane,x,y}=this.approach
    lane.position.set(round(ox+x*z),round(oy+y*z))
    lane.scale.set(2*z)
  }
  draw(next:Draw,actors:Sprite[],frame:Frame,side:Side,ox:number,oy:number,z:number,width:number,height:number,quiet:boolean){
    const v=frame.basin!.starAge!,network=v.network!
    this.floors.visible=this.rear.visible=true
    this.drawApproach(linkRoad(0,1,undefined,v),ox,oy,z)
    for(const hamlet of this.plots.values())hamlet.floor.visible=hamlet.rear.visible=false
    for(const trip of network.trips){
      const x=ox+trip.x*z,y=oy+trip.y*TILT*z
      if(x<-130*z||x>width+130*z||y<-130*z||y>height+130*z||visibility(frame,side,trip)!==2)continue
      drawCargo(next,actors,trip,x,y,z,quiet)
    }
    const id=v.works?.sieger
    const giant=id===undefined?undefined:frame.basin!.creatures.find(m=>m.id===id)
    for(const t of network.towns){
      const x=ox+t.x*z,y=oy+t.y*TILT*z
      const wide=v.forts&&t.role==='seat'?745:v.forts?440:340
      if(x<-wide*z||x>width+wide*z||y<-(v.forts?500:210)*z||y>height+(v.forts?600:254)*z||visibility(frame,side,t)!==2)continue
      let hamlet=this.plots.get(t.id)
      if(!hamlet){
        this.plots.set(t.id,hamlet=new Hamlet())
        this.floors.addChild(hamlet.floor)
        this.rear.addChild(hamlet.rear)
      }
      hamlet.draw(next,actors,t,x,y,z,frame.tick,quiet,v,giant?giant.hp/giant.max:0)
    }
  }
}
