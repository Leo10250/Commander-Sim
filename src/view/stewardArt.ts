import { Texture } from 'pixi.js'
import type { StewardView } from '../game/stewards'
import type { TownMemory } from '../game/townMemory'
import { canvas, oval, rect, stamp, type Brush } from './art'
import type { Draw } from './frontierLife'
import { shaft, type peopleAtlas } from './frontierPeople'
import { drawLesson, drawTradeSign, jobs } from './settlementArt'

type Gift = StewardView['gift']
type Stage = StewardView['stage']
const ink = '#211931', oak = '#904635', honey = '#de8240', gold = '#ffbf44', white = '#fff6ce'
const roof = {
  oath: ['#104054', '#128075', '#23ba8f', '#8bfbc1'],
  volley: ['#61233b', '#a53538', '#e86030', '#ffc250'],
  storm: ['#281c5c', '#553eaa', '#8e62ea', '#7fefff'],
}
const glyphs = {
  oath: ['...www...', '...www...', '...www...', 'wwwwwwwww', 'wwwwwwwww', 'wwwwwwwww', '...www...', '...www...', '...www...'],
  volley: ['....w....', '...www...', '..wwwww..', '.w..w..w.', '....w....', '..w.w.w..', '..wwwww..', '...www...', '....w....'],
  storm: ['....wwww.', '...wwww..', '..wwww...', '.wwww....', 'wwwwwwwww', '....wwww.', '...wwww..', '..www....', '.ww......'],
}

function crest(g: Brush, gift: Gift, y: number) {
  oval(g, ink, 0, y, 9, 9)
  oval(g, gold, 0, y, 8, 8)
  oval(g, roof[gift][0], 0, y, 7, 7)
  oval(g, roof[gift][1], 0, y-1, 6, 6)
  stamp(g, glyphs[gift], -4, y-4, {w:white})
}

// A captain's seal is already displayed on the scaffolding, before the
// first roof is finished. The signs stay the same as the site grows.
function scaffold(g: Brush, gift: Gift) {
  for (const x of [-18, 0, 18]) {
    shaft(g, x, -22, 0, 23, honey)
    shaft(g, x+1, -22, 0, 23, oak)
  }
  for (const d of [-1, 1]) {
    shaft(g, d*18, -19, -d*18, -15, gold)
    shaft(g, d*18, -19, -d*18, 18, honey)
  }
  for (const y of [-21, -5]) {
    rect(g, ink, -23, y, 47, 5)
    rect(g, honey, -22, y+1, 45, 3)
    rect(g, '#ffd887', -22, y+1, 44, 1)
    for (const x of [-18, 0, 18]) rect(g, ink, x, y+2, 1, 1)
  }
  for (let i = 0; i < 4; i++) {
    rect(g, ink, 7+i%2*2, 5-i*3, 18, 4)
    rect(g, i%2 ? honey : oak, 8+i%2*2, 6-i*3, 16, 2)
    rect(g, gold, 8+i%2*2, 6-i*3, 2, 2)
  }
  for (const d of [0,6]) shaft(g, -20+d, 4, 4, -24, gold)
  for (let i = 0; i < 5; i++) rect(g, honey, -20+i, 2-i*5, 7, 2)
  crest(g, gift, -18)
}

function hall(g: Brush, gift: Gift, grand: boolean) {
  const [shade, dark, tile, shine] = roof[gift]
  const w = grand ? 22 : gift === 'storm' ? 14 : 16
  const h = grand ? 21 : 17
  // Warm light under the deep tiled eaves and between heavy oak beams.
  rect(g, ink, -w-2, -h, 2*w+5, h+3)
  rect(g, '#ffe4a8', -w, -h, 2*w+1, h-1)
  rect(g, '#ce8351', -w, -h, 2*w+1, 5)
  for (const d of [-1, 1]) {
    for (const x of [w-1, 6]) rect(g, oak, d*x-1, -h, 3, h)
    const x = d*(w+6)/2
    rect(g, ink, x-3, -h+4, 7, 10)
    rect(g, gold, x-2, -h+5, 5, 7)
    rect(g, white, x-2, -h+5, 5, 5)
    rect(g, oak, x, -h+4, 1, 9)
    rect(g, oak, x-2, -h+7, 5, 1)
    if (grand) {
      rect(g, oak, x-5, -7, 11, 2)
      rect(g, gold, x-4, -7, 9, 1)
      rect(g, shade, x-4, -5, 9, 4)
      rect(g, tile, x-3, -5, 7, 3)
      rect(g, white, x-1, -5, 3, 2)
      rect(g, gold, x, -3, 1, 1)
    }
  }
  rect(g, ink, -6, -14, 13, 15)
  rect(g, oak, -4, -12, 9, 12)
  for (const x of [-4, -1, 2]) rect(g, honey, x, -11, 1, 11)
  rect(g, gold, 2, -6, 2, 2)
  rect(g, '#b97850', -7, 1, 15, 3)
  rect(g, '#ffe19e', -7, 1, 15, 1)
  const rows = gift === 'storm' ? 6 : 4
  for (let i = 0; i < rows; i++) {
    const x = w+5-i*(gift === 'volley' ? 2 : 3), y = -h-i*3
    rect(g, ink, -x-1, y-5, 2*x+3, 8)
    rect(g, shade, -x, y-4, 2*x+1, 6)
    rect(g, dark, -x, y-3, 2*x+1, 4)
    for (let j = -x+1; j < x-3; j += 5) {
      rect(g, tile, j, y-3, 4, 3)
      rect(g, shine, j, y-3, 3, 1)
    }
    for (const d of [-1,1]) rect(g, grand ? gold : shine, d*(x-1)-1, y-3, 3, 4)
  }
  const top = -h-rows*3-1
  if (grand) {
    // Two observatory spires, a fortified parapet or a gilded bell tower.
    for (const d of [-1, 1]) {
      const x = d*15
      rect(g, ink, x-5, top-9, 11, 10)
      rect(g, shade, x-4, top-8, 9, 8)
      rect(g, white, x-1, top-6, 3, 5)
      rect(g, gold, x-5, top-9, 11, 2)
      for (let i = 0; i < 5; i++) {
        const k = gift === 'volley' ? 5 : 5-i
        rect(g, ink, x-k-1, top-11-i, 2*k+3, 2)
        rect(g, i%2 ? dark : tile, x-k, top-10-i, 2*k+1, 1)
      }
      if (gift === 'volley') for (const dx of [-4, 0, 4]) rect(g, gold, x+dx-1, top-15, 3, 3)
      else rect(g, gold, x-1, top-17, 3, 4)
    }
  }
  rect(g, ink, -w+3, top-2, 2*w-5, 4)
  rect(g, gold, -w+4, top-1, 2*w-7, 2)
  rect(g, white, -w+5, top-1, w-5, 1)
  crest(g, gift, -h-7)
}

function yard(g: Brush, gift: Gift, x: number, y: number) {
  oval(g, '#21193165', x, y, 9, 3)
  if (gift === 'volley') {
    for (const d of [-1,1]) shaft(g, x, y-10, d*5, 10, honey)
    for (const [i,c] of [ink, '#f54a40', white, '#f54a40'].entries())
      oval(g, c, x, y-11, 8-2*i, 8-2*i)
    shaft(g, x, y-11, -7, -3, gold)
    rect(g, white, x-8, y-15, 3, 3)
  } else if (gift === 'oath') {
    rect(g, ink, x-8, y-6, 17, 7)
    rect(g, honey, x-7, y-4, 15, 3)
    rect(g, gold, x-7, y-5, 15, 1)
    for (const i of [-1,0,1]) {
      const cx = x+i*5, cy = y-11+2*Math.abs(i)
      oval(g, '#136146', cx, cy+3, 3, 3)
      oval(g, '#72cf52', cx-1, cy+2, 2, 2)
      oval(g, i ? '#ff5982' : white, cx, cy, 2, 2)
      rect(g, gold, cx, cy, 1, 1)
    }
  } else {
    stamp(g, ['.....w.....','....wcw....','...wcctw...','..wcctttw..','.wcctttttw.',
      '..wcttttw..','...wcttw...','....wtw....','.....w.....','gg...c...gg','kgg..c..ggk','.kkgggggkk.',
      '..kbbgbbk..','..kbbgbbk..','..kbbgbbk..','.kkgggggkk.','kkkkkkkkkkk'],
      x-5, y-17, {k:ink,b:'#51399c',t:'#955bff',c:'#62eaff',w:white,g:gold})
  }
}

// Use identical silhouettes and colors on the captain's card and in town.
// The ground line sits at three quarters to match the residents' sprites.
function site(gift: Gift, stage: Stage) {
  const g = canvas(80, 80)
  g.translate(40, 60)
  const w = stage >= 2 ? 36 : 27
  oval(g, '#9a623788', 0, 3, w, 10)
  oval(g, '#edb864a8', 0, 1, w, 10)
  oval(g, '#21193170', 0, 0, w-3, 6)
  if (stage === 0) scaffold(g, gift)
  else {
    hall(g, gift, stage === 3)
    if (stage >= 2) for (const d of [-1,1]) yard(g, gift, d*(stage === 3 ? 29 : 24), 7)
  }
  return g
}

function pennant(g: Brush, frame: number, independent=false) {
  shaft(g, 0, 0, 0, -16, honey)
  oval(g, gold, 0, -17, 2, 2)
  if(independent){
    // A healer's square banner replaces the command pennant after handover.
    for(let x=1;x<15;x++){
      const y=Math.round(Math.sin(x*.4-frame*1.57)*x/9)-16
      rect(g,ink,x,y-1,1,14)
      rect(g,roof.oath[1],x,y,1,12)
      rect(g,roof.oath[3],x,y,1,1)
      rect(g,gold,x,y+11,1,1)
      if(x>=4&&x<=12)rect(g,white,x,y+4,1,3)
      if(x>=7&&x<=9)rect(g,white,x,y+1,1,9)
    }
    return
  }
  for (let x = 1; x <= 11; x++) {
    const y = Math.round(Math.sin(x*.4-frame*1.57)*x/8)-15
    const h = 10-Math.floor(x*.5)
    rect(g, ink, x, y-1, 1, h+2)
    rect(g, '#387fff', x, y, 1, h)
    rect(g, '#89e5ff', x, y, 1, 1)
    rect(g, gold, x, y+h-1, 1, 1)
    if (x >= 3 && x <= 7) rect(g, white, x, y+2+Math.abs(x-5), 1, 5-Math.abs(x-5)*2)
  }
}

const ridge = (gift: Gift, stage: Stage) =>
  stage === 0 ? 34 : (stage === 3 ? 35 : 31) + (gift === 'storm' ? 6 : 0)

const portraits = new Map<string, string>()
export function stewardPortrait(gift: Gift, stage: Stage = 3) {
  const key = gift + stage
  let img = portraits.get(key)
  if (!img) {
    const g = site(gift, stage)
    g.translate(stage === 3 ? -3 : 0, -ridge(gift, stage))
    pennant(g, 0)
    img = '<img alt="" src="' + g.canvas.toDataURL() + '">'
    portraits.set(key, img)
  }
  return img
}

const textures = new Map<string, Texture>()
function art(key: string, paint: () => Brush) {
  let texture = textures.get(key)
  if (!texture) {
    texture = Texture.from(paint().canvas)
    texture.source.scaleMode = 'nearest'
    textures.set(key, texture)
  }
  return texture
}

export function drawSteward(s: StewardView, tick: number, x: number, y: number, z: number,
  quiet: boolean, a: ReturnType<typeof peopleAtlas>, draw: Draw, memory?: TownMemory) {
  const {gift, stage, state, line} = s
  const t = quiet ? 0 : tick+s.town*39
  const independent = !!memory?.successor && s.slot===undefined
  draw(art(gift+stage, () => site(gift, stage)), x, y, z*2, state === 'lost' ? .72 : 1)
  if(line?.inherited!==undefined)drawTradeSign(line,quiet?-1:tick,x-55*z,y,z,a,draw)
  if (state === 'lost' || memory?.reason==='lost' || state === 'vacant'&&!independent&&!line) return
  const frame = Math.floor(t/9)%4
  if(s.slot!==undefined||independent)draw(art((independent?'healer':'flag')+frame, () => {
    const g = canvas(32, 28)
    g.translate(16, 21)
    pennant(g, frame, independent)
    return g
  }), x-(stage === 3 ? 6*z : 0), y-ridge(gift, stage)*2*z, z*2)
  if(z < .48 || memory?.reason==='danger')return
  if(line && line.inherited===undefined){
    const subject=gift==='oath'?'refuge':gift==='volley'?'watch':'storm'
    drawLesson(line,subject,t,x,y,z,a,draw,undefined,state!=='working')
    return
  }
  if(!line&&!memory?.successor&&state!=='working')return
  const beat = Math.floor(t/6)%8
  if (!stage) {
    draw(a.actor('smith','work',beat), x+55*z, y+17*z, z, 1, true)
    if (!quiet && beat >= 4) {
      const u = (t%48-24)/24
      for (const d of [-1,1]) draw(a.chip, x+(39+u*d*13)*z, y+(6-15*Math.sin(u*Math.PI))*z, z, 1-u)
    }
  } else if (stage >= 2) {
    const resident=memory?.successor??memory?.apprentice
    const left = resident ? 65 : stage === 3 ? 58 : 48
    const cycle = t%180
    // Mira walks here from the village and is drawn at her actual position
    // by orchardCrownArt. Only supply a local actor if she isn't serving.
    if(!line&&resident!=='Mira'){
      draw(a.actor(gift === 'oath' ? 'grocer' : 'smith', cycle < 110 ? 'greet' : 'idle', beat),
        x-(left-17)*z, y+(resident?29:21)*z, z, 1, true)
      if (!quiet && cycle < 55) {
        const u = cycle/55
        draw(gift === 'oath' ? a.fruit : a.spark, x-(left-9*u)*z,
          y+(-9+17*u-13*Math.sin(u*Math.PI))*z, z*1.3, Math.sin(u*Math.PI))
      }
    }
    if (stage === 3 && !quiet) for (const d of [-1,1]) {
      const u = ((t+65*d+130)%260)/260
      if (u < .25) draw(a.spark, x+30*d*z, y-(ridge(gift, stage)+16)*2*z, z*2, Math.sin(4*u*Math.PI))
    }
  }
  // Carry supplies between the doorway and the practice yard.
  const walk = t%240, away = walk < 116, side = stage ? 1 : -1
  const u = Math.max(0, Math.min(1, (away ? walk : 196-walk)/80))
  draw(a.actor(line?jobs[line.heir.craft]:stage && gift === 'oath' ? 'grocer' : 'porter',
    u === 0 || u === 1 ? line?'greet':'idle' : away ? 'loaded' : 'walk', beat),
    x+side*(7+37*u)*z, y+(9+17*Math.sin(u*2))*z, z, 1, away ? side < 0 : side > 0)
}
