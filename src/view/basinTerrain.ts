import { type Region, region, palette } from './regions'
import { brush, embankments, roadbed, undergrowth } from './roadbed'
import { hasLandscape } from '../game/landscape'
import { FIELD, MID, TILT } from '../game/model'
import { BANK, CROSSINGS, PIERS, crossingWidth, atlas, inWoods } from '../game/atlas'
import { oval, rect, type FillBrush } from './art'

// Painted into the static ground texture once. Every road, lip of water and
// bridge is derived from the same world coordinates as the simulation.
export function landscape(g: FillBrush, X: (n: number) => number, Y: (n: number) => number, r: () => number) {
  const { sites, biome } = atlas
  const snow = biome === 'taiga', sand = biome === 'badlands'
  const verge = sand ? '#b3734a' : snow ? '#87abab' : '#aac968'
  const bed = sand ? '#b76840' : snow ? '#a7967e' : '#d3ab61'
  const track = sand ? '#f4bb69' : snow ? '#cfb793' : '#e6cb85'
  const deep = sand ? '#287e91' : snow ? '#477fa1' : '#3b9eb9'
  forests(g, X, Y, r)
  const road = (pts: number[][], radius: number) => {
    for (let j = 1; j < pts.length; j++) {
      const a = pts[j - 1],
        b = pts[j],
        n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7)
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          x = X(a[0] * (1 - u) + b[0] * u),
          y = Y(a[1] * (1 - u) + b[1] * u)
        oval(g, verge, x, y, radius + 2 + r() * 4, (radius + 3) * TILT)
        oval(g, bed, x, y, radius + r() * 2, (radius - 1) * TILT)
      }
    }
    for (let j = 1; j < pts.length; j++) {
      const a = pts[j - 1],
        b = pts[j],
        n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3)
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          x = X(a[0] * (1 - u) + b[0] * u),
          y = Y(a[1] * (1 - u) + b[1] * u)
        oval(g, track, x, y, radius - 1, (radius - 3) * TILT)
        rect(
          g,
          r() < 0.65 ? bed : '#fff1ae',
          x + (r() - 0.5) * radius * 2,
          y + (r() - 0.5) * radius,
          1 + r() * 6,
          1 + r(),
        )
      }
    }
  }
  if(hasLandscape()){
    undergrowth(g,X,Y,r)
    roadbed(g,X,Y,r)
  }else roads(road)
  for (const p of hasLandscape()?sites.slice(2,4):sites.slice(0,6)) {
    oval(g, verge, X(p.x), Y(p.y), 68, 51)
    oval(g, '#dfbb76', X(p.x), Y(p.y), 62, 46)
    for (let j = 0; j < 60; j++)
      rect(g, j % 2 ? '#edd191' : '#cbab6f', X(p.x) + r() * 88 - 44, Y(p.y) + r() * 57 - 26, r() * 6 + 2, 2)
  }
  const x = X(MID.x),
    y = Y(0),
    bottom = Y(FIELD.height),
    w = X(MID.x + BANK) - x
  for (let i = y; i <= bottom; i++) {
    for (const dir of [-1, 1]) {
      const n = Math.floor(r() * 4)
      // Sandbars and reedbeds outside the navigable channel.
      const bend = Math.round(19 + 10 * Math.sin(i/49 + dir * 4) + 8 * Math.sin(i/17))
      const px = dir > 0 ? x + w : x - w - bend
      rect(g, sand ? '#cb7948' : snow ? '#d7eee5' : '#87b653', px, i, bend + 1, 1)
      rect(g, sand ? '#ffcb7e' : snow ? '#e4fff3' : '#dfcd7a', px + (dir>0 ? 0 : Math.floor(bend/2)), i, bend/2 + 1, 1)
      if (r()<.12) {
        const cx = x + dir * (w + bend + 5)
        rect(g, '#537a54',cx,i-4,2,5)
        rect(g, '#718947',cx+3,i-8,1,9)
        rect(g, '#965434',cx+2,i-11,3,4)
      }
      rect(g, '#619b54', x + dir * (w + 4) - 5, i, 12, 1)
      rect(g, '#927245', x + dir * w - 2, i, 6, 1)
      rect(g, '#e4c581', x + dir * (w + 1) - 2, i, 3, 1)
      rect(g, '#77dae0', x + dir * (w - 4) - 4, i, 8, 1)
      rect(g, '#4bbcca', x + dir * (w - 8) - n - 2, i, 6 + n, 1)
    }
    rect(g, deep, x - w + 8, i, w * 2 - 16, 1)
  }
  for (let i = 0; i < 860; i++) {
    rect(
      g,
      r() > 0.42 ? '#51afc8' : '#8cdad8',
      x + (r() - 0.5) * (w * 2 - 14),
      y + r() * (bottom - y),
      2 + r() * 6,
      1,
    )
  }
  // Keep the waterline true, but break up the bank with little shoals,
  // mossy stones, isolated rushes and patches of reflected sky.
  if(hasLandscape())for(const side of [-1,1]){
    for(let i=y;i<bottom;i+=5+r()*13){
      if(CROSSINGS.some(c=>Math.abs(Y(c)-i)<Y(crossingWidth(c))-y+2))continue
      const u=x+side*(w+5+r()*13)
      oval(g,'#5f914b',u,i,5+r()*9,6+r()*7)
      oval(g,sand?'#d99755':snow?'#a4cfcb':'#96bf53',u+1,i-2,6+r()*8,5+r()*6)
      const a=x+side*(w-2)
      if(r()<.37){
        const size=2+r()*5
        oval(g,'#296f7d',a,i,size+2,size)
        oval(g,'#586269',a,i-1,size,size)
        oval(g,'#a69e83',a+1,i-3,size-1,size*.6)
        rect(g,'#ffecb5',a,i-4,size*.78,1)
        rect(g,'#bbfff8',a-size,i+size,size*1.75,1)
      }else{
        const k=r()*6
        oval(g,'#e6cc83',a+side*6,i,7,k+2)
        oval(g,'#528751',a+side*8,i-1,6,k+2)
        for(let l=0;l<9;l++){
          const s=a+side*(l+1),h=2+r()*8
          rect(g,l%2?'#29574a':'#7faa38',s,i-h,1,h+1)
          rect(g,l%3?'#d2dc5a':'#a0552b',s,i-h-1,1,2)
        }
      }
    }
  }
  for (const v of CROSSINGS) {
    const cy = Y(v),
      h = Y(v + crossingWidth(v)) - cy
    const X0 = x - w - 13
    for (let i = X0; i < x + w + 13; i += 6) {
      rect(g, '#654633', i, cy - h, 6, 2 * h)
      rect(g, r() < 0.5 ? '#bf8548' : '#cc9350', i, cy - h, 5, 2 * h - 1)
      rect(g, '#e2ad68', i, cy - h + 2, 1, 2 * h - 4)
      for (let j = 0; j < 8; j++) rect(g, '#ac713e', i + 3, cy - h + r() * h * 2, 1, r() * 12)
    }
    for (const py of [cy - h, cy + h]) {
      rect(g, '#72402a', X0 - 1, py - 4, w * 2 + 26, 5)
      rect(g, '#e6a862', X0, py - 4, w * 2 + 24, 2)
      for (let i = X0; i < x + w + 15; i += 16) {
        rect(g, '#553728', i - 2, py - 8, 6, 10)
        rect(g, '#a9693b', i - 1, py - 7, 4, 8)
        rect(g, '#ffd180', i - 1, py - 8, 4, 2)
      }
    }
  }
  if(hasLandscape())embankments(g,X,Y,r)
  for (const p of PIERS) {
    const px = X(p.x),
      py = Y(p.y)
    for (let i = -6; i <= 6; i++) {
      rect(g, '#72452f', px - 31, py + i * 5, 64, 5)
      rect(g, '#d6a160', px - 30, py + i * 5, 62, 4)
    }
    rect(g, '#493123', px - 25, py - 36, 5, 39)
    rect(g, '#ebd595', px - 24, py - 35, 2, 35)
    rect(g, '#f5db8e', px - 21, py - 34, 14, 8)
  }
}

export function roads(road:(points:number[][],width:number)=>void) {
  for (const path of atlas.trails) road(path.points.map(p=>[p.x,p.y]), path.radius)
}

function forests(g: FillBrush, X: (n: number) => number, Y: (n: number) => number, r: () => number) {
  const plants: { x: number; y: number; kind: Region }[] = []
  for (const grove of atlas.groves) {
    const n = Math.ceil((grove.rx*grove.ry) / 1070)
    for (let i=0;i<n;i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r())
      const p = { x: grove.x + grove.rx * Math.cos(a)*d, y: grove.y + grove.ry * Math.sin(a)*d }
      if (p.x<30 || p.x>FIELD.width-30 || p.y<60 || p.y>FIELD.height-30 || !inWoods(p)) continue
      const x = X(p.x), y = Y(p.y)
      const kind=region(p.x,p.y)
      const floor=palette(p.x,p.y).shade
      if(hasLandscape()){
        oval(g, floor+'59', x, y, 10 + r()*7, 6 + r()*7)
        if(r()<.52)brush(g,x,y,r,kind)
        continue
      }
      oval(g, floor, x, y, 17 + r()*6, 11 + r()*6)
      oval(g,'#16213631',x,y,15,7)
      plants.push({x,y,kind})
    }
  }
  // Paint back to front only once per seed. All brush is traversable.
  plants.sort((a,b)=>a.y-b.y)
  for (const {x,y,kind} of plants) {
    const snow=kind==='taiga', sand=kind==='badlands', gold=kind==='copper'
    const canopy = snow ? '#528785' : '#275a39'
    const height = 20 + Math.floor(r()*16)
    oval(g,'#15303765',x-6,y,14,5)
    if (kind==='orchard' || gold) {
      const dark=gold?'#832e2b':'#7b3159', mid=gold?'#c25222':'#c65b82'
      const hi=gold?'#f49431':'#ff9baf', sun=gold?'#ffdc64':'#ffd6d6'
      rect(g,'#4f2d33',x-2,y-17,5,17)
      rect(g,'#a96d47',x+1,y-16,2,14)
      for(const [dx,dy,w] of [[0,0,13],[-8,-3,8],[7,-4,9],[1,-8,11]]){
        const yy=y-height*.64+dy
        oval(g,dark,x+dx,yy,w,8)
        oval(g,mid,x+dx,yy-2,w,7)
        oval(g,hi,x+dx+1,yy-4,w-2,6)
        for(let j=0;j<5;j++)rect(g,sun,x+dx+r()*9-4,yy-5-r()*4,1+r()*3,2)
      }
      rect(g,hi,x+5,y-1,3,1)
      rect(g,sun,x-6,y+2,3,1)
      continue
    }
    if(kind==='fen'){
      // Bioluminescent caps with teal gills and curling stalks.
      const w=Math.round(height*.43)
      rect(g,'#273452',x-3,y-height+6,7,height-6)
      rect(g,'#66cabb',x,y-height+8,3,height-9)
      oval(g,'#25234c',x,y-height+7,w+1,8)
      oval(g,'#62f7d5',x,y-height+8,w,5)
      oval(g,'#5b438f',x,y-height+4,w,7)
      oval(g,'#907ad6',x+1,y-height+1,w-4,5)
      for(const j of [-1,0,1])rect(g,'#baf8ef',x+j*6-1,y-height+2+Math.abs(j)*2,3,2)
      rect(g,'#b6ffe8',x+6,y-4,2,2)
      continue
    }
    if (sand && r() < .52) {
      // Wind-carved rock stacks, with a dark undercut and sunlit top.
      const w = 7 + Math.floor(r()*6)
      for (let i = 0; i < height; i++) {
        const j = Math.floor(i/7)
        const width = w + (i<3?3:0) - j + (i%8>5?1:0)
        rect(g,'#702f3a',x-width,y-i,width*2,1)
        rect(g,i%8===6?'#8e3b3b':'#ac4e36',x-width+2,y-i,width+4,1)
        rect(g,i%8===6?'#b6543b':'#db723d',x+1,y-i,width-2,1)
      }
      oval(g,'#ee9550',x,y-height,w-1,3)
      rect(g,'#ffd37c',x+2,y-height-2,w-4,2)
      continue
    }
    if (sand) {
      rect(g,'#305545',x-3,y-height+9,7,height-8)
      rect(g,'#829546',x,y-height+10,3,height-10)
      rect(g,'#305545',x-9,y-16,5,10)
      rect(g,'#305545',x-9,y-10,7,5)
      rect(g,'#587947',x+4,y-14,6,4)
      rect(g,'#829546',x+7,y-20,4,9)
      rect(g,'#fcd36f',x+6,y-22,5,3)
      continue
    }
    rect(g,'#53352b',x-2,y-15,5,16)
    rect(g,'#a06339',x+1,y-14,2,13)
    const base = canopy
    const crown = snow ? '#2e656f' : '#3b844e'
    const light = snow ? '#b0d8d7' : '#7eb240'
    const top = snow ? '#e2faf2' : '#aed357'
    for (let l=0;l<3;l++) {
      const width = Math.floor(height*.42) - 2*l
      const py = y - Math.round(height * (.72 + .24*l))
      const h = Math.floor(height*.52)
      for (let i=0;i<=h;i++) {
        const w = Math.ceil(i*width/h)
        const dx = (i%7===1 && i>4)?2:0
        rect(g,i>h-3?base:crown,x-w+dx,py+i,2*w+1,1)
        if(i<h-2)rect(g,light,x-2+dx,py+i,w+2,1)
        if(i<h-4 && (i%7 < 4 || snow))rect(g,top,x+w-3+dx,py+i,4,1)
      }
    }
  }
}
