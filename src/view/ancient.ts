import { alliedZone } from './playerColors'
import type { Loot, Site, Zone, Prize, Research } from '../game/content'
import { SITE_RADIUS } from '../game/map'
import { clamp, TILT, type Frame, type Side } from '../game/model'
import { visibility } from '../game/vision'
import { canvas, oval, rect, stamp, type Brush } from './art'
import { grimoire, inscribe, pageTrail, readSpell, releaseSpell } from './wizardRelic'
import { debris, recoveryCrewArt } from './recoveryArt'
import { SKILLS } from '../game/skillRules'
import { techniques } from '../game/discoveries'

const midnight = '#231c42', brass = '#f49b37', sun = '#ffde79', white = '#fffad7'
const jade = '#55ffdf', violet = '#db98ff', tau = Math.PI * 2
const part = (n:number) => clamp(n, 0, 1)
const ease = (n:number) => 1 - (1 - part(n)) ** 3
const lens = [
  '.....###.....',
  '....#wwg#....',
  '...#wggoa#...',
  '..#wg###oa#..',
  '.#wg#ccc#oa#.',
  '#wg#cbwwc#oa#',
  '#g#ccbwccc#g#',
  '#a#cccccbc#g#',
  '.#a#cccb#og#.',
  '..#a#bb#og#..',
  '...#a##og#...',
  '....#ago#....',
  '.....#o#.....',
  '......#......',
]
function jewel(g: Brush, x: number, y: number, color: string, size = 1) {
  g.save()
  g.translate(Math.round(x), Math.round(y))
  g.scale(size, size)
  stamp(g, lens, -6, -6, { '#':midnight, w:white, g:sun, o:brass, a:'#99472d', b:'#4a4488', c:color })
  g.restore()
}

function spark(g: Brush, x:number, y:number, radius:number, color:string) {
  rect(g, color, x-radius, y-1, 2*radius, 2)
  rect(g, color, x-1, y-radius, 2, 2*radius)
  rect(g, white, x-2, y-2, 4, 4)
}

// Light spills up from a seam in the stone. A few bright chips run against
// the direction of the shaft, so it still reads on pale sand and snow.
function shaft(g: Brush, height:number, width:number, color:string, phase:number) {
  rect(g, color+'27', -width, -height, 2*width, height)
  rect(g, color+'50', -width/2, -height, width, height)
  rect(g, white+'bc', -2, -height, 4, height)
  for (let i=0;i<16;i++) {
    const t=(phase+i*.617)%1
    const x=(i%2?1:-1)*(width+5+i*7%29)
    rect(g, i%3 ? color : white, x, -height*t, 3, 2+Math.round(t*6))
  }
}

// Six hinged blades of gold unfold in pairs around the same central lens
// that will ride with the commander and reappear on the deployed ward.
function wings(g: Brush, open:number, color:string) {
  for (const dir of [-1,1]) {
    g.save()
    g.scale(dir,1)
    for (let i=2;i>=0;i--) {
      const k=ease((open-i*.16)*1.5)
      g.save()
      g.translate(8,2+i*3)
      g.rotate(1.32-k*(1.84-i*.38))
      const w=11+k*(31-6*i)
      rect(g,midnight,0,-5,w,10)
      rect(g,midnight,w-3,-8,7,10)
      rect(g,'#a04c37',1,-3,w-1,6)
      rect(g,brass,2,-3,w,4)
      rect(g,white,3,-3,w-3,2)
      rect(g,sun,w-2,-6,4,6)
      if (k>.25) rect(g,color,6,-1,(w-9)*k,3)
      g.restore()
    }
    g.restore()
  }
  jewel(g,0,0,color,2)
}

function flash(g:Brush, t:number, radius:number, color:string) {
  if (t<=0 || t>=1) return
  g.save()
  g.globalAlpha*=1-t*t
  const r=radius*ease(t)
  g.strokeStyle=white
  g.lineWidth=4*(1-t)+1
  g.beginPath()
  g.ellipse(0,0,r,r*TILT,0,0,tau)
  g.stroke()
  for (let i=0;i<24;i++) {
    const a=i*2.4, d=r*(.75+(i*3%11)*.037)
    const x=Math.cos(a)*d, y=Math.sin(a)*d*TILT-35*Math.sin(t*Math.PI)
    if (i%4) rect(g,i%3?color:white,x,y,4,6)
    else spark(g,x,y,8*(1-t),color)
  }
  g.restore()
}

// As the flag is raised, pairs of buried pylons climb out of the ground.
// Use the simulation's progress in both directions if the circle is lost.
export function awaken(g: Brush, site: Site, tick: number, quiet: boolean) {
  const age = tick - (site.raisedAt ?? -1000)
  const firing = site.owner !== -1 && age >= 0 && age < 84
  if (!site.progress && !firing) return
  const charge = firing ? 1 : site.progress
  const color = site.name === 'shrine' ? violet : jade
  const clock = quiet ? 0 : tick/60
  g.save()
  g.translate(site.x, site.y*TILT)
  if (firing) {
    if (!quiet) flash(g,age/59,165,color)
    g.globalAlpha *= part((84-age)/42)
  }
  const radius = SITE_RADIUS-9
  for (let i=0;i<8;i++) {
    const a=(i+.5)*tau/8, x=Math.cos(a)*radius, y=Math.sin(a)*radius*TILT
    const rise=ease((charge-(i%4)*.22)*3.3)
    g.fillStyle='#2b204382'
    g.fillRect(x-10,y-3,20,7)
    if (!rise) continue
    const h=Math.round(24*rise)
    rect(g,midnight,x-7,y-h,14,h+2)
    rect(g,'#66436b',x-5,y-h,10,h)
    rect(g,brass,x-5,y-h,3,h)
    rect(g,sun,x-8,y-h,16,3)
    rect(g,color,x-1,y-h,3,h*.8)
    jewel(g,x,y-h-5,color)
    if (quiet) continue
    // The last charge pulls fire from each pylon to the spire.
    const pulse=(clock*1.2+i*.25)%1
    const end = firing ? -83 : -50
    const py=y-h-5
    g.strokeStyle=color+'75'
    g.lineWidth=2
    g.beginPath()
    g.moveTo(x,py)
    g.lineTo(0,end)
    g.stroke()
    spark(g,x*(1-pulse),py+(end-py)*pulse,4+3*charge,color)
  }
  if (firing && !quiet) shaft(g,120+155*part(1-age/60),12, color,clock)
  if (site.name==='shrine' || !firing) {
    jewel(g,0,firing ? -83 : -50,color,2)
    if (!quiet) spark(g,0,firing ? -83 : -50,6+charge*6,color)
  }
  g.restore()
}

const artifact = (l: Loot) => l.kind==='device' || l.kind==='emitter' || l.kind==='relic'
const tint = (l: Loot) => l.kind==='relic' ? violet : l.offer?.studying ?
  l.offer.kind==='earthbreak' ? '#ff8c40' : l.offer.kind==='lostArts' ? '#7fffb1' : '#ff8bfa'
  : l.kind==='emitter' ? '#7cdfff' : jade
const lift = (l: Loot) => 62 + 37*ease(l.progress)

function mirrors(g:Brush, open:number, time:number, split:boolean) {
  const color = split ? '#ff88f6' : '#67edff'
  for (const side of split ? [-1,1] : [0]) {
    g.save()
    g.translate(side*(11+17*open),0)
    if (side) g.scale(.72,.72)
    g.rotate(time*(side||1)*(.62+open))
    for (let i=0;i<6;i++) {
      g.rotate(tau/6)
      const y=-20-12*open
      rect(g,midnight,-7,y-2,14,16)
      rect(g,'#7da6d7',-5,y,10,10)
      rect(g,white,-5,y,3,9)
      rect(g,color,-2,y+3,4,-y)
      rect(g,midnight,-1,y,3,4)
      if (open>.45) rect(g,color,-10,y-3,20,2)
    }
    oval(g,midnight,0,0,13,13)
    oval(g,color,0,0,10,10)
    oval(g,'#353f9a',0,0,7,7)
    spark(g,0,0,5+4*open,white)
    g.restore()
  }
}

function fault(g:Brush,n:number,time:number){
  // The giant's broken stone fist assembles knuckle by knuckle.
  for(let i=0;i<4;i++){
    const x=(i-1.5)*(13+5*(1-n))
    const y=-(i===1||i===2?21:14)-9*Math.sin(Math.PI*part(n*2-i*.28))
    rect(g,midnight,x-7,y-2,14,29)
    rect(g,'#934141',x-5,y,10,25)
    rect(g,brass,x-5,y,10,7)
    rect(g,sun,x-4,y,7,3)
    if(n*5>i)rect(g,'#ff9b3e',x-2,y+8,4,12)
  }
  rect(g,midnight,-23,2,46,23)
  rect(g,'#934141',-19,5,38,17)
  rect(g,sun,-18,17,36,3)
  jewel(g,0,11,'#ff693d',1.2)
  for(let i=0;i<9;i++) {
    const a=i*2.4+time*.7
    rect(g,i%2?brass:midnight,Math.cos(a)*40,Math.sin(a)*32,4+i%4,7)
  }
}

function lostDrone(g:Brush,n:number,time:number) {
  for(const dir of [-1,1]){
    const x=dir*(44-20*ease(n)), y=3*Math.sin(time*5)
    rect(g,midnight,x-5,y-9,10,18)
    rect(g,brass,x-3,y-7,6,11)
    rect(g,midnight,x-12,y-11,24,5)
    rect(g,jade,x-11,y-10,22,2)
    rect(g,'#76ffce89',x-3,y+7,6,5+14*n)
  }
  rect(g,midnight,-17,-14,34,27)
  rect(g,'#427c87',-14,-11,28,21)
  rect(g,white,-10,-3,20,6)
  rect(g,white,-3,-10,6,20)
  rect(g,'#71ffd6',-24,-15+30*((time*.94)%1),48,2)
}

function token(g:Brush,kind:Prize,study:Research['loaded'],n:number,time:number){
  if (kind==='relic') grimoire(g,n,time)
  else if(kind==='emitter') mirrors(g,n,time,study==='arsenal')
  else if(study==='earthbreak') fault(g,n,time)
  else if(study==='lostArts') lostDrone(g,n,time)
  else wings(g,n,jade)
}

const readyIcons=new Map<string,string>()
export function artifactIcon(kind:Prize,study:Research['loaded']){
  const key=study??kind
  if(!readyIcons.has(key)){
    const g=canvas(60,60)
    g.translate(30,28)
    token(g,kind,study,kind==='device' && !study ? .45 : 0,0)
    readyIcons.set(key,g.canvas.toDataURL())
  }
  return '<img alt="" draggable="false" src="'+readyIcons.get(key)+'">'
}

// Return label height in world pixels, keeping the text off the moving parts.
export function recovery(g: Brush, l: Loot, tick: number, quiet: boolean) {
  if (!artifact(l)) {
    recoveryCrewArt(g,l,tick,quiet)
    return l.kind==='egg' ? 94 : l.kind==='survivors' ? 84 : 65
  }
  const color=tint(l), time=quiet?0:tick/60, n=l.progress
  const height=lift(l)+(quiet?0:3*Math.sin(time*3))
  g.save()
  g.translate(l.x,l.y*TILT)
  if (n && !quiet) shaft(g,height,5+12*n,color,time)
  g.translate(0,-height)
  if (!n) g.scale(.86,.86)
  if(l.kind==='relic') readSpell(g,n,time)
  else token(g,l.kind,l.offer?.studying?l.offer.kind:null,n,time)
  if (l.kind!=='relic' && n>.78 && !quiet) spark(g,0,0,8+(n-.78)*67,color)
  g.restore()
  return height + (l.kind==='relic' && n ? 87 : 47)
}

const wizardCast = (z: Zone) =>
  z.kind==='spell' && z.radius===SKILLS.relicRadius && z.total===SKILLS.stolenWind

export class ArtifactDelivery {
  private recovering?: Loot
  private delivery?: { from: Loot; at: number }
  private spell?: { x: number; y: number; at: number }

  accept(f: Frame, s: Side, live: boolean) {
    const b=f.basin, old=this.recovering
    this.recovering=b?.loot.find(l=>l.owner===s)
    // Keep the impact anchored to the actual warning even across skipped frames.
    const cast=live && b?.zones.find(z=>alliedZone(f,s,z) && z.source===-1 && !z.trail && wizardCast(z))
    if (cast) this.spell={x:cast.tx, y:cast.ty, at:f.tick+Math.ceil(cast.left*60-1e-6)}
    else if (!live || !b || (this.spell && (f.tick<this.spell.at || f.tick>=this.spell.at+28))) this.spell=undefined

    // Only transfer an item when the worker delivers the corresponding asset.
    if (!live || !b || !b.teams[s].asset) {
      this.delivery=undefined
      return
    }
    if (old && old.kind===b.teams[s].asset && !b.loot.some(l=>l.id===old.id)) {
      this.delivery={ from:old, at:f.tick }
    }
  }

  draw(g: Brush, f: Frame, s: Side, quiet: boolean) {
    if (this.spell && !quiet && f.tick>=this.spell.at && visibility(f,s,this.spell)===2) {
      g.save()
      g.translate(this.spell.x,this.spell.y*TILT)
      releaseSpell(g,(f.tick-this.spell.at)/28)
      g.restore()
    }
    const team=f.basin!.teams[s], h=f.heroes[s]
    const onHero = team.assetSlot<0
    const receiver=onHero ? h : f.armies[s][team.assetSlot]
    if (!receiver?.hp) return
    const ready=team.asset && onHero && h.slot<0 && !h.back
    const d=this.delivery, age=d ? f.tick-d.at : Infinity
    const x=receiver.x-(ready?27:0), y=receiver.y*TILT-31
    if (d && age>=0 && age<70) {
      const l=d.from, color=tint(l)
      const fly = !quiet && visibility(f,s,l)===2 && Math.hypot(x-l.x,y-l.y*TILT)<650
      if (!artifact(l)) {
        if (fly) debris(g,l,age)
        if (age<32) spark(g,x,y,quiet?7:14-age*.33,l.kind==='egg'?brass:sun)
        return
      }
      if (fly && age<36) {
        g.save()
        g.translate(l.x,l.y*TILT-lift(l))
        flash(g,age/36,61,color)
        const t=age/36, dx=x-l.x, dy=y-l.y*TILT+lift(l)
        if(l.kind==='relic')pageTrail(g,dx,dy,t)
        else {
          for (let i=8;i>0;i--) {
            const k=part(t-i*.03)
            spark(g,dx*k,dy*k-55*Math.sin(Math.PI*k),9-i,color)
          }
          g.translate(dx*t,dy*t-55*Math.sin(Math.PI*t))
          const size = 1-t*.67
          g.scale(size,size)
          token(g,l.kind,team.research.loaded,1-t,age/60)
        }
        g.restore()
        return
      }
      g.save()
      g.translate(x,y)
      if (fly) flash(g,(age-36)/34,43,color)
      else if(age<32) spark(g,0,0,10,color)
      g.restore()
    }
    if (ready && team.asset) {
      g.save()
      g.translate(x,y+(quiet?0:3*Math.sin(f.tick/16)))
      g.scale(.42,.42)
      token(g,team.asset,team.research.loaded,0,quiet?0:f.tick/60)
      g.restore()
    }
  }
}

// The next rush splits the lens into a crown of linked ward stones.
// Keep the original outline at the real protection radius throughout.
function wardStones(g: Brush, z: Zone, quiet: boolean) {
  const age=z.total-z.left, t=quiet?1:ease(age/.6)
  g.save()
  g.translate(z.tx,z.ty*TILT)
  if (!quiet) flash(g,age/.68,z.radius,jade)
  const power=quiet?0:part(1-age/1.6)*t
  const height=10+43*power
  g.globalAlpha*=part(z.left*2)
  for(let i=0;i<12;i++) {
    const a=(i+.5)*tau/12, b=a+tau/12
    const x=z.radius*Math.cos(a)*t, y=z.radius*Math.sin(a)*t*TILT
    const ex=z.radius*Math.cos(b)*t, ey=z.radius*Math.sin(b)*t*TILT
    g.beginPath()
    g.moveTo(x,y)
    g.lineTo(x,y-height)
    g.lineTo(ex,ey-height)
    g.lineTo(ex,ey)
    g.closePath()
    g.fillStyle=i%2?'#35e4ee40':'#79fff728'
    g.fill()
    g.strokeStyle=power>.15 ? '#fffad79a' : '#77ebd65c'
    g.lineWidth=2
    g.stroke()
    if (!(i%2)) jewel(g,x,y-height,jade,1+power*.6)
    if (power>.15) spark(g,ex,ey-height,9*power,jade)
  }
  g.restore()
}

// Decorate the friendly cast without touching the warning shape or timing.
// The visual only exists while the simulation has a live cast of this size.
export function artifactCast(g:Brush,z:Zone,quiet:boolean) {
  if(z.kind==='ward' && z.radius===SKILLS.deviceRadius && z.total===SKILLS.deviceTime) {
    wardStones(g,z,quiet)
    return
  }
  if(wizardCast(z)) {
    inscribe(g,z,quiet)
    return
  }
  const t=quiet ? .66 : part(1-z.left/z.total)
  if ((z.kind==='bolt' && z.radius===SKILLS.emitterWidth && z.total===SKILLS.stolenWind) ||
      (z.kind==='beam' && z.radius===techniques.arsenal.radius && z.total===techniques.arsenal.wind)) {
    g.save()
    g.scale(1,TILT)
    g.translate(z.x,z.y)
    const dx=z.tx-z.x, dy=z.ty-z.y
    g.rotate(Math.atan2(dy,dx))
    const w=Math.hypot(dx,dy)
    const split = z.kind==='beam', beam = split?'#ff87fb':'#67deff'
    for(const side of [-1,1]) {
      const y=side*z.radius*(1-(split ? .44 : .92)*t*t)
      rect(g,beam+'84',0,y-4,w,8)
      rect(g,white,0,y-1,w,2)
      for (let i=0;i<5;i++) {
        const x = ((t*2+i*.2)%1)*w
        if(split) {
          const dy=side*Math.cos(x*.065-t*5)*z.radius*.44
          spark(g,x,y+dy,8,beam)
        } else spark(g,x,y,7,beam)
      }
      if(split) {
        g.save()
        g.translate(11,y)
        g.scale(.42,.42)
        mirrors(g,t,t,false)
        g.restore()
      }
    }
    if(!split) {
      g.scale(.6,.6)
      mirrors(g,t,t,false)
    }
    g.restore()
  } else if(z.kind==='slam' && z.radius===techniques.earthbreak.radius && z.total===techniques.earthbreak.wind){
    g.save()
    g.translate(z.tx,z.ty*TILT)
    for(let i=0;i<11;i++){
      const a=i*tau/11, r=z.radius*.84
      const x=r*Math.cos(a), y=r*TILT*Math.sin(a)
      const h=(22+i*11%35)*Math.sin(t*Math.PI)
      rect(g,midnight,x-8,y-h,16,h+3)
      rect(g,'#ad492d',x-6,y-h,10,h)
      rect(g,sun,x-6,y-h,10,3)
      for(let j=0;j<20*t;j++){
        const s=1-j/20
        rect(g,j%2?brass:sun,x*s+Math.sin(i+j)*3,y*s,7,4)
      }
    }
    g.translate(0,-145*(1-t**3))
    g.scale(1.32,1.32)
    fault(g,1,t)
    g.restore()
  } else if(z.kind==='spell' && z.radius===techniques.bloodRite.radius && z.total===techniques.bloodRite.wind) {
    for(let i=0;i<14;i++) {
      const a=i*tau/14+t*2.8,r=z.radius*(1-t*t)
      const x=z.tx+r*Math.cos(a), y=(z.ty+r*Math.sin(a))*TILT
      const h=Math.sin(t*Math.PI)*(34+i%4*9)
      oval(g,'#75183f',x,y-h,6,8)
      oval(g,'#ff477b',x,y-h-1,4,6)
      rect(g,'#ffdfea',x-2,y-h-5,2,4)
      rect(g,'#d0105277',x-2,y-h+4,4,h)
    }
  }
}
