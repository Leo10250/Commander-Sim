import {TILT,dist2,type Frame,type Vec} from '../game/model'
import {visibility} from '../game/vision'
import {rect,stamp,type Brush} from './art'
import {crests,oathColors} from './oathBadge'

const {cos,sin,PI,round}=Math
const ink='#201a34',white='#ffffdf',gold='#ffc347',leaf='#9affc6'
const tip=['#######','#awwwa#','.#awa#.','..#a#..','...#...']
const flower=['.pw.','pwpp','.pw.']

// Use the marked life and the release positions recorded by combat. The
// marker follows the quarry, an arrow still lands at its original impact.
function quarry(g:Brush,f:Frame,p:Vec,remaining:number,quiet:boolean){
  // Leave the face, health bar and windup visible on tall enemies.
  const b=f.basin!
  const large=b.creatures.some(m=>dist2(m,p)<16**2&&(m.kind==='colossus'||m.citadel||m.divinity||
    m.id===b.frontier?.horde?.mountain||m.undead?.role==='giant'||m.undead?.role==='dragon'||m.undead?.role==='king'))
  const radius=(large?58:29)+(quiet?0:round(4*sin(remaining*.14)))
  g.save()
  g.translate(round(p.x),round(p.y*TILT)-(large?44:14))
  for(let i=0;i<4;i++){
    g.rotate(PI/2)
    for(const [pad,color] of [[2,ink],[0,gold]] as const){
      rect(g,color,-radius-pad,-radius-pad,15+pad*2,4+pad*2)
      rect(g,color,-radius-pad,-radius-pad,4+pad*2,15+pad*2)
    }
    rect(g,white,-radius,-radius,4,4)
  }
  g.translate(0,-radius-(large?51:34))
  g.scale(2,2)
  stamp(g,crests.orcHunter,-5,-4,oathColors('orcHunter'))
  stamp(g,tip,-3,6,{'#':ink,a:gold,w:white})
  g.restore()
}

function volley(g:Brush,p:Vec,to:Vec,age:number){
  const u=Math.min(1,age/10)
  g.save()
  g.globalAlpha=Math.min(1,(30-age)/17)
  for(let i=0;i<23;i++){
    const t=u-i*.032
    if(t<0)break
    const x=p.x+(to.x-p.x)*t,y=(p.y+(to.y-p.y)*t)*TILT-16-26*sin(t*PI)
    rect(g,'#ff9c315c',x-4,y-4,9,9)
    rect(g,i<5?white:gold,x-2,y-2,4,4)
  }
  if(age>=10)for(let i=0;i<7;i++){
    const r=4+1.6*(age-10),a=i*2.4
    rect(g,i%2?white:gold,to.x+cos(a)*r-2,to.y*TILT-16+sin(a)*r-3,4,6)
  }
  g.restore()
}

function blossom(g:Brush,wave:Vec & {radius:number},age:number,quiet:boolean){
  const self=wave.radius===45
  const progress=quiet?1:1-(1-Math.min(1,age/54))**2
  const r=progress*wave.radius
  g.save()
  g.translate(round(wave.x),round(wave.y*TILT))
  g.globalAlpha=Math.min(.92,(90-age)/38)
  g.beginPath()
  g.ellipse(0,0,r,r*TILT,0,0,2*PI)
  g.strokeStyle=self?leaf:'#8cfcc5a0'
  g.lineWidth=self?3:2
  g.stroke()
  const count=self?6:14
  for(let i=0;i<count;i++){
    const a=i*2*PI/count+(quiet?0:age*.005)
    const d=r*(.8+.2*sin(i*1.43))
    const x=round(cos(a)*d),y=round(sin(a)*d*TILT-17*progress)
    if(i%2){
      rect(g,'#21896d',x-5,y-1,12,5)
      rect(g,'#21896d',x-1,y-5,5,12)
      rect(g,leaf,x-4,y,10,3)
      rect(g,leaf,x,y-4,3,10)
      rect(g,white,x,y,3,3)
    }else{
      g.save()
      g.translate(x,y);g.scale(2,2)
      stamp(g,flower,-2,-2,{p:'#ff8fb4',w:white})
      g.restore()
    }
  }
  if(!self){
    g.translate(0,-54)
    g.scale(2,2)
    stamp(g,crests.healer,-5,-5,oathColors('healer'))
  }
  g.restore()
}

export function royalHornPaint(g:Brush,f:Frame,quiet:boolean){
  const v=f.basin!.journey!.heart!,tick=f.tick
  const hunt=v.court.pursuit,heal=v.gardens.recovery
  if(hunt){
    if(tick<hunt.until&&hunt.mark&&visibility(f,0,hunt.mark)===2)
      quarry(g,f,hunt.mark,hunt.until-tick,quiet)
    if(!quiet)for(const p of hunt.volleys)if(tick>=p.at&&tick-p.at<30&&visibility(f,0,p.to)===2)
      volley(g,p,p.to,tick-p.at)
  }
  if(heal&&tick>=heal.at&&tick-heal.at<90)for(const w of heal.waves)if(visibility(f,0,w)===2)
    blossom(g,w,tick-heal.at,quiet)
}
