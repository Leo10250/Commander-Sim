import type { Building, SiteName, Structure } from '../game/content'
import { BUILDINGS, TECHNIQUES } from '../game/content'
import { colors, darks, lights, canvas, oval, rect, type Brush } from './art'
import { flag } from './terrain'
import { Texture } from 'pixi.js'

const ink = '#2a262d',
  light = '#f2d38c',
  stone = '#827c84'
type House = Building | SiteName | 'rubble' | 'scaffold' | 'capital'

function house(g: Brush, k: House, c: string, d: string, hi: string, era: number) {
  const R = (v: string, x: number, y: number, w: number, h: number) => rect(g, v, x, y, w, h)
  function cone(x: number, y: number, r: number, n: number) {
    for (let i = 0; i < n; i++) {
      const w = Math.max(1, Math.round((r * (i + 1)) / n))
      R(ink, x - w - 1, y - n + i, w * 2 + 2, 1)
      R(d, x - w, y - n + i, w * 2, 1)
      R(c, x - Math.floor(w / 2), y - n + i, w + Math.floor(w / 2), 1)
      if (i % 4 === 0) R(hi, x + Math.floor(w * 0.5), y - n + i, Math.ceil(w / 2), 1)
    }
    R(ink, x - r - 1, y, r * 2 + 2, 2)
  }
  const window = (x: number, y: number) => {
    R(ink, x - 2, y, 5, 8)
    R('#ffba58', x - 1, y + 1, 3, 6)
    R('#fff1a5', x, y + 1, 2, 3)
    R('#66392c', x - 2, y + 4, 5, 1)
  }
  function tower(x: number, y: number, w: number, h: number, roof = false) {
    R(ink, x - w - 1, y - h - 1, w * 2 + 2, h + 3)
    R(stone, x - w, y - h, 2 * w, h + 1)
    R('#b2afb1', x - w + 6, y - h, 2 * w - 6, h)
    for (let i = 1; i < h; i += 5) {
      R('#69626d', x - w, y - i, w * 2, 1)
      for (let j = (i % 2) * 4; j < 2 * w; j += 9) R('#756e75', x - w + j, y - i, 1, 5)
    }
    R(ink, x - w - 3, y - h, w * 2 + 6, 6)
    R('#bbb6b1', x - w - 2, y - h, w * 2 + 4, 4)
    for (let j = -w - 2; j < w + 1; j += 6) {
      R(ink, x + j - 1, y - h - 5, 6, 7)
      R('#ccc7b9', x + j, y - h - 4, 4, 6)
      R('#e5e3cd', x + j, y - h - 4, 4, 1)
    }
    R(d, x - 4, y - h + 5, 8, 14)
    R(c, x - 3, y - h + 5, 6, 12)
    R(light, x - 1, y - h + 9, 2, 4)
    if (roof) cone(x, y - h, w + 5, 19)
  }
  function cottage(x: number, y: number, w: number, h: number) {
    R(ink, x - w - 1, y - h, w * 2 + 2, h + 2)
    R('#cb8551', x - w, y - h, w * 2, h)
    R('#ecd49b', x - w + 5, y - h, w * 2 - 6, h)
    for (let i = -w; i < w; i += 8) R('#725042', x + i, y - h, 2, h)
    cone(x, y - h + 2, w + 5, h)
    R(ink, x - 4, y - 10, 8, 11)
    R('#654337', x - 3, y - 9, 6, 10)
    R(light, x + 1, y - 5, 1, 2)
    if (w > 12) {
      window(x - 10, y - 12)
      window(x + 9, y - 12)
    }
  }
  function hide(x:number,y:number,r:number) {
    R(ink,x-1,y-r*2-4,2,r*2+4)
    for (let i=0;i<r*2;i++) {
      const w=Math.floor(2+i*.54)
      R(ink,x-w-1,y-r*2+i,2*w+2,1)
      R('#b07542',x-w,y-r*2+i,2*w,1)
      R('#f2d08e',x-Math.floor(w/3),y-r*2+i,w+Math.floor(w/3),1)
      if (i>r) R('#452f30',x-Math.ceil((i-r)/3),y-r*2+i,Math.ceil((i-r)/3)*2,1)
    }
    R(ink,x-r-4,y,2*r+8,2)
    R(c,x-1,y-r*2-4,9,5)
    R(hi,x+1,y-r*2-4,7,1)
  }
  function stockade(x:number,y:number,h:number) {
    const high=h+3
    for(let j=-12;j<=12;j+=4) {
      R(ink,x+j-2,y-high+2,5,high+1)
      R('#985736',x+j-1,y-high+3,3,high-1)
      R('#e9b365',x+j-1,y-high+1,2,high-3)
      R(ink,x+j,y-high,1,2)
    }
    R('#674030',x-14,y-7,28,3)
  }
  oval(g, '#264d3e55', -3, 1, 30, 11)
  oval(g, '#a57847', 0, -2, 27, 11)
  oval(g, '#d8b565', 1, -3, 26, 10)
  if (k === 'rubble') {
    for (let i = 0; i < 11; i++) {
      const x = i * 4 - 20,
        y = -3 + Math.sin(i * 34) * 6
      R(ink, x, y - 3, 8, 6)
      R(i % 2 ? stone : '#958673', x + 1, y - 2, 6, 4)
    }
    return
  }
  if (k === 'scaffold') {
    for (const y of [-1, -14, -29]) {
      R(ink, -21, y, 42, 5)
      R('#bd7d43', -20, y + 1, 40, 3)
    }
    for (const x of [-19, 16]) {
      R(ink, x, -34, 5, 41)
      R('#f0c67a', x + 1, -33, 2, 40)
    }
    for (let i = 0; i < 34; i++) R('#784a32', i - 16, -i, 3, 5)
    return
  }
  if (k==='capital') {
    if(era===1) {
      cottage(0,-8,25,25)
      cottage(-19,2,12,17)
      cottage(21,3,11,15)
      R(ink,-8,-18,16,21)
      R(c,-6,-17,12,5)
      R('#805038',-5,-11,10,14)
      for(const x of [-32,29]) stockade(x*.85,6,12)
    } else {
      tower(0,-5,20,era===3?46:42,era===3)
      for (const side of [-1,1]) {
        tower(side*25,0,11,era===3?34:26,true)
        R(d,side*25-5,-21,10,19)
        R(c,side*25-4,-20,8,16)
        R(light,side*25-2,-18,4,9)
        R(light,side*25-4,-15,8,3)
      }
      R(ink,-11,-24,22,29)
      R('#624336',-9,-21,18,25)
      for(let x=-8;x<=8;x+=4) R('#422d2f',x,-20,1,24)
      R('#e9b269',-10,-17,20,2)
      R('#c47d39',-10,-6,20,2)
      if(era===3) {
        R('#ffe69d',-17,-50,34,3)
        R('#c97234',-18,-47,36,2)
        for(let i=-6;i<=6;i++) R('#ffdc72',-7+Math.abs(i),-34+i,14-2*Math.abs(i),1)
        R('#fff7c4',-1,-38,3,8)
      }
    }
    return
  }
  if((k==='bastion'||k==='outpost'||k==='tower'||k==='fort') && era<2) {
    if(k==='bastion'||k==='fort') stockade(-9,-4,era?22:13)
    const high=k==='tower'?35:era?29:20
    for(const x of [-9,6]) {
      R(ink,x-1,-high,6,high+2)
      R('#ac6a3c',x,-high+1,4,high)
      R('#ecc174',x,-high+2,1,high-3)
    }
    for(let i=0;i<16;i++) R('#723e32',-9+i,-i-5,4,4)
    R(ink,-14,-high-4,28,10)
    R('#bf7241',-13,-high-3,26,8)
    R(c,-6,-high-2,12,9)
    R(hi,-4,-high,7,2)
    if(era || k==='tower') cone(0,-high-7,14,13)
    if(k==='tower') {
      R(ink,-3,-high-11,7,8)
      R('#ffda9a',-1,-high-9,5,4)
      R(c,-3,-high-12,7,4)
      R('#f5c770',6,-high-9,9,1)
    }
    if(k==='fort') stockade(12,2,14)
    return
  }
  if (k === 'keep' || k === 'castle' || k === 'bastion' || k === 'fort') {
    const tall = k === 'castle' || k === 'keep'
    tower(0, -4, 16, tall ? 42 : 29, tall)
    for (const dir of [-1, 1]) tower(dir * (tall ? 21 : 15), 0, 8, tall ? 27 : 20, k === 'castle')
    R(ink, -6, -14, 13, 16)
    R('#684632', -5, -13, 11, 15)
    for (let i = 0; i < 4; i++) R(ink, -5 + i * 3, -13, 1, 15)
  } else if (k === 'wall' || k === 'gate') {
    for (let i = -4; i <= 4; i++) {
      const y = i * 3
      R(ink, -5, y - 19, 11, 22)
      R(era>=2?'#83818a':'#81533f', -4, y - 18, 9, 19)
      R(era>=2?'#d9d3c7':'#c88b56', -3, y - 17, 6, 2)
      R(era>=2?'#535368':'#5e332b', -4, y - 15, 9, 1)
      if(era===3) R(i%2?c:light,-4,y-11,9,2)
    }
    if (k === 'gate') {
      R(ink, -7, -23, 15, 33)
      R('#f4b865', -7, -22, 14, 4)
      R(c, -6, -17, 12, 5)
    }
  } else if (k === 'tower' || k === 'outpost') {
    tower(0, -2, 10, k === 'tower' ? 34 : 25, true)
  } else if (k === 'ferry') {
    for (let i = -5; i <= 5; i++) {
      R(ink, -23, i * 2 - 1, 46, 4)
      R('#b77a42', -22, i * 2, 44, 2)
    }
    R(ink, -2, -35, 3, 34)
    for (let i = 1; i <= 22; i++) R(i % 7 ? hi : c, 1, -34 + i, i, 1)
    R(ink, -13, -11, 31, 8)
    R('#dd9953', -11, -10, 27, 4)
  } else if (k === 'ashwick' || k === 'bramble') {
    if(!era) { hide(-12,-3,10); hide(8,-6,13); hide(17,2,8); return }
    if(era>=2) {
      tower(-16,-4,8,era===3?30:22,era===3)
      cottage(3,-6,15,19)
      tower(17,0,7,18,true)
      if(era===3) { R(light,-8,-24,21,3);window(5,-20) }
    } else {
    cottage(-16, -4, 10, 13)
    cottage(4, -7, 14, 18)
    cottage(16, 1, 9, 11)
    }
    for (const x of [-14, -10, -6]) R('#e9c178', x, 0, 3, 7)
  } else if (k === 'yard' || k === 'barracks' || k === 'training' || k === 'range') {
    if (k==='barracks'|| !era) {
      hide(-13,-6,13)
      hide(4,-7,14)
      if(k==='barracks') hide(-1,2,10)
    } else cottage(-5, -3, 18, k === 'yard' ? 17 : 21)
    if(k==='training') {
      for(const x of [7,21]) {
        R(ink,x-1,-20,3,25)
        R('#cb9155',x,-19,1,22)
        R(ink,x-7,-13,15,4)
        R('#f2c876',x-6,-12,13,2)
        R(ink,x-4,-19,9,8)
        R('#f8ce74',x-3,-18,7,6)
        R(c,x-3,-9,7,6)
      }
    } else if (k === 'range') {
      for (const i of [1, -1]) R(ink, 16 + 4 * i, -10, 3, 15)
      for (const [r, color] of [
        [10, ink],
        [9, '#fff4ca'],
        [6, c],
        [4, '#fff4ca'],
        [2, '#b73736'],
      ] as const)
        oval(g, color, 17, -12, r, r)
    } else {
      for (let i = -1; i < 2; i++) {
        R(ink, 17 + i * 4, -21, 2, 23)
        R('#c2d3d5', 17 + i * 4, -22, 1, 4)
      }
      R(ink, 12, -9, 16, 9)
      R('#aa743e', 13, -8, 14, 7)
      R(light, 13, -6, 14, 2)
    }
  } else if (k === 'mine' || k === 'den' || k === 'lair' || k === 'roost') {
    for (const [x, y, r] of [
      [-12, -9, 13],
      [3, -14, 17],
      [14, -6, 10],
    ]) {
      oval(g, ink, x, y, r, r)
      oval(g, stone, x, y - 1, r - 2, r - 2)
      oval(g, '#bca78c', x + 3, y - 6, r / 2, r / 2)
    }
    oval(g, ink, 1, -4, 9, 11)
    if (k === 'mine') for (const x of [2, 7, 13]) rect(g, '#ffde50', x, 0, 6, 4)
    if(k==='roost'){
      for(const x of [-12,4,15]){
        oval(g,ink,x,-8,8,13)
        oval(g,'#ffbd57',x,-9,7,12)
        oval(g,'#fff0ad',x-1,-10,5,10)
        R('#dea053',x-3,-16,3,3)
        R('#e9af56',x,-12,4,6)
      }
      for(let i=0;i<4;i++)R(i%2?'#b16730':'#754633',-21+i*2,-2+i*2,44-4*i,2)
    }
    if(k==='lair'){
      for(const x of [-19,10]){
        for(let j=0;j<6;j++)R(light,x-(x<0?1:-1)*j,-23-j*2,9-j,3)
        oval(g,ink,x+4,-15,6,5)
        R('#cfef67',x+1,-17,6,3)
        R(ink,x+3,-17,2,3)
      }
      for(const x of [-7,-2,4])R('#ffecbe',x,-13,3,7+Math.abs(x%4))
      R('#e08ffe',-6,-4,12,3)
    }
  } else if (k === 'wagon') {
    R(ink, -17, -18, 34, 17)
    R('#c08245', -16, -17, 32, 15)
    for (let i = -13; i <= 13; i += 5) R('#4c4554', i, -24, 3, 19)
    R('#583c33', -16, -25, 33, 4)
    for (const x of [-10, 10]) {
      oval(g, ink, x, 0, 6, 6)
      oval(g, '#d89858', x, 0, 4, 4)
    }
  } else if(k==='observatory'){
    for(const x of [-25,12]){
      R(ink,x,-19,12,22)
      R('#677794',x+1,-18,10,20)
      R('#82eac9',x+3,-16,4,11)
    }
    oval(g,ink,0,-10,23,8)
    oval(g,'#4d5079',0,-11,18,6)
    oval(g,'#6ff4e6',0,-12,11,3)
    // A floating receiver above the physical foundation.
    oval(g,ink,0,-33,26,10)
    oval(g,d,0,-34,25,8)
    oval(g,'#84ffe3',0,-35,24,5)
    oval(g,c,0,-38,23,7)
    oval(g,ink,0,-42,13,12)
    oval(g,'#2c708c',0,-43,12,10)
    R('#91fff0',-6,-51,5,7)
    R('#dfffea',-8,-48,3,3)
    for(let i=0;i<5;i++)R(hi,-19+i*9,-33+i%2,5,3)
  } else if (['sanctuary', 'shrine', 'mageTower', 'ruins'].includes(k)) {
    tower(0, -2, 12, k === 'mageTower' ? 32 : 19, true)
    const high = k === 'mageTower' ? -52 : -40
    for (let i = -7; i <= 7; i++)
      R(Math.abs(i) > 4 ? '#6d3ac4' : '#bdc8ff', -7 + Math.abs(i), high + i, 15 - 2 * Math.abs(i), 1)
    R('#fff', 0, high - 4, 3, 7)
    if(k==='mageTower')for(const x of [-19,19])tower(x,1,6,14,true)
  } else {
    cottage(0, -2, 21, 19)
    if (k === 'warCamp' || k === 'lodge' || TECHNIQUES.some((v) => v === k)) {
      for (const x of [-18, 18]) {
        R(ink, x - 2, -32, 5, 32)
        R(light, x - 1, -33, 3, 7)
      }
      R(c, -10, -20, 20, 6)
      if(k==='warCamp'||k==='lodge'){
        oval(g,ink,-2,-20,10,9)
        oval(g,'#ffe8a9',-2,-20,9,8)
        R('#ffe8a9',-8,-15,12,6)
        for(const x of [-8,0]){
          R(ink,x,-22,5,5)
          R(ink,x+2,-12,2,3)
        }
        if(k==='warCamp') {
          stockade(-16,3,9)
          for(const i of [-1,1])for(let j=0;j<7;j++)
            R('#e7cb93',i*(10+j)-3,-22-2*j,8-j,3)
        }
      }
    } else {
      R(ink, -18, -44, 11, 28)
      R('#9c5947', -17, -43, 9, 24)
      R(stone, -19, -44, 13, 4)
      R(ink, 10, -14, 13, 15)
      R('#fc9535', 12, -10, 9, 7)
      R('#fff67e', 14, -8, 5, 5)
      if(k==='factory'){
        for(const x of [-27,-4]){
          R(ink,x,-49,9,50)
          R('#64708a',x+1,-48,7,44)
          for(let j=0;j<4;j++)R('#dfdecb',x+1,-47+j*6,7,2)
        }
        R(ink,-24,-18,33,19)
        R('#52506b',-22,-16,30,16)
        for(let i=0;i<6;i++)R(i%2?hi:'#ffb967',-21+i*5,-14,3,4)
        R('#acc3cf',-21,-7,27,5)
      }
    }
  }
}

function illustration(k: House, s: number, era = 0) {
  const g = canvas(88, 98)
  g.translate(44, 77)
  const neutral = s < 0
  house(g, k, neutral ? '#bd6541' : colors[s], neutral ? '#763c34' : darks[s], neutral ? '#ffc573' : lights[s],era)
  if (!neutral && k !== 'wall' && k !== 'rubble' && k !== 'scaffold' && BUILDINGS.some((v) => v === k))
    flag(g, 18, -14, s === 0 ? 0 : 1, 1, 24,era)
  return g.canvas
}
const samples=new Map<string,string>()
// Give each button the exact silhouette it has in the world.
export function thumbnail(k:House,s:number,era:number){
  const key=k+'/'+s+'/'+era
  let src=samples.get(key)
  if(!src){
    src=illustration(k,s,era).toDataURL()
    samples.set(key,src)
  }
  return `<img draggable="false" alt="" src="${src}">`
}
export function artFor(k: House, s: number, era=0){
  const tex = Texture.from(illustration(k,s,era))
  tex.source.scaleMode = 'nearest'
  return tex
}
export function buildingArt(p: Structure): House {
  return !p.hp ? 'rubble' : p.progress < 1 ? 'scaffold' : p.kind
}
