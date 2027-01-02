import { clamp, TILT, type Frame, type Vec } from '../game/model'
import { LEAF_BREAK } from '../game/guardians'
import type { StandCue } from '../game/stand'
import { CELL, visibility } from '../game/vision'
import { canvas, glowTile, oval, rect, stamp, type Brush } from './art'
import type { WarMotion } from './warArt'

const dark='#241833', cream='#fff6c5', gold='#ffbf46', mint='#adffae', green='#23875b', leaf='#67db48'
const tau=2*Math.PI
const unit=(x:number)=>clamp(x,0,1)
const colors=[
  {deep:'#743541',mid:'#b7652e',edge:'#ffc041',hot:'#ffe388'},
  {deep:'#142f74',mid:'#235cdc',edge:'#48ccfa',hot:'#89fff4'},
  {deep:'#872544',mid:'#ce383d',edge:'#ff7442',hot:'#ffcf77'}
]
type Paint=typeof colors[number]

function actor(f:Frame,i:number){
  if(i<0){
    if(i===-1000001 || i===-1000002)return f.heroes[-1000001-i]
    const b=f.basin!
    return b.creatures.find(m=>m.id===-2-i)??b.journey?.militia?.find(m=>m.id===-2-i)
  }
  return f.armies[i>=10000?1:0][i%10000]
}

// Bind poses to the actual soldier. A carried casualty leans back away
// from the rescuer and gets back on their feet as the litter stops.
export function formationMotions(f:Frame,tick:number,quiet:boolean,existing?:Map<number,WarMotion>){
  const cues=f.basin?.journey?.stands
  if(!cues?.length)return existing
  const out=existing??new Map<number,WarMotion>()
  for(const c of cues){
    const t=(tick-c.at-c.wind)/Math.max(1,c.live)
    if(t>=1 || tick<c.at || (out.get(c.source)?.lift??0)>0)continue
    const s=c.tx<c.x?-1:1
    switch(c.kind){
      case 'lock':case 'brace':
        out.set(c.source,{pose:'guard'})
        break
      case 'rush':
        out.set(c.source,{pose:t>.66?'cut':'sprint',tilt:quiet?0:s*.16})
        break
      case 'salvo':case 'thornshot':
        if(t<.36)out.set(c.source,{pose:t<0?'lift':'cut'})
        break
      case 'drag':
        out.set(c.source,{pose:'sprint',tilt:quiet?0:.17*s})
        if(c.victim!==undefined){
          const weight=quiet?1:unit(Math.min(t*6,(1-t)*5))
          out.set(c.victim,{pose:'recoil',tilt:-s*weight*.94,lift:weight*2})
        }
    }
  }
  return out
}

function flash(g:Brush,x:number,y:number,n:number,tone:string){
  rect(g,tone,x-n,y-1,n*2+1,3)
  rect(g,tone,x-1,y-n,3,2*n+1)
  rect(g,'#ffffec',x-1,y-1,3,3)
}

// A reinforced edge, castle crest and dark enamel. Cache the three tiny
// plates once so a large company costs one blit per raised shield.
const plates=new Map<Paint,HTMLCanvasElement>()
function shield(p:Paint){
  const ready=plates.get(p)
  if(ready)return ready
  const g=canvas(20,20)
  stamp(g,[
    '..######.##.######..',
    '.#wwwwww#ww#wwwwww#.',
    '#wmmmmmmggggmmmmmmm#',
    '#mwddddddddddddddwm#',
    '#mdhhhhhhhhhhhhhhmd#',
    '#mdhccwwccwwccwwsmd#',
    '#mdhccwwccwwccwwsmd#',
    '#ggsccwwwwwwwwwwsgg#',
    '#gwscchwwwwwwwwsswg#',
    '#ggsccchwwwwwwsssgg#',
    '#mdscccwwwwwwwsssmd#',
    '#mdscccwwsswwwsssmd#',
    '#mdssccwwsswwwsssmd#',
    '#mdssssssssssssssmd#',
    '#mwgmmmmggggmmmmgwm#',
    '.#mdmmmmgwwgmmmmdm#.',
    '..###ddmgwwgmdd###..',
    '.....###dggd###.....',
    '........#dd#........',
    '.........##.........',
  ],0,0,{'#':dark,w:cream,g:gold,m:'#9daec2',d:dark,h:p.edge,c:p.mid,s:p.deep})
  plates.set(p,g.canvas)
  return g.canvas
}

function file(g:Brush,p:Paint,dir:number,pike:boolean,beat:number,iron:boolean){
  const x=Math.cos(dir), y=Math.sin(dir)
  if(pike){
    g.translate(0,-10)
    g.rotate(dir)
    if(iron){
      g.scale(1.36,1)
      for(const side of [-1,1]){
        rect(g,dark,39,side*5-1,8,3)
        rect(g,gold,39,side*5,7,1)
        rect(g,cream,42,side*3-1,2,3)
      }
    }
    // Staves reach past the shield rank, with cloth bound at the socket.
    rect(g,dark,3,-2,48,5)
    rect(g,'#bd7851',4,-1,43,2)
    rect(g,cream,8,-1,31,1)
    stamp(g,[
      '...##.......',
      '.##ww####...',
      '#wwwwwwww###',
      '#mmmmmddd###',
      '.##dd####...',
      '...##.......'
    ],45,-3,{'#':dark,w:cream,m:iron?gold:'#c3ddfa',d:iron?'#cb461b':'#6c8499'})
    rect(g,p.deep,41,-3,5,7)
    rect(g,p.edge,42,-2,2,5)
    if(beat>.91)flash(g,54,0,5,p.hot)
  }else{
    g.translate(Math.round(x*12),Math.round(-8+y*(y<0?21:10)))
    g.rotate(x*y*.42)
    g.scale(.84+.24*Math.abs(y),1-.22*Math.abs(y))
    g.drawImage(shield(p),-10,-10)
    if(beat>.65){
      rect(g,p.hot,-8,-9,16,2)
      flash(g,-6+12*(beat-.65)/.35,-9,4,cream)
    }
  }
}

function burst(g:Brush,t:number,tone:string,quiet:boolean){
  const k=1-(1-t)**2
  g.globalAlpha*=unit((1-t)*2)
  flash(g,0,0,quiet?6:15-12*k,tone)
  if(quiet)return
  for(let n=0;n<11;n++){
    const a=n*2.4
    const length=(11+(n*17)%23)*k
    const x=Math.cos(a)*length,y=Math.sin(a)*length-15*t*(1-t)
    rect(g,n%2?gold:tone,x-2,y-2,4,4)
    rect(g,cream,x-1,y-2,2,2)
  }
}

function horn(g:Brush,p:Paint,t:number,r:number,quiet:boolean,d:Vec){
  g.globalAlpha*=unit((1-t)*4)
  // Show where the captain has committed the countercharge. The three
  // chevrons advance on the beat while the rank is still planted.
  g.save()
  g.rotate(Math.atan2(d.y,d.x))
  const step=Math.hypot(d.x,d.y)/4
  for(let n=1;n<=3;n++){
    const lit=quiet||n-1<=t*3
    const x=step*(n+(quiet?.5:t))
    for(let i=-3;i<=3;i++){
      rect(g,dark+'ca',x-2*Math.abs(i)-2,i*3-3,8,6)
      rect(g,lit?p.hot:p.deep,x-2*Math.abs(i),i*3-2,5,4)
      if(lit)rect(g,cream,x-2*Math.abs(i)+2,i*3-1,3,2)
    }
  }
  g.restore()
  if(!quiet)for(let i=0;i<28;i++){
    const a=i*tau/28,rad=17+r*t
    const x=Math.cos(a)*rad,y=Math.sin(a)*TILT*rad
    rect(g,p.deep,x-3,y-2,6,4)
    rect(g,i%2?p.hot:cream,x-2,y-1,4,2)
  }
  g.translate(0,quiet?-43:-36-12*(1-(1-t)**2))
  g.scale(1.7,1.7)
  stamp(g,[
    '..............##.',
    '..........####w#.',
    '.........#wwwwg#.',
    '##......#wwgggg#.',
    '#g######wgggggg#.',
    '#gwwwwwwggddddd#.',
    '#gddddgdd######g#',
    '##.###g##.....###',
    '....#cbc#........',
    '....#cwc#........',
    '....#bcb#........',
    '....##b##........',
    '......#..........'
  ],-8,-6,{'#':dark,g:gold,d:'#b45b2b',w:cream,c:p.edge,b:p.deep})
  for(let i=-1;i<2;i++)rect(g,cream,10,i*4-2,3,1)
}

function rush(g:Brush,p:Paint,t:number,dir:number,quiet:boolean){
  g.translate(0,-8)
  g.rotate(dir)
  if(!quiet){
    g.globalAlpha*=.88
    for(let n=0;n<15;n++){
      const age=(n*.618+t*2)%1
      const y=(n%2?1:-1)*(6+n%5+age*6)
      const x=-age*52
      rect(g,n%3?'#ffe8a0ac':'#ad583c8c',x,y,10-6*age,4)
      if(n%3===0)rect(g,p.hot,x,y-1,18-12*age,2)
    }
  }
  for(const side of [-1,1])for(let i=0;i<6;i++){
    const x=14-i*i*.45,y=side*i*3
    rect(g,p.deep,x-1,y-2,7,6)
    rect(g,p.edge,x,y-1,5,4)
    rect(g,cream,x+3,y-1,2,3)
  }
}

// The gun line aims level with the ranks. Show alternating locks,
// powder flashes and the path of the penetrating round.
function rifle(g:Brush,c:StandCue,d:Vec,age:number,quiet:boolean){
  const reach=Math.hypot(d.x,d.y),t=unit(age/c.live)
  g.translate(0,-11)
  g.rotate(Math.atan2(d.y,d.x))
  if(age<0){
    const wind=unit(1+age/c.wind)
    rect(g,dark,0,-3,23,6)
    rect(g,'#a9582f',0,-1,9,3)
    rect(g,'#bed1dc',5,-2,17,2)
    rect(g,cream,19,-2,3,3)
    for(let x=25;x<reach;x+=12)rect(g,'#ffdb8799',x,-1,7,2)
    for(const s of [-1,1]){
      const y=s*(quiet?6:14-wind*9)
      rect(g,dark,reach-5,y-2,10,5)
      rect(g,gold,reach-4,y-1,8,3)
    }
    return
  }
  const fade=unit((age-c.live)/c.linger)
  if(age<c.live)flash(g,21,0,quiet?5:15-t*6,gold)
  if(!quiet){
    for(let i=0;i<5;i++){
      const x=20+age*(1+i*.23)
      oval(g,i%2?'#fff4d4b0':'#7a7a9288',x,Math.sin(i*4)*age*.42,2+age*.3,1+age*.22)
    }
  }
  const head=Math.max(22,t*reach),tail=22+fade*(head-22)
  rect(g,'#ff8d39bb',tail,-2,head-tail,4)
  rect(g,cream,tail,-1,head-tail,2)
  if(age<c.live)rect(g,'#fff',head-7,-2,8,5)
  else{
    g.translate(reach,0)
    burst(g,fade,gold,quiet)
  }
}

function arrow(g:Brush,p:Paint,c:StandCue,d:Vec,age:number,quiet:boolean){
  if(c.flavor==='rifle')return rifle(g,c,d,age,quiet)
  const flame=c.flavor==='flame', sky=c.flavor==='sky'
  const leafShot=c.kind==='thornshot', tone=leafShot?mint:flame?'#ffc63a':sky?'#b9faff':p.hot
  const edge=flame?'#ff461b':sky?'#9671ff':p.edge
  const angle=Math.atan2(d.y,d.x), r=c.radius
  if(age<0){
    const t=unit(1+age/c.wind)
    // A drawn string and a set of broken corners at the landing point.
    g.save()
    g.translate(d.x,d.y)
    g.scale(1,TILT)
    if(!leafShot){
      g.beginPath()
      g.arc(0,0,r,0,tau)
      g.fillStyle=p.mid+'0a'
      g.fill()
      g.setLineDash([5,7])
      g.lineWidth=2
      g.strokeStyle=tone+'bd'
      g.stroke()
      for(let i=0;i<4;i++){
        g.rotate(Math.PI/2)
        const n=r*.76+(quiet?0:(1-t)*r*.12)
        rect(g,dark,n,-2,9,5)
        rect(g,edge,n+1,-1,7,3)
        rect(g,cream,n+1,-1,3,2)
      }
    }
    for(let j=0;j<4;j++){
      g.rotate(Math.PI/2)
      const at=r+(quiet?0:7*(1-t))
      rect(g,dark+'bf',at-2,-6,4,12)
      rect(g,tone,at-1,-5,2,10)
      if(!leafShot)rect(g,tone,at-4,-1,4,2)
    }
    g.restore()
    g.translate(0,-12)
    g.rotate(angle)
    rect(g,dark,0,-2,18,5)
    rect(g,gold,0,-1,17,2)
    for(let i=-5;i<=5;i++){
      const x=14-i*i*.26
      rect(g,dark,x-2,i*2-2,5,4)
      rect(g,tone,x-1,i*2-1,3,2)
    }
    flash(g,19,0,3+4*t,tone)
    if(flame)rect(g,'#ff5a22',11,-3,6,6)
    return
  }
  if(age>=c.live){
    g.translate(d.x,d.y)
    burst(g,unit((age-c.live)/Math.max(1,c.linger)),tone,quiet)
    return
  }
  const t=age/c.live, height=quiet?0:leafShot?17:sky?64:38
  const y=d.y*t-12*(1-t)-height*4*t*(1-t)
  if(!quiet){
    oval(g,dark+'55',d.x*t,d.y*t,6,2)
    for(let j=1;j<8;j++){
      const u=t-j*.024
      if(u<0)break
      const x=d.x*u,y=d.y*u-12*(1-u)-height*4*u*(1-u)
      rect(g,edge+'aa',x-3,y-2,6,4)
      rect(g,tone,x-2,y-1,4,2)
      if(flame && j%2)rect(g,'#ff7831',x-4,y-2-(j*7+age)%12,3,4)
    }
  }
  g.translate(d.x*t,y)
  g.rotate(Math.atan2(d.y+12-height*4*(1-2*t),d.x))
  if(!quiet){
    rect(g,tone,-28,0,21,2)
  }
  rect(g,dark,-18,-2,20,5)
  rect(g,cream,-17,-1,18,2)
  if(sky)for(const side of [-1,1])for(let i=0;i<5;i++){
    rect(g,edge,-3-i*3,side*(4+2*i)-1,6,4)
    rect(g,cream,-3-i*3,side*(4+2*i),6,2)
  }
  if(flame){
    rect(g,edge,-11,-5,14,10)
    rect(g,tone,-7,-4,10,7)
    flash(g,-2,0,6,cream)
  }
  for(const side of [-1,1])for(let j=0;j<4;j++){
    rect(g,dark,-j*2,side*j-2,4,4)
    rect(g,tone,-j*2+1,side*j-1,2,2)
    rect(g,leafShot?green:p.mid,-j*2-14,side*j-1,4,2)
  }
}

const flora={'#':'#172435',d:'#15614b',m:green,l:leaf,w:'#efff96',r:'#e33c6a',p:'#ff8995'}
const bud=[
  '....###..',
  '..##wl#..',
  '.#wlmm#..',
  '#wlmmd#..',
  '#lmd##...',
  '#dd#.....',
  '.##......'
]
const thorn=[
  '....#....',
  '...#w#...',
  '...#w#...',
  '..#wlm#..',
  '..#wlm#..',
  '.#wlmmd#.',
  '.#lmddd#.',
  '#mmd####.',
  '#dd#.....',
  '.##......'
]
const rose=[
  '..##.##..',
  '.#wp#pp#.',
  '#wprrrpp#',
  '#prrwwrp#',
  '.#rrwrp#.',
  '#prrrrp#.',
  '.#prrp#..',
  '..####...'
]

// A single wall has dozens of rotating spurs. Rasterize each design once
// and animate the complete stamps, including the growth and retreat.
const leaves=new Map<string[],HTMLCanvasElement>()
function foliage(rows:string[]){
  const ready=leaves.get(rows)
  if(ready)return ready
  const g=canvas(rows[0].length,rows.length)
  stamp(g,rows,0,0,flora)
  leaves.set(rows,g.canvas)
  return g.canvas
}

function sprig(g:Brush,x:number,y:number,s:number,flower=false){
  g.save()
  g.translate(Math.round(x),Math.round(y))
  g.scale(s,Math.abs(s))
  g.drawImage(foliage(flower?rose:bud),-1,-6)
  g.restore()
}

function scatterLeaves(g:Brush,t:number,quiet:boolean){
  if(!quiet){
    const k=1-(1-t)**2
    for(let i=0;i<10;i++){
      const a=i*2.4,r=(26+i%4*6)*k
      const x=r*Math.cos(a),y=r*TILT*Math.sin(a)-4*t*(1-t)*(18+i%4*6)
      g.save()
      g.translate(x,y)
      g.rotate(a+5*t)
      sprig(g,0,0,1.17-.72*t,i%4===0)
      g.restore()
    }
  }
  burst(g,t,mint,quiet)
}

// The root grows outwards from the caster's centre. Height is measured
// separately from ground orientation so even a vertical hedge has teeth.
function hedge(g:Brush,d:Vec,age:number,c:StandCue,quiet:boolean){
  const distance=Math.max(1,Math.hypot(d.x,d.y)), nx=-d.y/distance,ny=d.x/distance
  const retreat=unit((c.live+c.linger-age)/Math.max(1,c.linger))
  const wind=unit(1+age/Math.max(1,c.wind))
  const count=2*Math.max(1,Math.round(distance/23))
  const progress=(i:number)=>quiet?age<0?.28:1:Math.min(retreat,
    unit((wind-.38*Math.abs(i*2/count-1))/.62))
  // Two intertwined trunks and a dark seam of broken earth.
  for(let j=0;j<=count*2;j++){
    const t=j/(count*2),x=d.x*t,y=d.y*t,k=progress(j*.5)
    if(k<=0)continue
    oval(g,'#351f3166',x,y,10,4)
    rect(g,dark,x-6,y-6,12,10)
    rect(g,'#754438',x-5,y-5,10,7)
    rect(g,'#ca864e',x-5,y-4,9,2)
    const a=Math.sin(j*1.2)*4
    rect(g,dark,x+nx*a-4,y+ny*a-7,9,9)
    rect(g,green,x+nx*a-3,y+ny*a-6,7,7)
    rect(g,leaf,x+nx*a-2,y+ny*a-6,4,2)
  }
  // Depth order the spurs from far bank to near bank.
  for(let i=0;i<=count;i++){
    const j=d.y<0?count-i:i
    const k=progress(j)
    if(k<=0)continue
    const u=j/count,flip=j%2?-1:1
    const x=d.x*u+nx*flip*4,y=d.y*u+ny*flip*4
    const h=k*(1.85+.54*Math.cos(j*5))
    g.save()
    g.translate(x,y)
    g.rotate(flip*.22)
    g.scale(flip*1.6,h)
    g.drawImage(foliage(thorn),-4,-10)
    g.restore()
    if(k>.63){
      sprig(g,x,y-5,-flip*1.24)
      if(i%3===1)sprig(g,x-3,y-h*5,1.15,true)
    }
    if(!quiet && age<21){
      const t=unit((age+c.wind)/(c.wind+21)),drift=flip*(8+t*6)
      rect(g,i%3?leaf:mint,x+drift,y-34*Math.sin(Math.PI*t),3,4)
    }
  }
}

let healingLight:HTMLCanvasElement|undefined
function bloom(g:Brush,c:StandCue,t:number,quiet:boolean){
  const rad=c.radius
  const progress=quiet?.66:1-(1-t)**3
  g.globalAlpha*=unit((1-t)*3)
  const r=rad*progress
  for(let i=0;i<15;i++){
    const a=i*tau/15
    const x=Math.cos(a)*r,y=Math.sin(a)*r*TILT
    rect(g,'#095147cc',x-3,y,7,4)
    rect(g,mint,x-3,y,6,2)
    if(i%3===0)sprig(g,x,y,Math.cos(a)>0?1:-1)
  }
  healingLight??=glowTile(rad,0,[[0,'#60fa8000'],[.68,'#60fa8000'],[.87,'#60fa8033'],[1,'#64ef7a00']]).canvas
  g.drawImage(healingLight,-rad,-rad-12,rad*2,rad*2)
  for(let j=0;j<5;j++){
    const u=quiet?.6:unit(t*1.3-(j%3)*.13)
    const x=j?Math.cos(j*4.7)*r*.78:0,y=j?Math.sin(j*4.7)*r*TILT*.68-42*u:-22-30*u
    const s=j?3:5
    if(!u||u>=1)continue
    rect(g,green,x-3,y-s-2,7,s*2+5)
    rect(g,green,x-s-2,y-3,s*2+5,7)
    rect(g,mint,x-2,y-s-1,5,s*2+3)
    rect(g,mint,x-s-1,y-2,s*2+3,5)
    flash(g,x,y,s,cream)
  }
}

function shelter(g:Brush,clock:number,quiet:boolean){
  // A small overhanging canopy rather than a full overlay on the unit.
  const rise=quiet?0:Math.round(Math.sin(clock/13)*1.5)
  g.translate(0,-31+rise)
  for(const s of [-1,1]){
    g.save()
    g.scale(s,1)
    for(let i=0;i<8;i++){
      const x=17*Math.cos(i*.2),y=20-20*Math.sin(i*.2)
      rect(g,dark,x-2,y-2,5,6)
      rect(g,green,x-1,y-1,3,4)
      rect(g,mint,x-1,y-1,2,2)
    }
    sprig(g,12,7,1.1)
    sprig(g,5,3,.92)
    g.restore()
  }
  sprig(g,-4,4,1,true)
  if(!quiet && Math.sin(clock/9)>.6)flash(g,-1,0,5,cream)
}

function stretcher(g:Brush,patient:Vec,clock:number,quiet:boolean){
  const dir=Math.atan2(patient.y,patient.x)
  const len=Math.hypot(patient.x,patient.y)
  g.save()
  g.translate(0,-3)
  g.rotate(dir)
  // The straps run from the healer's gloves to the crossbar.
  for(const side of [-1,1]){
    g.save()
    g.scale(1,side)
    if(len>10){
      rect(g,dark,2,4,len-3,3)
      rect(g,gold,3,5,len-5,1)
    }
    if(!quiet)for(let j=0;j<5;j++){
      const phase=(clock/24+j*.2)%1
      rect(g,j%2?leaf:cream,len+4+phase*19,6+phase*7,4,2)
    }
    g.restore()
  }
  g.restore()
  g.translate(patient.x,patient.y)
  rect(g,dark,-12,-3,25,5)
  rect(g,green,-11,-2,23,3)
  for(const s of [-1,1])sprig(g,8*s,-1,s)
  const y=-28+(quiet?0:2*Math.sin(clock/6))
  rect(g,dark,-3,y-7,7,15)
  rect(g,dark,-7,y-3,15,7)
  rect(g,mint,-2,y-6,5,13)
  rect(g,mint,-6,y-2,13,5)
  rect(g,cream,-1,y-5,3,11)
  rect(g,cream,-5,y-1,11,3)
}

function departure(g:Brush,t:number,quiet:boolean,pledge:boolean){
  g.globalAlpha*=unit((1-t)*4)
  const u=quiet?.72:1-(1-t)**3
  for(const s of [-1,1]){
    g.save()
    g.scale(s,1)
    if(pledge){
      g.translate(24+u*54,-25-75*t)
      g.scale(1.5,1.5)
      const up=quiet||Math.cos(t*31)>0
      stamp(g,[
        '##...#####...',
        '#d###wwwww##.',
        '.#dwwwwww#wy#',
        '..##dwwwww#..',
        '....######...'
      ],-6,-2,{'#':dark,w:cream,d:'#8ecfed',y:gold})
      g.scale(1,up?-1:1)
      stamp(g,[
        '..#wwwd#.',
        '.#wwwd#..',
        '#wwww#...',
        '#wwd#....',
        '#wd#.....',
        '.##......'
      ],-5,0,{'#':dark,w:'#fffdef',d:'#c2eaff'})
    }else{
      sprig(g,8,-26-8*u,1.35)
      sprig(g,4,-30-8*u,1.1)
      flash(g,0,-37-8*u,5,cream)
    }
    g.restore()
  }
  if(!quiet)for(let j=0;j<(pledge?23:7);j++){
    const a=j*2.4, r=pledge?90:39
    const x=u*r*Math.cos(a),y=u*r*TILT*Math.sin(a)-4*t*(1-t)*(30+j%5*8)
    rect(g,j%3===0?cream:j%3===1?mint:gold,x,y,3,5)
  }
}

// The live pose follows the soldier's interpolated feet. A fallen shield
// vanishes but projectiles already launched still reach their marked ground.
export function formationFX(g:Brush,f:Frame,screen:(p:Vec)=>Vec,z:number,reduced:boolean){
  const cues=f.basin?.journey?.stands
  if(!cues?.length)return
  const clock=reduced?0:f.tick
  for(const c of cues){
    const age=f.tick-c.at-c.wind
    if(age< -c.wind || age>=c.live+c.linger)continue
    const k=c.kind
    const hold=k==='lock'||k==='brace'
    const shot=k==='salvo'||k==='thornshot'
    const follow=hold||k==='rush'||k==='drag'||k==='shelter'||k==='beat'
    const source=follow||shot?actor(f,c.source):undefined
    if(follow && !source?.hp)continue
    const base=source?.hp && (k!=='salvo'||age<0)?source:c
    const end={x:c.tx,y:c.ty}
    const visible=visibility(f,0,base)===2
    const lane=shot||k==='thorns'
    const far=lane&&visibility(f,0,end)===2
    if(!visible && !far)continue
    const origin=screen(base)
    const d={x:c.tx-base.x,y:(c.ty-base.y)*TILT}
    if(k==='thorns'){
      const pad=48*z
      if(origin.x+Math.max(0,d.x*z)<-pad || origin.x+Math.min(0,d.x*z)>g.canvas.width+pad ||
         origin.y+Math.max(0,d.y*z)<-pad || origin.y+Math.min(0,d.y*z)>g.canvas.height+pad)continue
    }
    const dir=Math.atan2((c.ty-c.y)*TILT,c.tx-c.x)
    const p=colors[c.ally+1]
    const t=unit(age/c.live)
    g.save()
    g.translate(Math.round(origin.x),Math.round(origin.y))
    g.scale(z,z)
    g.imageSmoothingEnabled=false
    g.globalAlpha*=1-unit((age-c.live)/Math.max(1,c.linger))
    // Keep a hero visible when they fight in the middle of their own wall.
    if(hold || k==='thorns'){
      const x=f.heroes[0].x-base.x,y=(f.heroes[0].y-base.y)*TILT
      const u=unit((d.x*x+d.y*y)/Math.max(1,d.x*d.x+d.y*d.y))
      if(Math.hypot(x-d.x*u,y-d.y*u)<19)g.globalAlpha*=.54
    }
    if(lane && (!visible || !far)){
      g.beginPath()
      const x0=Math.floor((Math.min(base.x,c.tx)-64)/CELL)*CELL
      const y0=Math.floor((Math.min(base.y,c.ty)-98)/CELL)*CELL
      for(let y=y0;y<Math.max(base.y,c.ty)+64;y+=CELL)
        for(let x=x0;x<Math.max(base.x,c.tx)+64;x+=CELL)
          if(visibility(f,0,{x,y})===2)g.rect(x-base.x,(y-base.y)*TILT,CELL,CELL*TILT)
      g.clip()
    }
    switch(k){
      case 'lock':case 'brace': {
        const sweep=reduced?0:Math.cos((clock*.1-base.y*.015-base.x*.017))
        file(g,p,dir,k==='brace',sweep,c.flavor==='iron')
        break
      }
      case 'beat':
        horn(g,p,t,c.radius,reduced,d)
        break
      case 'rush':
        rush(g,p,t,dir,reduced)
        break
      case 'deflect':
        g.translate(0,-11)
        if(c.flavor==='iron'){
          g.save()
          g.rotate(dir)
          for(let i=-6;i<=6;i++){
            const x=2+(reduced?0:t*24)-i*i*.35
            rect(g,'#e36620',x-2,i*5-2,6,6)
            rect(g,cream,x+1,i*5-2,3,6)
          }
          g.restore()
        }
        if(c.radius===LEAF_BREAK)scatterLeaves(g,t,reduced)
        else burst(g,t,p.hot,reduced)
        break
      case 'salvo':case 'thornshot':
        arrow(g,p,c,d,age,reduced)
        break
      case 'thorns':
        hedge(g,d,age,c,reduced)
        break
      case 'drag': {
        const v=c.victim===undefined?undefined:actor(f,c.victim)
        if(v?.hp)stretcher(g,{x:v.x-base.x,y:(v.y-base.y)*TILT},clock,reduced)
        break
      }
      case 'mend':
        bloom(g,c,unit(age/(c.live+c.linger)),reduced)
        break
      case 'shelter':
        shelter(g,clock,reduced)
        break
      case 'evacuate':case 'pledge':
        departure(g,t,reduced,k==='pledge')
        break
    }
    g.restore()
  }
}
