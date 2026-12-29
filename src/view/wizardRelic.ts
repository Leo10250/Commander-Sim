import type { Zone } from '../game/content'
import { clamp, TILT } from '../game/model'
import { rect, stamp, type Brush } from './art'

const ink = '#261437', leather = '#522678', edge = '#b977ff', rune = '#94fff8'
const gold = '#ffbf4f', page = '#fff1b9', light = '#fffcee', tau = 2 * Math.PI
const unit = (t: number) => clamp(t,0,1)
const script = [
  ['..x..','.xxx.','x.x.x','..x..','.x.x.'],
  ['xx.xx','.x.x.','..x..','.x.x.','x...x'],
  ['x...x','x.x.x','xxxxx','..x..','..x..'],
  ['..x..','.x.x.','x...x','.x.x.','..x..'],
  ['x...x','.x.x.','..x..','..x..','..xxx'],
  ['..x..','xxxxx','.x.x.','..x..','..x..'],
]

function star(g: Brush, x: number, y: number, r: number) {
  if (r<1) return
  rect(g,edge,x-r,y-1,2*r,3)
  rect(g,edge,x-1,y-r,3,2*r)
  rect(g,light,x-r*.7,y,1.4*r,1)
  rect(g,light,x,y-r*.8,1,1.6*r)
  rect(g,light,x-2,y-2,5,5)
}

function leaf(g: Brush, x: number, y: number, a: number, size: number) {
  g.save()
  g.translate(Math.round(x),Math.round(y))
  g.rotate(a)
  g.scale(size,size)
  rect(g,ink,-5,-7,10,14)
  rect(g,page,-4,-6,8,12)
  rect(g,light,-4,-6,7,2)
  rect(g,leather,-3,-2,6,1)
  rect(g,leather,-3,0,4,1)
  rect(g,leather,-3,2,5,1)
  rect(g,gold,2,4,2,2)
  g.restore()
}

// The gold clasp and bookmark identify the same book, from the fallen
// wizard to the commander's shoulder to the last page of the spell.
export function grimoire(g: Brush, open: number, time: number, size = 1) {
  g.save()
  g.scale(size,size)
  const width = 12+17*open
  rect(g,ink,4,10,8,18)
  rect(g,'#f74a68',6,10,4,16)
  for (const side of [-1,1]) {
    g.save()
    g.scale(side,1)
    g.rotate(-.16*open)
    rect(g,ink,-1,-19,width+5,41)
    rect(g,gold,0,-17,width+2,37)
    rect(g,leather,0,-15,width,33)
    rect(g,edge,1,-14,width-2,2)
    rect(g,ink,width-4,-14,3,30)
    for (const y of [-17,12]) rect(g,gold,width-5,y,7,7)
    if (open>0) {
      const spread = open*(width+1)
      rect(g,'#b37b6b',0,-15,spread,33)
      rect(g,page,1,-16,spread,31)
      rect(g,light,2,-16,spread-2,3)
      rect(g,'#e1aa68',0,-16,2,31)
      if(spread>8) {
        for(let i=0;i<6;i++) {
          const y=-11+i*4
          rect(g,i?leather:'#be476e',4,y,(spread-6)*(i%3===1 ? .65 : 1),i?1:2)
          rect(g,page,6+i*3%Math.max(1,spread-8),y,2,1)
        }
      }
    }
    g.restore()
  }
  if (!open) {
    rect(g,ink,-13,-17,4,36)
    for (const y of [-14,9]) rect(g,gold,-14,y,6,4)
    rect(g,page,-8,16,20,3)
    rect(g,'#f74a68',6,16,4,4)
  }
  if (open>.46 && time) {
    const wave = (time*2.6)%1
    g.save()
    g.scale(Math.cos(wave*Math.PI),1)
    g.rotate(-.12-.23*Math.sin(wave*Math.PI))
    rect(g,'#e9bd7e',0,-17,width,31)
    rect(g,light,1,-17,width-2,29)
    for(let i=0;i<5;i++)rect(g,edge,4,-12+i*4,width-9,1)
    g.restore()
  }
  const seal = 13*open
  g.translate(0,seal)
  g.rotate(Math.PI/4)
  for(const [i,c] of [ink,gold,leather,edge,rune,light].entries()) {
    const r = (10-i*1.7)*(1-open*.45)
    rect(g,c,-r,-r,2*r,2*r)
  }
  g.restore()
}

export function readSpell(g: Brush, progress: number, time: number) {
  const open = unit((progress-.08)*2.25), spell = unit((progress-.3)/.7)
  const r = 31 + 20*open
  for (let i=0;i<6;i++) {
    const a = i*tau/6+time*(.7+spell)
    const x = r*Math.cos(a), y = r*Math.sin(a)*.56-17*open
    if(open>.1)leaf(g,x,y,a+.7,.68+open*.38)
    else star(g,x,y,4+2*Math.sin(i+time*3))
  }
  grimoire(g,open,time)
  if (!open) return
  for (let i=0;i<8;i++) {
    const k=(time*.95+i*.127)%1
    const x=(i%2?1:-1)*(17-14*k)+Math.sin(k*6+i)*5, y=-16-k*(16+36*spell)
    g.save()
    g.globalAlpha*=Math.sin(k*Math.PI)
    g.translate(x,y)
    g.scale(1.45,1.45)
    stamp(g,script[i%6],-2,-2,{x:i%2?rune:page})
    g.restore()
  }
  if (spell) star(g,0,-17-37*spell,4+18*spell)
}

export function pageTrail(g: Brush, x: number, y: number, t: number) {
  for (let i=0;i<7;i++) {
    const k = unit(t-i*.055), sway = Math.sin(k*Math.PI)
    if (k===0) continue
    const dx=x*k + Math.cos(i*3.2)*sway*25
    const dy=y*k - (53+Math.sin(i*5)*22)*sway
    leaf(g,dx,dy,i+k*4,.9)
    star(g,dx+5,dy-6,5)
  }
  g.save()
  g.translate(x*t,y*t-55*Math.sin(Math.PI*t))
  grimoire(g,unit(1-1.8*t),t,.98-.57*t)
  g.restore()
}

// An eight-point star is written across the actual impact footprint.
// The loose pages wind inward. Its bright point lands as the cast ends.
export function inscribe(g: Brush, z: Zone, quiet: boolean) {
  const t = quiet ? .64 : unit(1-z.left/z.total)
  const a = quiet ? 0 : t*.75
  g.save()
  g.translate(z.tx,z.ty*TILT)
  g.scale(1,TILT)
  g.rotate(a)
  for (const r of [z.radius*.64,z.radius*.91]) {
    g.beginPath()
    g.arc(0,0,r,0,tau)
    g.strokeStyle='#dda7ffc7'
    g.lineWidth=2.5
    g.stroke()
  }
  g.beginPath()
  for(let i=0;i<=8;i++) {
    const angle=i*tau*3/8
    g.lineTo(Math.cos(angle)*z.radius*.65,Math.sin(angle)*z.radius*.65)
  }
  g.fillStyle='#943cfa3f'
  g.fill()
  g.strokeStyle='#e2bcffcc'
  g.lineWidth=2
  g.stroke()
  for(let i=0;i<12;i++) {
    g.save()
    g.rotate(i*tau/12)
    g.translate(0,-z.radius*.78)
    g.scale(3,3)
    stamp(g,script[i%6],-2,-2,{x:i<12*t?light:edge})
    g.restore()
  }
  g.restore()
  if (quiet) return
  g.save()
  g.translate(z.tx,z.ty*TILT)
  for(let i=0;i<9;i++){
    const angle=i*tau/9+4*t, r=(1-t*t)*z.radius*.81
    const x = Math.cos(angle)*r, y = Math.sin(angle)*r*TILT-Math.sin(Math.PI*t)*66
    leaf(g,x,y,angle*2,1.24)
    star(g,x,y,5)
  }
  const up = 1-t**4
  g.save()
  g.translate(0,-129*up)
  g.globalAlpha*=unit((1-t)*5)
  grimoire(g,1,t,1.1)
  g.restore()
  for(let i=0;i<3;i++) {
    const width=[15,7,2][i]*(1+.4*t)
    rect(g,['#9f45ff42','#e194ff85','#fffeddbc'][i],-width,-100*up,2*width,100*up)
  }
  star(g,0,-93*up,14+22*t)
  g.restore()
}

// The inward spiral reverses on impact, throwing the pages back as runes.
export function releaseSpell(g: Brush, t: number) {
  const sweep = 1-(1-t)**3
  g.globalAlpha*=1-t*t
  for(let i=0;i<9;i++){
    const a=i*tau/9+4+sweep, d=sweep*(95+8*(i%3))
    const x=Math.cos(a)*d, y=Math.sin(a)*d*TILT-(29+9*(i%4))*Math.sin(Math.PI*t)
    g.save()
    g.translate(x,y)
    if(t<.43) leaf(g,0,0,2*a+5*t,1.4-t)
    else {
      g.scale(2,2)
      stamp(g,script[i%6],-2,-2,{x:i%2 ? rune : gold})
    }
    star(g,7,-9,8*(1-t))
    g.restore()
  }
  const h=155*(1-sweep)
  rect(g,'#b85bfc7a',-19,-h,38,h)
  rect(g,'#f4e7ffb4',-6,-h,12,h)
  star(g,0,0,41*(1-sweep))
}
