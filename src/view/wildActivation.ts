import { clamp, dist2, TILT, type Frame, type Side } from '../game/model'
import type { WildPlace, WildState } from '../game/wilderness'
import { colors, darks, lights, rect, stamp, type Brush } from './art'
import { dragon } from './wildheartArt'
import { type kingdomBanner, playerPennant } from './townFlags'

const ink='#221935', light='#fffbd4', mint='#71ffe3', gold='#ffbd40'
const unit=(n:number)=>clamp(n,0,1)
const arc=(t:number)=>4*t*(1-t)

function glint(g:Brush,x:number,y:number,r:number,c:string) {
  rect(g,c,x-r,y-2,r*2,4)
  rect(g,c,x-2,y-r,4,r*2)
  rect(g,light,x-2,y-2,4,4)
}

// Water escapes from the two stone spouts, then surges on the well's
// first heal. Leave a smaller stream running while the well is active.
function well(g:Brush,tick:number,flow:number,age:number) {
  const surge=age<0?0:arc(unit(age/60))
  for(const sign of [-1,1]){
    for(let i=0;i<24*flow;i++){
      const t=i/24, x=sign*(31-28*t), y=-38+30*t-(20*flow+54*surge)*arc(t)
      rect(g,'#175d83',x-3,y-2,6,7)
      rect(g,(tick+48-i*2)%15<5?light:mint,x-2,y-2,4,4)
    }
    if(age<0)continue
    for(let i=0;i<9;i++){
      const t=(tick/31+i*.447)%1
      const x=sign*t*(17+i*3+surge*45), y=-7-(10+i*3+surge*57)*arc(t)
      rect(g,'#197d97',x-2,y-2,5,6)
      rect(g,mint,x-1,y-2,3,4)
    }
    if(surge>0)glint(g,sign*(48+age*.87),-16-age,8*surge,mint)
  }
}

function supplies(g:Brush,f:Frame,p:WildPlace,s:Side,age:number,d:WildState) {
  const w=21*d.progress
  if(age<18)rect(g,light,-w,-19,w*2,3)
  if(age<0)return
  const hero=f.heroes[s], near=d.owner===s && hero.hp && dist2(hero,p)<320**2
  const healing=!!f.basin?.journey && d.owner===0
  for(let i=0;i<13;i++){
    const t=(age-i*2)/41
    if(t<0 || t>1)continue
    const leap=arc(t), spread=Math.sin(i*2.4)*(38+i*3)
    const x=near ? spread*leap+(hero.x-p.x)*t*t : spread*t
    const y=-17-leap*(48+i*3)+(near?(hero.y-p.y)*TILT:12)*t*t
    g.globalAlpha=unit((1-t)*5)
    if(healing && i%3===0)glint(g,x,y,7,mint)
    else {
      rect(g,ink,x-4,y-5,8,10)
      rect(g,gold,x-3,y-4,6,8)
      rect(g,light,x-2,y-3,2,5)
    }
  }
}

function fire(g:Brush,d:WildState,stars:boolean,tick:number,age:number,s:Side,departures:boolean) {
  const c=stars?'#dd87ff':'#ff6827', y=stars?-73:-35
  if(age<0){
    if(stars)glint(g,0,y,10+d.progress*30,gold)
    else for(let i=0;i<14*d.progress;i++){
      const x=Math.sin(i*1.3)*4
      rect(g,gold,x-2,-60+i*3,6,5)
      rect(g,light,x,-60+i*3,3,4)
    }
  }
  // Trace the embers back into the egg or the suspended star. Only
  // real recruits leave the roost. The crater also releases starfire.
  for(let i=0;i<21;i++){
    const t=age<0?(tick/48+i*.476)%1:1-unit(age/(25+i))
    if(t===0)continue
    const a=i*2.4+t, r=(1-t)*(age<0?78:125)
    const x=Math.cos(a)*r, dy=y+Math.sin(a)*r*.65
    rect(g,c,x-3,dy-3,6,6)
    rect(g,light,x-1,dy-1,3,3)
  }
  // Solo recruits get their own wings on the frame they actually emerge.
  if(age<0 || departures && !stars)return
  for(let i=0;i<(stars?3:d.trained);i++){
    const t=(age-i*9)/60
    if(t<0||t>1)continue
    const dir=i%2 ? -1 : 1
    g.save()
    g.globalAlpha=unit((1-t)*3)
    if(stars){
      for(let j=8;j>=0;j--){
        const a=Math.max(0,t-j*.019), size=11-j
        glint(g,(i-1)*a*119,y-a*a*165,size,j?c:gold)
      }
    }else{
      g.translate(dir*t*142,y-122*t-19*arc(t))
      const size=.25+.36*unit(t*4)
      g.scale(dir*size,size)
      g.drawImage(dragon(d.owner===s,Math.floor(tick/2)%12,false),-52,-54)
    }
    g.restore()
  }
}

// The caller has checked sight and projected the canvas to the landmark.
// d.at survives late frames. Interrupted claims reset with d.progress.
export function wildActivation(g:Brush,f:Frame,s:Side,p:WildPlace,d:WildState,reduced:boolean) {
  if(!d.progress || d.guards || d.owner===-1 && d.claim===-1)return
  const age=d.owner===-1 ? -1 : f.tick-d.at
  if(age>88 && p.kind!=='spring')return
  g.save()
  g.imageSmoothingEnabled=false
  if(reduced){
    glint(g,0,p.kind==='caldera'?-73:-33,8+d.progress*7,p.kind==='spring'?mint:gold)
  }else if(p.kind==='spring')well(g,f.tick,d.progress,age)
  else if(p.kind==='cache')supplies(g,f,p,s,age,d)
  else fire(g,d,p.kind==='caldera',f.tick,age,s,!!f.soloGrowth && d.owner===0)
  g.restore()
}

// Claimed dens and nests keep a small standard even after the last
// departure. The big activation effects and progress label can retire.
export function wildStandard(g:Brush,p:WildPlace,s:Side,tick:number,banner?:ReturnType<typeof kingdomBanner>) {
  const den=p.kind==='lair'
  if(!den && p.kind!=='roost' && p.kind!=='caldera') return
  g.save()
  g.translate(p.x,p.y*TILT)
  if(den)for(const eye of [-1,1]){
    rect(g,banner?.dye.light??lights[s],eye*9-5,-20,10,7)
    rect(g,light,eye*9-4,-19,8,4)
  }
  g.translate(p.kind==='caldera'?78:den?45:52,0)
  g.scale(2,2)
  rect(g,ink,-1,-34,3,36)
  rect(g,gold,0,-33,1,35)
  stamp(g,['..k..','.kwk.','kwggk','.kgk.','..k..'],-2,-37,{k:ink,w:light,g:gold})
  if(banner){
    playerPennant(g,2,-31,banner.dye.seat,17,12,tick/40,banner.shared,banner.design)
    g.restore()
    return
  }
  for(let i=0;i<17;i++){
    const y=-31+Math.round(Math.sin(i*.33-tick/10)*i*.1)
    const h=12-Math.floor(i/2)
    rect(g,ink,i+1,y-1,1,h+2)
    rect(g,i<3?darks[s]:colors[s],i+1,y,1,h)
    rect(g,lights[s],i+1,y,1,1)
    rect(g,gold,i+1,y+h-1,1,1)
  }
  stamp(g,['..w..','.wgw.','wgggw','.wgw.','..w..'],4,-29,{w:light,g:gold})
  g.restore()
}
