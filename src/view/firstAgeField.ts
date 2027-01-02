import { ageSite, gateWindow, jobProgress, type AgePath } from '../game/firstAge'
import { TILT, type Frame } from '../game/model'
import { say } from '../i18n'
import { drawAgeSprite, type AgeSprite } from './ageSprites'
import { canvas, oval, random, rect, stamp, type Brush } from './art'
import { person, shaft, wagon } from './frontierPeople'

const palette = {
  magic: ['#493d63','#9c98bd','#e8dcdb','#9bf9ff'],
  clan:  ['#592c30','#b36642','#efb55e','#ffcd78'],
  titan: ['#373650','#798195','#d0c8ac','#9de4ff'],
}
const ink = '#261d31', shadow = '#35203366', wood = '#bf7545', trim = '#ffd47a'
const lanes = new Map<string, HTMLCanvasElement>()

// One persistent street per route. The lane follows the same bend through
// both eras, leaving the original terrain visible through the broken edges.
function street(path:AgePath, paved:boolean) {
  const key = path + Number(paved)
  const cached = lanes.get(key)
  if (cached) return cached
  const g = canvas(284, 96), r = random(106), [dark,mid,light,gem] = palette[path]
  g.translate(142, 36)
  const bend = (x:number) => Math.round(1 + 22 * Math.min(1, Math.abs(x)/94) ** 1.5)
  for (let x=-115; x<=115; x+=2) {
    const y = bend(x), w = paved ? 11 : 3
    oval(g,'#87523688',x,y+1,6,w+r()*5)
    oval(g,'#c49259',x,y,5,w+r()*4)
    rect(g,'#e7be7d',x-1,y-w-r()*2,4,2*w+r()*3)
    rect(g,r()>.4?'#f2d497':'#af714e',x,y+(r()-.5)*w*2,1+r()*3,1)
  }
  if (paved) {
    for (let x=-109; x<110; x+=5) {
      const y = bend(x)
      for (const sign of [-1,1]) {
        rect(g,dark,x,y+sign*10,6,4)
        rect(g,light,x,y+sign*10,5,1)
        rect(g,mid,x,y+sign*10+1,5,1)
      }
      if (path==='clan') {
        rect(g,dark,x,y-8,6,18)
        rect(g,mid,x+1,y-8,4,18)
        rect(g,light,x+1,y-8,1,15)
        for (const d of [-6,8]) rect(g,dark,x+2,y+d,1,1)
      } else for (let j=0; j<3; j++) {
        const u=x+2*(j%2), v=y+j*6-8
        rect(g,dark,u,v,6,6)
        rect(g,mid,u,v,5,5)
        rect(g,light,u,v,r()*4+1,1)
        if(r()>.5)rect(g,light,u+2,v+2,1,1)
      }
    }
  }
  // Moss and scattered flowers break up the curb.
  for (let i=0;i<76;i++) {
    const x=r()*242-121, y=bend(x)+(i%2?-1:1)*((paved?17:9)+r()*9)
    if (i%3) {
      rect(g,'#566334',x,y,1,3)
      rect(g,'#b1ce49',x,y-1,1,2)
      rect(g,'#778930',x+1,y+1,2,1)
      continue
    }
    oval(g,shadow,x,y,6,2)
    for(let j=0;j<6;j++) {
      const a=x+Math.round(r()*8-4), b=y-Math.round(r()*4)
      oval(g,'#335339',a,b,3,2)
      oval(g,'#699234',a-1,b-1,2,1)
      rect(g,'#bad84b',a-1,b-2,2,1)
      if(r()>.68)rect(g,paved?gem:'#ffe69d',a,b-1,1,1)
    }
  }
  for(const side of [-1,1]) {
    const x=90*side
    oval(g,shadow,x,24,30,10)
    oval(g,paved?dark:'#a4653f',x,22,29,10)
    oval(g,paved?mid:'#d39e5a',x,21,28,9)
    for (let i=0;i<24;i++) rect(g,paved?light:'#f5cd81',x+r()*39-20,16+r()*10,1+r()*2,1)
    if (!paved) continue
    for (const u of [55*side,119*side]) {
      const v=bend(u)-11
      oval(g,shadow,u,v,5,2)
      rect(g,ink,u-2,v-17,5,18)
      rect(g,wood,u-1,v-16,2,16)
      rect(g,trim,u-1,v-8,3,1)
      rect(g,ink,u-4,v-3,9,4)
      rect(g,mid,u-3,v-3,7,2)
      rect(g,ink,u-4,v-20,9,10)
      rect(g,gem,u-3,v-19,7,7)
      rect(g,'#fff6d5',u-2,v-18,3,5)
      rect(g,mid,u+2,v-19,1,7)
      rect(g,ink,u-4,v-13,9,1)
      rect(g,ink,u-5,v-21,11,2)
      rect(g,mid,u-3,v-23,7,2)
      rect(g,light,u-2,v-24,4,1)
      rect(g,ink,u,v-27,1,3)
      rect(g,trim,u,v-27,1,1)
    }
  }
  // The oxen return to a covered grain store. The hoist leaves a timber
  // yard with a blue lifting beam, even when the team has gone to work.
  if (paved && path!=='magic') {
    g.save()
    g.translate(-95,21)
    for(const x of [-13,11]) {
      rect(g,ink,x,-20,4,21)
      rect(g,wood,x+1,-19,2,18)
      rect(g,trim,x+1,-13,2,2)
    }
    rect(g,ink,-17,-2,35,5)
    rect(g,wood,-16,-1,33,2)
    if (path==='clan') {
      for (let i=0;i<5;i++) {
        const u=i*5-11
        oval(g,ink,u,-6,4,5)
        oval(g,'#d6a257',u,-6,3,4)
        rect(g,'#f5d883',u-2,-9,2,5)
        rect(g,wood,u-1,-11,3,2)
      }
      for (let j=0;j<=8;j++){
        rect(g,ink,-11-j,-23+j,23+2*j,3)
        for (let i=-2;i<=2;i++)rect(g,i%2?'#c53433':'#f47c41',i*(4+j/3)-1-j/3,-23+j,3+j*.6,1)
      }
      rect(g,trim,-18,-14,37,1)
    } else {
      rect(g,ink,-17,-22,35,6)
      rect(g,'#2f6caf',-16,-21,33,4)
      rect(g,gem,-16,-20,33,1)
      for (let j=0;j<3;j++)for(let i=0;i<3-j;i++){
        const u=i*7-7+j*3,v=-5-j*5
        oval(g,ink,u,v,4,3)
        oval(g,wood,u,v,3,2)
        rect(g,trim,u-1,v-1,3,2)
      }
    }
    g.restore()
  }
  lanes.set(key,g.canvas)
  return g.canvas
}

function boar(g:Brush, x:number, y:number, step:number) {
  g.save()
  g.translate(x,y)
  g.scale(2,2)
  oval(g,shadow,0,0,10,2)
  for (const n of [-6,4]) rect(g,ink,n+(step%2),-4,3,5)
  stamp(g,[
    '....##.#.............',
    '...#bb#b##.#.........',
    '..#bttttbb###.#......',
    '.#btbbbbbbb#b##......',
    '.#tbbbmmbbbbbbb#.....',
    '##bbmmmmbbbbrbbb##..w',
    '.#bmmmmmmbbbbwwmmm#w.',
    '.##mmmmmmmmbbbwwkk#..',
    '..##########mmm###...',
    '............###......',
  ],-10,-12,{'#':ink,b:'#7a3c2f',t:'#dc8042',m:'#49242b',r:'#ff563e',w:'#fff0ce',k:'#15142a'})
  g.restore()
}

function construction(g:Brush, kind:AgeSprite, progress:number, time:number) {
  // Raise the actual building from its foundation, behind the scaffold.
  g.save()
  g.beginPath()
  g.rect(-85,-124*progress,170,124*progress+12)
  g.clip()
  drawAgeSprite(g,kind,0,0,160,time)
  g.restore()
  for (const x of [-62,62]) {
    const top=-43-Math.floor(progress*66)
    rect(g,ink,x-3,top,7,-top)
    rect(g,wood,x-1,top+2,3,-top-4)
    rect(g,trim,x-1,top+2,1,-top-4)
    shaft(g,x,top+20,x>0?-35:35,29,wood)
  }
  const y=-33-Math.floor(progress*66)
  rect(g,ink,-71,y,142,8)
  rect(g,wood,-70,y+1,140,4)
  rect(g,trim,-70,y+1,140,1)
  g.save()
  g.translate(-35,y);g.scale(1.45,1.45)
  person(g,'logger','work',Math.floor(time*8),'pick')
  g.restore()
}

export function paintFirstAge(g:CanvasRenderingContext2D, f:Frame, z:number, reduced:boolean) {
  const v=f.basin?.firstAge
  if (!v) return
  const time=reduced?0:f.tick/60, path=v.path, h=f.heroes[0]
  const hx=h.x-v.x, hy=(h.y-v.y)*TILT
  g.save()
  g.translate(v.x,v.y*TILT)
  g.imageSmoothingEnabled=false

  // This is painted after the character layer. Leave the player's footprint
  // clear on the lane, and fade only the particular tall object in the way.
  function sprite(kind:AgeSprite,x:number,y:number,w:number,active=false,flip=false) {
    g.save()
    if(Math.abs(x-hx)<w*.52+10 && hy-36<y && hy>y-w*.78)g.globalAlpha*=.38
    g.translate(x,y)
    if(flip)g.scale(-1,1)
    drawAgeSprite(g,kind,0,0,w,time,active)
    g.restore()
  }
  const p=jobProgress(v,f.tick), phase=v.job?.kind, built=v.stage!=='study'&&v.stage!=='building'
  const running=phase==='use', left=ageSite(v,'left'), right=ageSite(v,'right')
  const l=left.x-v.x, r=right.x-v.x, y=(left.y-v.y)*TILT
  const [,,,accent]=palette[path]
  const structure=path==='magic'?'aqueduct':path==='clan'?'gate':'hoist'
  g.save()
  g.beginPath()
  g.rect(-285,-74,570,196)
  g.moveTo(hx+17,hy-18)
  g.ellipse(hx,hy-18,17,27,0,0,2*Math.PI,true)
  g.clip()
  g.drawImage(street(path,v.era===2),-284,-72,568,192)
  g.restore()
  if (!built) {
    if (phase==='build') {
      g.save()
      if(Math.abs(hx)<80&&hy<36&&hy>-132)g.globalAlpha*=.38
      construction(g,structure,p,time)
      g.restore()
    }
    else {
      sprite('flag',0,-12,53,v.left&&v.right)
      sprite('timber',-36,3,v.left?62:38)
      sprite('rock',35,4,v.right?52:34)
    }
  } else sprite(structure,0,0,160,running||path==='magic'&&v.era===2)

  if(path==='magic') {
    const flowing=v.left||phase==='left', sealed=v.right||phase==='right'
    // A spring, a shallow cut, then stepped channels up the arch.
    oval(g,ink,l-24,y-5,34,10)
    oval(g,'#28688d',l-24,y-6,31,8)
    oval(g,'#37b8ba',l-26,y-8,27,5)
    for(let i=0;i<10;i++)rect(g,'#a2ffff',l-45+(i*13+time*11)%37,y-11+i%6,4,1)
    if(flowing) {
      const limit=running||v.era===2?78:25
      for(let i=0;i<limit*(v.left?1:p);i++) {
        const x=l-20+2*i, b=y-2-2*Math.round(Math.max(i-21,0)*.4)
        rect(g,'#24506c',x,b,3,9)
        rect(g,'#0cbacc',x,b,3,5)
        if((i+Math.floor(time*17))%7<2)rect(g,'#e5ffff',x,b+1,3,2)
      }
    }
    sprite('mage',l-42,y-7,44,phase==='left')
    sprite('reed',l+15,y+8,62,flowing)
    if(v.era===2)sprite('reed',l-29,y+14,46,true)
    sprite('rock',r+17,y,61)
    sprite('rune',r-9,y+6,63,sealed)
    if(sealed)for(let i=0;i<10;i++){
      const a=i*.628+time*.5
      rect(g,accent,r-10+35*Math.cos(a),y-24+15*Math.sin(a),3,3)
    }
    if (running)for(let i=0;i<18;i++) {
      const x=-60+120*((i*.381+time*.08)%1), b=-120-((time*35+i*11)%36)
      rect(g,v.mode==='heal'?'#c0ff9e':accent,x,b,3,3)
      if(v.mode==='heal')rect(g,'#c0ff9e',x+1,b-2,1,7)
    }
  } else if(path==='clan') {
    const rescue=phase==='left', trapping=phase==='right', escape=v.stage==='failed'
    const t=running?Math.min(1,2*p):v.uses||escape?1:0
    const x=l-32+(rescue?40*p:v.left?40:0)+t*267, cy=y-5-20*Math.sin(t*Math.PI)
    g.save()
    if(Math.abs(hx-x)<38 && Math.abs(hy-cy)<45)g.globalAlpha*=.38
    g.translate(x,cy);g.scale(1.4,1.4)
    wagon(g,'trade',running||rescue?Math.floor(time*8):0,0)
    g.restore()
    for (const i of [-1,1]) sprite('ox',x+44+i*7,cy+i*9,49,running||rescue)
    if (running || v.uses || escape) {
      const bx=running?-218+Math.max(0,(p-.36)*340):escape?180:-83
      boar(g,bx,18,running?Math.floor(time*8):0)
      if(!running&&!escape)sprite('rope',bx,29,49)
    }
    if(!running&&!v.uses&&!escape) {
      boar(g,r+(trapping?62*(1-p):v.right?0:47),y-8,trapping?Math.floor(time*8):0)
      sprite('rope',r,y,55,trapping||v.right)
    }
    sprite('flag',r+33,y-8,42,true)
  } else {
    const lead=v.escort, paired=phase==='right'
    const x=lead?lead.x-v.x:v.left?-100:l, a=lead?(lead.y-v.y)*TILT:y
    if (!v.left || lead) {
      shaft(g,x-27,a-14,-28,3,'#eed373')
      sprite('timber',x-62,a,55)
    }
    sprite('mammoth',x,a,86,!!lead||running)
    const px=r+15-(paired?p:v.right?1:0)*64
    for(const i of [-1,1]) {
      sprite('mammoth',px-i*6,y-7+i*12,65,paired||running,true)
      if(paired||v.right)shaft(g,px+7,y-23+i*12,32,-i*12,'#4dcfff')
    }
    sprite('timber',px+53,y+2,54)
    if(!v.right)sprite('rope',px-27,y+9,45,paired)
    if(running&&v.mode==='steel')sprite('rock',-45,-35,33)
  }
  function sign(x:number,y:number,text:string,done=false,progress?:number) {
    const scale=Math.max(.78,Math.min(1.65,1/z))
    g.save()
    g.translate(x,y);g.scale(scale,scale)
    g.font='bold 13px Barlow, "Microsoft YaHei", sans-serif'
    g.textAlign='center'
    g.textBaseline='middle'
    const label=done?'✓ '+text:text, width=Math.ceil(g.measureText(label).width/2)+10
    if(Math.abs(hx-x)<width*scale+12 && hy>=y-15*scale && hy<y+62*scale)g.translate(0,-48/scale)
    rect(g,'#151424e8',-width,-11,2*width,22)
    rect(g,done?'#89d995':accent,-width,-11,3,22)
    g.fillStyle=done?'#a6f0c6':'#fff5de'
    g.fillText(label,0,0)
    if(progress!==undefined)rect(g,accent,-width,10,2*width*progress,3)
    g.restore()
  }
  if(v.stage==='study') {
    const a=path==='magic'?say('Borrow current','借流术'):path==='clan'?say('Twin yoke','双牛并轭'):say('Whistle','短笛引象')
    const b=path==='magic'?say('Stone seal','定形印'):path==='clan'?say('Snare','活结绳套'):say('Blue harness','蓝绳分力')
    sign(l,y-87,a,v.left,phase==='left'&&!v.escort?p:undefined)
    sign(r,y-87,b,v.right,phase==='right'?p:undefined)
    if(v.escort)sign(0,-92,say('Lead here','牵至此处'))
  }
  const name=path==='magic'?say('Tide arches','引潮水廊'):path==='clan'?say('Ox gate','兽力重闸'):say('Shore hoist','重载索台')
  if(v.left&&v.right) {
    const gate=running&&path==='clan'
    const title=gate?(gateWindow(v,f.tick)==='drop'?say('Drop now!','落闸！'):say('Let cart pass','等车过闸')):name
    sign(0,built||phase==='build'?-147:-101,title,v.stage==='complete',running||phase==='build'?p:undefined)
  }
  g.restore()
}
