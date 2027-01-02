import { say, zh } from '../i18n'
import { propSheets } from './starDistrict'
import { waypoint } from '../game/map'
import { TILT, dist2, type Frame, type Vec } from '../game/model'
import { harvest, type Deposit, type Raw } from '../game/riches'
import { visibility } from '../game/vision'
import { wildPlaces } from '../game/wilderness'
import { canvas, rect, oval, stamp, type Brush } from './art'
import { townName } from './frontierText'
import { region, locality } from './regions'
import { goodColor, goodName } from './wealthNames'
import { gait } from './fieldPose'
import { person, type Job } from './frontierPeople'

const ink='#231c35',dark='#603447',wood='#b46b36',light='#ffbd64',gold='#ffcc54',white='#fffde2'
const sheets=new Map<Raw,HTMLCanvasElement>()
const oreColors:Record<Raw,string>={
  glass:'#2366b6',spores:'#177769',storm:'#6436ab',fruit:'#ad2749',timber:'#873f28',steel:'#c65a28'
}
const glint=(g:Brush,x:number,y:number,c:string,r:number)=>{
  rect(g,c,x-1,y-r,3,r*2+1)
  rect(g,c,x-r,y-1,r*2+1,3)
  rect(g,white,x-1,y-1,3,3)
}
function artwork(id:Raw){
  const prev=sheets.get(id)
  if(prev)return prev
  const g=canvas(90,84),deep=oreColors[id],c=goodColor(id)
  g.translate(45,63)
  const box=(x:number,y:number,w:number,h:number,ch:string)=>rect(g,ch,x,y,w,h)
  const post=(x:number,y:number,h:number)=>{
    box(x-1,y-h-1,6,h+2,ink)
    box(x,y-h,4,h,wood)
    box(x,y-h,1,h,light)
    box(x-1,y-h+2,6,2,dark)
  }
  oval(g,'#21132062',0,0,34,11)
  oval(g,'#45212b3d',0,4,38,9)
  for(let i=0;i<23;i++){
    const x=Math.sin(i*124)*36,y=Math.cos(i*124)*12
    box(x,y,3+i%3,2,i%3===0?'#fff9b879':'#3f303962')
  }
  if(id==='timber'){
    // The split ends of the logs face the path, saw still buried in the stump.
    for(const [x,y] of [[-24,-2],[-13,-2],[-18,-10],[-7,-10],[-13,-18]]){
      for(let k=22;k>=0;k--){
        oval(g,ink,x+k,y-k*.45,6,5)
        oval(g,k===0?light:dark,x+k,y-k*.45,5,4)
        box(x+k,y-k*.45-3,1,2,wood)
      }
      oval(g,wood,x,y,3,2)
      box(x-1,y,3,1,light)
    }
    post(18,5,14)
    box(12,-7,15,13,ink)
    box(13,-7,13,12,wood)
    box(14,-7,2,11,light)
    oval(g,ink,19,-7,8,4)
    oval(g,light,19,-7,7,3)
    for(let i=0;i<18;i++){
      box(16+i,-7-i,1,5,ink)
      if(i>0&&i<17)box(16+i,-6-i,1,3,'#e0f6ff')
    }
    box(30,-26,7,6,dark)
    box(31,-25,5,2,light)
  }else if(id==='fruit'){
    for(const [x,y,s] of [[14,-5,14],[-11,0,19]]){
      post(x-2,y,s+9)
      for(const [dx,dy] of [[0,-9],[-8,0],[8,1],[0,7]]){
        const xx=x+dx,yy=y-s-7+dy
        oval(g,'#532341',xx,yy,s-5,s-8)
        oval(g,'#b63655',xx,yy-2,s-6,s-9)
        oval(g,'#f77687',xx,yy-4,s-7,s-10)
        box(xx-5,yy-8,6,2,'#ffc3aa')
        box(xx-6,yy,4,4,deep)
        box(xx-5,yy,3,3,light)
        box(xx-5,yy,1,2,white)
        box(xx-6,yy-1,3,1,'#58653c')
      }
    }
  }else if(id==='spores'){
    for(const [x,y,r] of [[-19,-5,9],[12,-3,13],[-6,0,17],[18,6,8],[-22,6,6]]){
      const h=y-1.7*r
      oval(g,ink,x,y-r,4,r+2)
      oval(g,'#c2faca',x,y-r,3,r+1)
      oval(g,ink,x,h,r,r*.59)
      oval(g,'#854dbd',x,h-2,r-1,r*.52)
      oval(g,deep,x,h-4,r-2,r*.39)
      oval(g,c,x,h-5,r-3,r*.36)
      oval(g,white,x-r*.33,h-6,2,1)
      for(let j=-1;j<=1;j++)box(x+j*r*.52,h+2-Math.abs(j),2,2,c)
    }
  }else{
    for(let i=0;i<7;i++){
      const x=8*i-26,y=-3-i*3%8
      oval(g,ink,x,y,10,8)
      oval(g,'#554667',x,y-1,9,6)
      box(x-6,y-6,9,2,'#94879e')
    }
    if(id==='steel'){
      post(-19,-5,40)
      box(-22,-47,35,6,ink)
      box(-21,-46,33,4,wood)
      box(-21,-46,33,1,light)
      for(let i=0;i<15;i++)box(-15+i,-30-i,2,3,wood)
      box(6,-43,2,21,dark)
      box(0,-27,14,10,ink)
      box(1,-26,12,8,wood)
      box(1,-26,12,2,gold)
      box(1,-22,12,1,light)
    }
    for(const [x,r,tilt] of [[-12,24,-.33],[3,41,.04],[15,30,.34],[-3,15,-.2]]){
      const height=id==='steel'?r*.39:r
      for(let i=0;i<height;i++){
        const w=Math.min(Math.round(height-i),Math.ceil(r/6)),xx=x+tilt*i
        box(xx-w-1,-i,2*w+3,2,ink)
        box(xx-w,-i,2*w+1,1,deep)
        box(xx-w,-i,w,1,c)
        box(xx-w,-i,1,1,white)
      }
    }
    if(id==='storm'){
      for(let i=0;i<8;i++){
        box(2-i,-28+i,4,1,white)
        box(3-i,-20+i,4,1,white)
      }
      box(-6,-21,13,2,white)
    }
  }
  if(id!=='timber'){
    box(10,0,19,10,ink)
    box(11,1,17,8,wood)
    for(let k=0;k<4;k++)box(11+k*5,1,2,8,dark)
    for(let k=0;k<5;k++){
      oval(g,deep,12+k*3,-k%2*3,3,3)
      oval(g,c,12+k*3,-1-k%2*3,2,2)
    }
    box(9,1,21,2,light)
    box(10,6,19,1,light)
  }
  sheets.set(id,g.canvas)
  return g.canvas
}
const jobs:Record<Raw,Job>={fruit:'grocer',spores:'farmer',timber:'logger',steel:'smith',glass:'smith',storm:'smith'}
function porter(g:Brush,s:Deposit,time:number,quiet:boolean){
  const x=s.worker.x,y=s.worker.y*TILT,c=goodColor(s.good)
  const target=s.via&&!!s.crossed===s.returning?s.via:s.returning?s.gate:s
  const dir=target.x<x?-1:1
  const frozen=s.sealed!==undefined,working=s.wait>0&&!frozen
  const moving=!frozen&&!working&&dist2(s.worker,target)>2**2
  const job=jobs[s.good],gather=job==='grocer'||job==='farmer'
  const frame=working&&!quiet?Math.floor((142-s.wait)*8/21)&7:
    gait('builder',s.town+s.good.length,time*1000/60,moving,quiet||frozen)
  const carried=s.load&&(job==='logger'||job==='grocer')
  const pose=working?(gather?'greet':'work'):carried?'loaded':!moving?'idle':s.returning&&!s.load?'flee':'walk'
  g.save()
  g.translate(Math.round(x),Math.round(y))
  g.scale(dir,1)
  // Woodcutters and fruit pickers carry their own harvest. A pack
  // keeps glass, spores, storm crystals and steel distinct on the road.
  if(s.load&&!carried){
    const lift=moving&&frame%4===2?-1:0
    oval(g,ink,-10,-14+lift,5,4)
    oval(g,oreColors[s.good],-10,-14+lift,4,3)
    rect(g,c,-12,-16+lift,4,3)
    stamp(g,['kkkkkkkkkk','kttttttttk','kbmmmbmmmk','kbmmmbmmmk','kbmmmbmmmk','.ktttttttk','.kkkkkkkkk'],
      -15,-13+lift,{k:ink,t:light,b:dark,m:wood})
  }
  person(g,job,pose,carried&&!moving?0:frame,job==='smith'?'pick':undefined)
  if(working&&gather){
    const y=-14+Math.round(2*Math.sin(frame*Math.PI/4))
    oval(g,ink,10,y,3,3)
    oval(g,c,10,y,2,2)
    rect(g,white,9,y-1,1,1)
  }
  if(frozen){
    g.scale(1.65,1.65)
    stamp(g,[
      '.......cwwc......','.....ccweewcc....','...ccweeeeeewcc..',
      '..cweeeeeeeeeewc.','.cweeeeeeeeeeeec.','.ceeeeeeeeeeeeeec',
      '.ceeeeeeeeeeweeec','.ceeeeeeeeeweeeec','.ceeeeeeeeweeeeec',
      '.ceeeweeeeeeeeeec','.ceeweeeeeeeeeeec','.ceweeeeeeeeeeeec',
      '.ceeeeeeeeeeeeeec','.ceeeeeeeeeeeeeec','.ceeeeeeeeeeeeeec',
      '.ceeeeeeeeeeeeeec','..cwweeeeeeeewwc.','...ccccwwwwccc...'
    ],-9,-17,{c:'#79ebff',e:'#23d6ff5e',w:white})
  }
  g.restore()
}
function guidance(f:Frame){
  const h=f.heroes[0],j=f.basin?.journey,w=j?.wealth,r=w?.riches
  if(!r||!j||!w||!h.hp||h.back||w.trial&&w.trial!=='treasure')return
  const a=r.fletcher
  if(a&&j.relic?.bow.holder==='you'){
    const t=f.basin!.frontier!.towns[a.town]
    if(t&&dist2(h,t)>265**2)return {to:t,color:'#8ef8ff',text:say('Teach the fletcher at ','向制箭师传授冰川弓艺 · ')+townName(t)}
  }
  if(j.hoard.worn.familiar==='magpie'){
    const sites=wildPlaces()
    const first=r.caches.map(q=>sites[q.wild]).sort((a,b)=>dist2(a,h)-dist2(b,h))[0]
    if(first&&dist2(first,h)>165**2)return {to:first,color:gold,text:say('The magpie scents buried treasure','喜鹊嗅到了宝藏')}
  }
}
export function richesPaint(g:Brush,f:Frame,time:number,quiet:boolean){
  const v=f.basin,j=v?.journey,r=j?.wealth?.riches
  if(!r||!j||!v)return
  const m=g.getTransform()
  const visible=(p:Vec)=>{
    const x=m.a*p.x+m.e,y=m.d*p.y*TILT+m.f,b=Math.abs(m.a)*150
    return x>=-b&&y>=-b&&x<=g.canvas.width+b&&y<=g.canvas.height+b
  }
  const tick=quiet?0:time
  for(const s of r.fields){
    const seen=visible(s)&&visibility(f,0,s)
    if(seen){
      if(v.starAge&&propSheets[2]&&dist2(s,v.starAge)<660**2){
        g.save()
        g.imageSmoothingEnabled=true
        g.drawImage(propSheets[2],s.x-54,s.y*TILT-76,108,108)
        g.restore()
      }else g.drawImage(artwork(s.good),Math.round(s.x)-90,Math.round(s.y*TILT)-126,180,168)
      if(seen===2){
        const c=goodColor(s.good)
        for(let k=0;k<4;k++){
          const u=(tick/98+k*.25)%1
          glint(g,s.x+43*Math.sin(k*4+u),s.y*TILT-19-u*77,c,Math.round(4*Math.sin(u*Math.PI)))
        }
      }
    }
    if(visible(s.worker)&&visibility(f,0,s.worker)===2){
      porter(g,s,tick,quiet)
      if(!quiet&&s.freed!==undefined&&f.tick>=s.freed&&f.tick-s.freed<63){
        const u=(f.tick-s.freed)/63
        for(let i=0;i<14;i++){
          const x=s.x+u*94*Math.cos(i*2.4)
          const y=s.y*TILT+u*58*Math.sin(i*2.4)-290*u*(1-u)
          glint(g,x,y,'#79ebff',Math.round((1-u)*8))
        }
      }
    }
  }
  const places=wildPlaces()
  for(const q of r.caches){
    const p=places[q.wild]
    if(!p||!visible(p)||v.wilderness?.[q.wild]?.owner===0||visibility(f,0,p)!==2)continue
    const color=q.rare?gold:q.rich?'#a587ff':'#69e4ff'
    const x=p.x,y=p.y*TILT,h=q.rare?120:q.rich?88:66
    const beam=g.createLinearGradient(x,y-h,x,y)
    beam.addColorStop(0,color+'00')
    beam.addColorStop(.74,color+'62')
    beam.addColorStop(1,color+'00')
    g.fillStyle=beam
    g.fillRect(x-21,y-h,42,h)
    g.fillRect(x-8,y-h,16,h)
    for(let i=0;i<(q.rare?9:4);i++){
      const a=tick*.02+i*2.4
      glint(g,x+Math.sin(a)*39,y-(tick+i*13)%h,color,3+Math.round(Math.sin(a)*2))
    }
    g.save()
    g.translate(x,Math.round(y-63+3*Math.sin(tick*.08)))
    g.scale(2,2)
    stamp(g,q.rare?['.....#.....','#...#w#...#','#g.#wgw#..#','#ggggggggg#','.#gghghgg#.','.#wwwwwww#.','..#######..']:
      ['...#...','..#w#..','.#wgg#.','#wghgg#','.#ggg#.','..#g#..','...#...'],q.rare?-5:-3,-4,{'#':ink,w:white,g:color,h:goodColor(harvest[region(p.x,p.y)])})
    g.restore()
  }
  const arrow=guidance(f),h=f.heroes[0]
  if(arrow&&visible(h)){
    const p=waypoint(h,arrow.to,v.freeze,j.walking?.breaches)
    g.save()
    g.translate(h.x,h.y*TILT-9)
    g.rotate(Math.atan2((p.y-h.y)*TILT,p.x-h.x))
    g.translate(68+Math.cos(tick*.07)*3,0)
    g.scale(2,2)
    stamp(g,['##.......','#w##.....','.#ww##...','..#wwg##.','...#wggg#','..#wwg##.','.#ww##...','#w##.....','##.......'],0,-4,{'#':ink,w:white,g:arrow.color})
    g.restore()
  }
}
export function richesHint(f:Frame):string[]|undefined{
  const v=f.basin,r=v?.journey?.wealth?.riches,h=f.heroes[0]
  if(!r||!v)return
  for(const q of r.caches){
    const p=wildPlaces()[q.wild]
    if(p&&v.wilderness?.[q.wild]?.owner===1&&dist2(p,h)<285**2&&visibility(f,0,p)===2)
      return [say('Raided chest','遭劫的宝箱'),say('Step closer to collect the gear left behind','靠近即可收下剩余装备')]
    if(p&&v.wilderness?.[q.wild]?.owner===-1&&dist2(p,h)<285**2&&visibility(f,0,p)===2)
      return [locality(p,zh)+' · '+(q.rare?say('Legendary cache','传说宝箱'):q.rich?say('Enchanted cache','魔法宝箱'):say('Cache','宝箱')),
        r.fields.some(s=>s.sealed===q.wild)?say('Stand by the chest to free the frozen miner','在宝箱旁驻留，解救被冰封的矿工'):
        say('Stand beside the chest to open it','在宝箱旁驻留即可开启')]
  }
  const arrow=guidance(f)
  if(arrow)return [arrow.text,arrow.color===gold?say('Follow the golden arrow','跟随金色箭头'):say('Follow the blue arrow','跟随蓝色箭头')]
  for(const s of r.fields)if(dist2(h,s)<188**2&&visibility(f,0,s)===2){
    const t=v.frontier!.towns[s.town]
    if(s.sealed!==undefined)return [goodName(s.good)+' · '+say('Open the chest to free the miner','打开宝箱，解救被冰封的矿工')]
    if((s.pickedUntil??0)>f.tick){
      const left=Math.ceil((s.pickedUntil!-f.tick)/60)
      return [goodName(s.good),say('Gather again in '+left+'s',left+' 秒后可再采集')]
    }
    return [locality(s,zh)+' · '+goodName(s.good)+' → '+townName(t),t.danger?say('Workers have fled the fighting','工人已撤离战场'):
      s.load?say('A shipment is on the way','货物正在运送中'):say('Workers gather here','工人在此采集')]
  }
}
