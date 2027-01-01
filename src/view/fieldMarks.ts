import type { Brush } from './art'
import { clamp } from '../game/model'
import type { playerColor } from './playerColors'

export function line(g: Brush, pts: number[][], fill: string, edge?: string, width = 1) {
  g.beginPath()
  for (const [i, point] of pts.entries()) {
    if (!i) g.moveTo(point[0], point[1])
    else g.lineTo(point[0], point[1])
  }
  g.closePath()
  g.fillStyle = fill
  g.fill()
  if (edge) {
    g.strokeStyle = edge
    g.lineWidth = width
    g.stroke()
  }
}

// The ring follows the body in world units. The pointer always occupies
// the same number of screen pixels, even when looking over a whole army.
export function commanderRing(g:Brush,scale:number,color='#ffe958'){
  g.beginPath()
  g.ellipse(0,1,14,5,0,0,Math.PI*2)
  g.lineWidth=Math.max(2,4/scale)
  g.strokeStyle='#13192eb3'
  g.stroke()
  g.lineWidth=Math.max(1,2.2/scale)
  g.strokeStyle=color
  g.stroke()
}

export function commanderPointer(g:Brush,x:number,y:number,dye?:ReturnType<typeof playerColor>){
  line(g,[[x-10,y-14],[x+10,y-14],[x+10,y-10],[x,y],[x-10,y-10]],dye?.dark??'#ffbf29','#101b32',2.5)
  line(g,[[x-9,y-13],[x+9,y-13],[x+9,y-10],[x,y-4],[x-9,y-10]],dye?.base??'#ffe570')
  line(g,[[x-9,y-13],[x+9,y-13],[x+9,y-11],[x-9,y-11]],dye?.light??'#fffceb')
}

export function cleaveArc(g:Brush,r:number,progress:number,spin:boolean,own:boolean,dir:number,scale:number,reduced:boolean){
  const tau=Math.PI*2
  const turn = reduced ? .5 : 1 - (1 - progress) ** 2
  const fade = clamp((1 - progress) * 1.7, 0, 1)
  const accent = !own ? '#ff603c' : spin ? '#ffe570' : '#74f9ff'
  g.rotate(dir + (turn - .5) * (spin ? tau : 2.5))
  // Only the radius is certain. Landing in empty space still swings the blade.
  g.beginPath()
  g.arc(0, 0, r, 0, tau)
  g.fillStyle = accent
  g.globalAlpha = .25 * (1 - progress)
  g.fill()
  g.lineWidth = 2 / scale
  g.strokeStyle = accent
  g.globalAlpha = fade * .76
  g.stroke()
  g.globalAlpha = fade
  const end = spin ? .94 : 1.76
  const dx = Math.cos(end) + .28, dy = Math.sin(end)
  const inner = Math.atan2(dy, dx)
  for (let i = 0; i < (spin ? 3 : 1); i++) {
    if (i) g.rotate(tau / 3)
    g.beginPath()
    g.arc(0, 0, r, -end, end)
    g.arc(r * -.28, 0, r * Math.hypot(dx, dy), inner, -inner, true)
    g.closePath()
    g.fillStyle = accent
    g.fill()
    g.beginPath()
    g.arc(0, 0, r - 2, -end, end)
    g.lineWidth = 4 / scale
    g.strokeStyle = '#fffdeb'
    g.stroke()
  }
  if (!reduced) {
    const n = spin ? 16 : 9
    for (let i = 0; i < n; i++) {
      g.rotate(tau / n)
      const x = r * (.29 + turn * (.7 + i % 3 * .09))
      line(g, [[x-18, 0],[x, -2],[x+8, 0],[x, 2]], i % 2 ? accent : '#fffceb')
    }
  }
}

export function chargeTrail(g:Brush,len:number,rush:boolean,level:number,trail:string,u:number){
  for (let k = -2; k <= 2; k++) {
    const y = k * (rush ? 10 : 5 + level)
    const tip = len * (0.75 + 0.25 * u) - Math.abs(y)
    line(
      g,
      [
        [len * u * 0.66, y],
        [tip, y - 2],
        [tip + 7, y],
        [tip, y + 2],
      ],
      k % 2 ? '#fffad8' : trail,
    )
  }
  for (let i = 0; i < level; i++) {
    const x = 62 + u * 54 - i * 20
    line(g, [[x,-18],[x+14,0],[x,18],[x+7,0]], '#fffdeb', trail, 2)
  }
}
