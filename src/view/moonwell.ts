import { Container, Sprite, Texture } from 'pixi.js'
import { type StarAge } from '../game/starAge'
import type { Mob } from '../game/content'
import { buildSeconds } from '../game/buildCosts'
import { bridge, field, flag, homes, lamps, plot, stall } from '../game/streetMap'
import { farmSite, hasSite, streetUnits, toStreet } from '../game/starStreet'
import { defenseSites, isGate } from '../game/starDefense'
import { TILT, type Vec } from '../game/model'
import { canvas, oval, rect, type Brush, type Pose } from './art'
import { growthFX, growthKey, growthLand } from './streetGrowth'
import { line, stream } from './streetLand'
import { streetPerson, type StreetRole } from './streetPeople'
import { post, tower } from './streetTower'
import { streetHome } from './streetHomes'
import { behindCover, revealBehind, streetDepth } from './streetDepth'
import { clearLot, crewSite, gateGauge, WorkArt, workFX, workShadows } from './starWorkArt'
import { DefenseArt, weathered } from './starDefenseArt'

import { crop, farmLayers, loadMoonwell, scaffold } from './moonArt'
export { loadMoonwell } from './moonArt'

export function districtStep(v:StarAge){
  return v.era===2?4:v.plan&&v.phase!=='craft'?3:v.coreBy?2:v.mentorBy?1:0
}
const tier=(v:StarAge)=>v.era===2?3:v.coreBy?2:1
// Standing pixels from foot anchor to the top of the hat, by costume.
// Never size from a moving sword or the padded 64 × 56 animation frame.
const standing:Record<StreetRole,number[]>={
  king:[31,31,34], guard:[22,26,28], archer:[23,25,27],
  farmer:[24,24,24], worker:[22,24,25], mage:[22,25,25], raider:[24,24,24],
}
const stature=22
const people=new Map<string,{texture:Texture;scale:number}>()
type Activity='walk'|'idle'|'hammer'|'strike'|'shoot'
type Facing='left'|'right'|'up'|'down'
function resident(role:StreetRole,face:Facing,action:Activity,frame:number,level:number,balcony=false){
  const n=frame&7
  const key=role+face+action+n+level+(balcony?'-tower':'')
  let tex=people.get(key)
  if(!tex){
    const b=canvas(64,56)
    const scale=stature/standing[role][level-1]
    if(!balcony)oval(b,'#1c15365c',32,42,8/scale,3)
    streetPerson(b,role,32,42,face,(n+.1)*Math.PI/4,(n+.1)/(action==='idle'?4:11),action,level)
    if(balcony)b.clearRect(0,42-Math.ceil(6/scale),64,28)
    tex={texture:Texture.from(b.canvas),scale}
    tex.texture.source.scaleMode='nearest'
    people.set(key,tex)
  }
  return tex
}

export function streetCostume(v:StarAge,hero:boolean,gear:string|undefined,pose:Pose,dir:number,tick:number,quiet:boolean,moving:boolean){
  const role=hero?'king':gear==='mage'||gear==='healer'?'mage':
    gear==='archer'||gear==='fireBow'?'archer':'guard'
  const action=pose==='lift'||pose==='cut'||pose==='bash'||pose==='follow'?
    role==='archer'?'shoot':'strike':moving?'walk':'idle'
  const face=Math.abs(Math.cos(dir))>.56?(Math.cos(dir)>0?'right':'left'):Math.sin(dir)>0?'down':'up'
  return resident(role,face,action,quiet?0:Math.floor(tick/(action==='idle'?15:5)),tier(v))
}

type Draw=()=>Sprite
const {sin,cos,min,max,abs,round,PI}=Math
export { streetUnits }
export const streetPersonHeight=stature*streetUnits
// The older foot-soldier atlas has 30 painted pixels above the foot point.
// Keep its original equipment and colours for visitors and enemy patrols.
export const streetFootScale=streetPersonHeight/30
const infantry=new Set(['warrior','axe','hunter','archer','shield','pike','builder','knight',
  'mage','healer','thrower','rifle','guard','raider','raiderBow'])
export function streetFootman(gear:string|undefined){
  return gear!==undefined&&infantry.has(gear)
}
export const streetView={wide:false,quality:2}

// Render density is independent of game units and zoom. Bound the backbuffer
// to an 8K frame so large monitors don't allocate hundreds of MB per buffer.
export function streetQuality(width:number,height:number){
  const cap=Math.min(4,8192/Math.max(width,height),Math.sqrt(7680*4320/(width*height)))
  const limit=Math.max(1,Math.floor(cap*10)/10)
  return {limit,scale:Math.min(streetView.quality,limit)}
}

function fadeBorder(g:Brush){
  g.save()
  g.globalCompositeOperation='destination-in'
  for(const vertical of [true,false]){
    const w=g.canvas.width,h=g.canvas.height
    const grad=g.createLinearGradient(0,0,vertical?0:w,vertical?h:0)
    for(const [i,a] of [[0,0],[.055,0],[.16,1],[.792,1],[.918,0],[1,0]])grad.addColorStop(i,'rgba(0,0,0,'+a+')')
    g.fillStyle=grad
    g.fillRect(0,0,w,h)
  }
  g.restore()
}

// Local passers-by walk along unobstructed paths. Fighters, the expedition
// and the monarch are drawn separately from authoritative battle positions.
const routes:[StreetRole,number,number,number,number,number][]=[
  ['farmer',251,346,385,347,9],['mage',424,311,548,312,12],
  ['farmer',688,361,883,361,15],['worker',284,378,418,393,12],
  ['mage',533,350,858,350,21],['farmer',530,449,552,400,7],
]
const newcomers:typeof routes=[
  ['farmer',222,486,313,486,9],['worker',325,339,561,337,15],
  ['farmer',326,416,321,381,8],['mage',369,241,591,240,14],
  ['worker',289,375,515,363,16],['farmer',565,431,693,432,10],
]
export class Moonwell {
  readonly floor=new Container()
  private ground=new Sprite()
  private crops=new Sprite()
  private orchard=new Sprite()
  private construction=new WorkArt()
  private water=new Sprite()
  private terrain?:ReturnType<typeof growthLand>
  private landKey=''
  private land=canvas(3360,2100)
  private stream=canvas(1120,700)
  private watch=canvas(300,486)
  private course?:Brush
  private rows=0
  private flag=canvas(48,90)
  private lamp=canvas(28,42)
  private effects=canvas(650,424)
  private gate=canvas(312,102)
  private gateKey=''
  private defense?:DefenseArt
  private last=-1
  private cutouts=new Map<string,{brush:Brush; source?:HTMLCanvasElement; positions?:string}>()
  private state=''
  constructor(){
    loadMoonwell()
    this.floor.addChild(this.ground,this.crops,this.orchard,this.water)
  }

  draw(next:Draw,v:StarAge,actors:readonly Sprite[],ox:number,oy:number,z:number,tick:number,quiet:boolean,width:number,height:number,giant=0,creatures:readonly Mob[]=[]){
    const k=streetUnits*z, baseX=ox+v.x*z-518*k,baseY=oy+v.y*TILT*z-334*k
    this.floor.visible=!(baseX+975*k<0||baseY+650*k<0||baseX+60*k>width||baseY+35*k>height)
    if(!this.floor.visible)return
    const t=quiet?0:tick/60
    const feet:Vec[]=[]
    const register=(sprite:Sprite)=>{
      if(sprite.visible&&sprite.alpha>0)feet.push({x:(sprite.x-baseX)/k,y:(sprite.y-baseY)/k})
    }
    for(const actor of actors)register(actor)
    const step=districtStep(v)
    const key=growthKey(v)
    if(this.landKey!==key||!this.terrain){
      const g=this.land
      g.clearRect(0,0,g.canvas.width,g.canvas.height)
      g.save()
      g.scale(3,3)
      this.terrain=growthLand(v,g)
      g.restore()
      fadeBorder(g)
      Texture.from(g.canvas).source.update()
      this.landKey=key
    }
    const put=(image:HTMLCanvasElement|Texture,x:number,y:number,w:number,anchor=1,depth=y,soft=false,solid=false,layer?:Sprite)=>{
      const scale=w/image.width
      if(!layer&&(baseX+(x+w*.5)*k<0||baseX+(x-w*.5)*k>width||
        baseY+(y+(1-anchor)*image.height*scale)*k<0||baseY+(y-anchor*image.height*scale)*k>height))return
      const sp=layer??next()
      sp.texture=image instanceof Texture?image:Texture.from(image)
      sp.texture.source.scaleMode=soft?'linear':'nearest'
      sp.anchor.set(.5,anchor)
      sp.position.set(round(baseX+x*k),round(baseY+y*k))
      sp.scale.set(k*scale)
      sp.zIndex=streetDepth(round(baseY+depth*k),solid)+3000
      sp.alpha=1
      sp.tint=0xffffff
      return sp
    }
    const cover=(name:string,art:HTMLCanvasElement,x:number,y:number,w:number,bottom:number,soft=false)=>{
      const ratio=art.width/w
      const py=y+bottom/ratio
      const edge=round(baseY+y*k)
      const behind=behindCover(feet,x,(edge-baseY)/k,w*.5,(art.height-bottom)/ratio)
      if(!behind.length){put(art,x,py,w,1,y,soft,true);return}
      let cached=this.cutouts.get(name)
      const resolution=soft?3:1,cw=round(w*resolution),ch=round(art.height*resolution/ratio)
      if(!cached||cached.brush.canvas.width!==cw||cached.brush.canvas.height!==ch){
        if(cached)Texture.from(cached.brush.canvas).destroy(true)
        cached={brush:canvas(cw,ch)}
        this.cutouts.set(name,cached)
      }
      // A stationed guard shouldn't re-upload an entire roof every frame.
      // The scaffolding, rising tower and fallback posts animate in place.
      const cut=cached.brush
      const animated=art===this.watch.canvas||art===this.course?.canvas||art===this.flag.canvas||art===this.lamp.canvas
      const positions=behind.map(p=>round(p.x)+','+round(p.y)).join('/')
      if(animated||cached.source!==art||cached.positions!==positions){
        cut.clearRect(0,0,cw,ch)
        cut.imageSmoothingEnabled=soft
        cut.drawImage(art,0,0,cw,ch)
        revealBehind(cut,behind,x-w/2,py-art.height/ratio,resolution)
        Texture.from(cut.canvas).source.update()
        cached.source=art
        cached.positions=positions
      }
      put(cut.canvas,x,py,w,1,y,soft,true)
    }
    const elapsed=v.towerAt===undefined?-1:tick-v.towerAt
    const built=elapsed>=0,progress=max(0,min(1,elapsed/(60*buildSeconds.tower)))
    const finished=progress===1,level=tier(v)
    const plots=[
      {...homes[0],sheet:'halls' as const,index:step===4?2:step>=2?1:0,width:[152,152,182,182,268][step]},
      {...homes[1],sheet:'homes' as const,index:step===4?2:step>=1?1:0,width:80},
      {...homes[2],sheet:step>=2?'homes' as const:'watch' as const,index:step>=3?5:step>=2?4:2,width:83},
      {...stall,sheet:step>=2?'watch' as const:'homes' as const,index:3,width:72,kind:'home' as const},
    ]
    const towerArt=crop('watch',step===4?1:0)
    const drawTick=quiet?Math.floor(tick/15):Math.floor(tick/4)
    const state=key+step+':'+built+':'+finished+':'+!!towerArt+':'+v.works?.current?.kind+':'+v.works?.done.length
    if(this.last!==drawTick||state!==this.state){
      this.state=state
      this.last=drawTick
      const update=(b:Brush,draw:(g:Brush)=>void)=>{
        b.clearRect(0,0,b.canvas.width,b.canvas.height)
        b.save()
        draw(b)
        b.restore()
        Texture.from(b.canvas).source.update()
      }
      update(this.stream,g=>{
        stream(g,t)
        growthFX(g,v,quiet?0:tick)
        if(v.works)workShadows(g,v)
        for(const p of plots){
          oval(g,'#1f273c4c',p.x+4,p.y-5,p.width*.51,9)
          oval(g,'#28193252',p.x,p.y-3,p.width*.46,5)
        }
        for(const [x,y] of lamps)oval(g,'#1b1d344f',x+3,y,7,3)
        if(built)oval(g,'#2018396a',plot.x+3,plot.y-3,28,7)
        fadeBorder(g)
      })
      update(this.watch,g=>{
        if(finished&&towerArt)return
        g.scale(3,3)
        g.translate(50,145)
        g.imageSmoothingEnabled=true
        if(towerArt&&scaffold(g,progress,built))return
        g.translate(-plot.x,-plot.y)
        tower(g,{time:t,built,finished,progress,lastShot:v.bolt?(v.bolt.tick-tick)/60+t:-3,fighting:!!v.bolt&&tick-v.bolt.tick<70})
      })
      update(this.flag,g=>post(g,24,83,t,true))
      update(this.lamp,g=>post(g,14,38,t))
      update(this.effects,g=>{
        g.translate(-194,-132)
        if(!quiet){
          if(v.works)workFX(g,v,tick)
          for(const [x,y] of [[368,266],[575,226],[309,491]]){
            if(clearLot(v,{x,y}))continue
            for(let j=0;j<7;j++){
              const d=(t*.2+j/7)%1
              const u=x+sin(j*9)*24+d*20+sin(d*9)*7,a=y-41+d*54
              rect(g,'#d85280',u,a,2,1)
              rect(g,'#ffb6cc',u+1,a-1,2,1)
            }
          }
          if(step>=2&&v.works?.defense?.hp.hall!==0)for(let i=0;i<9;i++){
            const d=(t*.41+i*.19)%1
            const x=493+cos(5*i+d*4)*(step===4?32:17),y=236-29*d
            rect(g,'#fff3b2',x-1,y,3,1)
            rect(g,'#ffffe0',x,y-1,1,3)
          }
          if(v.tech.includes('bell')&&v.works?.defense?.hp.hall!==0){
            const u=t%4
            if(u<1){
              g.globalAlpha=(1-u)*.6
              for(let j=0;j<120;j++){
                const a=2*PI*j/120
                rect(g,'#ffe59d',493+cos(a)*36*u,235+sin(a)*18*u,2,1)
              }
              g.globalAlpha=1
            }
          }
        }
        if(built&&!finished){
          for(let i=0;i<6;i++){
            const f=(i*.37+t*1.75)%1
            oval(g,'#ffd89e99',plot.x+sin(7*i)*(25+10*f),plot.y-2-f*12,4*(1-f),2*(1-f)+1)
          }
        }
        if(v.bolt&&tick-v.bolt.tick<18){
          const target=toStreet(v,v.bolt),u=(tick-v.bolt.tick)/18
          const x=plot.x+9,y=plot.y-82,dx=target.x-x,dy=target.y-y
          const a=x+dx*u,b=y+dy*u-64*u*(1-u)
          line(g,'#553148',a,b,a-.12*dx,b-.12*(dy-64+128*u),2)
          line(g,'#fff4ab',a,b,a-.12*dx,b-.12*(dy-64+128*u))
        }
      })
    }
    put(this.land.canvas,560,700,1120,1,-1000,true,false,this.ground)
    put(this.stream.canvas,560,700,1120,1,-999,false,false,this.water)
    // Register local walkers before deciding which roofs hide someone.
    const local=(actor:ReturnType<typeof resident>,x:number,y:number)=>{
      const sprite=put(actor.texture,x,y,actor.texture.width*actor.scale,.75)
      if(sprite)register(sprite)
    }
    const walk=(i:number,[role,x,y,u,a,period]:typeof routes[number])=>{
      const phase=(t/period+i*.34)%2
      const f=min(1,(1-abs(phase-1))*1.14)
      const px=x+(u-x)*f,py=y+(a-y)*f
      const face=abs(x-u)>abs(y-a)?phase<1?'right':'left':phase<1?'up':'down'
      const actor=resident(role,face,f===1?'idle':'walk',Math.floor(t*10+i),level)
      local(actor,px,py)
    }
    for(let i=0;i<min(routes.length,3+step);i++)walk(i,routes[i])
    if(v.works){
      for(let i=0;i<min(newcomers.length,v.works.population/2);i++)walk(i+routes.length,newcomers[i])
      const site=crewSite(v)
      if(site)for(const side of [-1,1]){
        const worker=resident('worker',side===1?'left':'right','hammer',Math.floor(t*11+side),level)
        local(worker,site.x+side*site.offset,site.y)
      }
      const repair=v.works.defense?.repair?.site
      if(repair){
        const {x,y}=defenseSites[repair]
        for(const side of [-1,1]){
          const dx=isGate(repair)?(repair==='east'?-16:16):side*24
          const worker=resident('worker',dx>0?'left':'right','hammer',Math.floor(t*11+side),level)
          local(worker,x+dx,y+(isGate(repair)?side*16:5))
        }
      }
    }
    if(built&&!finished)for(const side of [-1,1]){
      const d=max(0,1-elapsed/80)
      const worker=resident('worker',side===1?'left':'right',d?'walk':'hammer',Math.floor(t*11+side),level)
      local(worker,plot.x+side*(35+d*6),plot.y+5+d*45)
    }
    for(const p of this.terrain.props){
      if(p.y<100||p.y>558||p.x<164||p.x>921)continue
      if(clearLot(v,p))continue
      cover(p.x+':'+p.y,p.art,p.x,p.y,p.art.width,p.art.height-p.oy)
    }
    if(v.works)this.construction.draw(v,tick,cover)
    for(const p of plots){
      let art=crop(p.sheet,p.index)
      if(!art){
        const fallback=canvas(200,135)
        streetHome(fallback,p.kind,100,134,t)
        art=fallback.canvas
      }
      cover(p.kind+p.x,p.kind==='hall'?weathered(v,'hall',art):art,p.x,p.y,p.width,0,true)
    }
    if(built&&towerArt){
      const w=towerArt.width*126/towerArt.height
      if(finished){
        cover('watch',weathered(v,'tower',towerArt),plot.x,plot.y,w,0,true)
        if(v.works?.defense?.hp.tower!==0){
          const firing=v.bolt&&tick-v.bolt.tick<19
          const archer=resident('archer','right',firing?'shoot':'idle',Math.floor(t*10),level,true)
          put(archer.texture,plot.x+1,plot.y-69,archer.texture.width*archer.scale,.75,plot.y+.5)
        }
      }else{
        // Raise the actual finished masonry behind the scaffolding in courses.
        const rows=round(towerArt.height*min(1,Math.ceil(progress*24)/22))
        if(rows>0){
          const course=this.course??=canvas(towerArt.width,towerArt.height)
          if(rows!==this.rows){
            this.rows=rows
            const y=towerArt.height-rows
            course.clearRect(0,0,course.canvas.width,course.canvas.height)
            course.drawImage(towerArt,0,y,towerArt.width,rows,0,y,course.canvas.width,rows)
            Texture.from(course.canvas).source.update()
          }
          cover('rising',course.canvas,plot.x,plot.y,w,0,true)
        }
      }
    }
    if(!finished||!towerArt){
      if(built)cover('frame',this.watch.canvas,plot.x,plot.y,100,51,true)
      else put(this.watch.canvas,plot.x,plot.y+17,100,1,plot.y-22,true)
    }
    const nearRail=crop('river',6+this.terrain.span)
    if(nearRail)cover('bridge-rail',nearRail,bridge.x,bridge.y+bridge.halfWidth,136,55,true)
    const bed=(layer:Sprite,site:Vec,stage:number,w:number)=>{
      const farm=farmLayers(stage)
      layer.visible=!!farm
      if(!farm)return
      const seam=site.y-farm.rail.height*w/farm.rail.width
      put(layer===this.orchard?weathered(v,'farm',farm.bed):farm.bed,site.x,seam,w,1,0,true,false,layer)
      put(farm.rail,site.x,seam,w,0,site.y,true)
    }
    bed(this.crops,field,this.terrain.crop,141)
    this.orchard.visible=false
    if(hasSite(v,'farm')){
      const job=v.works!.current
      const stage=job?.kind==='farm'?Number(tick>(job.start+job.end)/2):2
      bed(this.orchard,farmSite,stage,farmSite.width)
    }
    const standard=crop('paving',4)
    if(standard)cover('standard',standard,flag.x,flag.y,33,0,true)
    else cover('standard',this.flag.canvas,flag.x,flag.y,48,7)
    if(v.tech.includes('ember')||step>=2){
      const lamp=crop('paving',5)
      for(const [x,y] of lamps){
        if(v.wallProgress&&x===712)continue
        if(lamp)cover('lamp'+x,lamp,x,y,13,0,true)
        else cover('lamp'+x,this.lamp.canvas,x,y,28,4)
      }
    }
    put(this.effects.canvas,519,556,650,1,700)
    const w=v.works
    if(w?.defense){
      this.defense??=new DefenseArt()
      this.defense.draw(v,tick,quiet,giant,put,creatures)
    }else if(w&&(w.sieger!==undefined||w.repairAt!==undefined)){
      const key=[w.gateHp,giant,w.repairAt===undefined?'':Math.ceil((w.repairAt-tick)/60)].join('/')
      if(this.gateKey!==key){
        gateGauge(this.gate,w,giant,tick)
        Texture.from(this.gate.canvas).source.update()
        this.gateKey=key
      }
      put(this.gate.canvas,bridge.x-3,bridge.y-78,104,1,710,true)
    }
  }
}
