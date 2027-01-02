import type { StarAge } from '../game/starAge'
import { farmSite, hasSite, workSites } from '../game/starStreet'
import { ramparts, wallTree } from '../game/starWalls'
import { gateSite, gateBlow, gateMax, stockpile, type StarWorks, type WorkKind } from '../game/starWorks'
import { operating } from '../game/starDefense'
import { say } from '../i18n'
import type { Vec } from '../game/model'
import { canvas, oval, rect, type Brush } from './art'
import { crop, scaffold } from './moonArt'
import { drawStarWalls } from './starWalls'
import { weathered } from './starDefenseArt'

const {min,max,floor,round,sin,cos,PI}=Math
type Cover=Parameters<typeof drawStarWalls>[0]
export function clearLot(v:StarAge,p:Vec){
  if(!v.works)return false
  if(hasSite(v,'wall')&&wallTree(p))return true
  if(hasSite(v,'farm')&&p.x>215&&p.x<330&&p.y>=450&&p.y<=500)return true
  return workSites.some(s=>hasSite(v,s.kind)&&Math.abs(p.x-s.x)<s.w+28&&p.y>s.y-68&&p.y<s.y+60)
}

export function projectArt(kind:WorkKind,era:1|2){
  const site=workSites.find(p=>p.kind===kind)
  if(site)return crop('works',site.index+(era-1)*3)
  if(kind==='tower')return crop('watch',era-1)
  if(kind==='farm')return crop('river',11)
  if(kind==='wall'){
    // Sample the real parapet and a tower at the south gate.
    const g=canvas(212,150)
    drawStarWalls((_,art,x,y,width,bottom)=>{
      if(y<480||x>487||x+width*.5<327)return
      const h=width*art.height/art.width
      g.drawImage(art,(x-329-width*.5)*2,135+(y-526-h+bottom*width/art.width)*2,width*2,h*2)
    },1,era)
    return g.canvas
  }
}

// Render the masonry in courses. Keep the construction canvas immutable
// between courses so an occupied building can reuse its cutaway texture.
const piles=new Map<number,HTMLCanvasElement>()
function supplies(count:number){
  const n=min(3,Math.ceil(count/4))
  let art=piles.get(n)
  if(!art){
    const g=canvas(64,50)
    oval(g,'#44212566',32,45,31,5)
    for(const [x,y] of [[4,25],[33,25],[19,5]].slice(0,n)){
      rect(g,'#301c30',x,y,28,22)
      rect(g,'#925125',x+2,y+2,24,18)
      for(let j=0;j<4;j++){
        rect(g,j%2?'#c18144':'#e49b46',x+3+j*6,y+5,4,14)
        rect(g,'#703220',x+6+j*6,y+5,1,12)
      }
      for(const d of [1,17]){
        rect(g,'#a5532b',x+1,y+d,26,3)
        rect(g,'#ffce71',x+1,y+d,24,1)
      }
      for(let i=0;i<18;i++)rect(g,'#ffd078',x+4+i,y+16-floor(i*.7),4,2)
      for(const d of [3,22]){
        rect(g,'#49354c',x+d,y+1,3,20)
        rect(g,'#b7a49b',x+d,y+2,2,15)
        rect(g,'#ffe8a4',x+d,y+2,2,2)
      }
    }
    art=g.canvas
    piles.set(n,art)
  }
  return art
}

export class WorkArt{
  private course?:{key:string;image:HTMLCanvasElement}
  draw(v:StarAge,tick:number,cover:Cover){
    const w=v.works!
    if(w.kit>0)cover('stockpile',supplies(w.kit),stockpile.x,stockpile.y,28,0,true)
    if(hasSite(v,'wall'))drawStarWalls(cover,v.wallProgress??0,v.era,
      !!w.raiders.length||w.wallAt!==undefined&&tick-w.wallAt<130,tick,!w.gateHp,w.defense?.westHp===0,w.defense?.front,!!v.forts)
    for(const p of workSites){
      if(!hasSite(v,p.kind))continue
      const art=projectArt(p.kind,v.era)
      if(!art)continue
      const job=w.current
      if(job?.kind!==p.kind){
        cover(p.kind,weathered(v,p.kind,art),p.x,p.y,p.width,0,true)
        continue
      }
      const step=min(23,max(0,floor(24*(tick-job.start)/(job.end-job.start))))
      const key=p.kind+v.era+'/'+step
      if(this.course?.key!==key){
        const g=canvas(p.width*3,330)
        g.scale(3,3)
        g.translate(p.width/2,107)
        const h=p.width*art.height/art.width
        const rows=round(art.height*(step+1)/24)
        g.drawImage(art,0,art.height-rows,art.width,rows,-p.width/2,-h*rows/art.height,p.width,h*rows/art.height)
        g.scale(p.width/74,.84)
        scaffold(g,(step+1)/26,true)
        this.course={key,image:g.canvas}
      }
      cover('building-site',this.course.image,p.x,p.y,p.width,9,true)
    }
  }
}

export function crewSite(v:StarAge){
  const kind=v.works?.current?.kind
  if(!kind||kind==='tower')return
  if(kind==='farm')return {x:farmSite.x,y:farmSite.y+4,offset:39}
  if(kind==='wall'){
    const wall=ramparts[min(3,floor((v.wallProgress??0)*4))]
    const along=(wall.start+wall.gap[0])/2
    return wall.vertical?{x:wall.line+(wall.name==='east'?-26:26),y:along,offset:9}:
      {x:along,y:wall.line+8,offset:24}
  }
  const p=workSites.find(site=>site.kind===kind)!
  return {x:p.x,y:p.y+7,offset:round(p.width*.38)}
}

// Only put shadows on the ground. Sparkles, gate pulses and dust are on
// the dynamic pass, independent of the permanent street texture.
export function workShadows(g:Brush,v:StarAge){
  for(const p of workSites)if(hasSite(v,p.kind)){
    oval(g,'#2c213551',p.x+3,p.y-6,p.width*.52,9)
    oval(g,'#1c183951',p.x,p.y-3,p.width*.44,5)
  }
}

export function workFX(g:Brush,v:StarAge,tick:number){
  const w=v.works!,time=tick/60
  const crew=crewSite(v)
  if(crew)for(let i=0;i<10;i++){
    const t=(time*1.45+i*.31)%1
    const x=crew.x+(i%2?1:-1)*(crew.offset-6)+sin(i*4)*10*t,y=crew.y-2-18*t
    oval(g,'#eabd8d85',x,y,1+t*2,1+t)
    rect(g,'#ffedb1',x,y-3,1.5,1.5)
  }
  for(const p of workSites){
    if(!w.done.includes(p.kind)||p.kind==='barracks'||!operating(w,p.kind))continue
    for(let i=0;i<6;i++){
      const d=(time*.37+i*.17)%1,x=p.x+cos(i*3.65+time)*21,y=p.y-10-d*52
      rect(g,p.kind==='shrine'?'#78ffc9':'#e6a9ff',x,y,1.8,1.8)
      if(d>.3&&d<.55)rect(g,'#fffae8',x-1.5,y,5,1)
    }
  }
  // The two-sided defense trial draws attack, breach and repair effects at
  // the actual target, including buildings outside this east-facing canvas.
  if(w.defense)return
  if(w.wallAt!==undefined&&tick>=w.wallAt&&tick-w.wallAt<52){
    const f=(tick-w.wallAt)/52
    for(let i=0;i<70;i++){
      const a=i*.09,x=gateSite.x+cos(a)*102*f,y=gateSite.y+sin(a)*50*f
      rect(g,i%2?'#ffe8a7':'#83f8ff',x,y-5,2,2+5*(1-f))
    }
  }
  // Telegraph the blow on the actual ward. Shards fly away from the
  // point of contact, while the stone towers remain in place.
  const {x,y}=gateSite
  if(w.gateStrike && w.gateStrike-tick<54){
    const t=max(0,w.gateStrike-tick)/54
    for(const side of [-1,1])for(let i=0;i<6;i++){
      rect(g,i===0?'#fff1b6':'#ff8346',x+i,y-10+side*(t*28+i),2,2)
    }
  }
  if(w.gateHitAt!==undefined&&tick-w.gateHitAt<40){
    const f=(tick-w.gateHitAt)/40
    for(let i=0;i<30;i++){
      const r=(i%3+2)*(w.gateHp?7:13)*f
      const sx=x+cos(i*2.4)*r,sy=y-10+sin(i*2.4)*r*.65-10*sin(f*PI)
      rect(g,i%2?'#ff9a59':'#fff7cb',sx,sy,3-f*2,4-f*2)
    }
  }
  if(w.repairAt!==undefined){
    for(let i=0;i<9;i++){
      const a=(i/9+time*.47)%1
      rect(g,'#83ffef',x+6*sin(i*4+time),y+34-73*a,2,4)
    }
  }
}

// Shown above the bridge only during a siege and its recovery. One
// segment is exactly one blow, even when the camera is zoomed out.
export function gateGauge(g:Brush,w:StarWorks,giant:number,tick:number){
  const alert=w.gateHp<=gateBlow*2
  const repair=w.repairAt!==undefined
  const color=repair?'#83f0cf':alert?'#ff9a77':'#90e4ff'
  const caption=repair?say('Repairing','修复中'):!w.gateHp?say('Breached','已破门'):say('East ward','东门结界')
  const time=repair?Math.ceil((w.repairAt!-tick)/60)+'s':w.gateHp+'%'
  g.clearRect(0,0,312,102)
  g.beginPath()
  g.roundRect(2,2,308,98,16)
  g.fillStyle='#0e172af0'
  g.fill()
  g.strokeStyle=color+'b0'
  g.lineWidth=2
  g.stroke()
  g.font='bold 24px "Microsoft YaHei UI",sans-serif'
  g.textAlign='left'
  g.fillStyle='#fff2d9'
  g.fillText(caption,16,32)
  g.textAlign='right'
  g.fillStyle=color
  g.fillText(time,296,32)
  const n=gateMax/gateBlow
  for(let i=0;i<n;i++)rect(g,i*gateBlow<w.gateHp?color:'#4b4152',16+i*280/n,42,280/n-4,10)
  g.textAlign='left'
  g.font='bold 22px "Microsoft YaHei UI",sans-serif'
  g.fillStyle=repair?'#a3efe1':'#ffc79d'
  if(repair)g.fillText(say('Raid over','战斗结束'),16,84)
  else{
    g.fillText(say('Giant','攻城巨人'),16,84)
    rect(g,'#573040',120,70,175,10)
    rect(g,'#ff927c',120,70,175*giant,10)
  }
}
