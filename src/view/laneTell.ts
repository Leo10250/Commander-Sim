import type { Zone } from '../game/content'
import { clamp } from '../game/model'
import { canvas, rect, stamp, type Brush } from './art'

type Lane = 'charge' | 'beam' | 'bolt' | 'rush'
const ink = '#31152b', ember = '#ff3426', amber = '#ff9227', ivory = '#fff5ba'
const escape = ['....kkk....','...kwwwk...','..kwwhwwk..','.kwwhkhwwk.','kwwhk.khwwk','khhk...khhk','.kk.....kk.']
const spike = ['kk........', 'kwkk......', 'khwwkk....', '.khhwwkk..', '..khhhwwkk', 'kkwwwwwwwk',
  '..khhhwwkk', '.khhwwkk..', 'khwwkk....', 'kwkk......', 'kk........']
const spark = ['....w....','....w....','..kwhwk..','..whhhw..','wwhhwhhww','..whhhw..','..kwhwk..','....w....','....w....']
const slash = ['kkk......','kwwkk....','.khwwkk..','..khhwwk.','...khhwwk','....khhwk',
  '...khhwwk','..khhwwk.','.khwwkk..','kwwkk....','kkk......']

// The worker tests a rectangle, plus a full disc at the tank's endpoint.
// If a wall stops it immediately, the disc can extend behind the origin.
function footprint(g: Brush, length: number, radius: number, round: boolean, lit: number, hot: boolean) {
  const end = length + (round ? radius : 0)
  function layer(inset: number, color: string) {
    const r = radius - inset
    const span = (x: number, y: number, w: number, h: number) => {
      if (w <= 0) return
      if (inset === 2) g.clearRect(x, y, w, h)
      rect(g, color, x, y, w, h)
      if (inset === 0 && lit > x) rect(g, hot ? ivory : amber, x, y, Math.min(w, lit-x), h)
    }
    if (!round) return span(inset, -r, length - 2*inset, 2*r)
    for (let y = -r; y < r; y++) {
      const tip = Math.round(Math.sqrt(r*r - (y+.5)**2))
      const left = Math.min(inset, length-tip)
      span(left, y, length+tip-left, 1)
    }
  }
  layer(-1, ink)
  layer(0, ember)
  layer(1, '#a30f2b')
  layer(2, hot ? '#e721237d' : '#c50c2368')
  // Keep the whole lane dangerous. Only the edge and the weapon charge up.
  if (hot) {
    for (const side of [-radius, radius-1]) rect(g, ivory, 0, side, length, 1)
    if (lit >= end-1 && !round) rect(g, ivory, length-1, -radius, 1, 2*radius)
  }
}

// The two tread belts end in a riveted steel plough. Each link ignites
// when the charge reaches it, leaving a dark outer track for contrast.
function tank(g: Brush, n: number, r: number, lit: number, hot: boolean) {
  const depth = Math.min(5, Math.floor(r*.34))
  for (const s of [-1, 1]) {
    g.save()
    g.scale(1,s)
    rect(g, ink, 0, 1-r, n, depth+1)
    for (let x = 1; x < n-3; x+=6) {
      const w = Math.min(n-x, 5)
      const on = x < lit
      rect(g, on ? '#b44421' : '#773444', x, 1-r, w, depth)
      rect(g, on ? hot ? ivory : '#ffcb52' : '#ef5a2e', x, 1-r, w, 1)
      rect(g, on ? '#ff9d33' : '#ad5351', x+1, 2-r, w-2, depth-1)
      rect(g, on ? ivory : '#ffd686', x+2, 2-r, 1, 1)
    }
    const span = Math.floor(.68*r)
    for (let y=0; y<span; y++) {
      const x = n + Math.floor(.6*r) - Math.floor(y*.83)
      rect(g, ink, x-7, y, 9, 1)
      rect(g, '#954031', x-6, y, 7, 1)
      rect(g, hot ? ivory : '#ffc04b', x-2, y, 3, 1)
      if (y===2 || y===span-3) rect(g, ivory, x-5, y, 1, 1)
    }
    g.restore()
  }
}

// Space between the paired coils keeps the centre of the ray legible
// even when a unit is standing directly over the bright scanning point.
function beam(g: Brush, n: number, r: number, lit: number, hot: boolean, quiet: boolean) {
  const core = hot ? '#fffadd' : '#94eeff'
  rect(g, '#56257696', 1, -r+2, n-2, 2*r-4)
  rect(g, '#420e58', 1, -2, n-2, 4)
  rect(g, '#f065ee', 1, -1, n-2, 2)
  rect(g, core, 0, -1, lit, 2)
  for (const side of [-1,1]) {
    g.save()
    g.scale(1,side)
    for (let x=5; x<n-6; x+=17) {
      const on = lit >= x
      rect(g, ink, x-3, 1-r, 8, 3)
      rect(g, on ? core : '#db6dff', x-2, 1-r, 6, 2)
      rect(g, ink, x, 3-r, 2, 2)
      rect(g, on ? ivory : '#ff9de9', x, 3-r, 2, 1)
      if (r>9) rect(g, on ? core : '#ea72ee', x, -5, 2, 1)
    }
    g.restore()
  }
  if (!quiet && n>10) stamp(g, spark, clamp(lit,5,n-5)-4, -4, { k:ink, w:'#ed82fc', h:core })
}

function bolt(g: Brush, n: number, r: number, lit: number, hot: boolean) {
  // The broadhead stays at the endpoint. Light travels along the shaft.
  if (n < 14) return
  rect(g, ink, 2, -2, n-8, 4)
  rect(g, '#fa8029', 2, -1, n-8, 2)
  rect(g, ivory, 2, -1, Math.min(n-8,lit), 2)
  for (const side of [-1,1]) {
    g.save()
    g.scale(1,side)
    for (let x=3; x<n-13; x+=18) {
      for (let i=0; i<4; i++) {
        rect(g, ink, x+i, -6+i, 7, 2)
        rect(g, x<lit ? '#ffda58' : '#d54327', x+i+1, -6+i, 5, 1)
        rect(g, hot ? ivory : '#ffbd43', x+1+i, 1-r+i, 2, 1)
      }
    }
    g.restore()
  }
  stamp(g, spike, n-12, -5, { k:ink, w:ivory, h:hot ? '#ffdf4e' : '#ffa424' })
}

function rush(g: Brush, n: number, r: number, lit: number, hot: boolean, p: number, quiet: boolean) {
  for (let i=0; i<3; i++) {
    const x = Math.round(n*(.39+i*.2) + (quiet ? 0 : 6*p))
    if (x+9>n) continue
    stamp(g, slash, x, -5, { k:ink, w:ivory, h:x<lit || hot ? '#ffab2f' : ember })
    for (const side of [-1,1]) {
      const y = side*(r-4)
      rect(g, '#ae0d23', x-11, y, 16, 2)
      rect(g, hot ? ivory : amber, x-6, y, 11, 1)
    }
  }
}

// A single native-resolution sheet avoids seams between rotated pixels.
// Keep the sprite bounded even for the longest emitter or very low zoom.
let sheet: Brush | undefined
function lane(g: Brush, kind: Lane, length: number, radius: number, progress: number, hot: boolean, scale: number, quiet: boolean) {
  if (radius<=0) return
  const p = clamp(progress,0,1)
  const r = clamp(Math.round(radius/Math.max(1.8,1.2/scale)),7,24)
  const n = clamp(Math.round(length*r/radius),length ? 1 : 0,256)
  const round = kind==='charge'||n===0
  const lit = Math.round((n+(round ? r : 0))*p)
  const left = r+2, top = r+13, width = n+2*left, height = 2*top
  const b = sheet ??= canvas(310,76)
  b.clearRect(0,0,width,height)
  b.save()
  b.translate(left,top)
  footprint(b,n,r,round,lit,hot)
  if (kind==='charge') tank(b,n,r,lit,hot)
  if (kind==='beam' && n>3) beam(b,n,r,lit,hot,quiet)
  if (kind==='bolt') bolt(b,n,r,lit,hot)
  if (kind==='rush') rush(b,n,r,lit,hot,p,quiet)
  // Always point across the path. Running ahead of the ram still hurts.
  if (n>=22 && scale*radius>=13) for (const side of [-1,1]) {
    b.save()
    b.scale(1,side)
    const lift = quiet ? 0 : Math.round(1-Math.cos(p*Math.PI*4))
    // Leave the centre clear for the hero, facing arrow and timing plaque.
    const x=Math.round(n*.29)-5
    stamp(b, escape, x, -r-10-lift, {k:ink,w:ivory,h:hot?'#ffd96d':amber})
    if(n>=90)stamp(b,escape,n-x-11,-r-10-lift,{k:ink,w:ivory,h:hot?'#ffd96d':amber})
    b.restore()
  }
  b.restore()
  g.save()
  g.imageSmoothingEnabled = false
  g.scale(round ? (length+radius)/(n+r) : length/n,radius/r)
  g.drawImage(b.canvas, 0,0,width,height, -left,-top,width,height)
  g.restore()
}

export function laneTell(g: Brush, z: Zone, scale: number, quiet: boolean) {
  const k=z.kind
  if (k!=='charge' && k!=='beam' && k!=='bolt') return
  const dx=z.tx-z.x, dy=z.ty-z.y
  g.save()
  g.translate(z.x,z.y)
  g.rotate(Math.atan2(dy,dx))
  lane(g,k,Math.hypot(dx,dy),z.radius,1-z.left/z.total,z.left<=.3,scale,quiet)
  g.restore()
}

export function strikeLane(g: Brush, kind:'rush'|'bolt', length: number, radius: number, progress: number, left:number, quiet: boolean) {
  lane(g,kind,length,radius,progress,left<=.3,1,quiet)
}
