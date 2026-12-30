import { clamp, dist2, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { canvas, oval, rect, type Brush } from './art'
import { deadKing, ranger } from './regaliaArt'
import { walkingCity } from './walkingCity'
import { brokenShell, dragon, egg, warming } from './wildheartArt'

const lifetime = { veyr: 4, nyx: 3, vesper: 22, mountain: 40, hatch: 9 }
type Legend = keyof typeof lifetime
export type Defeat = Exclude<Legend, 'hatch'>
type LastPose = Vec & { tick: number; dir: number }
type Moment = LastPose & { kind: Legend; consumed?: number }
const unit = (x: number) => clamp(x,0,1)
const gold = '#ffca57', spark = '#fffac7', ash = '#553446'

// Fragments travel in shallow arcs and settle on the ground. The same
// piece keeps its position when the camera changes or a frame is skipped.
function scatter(g: Brush, age: number, radius: number, colors: string[], count: number) {
  if(age<0 || age>1.1)return
  g.save()
  g.globalAlpha*=unit((1.1-age)*3)
  for(let i=0; i<count; i++){
    const angle=i*2.39996, t=unit(age*(1.2+i%6*.29))
    const r=radius*(.46+.53*(i*37%23)/22)*t
    const x=Math.cos(angle)*r, y=Math.sin(angle)*r*.36
    const lift=radius*(.2+(i%9)*.062)*4*t*(1-t)
    const size=2+i%5
    rect(g,colors[i%colors.length],x,y-lift,size,size)
    if(i%4===1 && t<1)rect(g,spark,x,y-lift,size,2)
  }
  g.restore()
}

// The crown has fallen to the ground. Keep Nyx in her hood and capture
// the archer's own recoil pose once for the strips below.
let fallenRanger: HTMLCanvasElement | undefined
function nyx() {
  if (!fallenRanger) {
    const g = canvas(48,32)
    g.translate(24,27)
    ranger(g,{dir:0,moving:false,time:0,quiet:true,pose:'recoil'})
    fallenRanger = g.canvas
  }
  return fallenRanger
}

// The visor and cloak split into strips along the live sprite's pixel rows.
// The cut edge ignites, then the split pieces drift apart in the updraft.
function dissolve(g: Brush, age: number, king: boolean) {
  const sprite=king?deadKing():nyx(), scale=king?2.46:1
  const color=king?'#b17cff':'#ff5074', light=king?'#61fffa':gold
  const fall=unit(age/.32)
  oval(g,'#1e132b7c',0,1,king?27:16,5)
  if(age<1.35){
    g.save()
    g.translate(-12*fall,king?-6:0)
    g.rotate(-.25*fall)
    g.scale(scale,scale)
    const half=sprite.width/2, feet=king?sprite.height:27
    for(let i=0;i<sprite.height;i+=2){
      const t=unit((age-.18-i*.012)/.64)
      if(t===1)continue
      const x=t*(Math.sin(i*19)*17+7), y=(i-feet)*(1-.46*fall)-t*t*39
      const h=Math.min(2,sprite.height-i)
      g.save()
      g.globalAlpha*=1-t
      g.drawImage(sprite,0,i,sprite.width,h,x-half,y,sprite.width,h)
      if(t>0)rect(g,i%4?color:light,x-half*.65,y,half*1.3,1)
      g.restore()
    }
    g.restore()
    scatter(g,age-.18,king?78:46,[color,light,ash,spark],30)
  }
  if(age>.28)for(let i=0;i<23;i++){
    const u=unit((age-.28)*2.6)
    const x=Math.sin(i*2.4)*42*u,y=Math.cos(i*2.4)*u*14
    rect(g,ash,x,y,6,3)
    if(i%3===1)rect(g,color,x+2,y,3,1)
  }
}

// The three towers break free of the deck as the knees buckle. Crop
// from the live fortress sheet to keep its pennants, mounts and tusks.
function topple(g: Brush, age: number) {
  const city=walkingCity(0,false,true).source.resource as HTMLCanvasElement
  const fall=unit(age/.62)**2, bounce=Math.sin(unit((age-.62)/.28)*Math.PI)
  g.save()
  g.scale(2.27,2.27)
  oval(g,'#29182974',-6,1,45,8)
  g.save()
  g.translate(4*fall,12*fall-2*bounce)
  g.rotate(.19*fall)
  g.drawImage(city,0,30,96,38-11*fall,-48,-36,96,38-11*fall)
  g.restore()
  for(const [i,[x,w,dx,dy]] of [[0,22,-39,42],[22,19,-9,54],[41,19,53,43]].entries()){
    const t=unit((age-.12-i*.07)/(.91+i*.08))
    const center=x+w/2
    if(t>.88)oval(g,'#29182974',center-48+dx,dy-40,17,4)
    g.save()
    const bounce=Math.sin(unit((age-1.03-i*.15)/.27)*Math.PI)
    g.translate(center-48+dx*t,-49+dy*t*t-12*Math.sin(Math.PI*t)-bounce*3)
    g.rotate(t*(i===0?-1.9:i===1?1.3:2.3))
    g.drawImage(city,x,0,w,30,-w/2,-17,w,30)
    g.restore()
  }
  g.restore()
  scatter(g,age-.52,143,[ash,'#c19066','#b9502a','#e7be87',gold],64)
  scatter(g,age-1.04,98,['#281a34','#894141',ash,'#e1b375'],34)
}

function land(g: Brush, age: number) {
  const t=unit(age/.54), rebound=Math.sin(unit((age-.54)/.31)*Math.PI)
  const pose=dragon(false,Math.round(t*6),t<.56,t===1)
  oval(g,'#36172d80',0,2,48+26*t,10)
  g.save()
  g.translate(9*t, -26+27*t*t-8*rebound)
  g.rotate(t===1?.08:.44*t)
  g.scale(2,2)
  g.drawImage(pose,-52,-72)
  g.restore()
  scatter(g,age-.5,111,['#e73830','#9b334a',gold,spark],58)
  if(age>.54 && age<2.5)for(let i=0;i<21;i++){
    const progress=unit((age-.54)*(1+i%3*.33)/1.96)
    const x=Math.sin(i*1.3)*93+progress*13,y=7-84*progress
    rect(g,i%2?gold:'#ff943e',x,y,4*(1-progress),8*(1-progress))
  }
}

function hatch(g: Brush, age: number) {
  // The egg hangs for one last knock. Even a sudden hatch in Vesper's
  // breath gets the whole crack, regardless of its previous heat.
  const knock = unit(age / .12), swell = 1.62 + .24 * Math.sin(knock * Math.PI)
  if (age < .62) {
    g.save()
    g.globalAlpha *= unit((.62-age)*2.5)
    const glow = g.createRadialGradient(0,-32,1,0,-32,48)
    glow.addColorStop(0,spark)
    glow.addColorStop(.42,'#ffbd5366')
    glow.addColorStop(1,'#ffcd4400')
    g.fillStyle=glow
    g.fillRect(-48,-80,96,96)
    g.restore()
  }
  if (knock < 1) {
    g.save()
    g.translate(0,-30-4*knock)
    g.scale(swell,swell)
    g.translate(-12,-15)
    g.drawImage(egg(),0,0)
    warming(g,1,age*60)
    g.restore()
    return
  }
  // The lower cup lands first, leaving the two high shards in the updraft.
  for (const [i, piece] of brokenShell().entries()) {
    const side = i%2 ? 1 : -1, high = i < 2
    const flight = [.8,.68,.48,.57][i]
    const t = unit((age-.12)/flight)
    const bounce = Math.sin(Math.PI*unit((age-.12-flight)/.18))
    const x = high ? 12+side*4 : 12+side*5, y = high ? 9 : 21
    const landX = [-62,72,-11,32][i], landY = [-7,-11,5,9][i]
    const arc = (high?48:14)*4*t*(1-t)
    g.save()
    g.translate((x-12)*swell*(1-t)+landX*t,
      (-34+(y-15)*swell)*(1-t)+landY*t-arc-4*bounce)
    g.rotate(side*t*(high?3.7:1.26))
    g.scale(swell-.55*t,swell-.55*t)
    g.drawImage(piece,-x,-y)
    g.restore()
  }
  scatter(g,age-.12,48,[gold,spark,'#7b203f','#ff9051'],13)
}

export class LegendMoments {
  private seen = new Map<Legend,LastPose>()
  private moments:Moment[]=[]
  private stage?:string
  private tick=-1
  private round=-1
  private at=0

  clear(){
    this.seen.clear()
    this.moments=[]
    this.stage=undefined
    this.tick=-1
  }

  add(f:Frame,now:number){
    const b=f.basin, j=b?.journey
    if(!b || !j){if(this.tick>=0)this.clear();return}
    if(f.round!==this.round || f.tick<this.tick || f.tick-this.tick>30)this.clear()
    if(f.tick===this.tick)return
    this.round=f.round
    this.tick=f.tick
    this.at=now
    const {regalia:r,dragon:d}=j, mountain=b.frontier?.horde?.mountain
    // A body may vanish from projected frames in fog. Only the loss of
    // its role confirms a defeat, and only at a recently seen position.
    let heard: Defeat | undefined
    const observe=(kind:Defeat,alive:boolean,actor?:Vec & {dir:number})=>{
      if(alive){
        if(actor && visibility(f,0,actor)===2)
          this.seen.set(kind,{tick:f.tick,x:actor.x,y:actor.y,dir:actor.dir})
        return
      }
      const p=this.seen.get(kind)
      if(p && f.tick-p.tick<=12 && visibility(f,0,p)===2){
        this.moments.push({...p,kind,tick:f.tick})
        if(dist2(p,f.heroes[0])<560**2)heard=kind
      }
      this.seen.delete(kind)
    }
    const mob=(id?:number)=>id===undefined?undefined:b.creatures.find(m=>m.id===id)
    observe('veyr',r.holder==='king',mob(r.mob))
    observe('nyx',!!r.rivalPosition,r.rivalPosition)
    observe('vesper',d.mother!==undefined,mob(d.mother))
    observe('mountain',mountain!==undefined,mob(mountain))
    if(this.stage==='carried' && d.stage==='hatched' && visibility(f,0,d.egg)===2)
      this.moments.push({x:d.egg.x+30,y:d.egg.y,dir:0,tick:d.changed,kind:'hatch'})
    this.stage=d.stage
    if(this.moments.length)this.moments=this.moments.filter(m=>{
      // Let Vesper land even when a rite immediately claims her remains.
      // Once the bones move, the old body must no longer occupy the field.
      if(m.kind==='vesper' && j.afterlife && !j.afterlife.graves.some(g=>g.vesper))
        m.consumed??=Math.max(f.tick,m.tick+39)
      return f.tick-m.tick<lifetime[m.kind]*60 && (m.consumed===undefined||f.tick-m.consumed<19)
    })
    return heard
  }

  // The camera jolts when the body lands, not at the killing blow.
  landing(f:Frame,now:number) {
    for(const m of this.moments){
      if(m.kind!=='mountain' && m.kind!=='vesper')continue
      const age=(f.tick-m.tick)/60+clamp((now-this.at)/1000,0,.045)
      const t=age-(m.kind==='mountain'?.62:.54)
      if(t<0 || t>.28 || dist2(m,f.heroes[0])>560**2)continue
      return Math.cos(67*t)*(1-t/.28)**2*(m.kind==='mountain'?9:6)
    }
    return 0
  }

  draw(g:Brush,f:Frame,screen:(p:Vec)=>Vec,z:number,now:number,reduced:boolean){
    if(!this.moments.length)return
    const h=screen(f.heroes[0])
    for(const m of this.moments){
      if(visibility(f,0,m)!==2)continue
      const p=screen(m)
      if(p.x< -180*z || p.x>innerWidth+180*z || p.y< -140*z || p.y>innerHeight+210*z)continue
      const age=(f.tick-m.tick)/60+clamp((now-this.at)/1000,0,.045)
      const large=m.kind==='mountain'||m.kind==='vesper'
      const overlap=m.kind!=='hatch' && Math.abs(h.x-p.x)<(large?130:43)*z && Math.abs(h.y-p.y)<(large?110:55)*z
      const elapsed=reduced?2.7:age
      g.save()
      g.globalAlpha*=unit((lifetime[m.kind]-age)/1.2)*(overlap?.36:1-.38*unit(elapsed-1.1))
      if(m.consumed!==undefined)g.globalAlpha*=unit(1-(f.tick-m.consumed)/19)
      g.imageSmoothingEnabled=false
      g.translate(Math.round(p.x),Math.round(p.y))
      g.scale(Math.cos(m.dir)<0?-z:z,z)
      switch(m.kind){
        case 'veyr': case 'nyx': dissolve(g,elapsed,m.kind==='veyr');break
        case 'vesper': land(g,elapsed);break
        case 'mountain': topple(g,elapsed);break
        case 'hatch': hatch(g,elapsed);break
      }
      g.restore()
    }
  }
}
