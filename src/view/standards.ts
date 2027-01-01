import type { Destination } from '../game/content'
import { waypoint } from '../game/map'
import { fieldLabels } from './fieldLabels'
import { clamp, type Frame, type Vec } from '../game/model'
import { say } from './insight'

type Brush = CanvasRenderingContext2D
export type Project = (p: Vec) => Vec
export const inks = ['#ffe08a', '#69f9ed', '#ff9dbc', '#c5acff']
const cloth = ['#bc6024', '#087794', '#c53260', '#7443bf']
export const company = (i: number) => [
  say('Column','主力'), say('Osprey','鱼鹰'), say('Fox','赤狐'), say('Viper','蝰蛇'),
][i]

// The colored tabs in the roster use the same cut and device as the
// standard flying at the destination.
const devices = [
  'M4 5h2v2h2V4h2v3h2V5h2v6H4z',
  'M3 4h3v2h2v2h2V6h2V4h3v4h-3v2h-2v3H8v-3H6V8H3z',
  'M4 3h2v2h6V3h2v5h-2v2h-2v2H8v-2H6V8H4zm2 4v1h2V7zm4 0v1h2V7z',
  'M4 3h9v2H7v2h6v5H4v-2h6V9H4z',
]
export function pennant(id: number) {
  return `<svg class="banner-art" viewBox="0 0 18 22" shape-rendering="crispEdges" aria-hidden="true">
    <path fill="#07152b" d="M0 0h18v19l-9 3-9-3z"/>
    <path fill="${inks[id]}" d="M1 1h16v16l-8 4-8-4z"/>
    <path fill="${cloth[id]}" d="M2 3h14v13l-7 3-7-3z"/>
    <path fill="#fffbdd" fill-rule="evenodd" d="${devices[id]}"/></svg>`
}

export function standard(g: Brush, p: Vec, id: number, time: number, planted: boolean) {
  g.save()
  g.translate(Math.round(p.x), Math.round(p.y))
  if (!planted) g.globalAlpha = .82
  const sway = Math.round(Math.sin(time / 220 + id) * 2)
  g.fillStyle = '#0c1830'
  g.fillRect(-3,-53,6,55)
  g.fillRect(-5,-54,10,4)
  g.fillRect(-2,-59,4,9)
  g.fillStyle = '#ef9943'
  g.fillRect(-1,-54,2,53)
  g.fillStyle = '#fff2a1'
  g.fillRect(-1,-58,2,8)
  g.fillRect(-4,-53,8,2)
  for (let i=0; i<17; i++) {
    const y = -48 + Math.round(sway * Math.sin(i / 4))
    const h = i < 12 ? 23 : 23 - 4 * (i - 11)
    const x = i*2+2
    g.fillStyle = '#0b1830'
    g.fillRect(x,y-2,3,27)
    g.fillStyle = inks[id]
    g.fillRect(x,y,2,23)
    g.fillStyle = i < 3 || i > 9 ? cloth[id] : '#162b4b'
    g.fillRect(x,y+1,2,21)
    if (h<23) {
      g.fillStyle='#0b1830'
      g.fillRect(x,y+Math.floor(h/2),3,23-h)
    }
  }
  g.translate(2,-45)
  g.scale(1.6,1.9)
  g.fillStyle = '#fffad6'
  g.fill(new Path2D(devices[id]),'evenodd')
  g.restore()
}

// Leave the town and the player's position visible below this map pin.
export function crownPin(g: Brush, p: Vec, scale=1) {
  g.save()
  g.translate(Math.round(p.x), Math.round(p.y))
  g.scale(scale,scale)
  g.translate(0,p.y<30*scale ? 28 : -13)
  g.beginPath()
  g.moveTo(-10,-11);g.lineTo(-5,-7);g.lineTo(0,-14)
  g.lineTo(5,-7);g.lineTo(10,-11);g.lineTo(8,-1);g.lineTo(-8,-1);g.closePath()
  g.lineWidth=4;g.lineJoin='round';g.strokeStyle='#160e20';g.stroke()
  g.fillStyle='#ffc538';g.fill()
  g.fillStyle='#fff6ae';g.fillRect(-8,-3,16,2)
  g.fillStyle='#b53423';g.fillRect(-2,-9,4,4)
  g.restore()
}

export function ring(g: Brush, p: Vec, r: number, color: string, fill = false) {
  g.beginPath()
  g.ellipse(p.x,p.y,r,r*.62,0,0,Math.PI*2)
  if (fill) {
    g.fillStyle = color + '30'
    g.fill()
  }
  g.lineWidth = 4
  g.strokeStyle = '#101930c9'
  g.stroke()
  g.lineWidth = 2
  g.strokeStyle = color
  g.stroke()
}

export function trail(g: Brush, f: Frame, from: Vec, to: Destination, screen: Project, color: string, time: number) {
  const a = screen(from), end = screen(to)
  const corner = screen(waypoint(from,to,f.basin!.freeze,f.basin!.journey?.walking?.breaches))
  const b = Math.hypot(corner.x-end.x,corner.y-end.y) < 4 ? a : corner
  const angle = Math.atan2(end.y-b.y,end.x-b.x)
  g.save()
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(a.x,a.y)
  g.lineTo(b.x,b.y)
  g.lineTo(end.x-Math.cos(angle)*18, end.y-Math.sin(angle)*18)
  g.lineWidth = 7
  g.strokeStyle = '#0c1b3188'
  g.stroke()
  g.lineWidth = 3
  g.strokeStyle = color
  g.setLineDash([9,9])
  g.lineDashOffset = -time / 28
  g.stroke()
  g.setLineDash([])
  g.translate(end.x,end.y)
  g.rotate(angle)
  g.beginPath()
  g.moveTo(-5,0)
  g.lineTo(-24,-9)
  g.lineTo(-20,0)
  g.lineTo(-24,9)
  g.closePath()
  g.strokeStyle = '#132038'
  g.stroke()
  g.fillStyle = color
  g.fill()
  g.restore()
}

export function label(g: Brush, p: Vec, text: string, color: string, distance?: number) {
  g.save()
  g.font = '800 15px Barlow, "Microsoft YaHei", sans-serif'
  // Reserve tabular digits so the destination doesn't shuffle as the distance counts down.
  const digits = distance?.toString() ?? ''
  const advance = digits ? Math.ceil(g.measureText('0').width) : 0
  const title = digits ? text+' · ' : text
  const w = Math.ceil((g.measureText(title).width+Math.max(3,digits.length)*advance)/2) + 10
  const x=clamp(p.x,w+6,innerWidth-w-6)
  fieldLabels(g)?.push({left:x-w,right:x+w,top:p.y-14,bottom:p.y+14})
  g.translate(Math.round(x), Math.round(p.y))
  g.fillStyle = '#07142bf2'
  g.fillRect(-w,-14,w*2,28)
  g.fillStyle = color
  g.fillRect(-w,-14,w*2,2)
  g.textAlign = digits ? 'left' : 'center'
  g.textBaseline = 'middle'
  g.fillText(title,digits ? 10-w : 0,0)
  g.textAlign = 'center'
  for(let i=0;i<digits.length;i++)g.fillText(digits[i],w-10-(digits.length-i-.5)*advance,0)
  g.restore()
}

// A vertical fork splits across the landing ring. Keep it anchored to
// the impact, even if the player starts running on the very next tick.
export function lightning(g: Brush, p: Vec, scale: number, t: number, reduced: boolean) {
  if (t<0 || t>=1) return
  g.save()
  g.translate(p.x,p.y)
  g.globalAlpha = 1-t
  g.shadowColor='#72f8ff'
  g.shadowBlur=15
  const r = 188*scale
  ring(g, {x:0,y:0}, r*(reduced ? 1 : Math.sqrt(Math.min(1,t*2))), '#baffff',true)
  if (!reduced) {
    g.beginPath()
    for (let k=0; k<7; k++) {
      const angle=k*Math.PI*2/7
      const x=Math.cos(angle)*r*.84, y=Math.sin(angle)*r*.65
      g.moveTo(x,y)
      for (let j=1; j<8; j++)
        g.lineTo(x*(1-j/8)+Math.sin(k*31+j*23+Math.floor(t*12))*23,y-j*24)
    }
    g.moveTo(0,0)
    for(let j=1; j<28; j++) g.lineTo(Math.sin(j*345+Math.floor(t*12))*26,-j*40)
    g.lineWidth=8
    g.strokeStyle='#38ddff'
    g.stroke()
    g.lineWidth=3
    g.strokeStyle='#fffce0'
    g.stroke()
    for(let i=0;i<45;i++) {
      g.fillStyle=i%2?'#ffed93':'#edffff'
      const a=i*13, d=r*(.2+t)*(1+Math.sin(i*6)*.45)
      g.fillRect(Math.cos(a)*d,Math.sin(a)*d*.67-t*104,4,9)
    }
  }
  g.restore()
}
