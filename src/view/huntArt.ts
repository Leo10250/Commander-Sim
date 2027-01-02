import { TILT } from '../game/model'
import type { WarCue } from '../game/war'
import { oval, rect, stamp, type Brush } from './art'

// A moon seen through the open jaws of the ancestor. Riders inherit the
// same call and tracks, in the glacial colours of the claimed den.
const muzzle = [
  '....................##...',
  '..................##ww#..',
  '...............###wwma#..',
  '#............##wwmaa##...',
  '#w#.......###wwaam##..##.',
  '#wa##.####mwwaa##w#..#w#.',
  '.#waa##awwwaaam#....#am#.',
  '.#wmaamaawaa###....#am#..',
  '.#wmmmaaawm##..#..#am#...',
  '..#mmamma####ww###am#....',
  '..#ammmmmaaaammmma##.....',
  '.#waammmaaaammma##.......',
  '#waammmmmaammm##.........',
  '##amm#mmmmmmaa#..........',
  '.#mm##mmmmmaam#..........',
  '#am#.#mmmmaaam#..........',
  '##..#mmmaamm#ma#.........',
  '...#mmammm##.###.........',
  '..#maa###m#..............',
  '..#m##...##..............',
  '..##.....................',
]

const ivory = '#fffde0', ink = '#25172d'
const paw = ['..w.w..','w.....w','...a...','..aaa..','.aamaa.']
const teeth = ['#############','##wmaaaaamw##','.#wh##w##hw#.','.#wm#.#.#mw#.','..#w#...#w#..','...#.....#...']

export function huntArt(g: Brush, c: WarCue, t: number, quiet: boolean) {
  const dx = c.tx-c.x, dy = (c.ty-c.y)*TILT
  const edge = c.ally ? '#67f5ff' : '#ffbf62'
  const shade = c.ally ? '#2962ab' : '#9d343a'
  const p = { '#':ink, w:ivory, a:edge, m:shade, h:'#fca375' }
  if (c.kind==='wolfHowl') {
    const rise = quiet ? .6 : Math.sin(t*Math.PI*.5)
    g.globalAlpha *= quiet ? 1 : Math.min(1,t*9,(1-t)*4)
    if (!quiet) {
      // A broken sound wave catches at the other wolves' feet.
      for (let i=0; i<2; i++) {
        const r = 13+rise*84-i*22
        if (r<=0) continue
        g.strokeStyle = i ? ivory+'73' : edge+'be'
        g.lineWidth = 2
        for (let k=0; k<6; k++) {
          g.beginPath()
          g.ellipse(0,0,r,r*.43,0,k*1.047+.1,k*1.047+.86)
          g.stroke()
        }
      }
    }
    g.translate(0,-Math.round(39+25*rise))
    g.scale(dx<0?-1:1,1)
    oval(g,edge+'45',1,-3,20,20)
    oval(g,edge,1,-3,15,15)
    oval(g,ivory,2,-2,13,13)
    stamp(g,muzzle,-12,-10,p)
    for (let i=0; i<3; i++) {
      const x = 13+(quiet?0:Math.round(rise*5))
      const y = -16+i*4
      rect(g,ivory,x+i,y,4,2)
      rect(g,edge,x+i+4,y+i-1,2,2)
    }
  } else if (c.kind==='wolfCrouch') {
    // Bright eyes, two tiny paw prints and closing incisors on the
    // committed landing point. These never follow the dodging player.
    const eyeX = dx<0 ? -14 : 12
    rect(g,ink,eyeX-3,-16,7,4)
    rect(g,edge,eyeX-2,-15,5,2)
    rect(g,ivory,eyeX,-16,1,4)
    if (!quiet && Math.hypot(dx,dy)>64) {
      for (let i=0; i<2; i++) {
        const u = .37+i*.2
        if (t>i*.28) {
          g.save()
          g.translate(Math.round(dx*u),Math.round(dy*u)+(i?0:-6))
          g.rotate(Math.atan2(dy,dx)+Math.PI/2)
          g.scale(1.55,1.55)
          stamp(g,paw,-3,-3,p)
          g.restore()
        }
      }
    }
    g.translate(Math.round(dx),Math.round(dy))
    const open = quiet ? 22 : 33-Math.floor(14*t)
    for (const d of [-1,1]) {
      g.save()
      g.scale(d,1)
      g.translate(open,0)
      g.scale(1.8,1.8)
      stamp(g, ['...##','..#a#','.#wa#','#ww#.', '.#wa#','..#a#','...##'],-3,-3,p)
      rect(g,edge,-5,-5,3,2)
      rect(g,edge,-5,4,3,2)
      g.restore()
    }
  } else if (c.kind==='wolfLeap') {
    if (quiet) return
    const x = dx*t, y = dy*t
    const h = 15*Math.sin(t*Math.PI)
    oval(g,'#221b3055',x,y,13,4)
    g.globalAlpha *= Math.min(1,(1-t)*5)
    for (let i=0; i<11; i++) {
      const u = Math.max(0,t-i*.038)
      const a = dx*u, b = dy*u-15*Math.sin(u*Math.PI)
      const s = i%2 ? 2 : 4
      rect(g,i<5?ivory:edge,a-s/2,b-11+Math.sin(i*2)*4,s,2)
      if (i>4) rect(g,shade,a,b-8,2,2)
    }
    rect(g,edge,x-1,y-h-14,3,3)
  } else if (c.kind==='wolfFangs') {
    const open = quiet ? 5 : Math.round(3+Math.abs(t-.43)*17)
    g.globalAlpha *= Math.min(1,(1-t)*3)
    g.translate(0,-10)
    for (const d of [-1,1]) {
      g.save()
      g.scale(1.6,d*1.45)
      stamp(g,teeth,-6,-open-2,p)
      g.restore()
    }
    if (t>.35 && !quiet) for (let j=0; j<7; j++) {
      const r = 12+24*(t-.35), a = j*2.4
      rect(g,j%2 ? edge : ivory,Math.cos(a)*r,Math.sin(a)*r,3,3)
    }
  } else if (c.kind==='wolfDrag' && !quiet) {
    g.globalAlpha *= 1-t*t
    for (let i=0; i<t*12; i++) {
      const u=i/12, x=u*dx, y=u*dy
      for(const d of [-1,1]){
        rect(g,'#61364599',x-dy*.09*d,y+dx*.09*d,5,3)
        if(i%3===0)rect(g,'#ffd996',x-dy*.14*d,y+dx*.14*d-17*(t-u),4,3)
      }
    }
  }
}
