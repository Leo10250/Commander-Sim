import type { Building, Family, Path, SiteName, Structure } from '../game/content'
import { BUILDINGS, TECHNIQUES } from '../game/content'
import { colors, darks, lights, canvas, oval, rect, type Brush } from './art'
import { flag } from './terrain'
import { hallCrest } from './homesteadHall'
import { Texture } from 'pixi.js'

const ink = '#2a262d',
  light = '#f2d38c',
  stone = '#827c84'
type House = Building | SiteName | 'rubble' | 'scaffold' | 'capital' | 'scar' | 'closed' | 'releasedWagon'

function house(g: Brush, k: House, c: string, d: string, hi: string, era: number, style: Family | Path | null) {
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

  if (k === 'scar' || k === 'closed') {
    // A still-burnt post and two pale planks distinguish reconstructed
    // foundations from intact buildings of the same kind and age.
    if (k === 'scar') {
      oval(g, '#72433399', -18, 5, 12, 4)
      R(ink, -25, -9, 5, 16)
      R('#584139', -24, -7, 3, 12)
      R('#845038', -27, -8, 2, 4)
      for (let j = 0; j < 9; j++) {
        R('#563c33', -23 + j, 2 - Math.floor(j / 2), 3, 6)
        R('#d8a866', -23 + j, 2 - Math.floor(j / 2), 3, 2)
        R('#f3c37b', -23 + j, 5 - Math.floor(j / 2), 3, 2)
      }
      R(ink, -21, 1, 1, 1)
      R(ink, -16, 2, 1, 1)
      R('#4c4038', -14, 6, 4, 2)
    } else {
      R(ink, -2, 1, 4, 8)
      R(ink, -8, -8, 16, 13)
      R('#873c36', -7, -7, 14, 11)
      for (let j = -3; j < 4; j++) {
        R('#fff4c9', j - 1, j - 3, 3, 3)
        R('#fff4c9', j - 1, -j - 3, 3, 3)
      }
    }
    return
  }
  if (k === 'wall') oval(g, '#264d3e55', -2, 0, 8, 13)
  else {
    oval(g, '#264d3e55', -3, 1, 30, 11)
    oval(g, '#a57847', 0, -2, 27, 11)
    oval(g, '#d8b565', 1, -3, 26, 10)
  }
  if (k === 'rubble') {
    oval(g, '#6c5344', 0, -3, 25, 9)
    for (const [x, h] of [
      [-17, 15],
      [-8, 9],
      [12, 20],
    ]) {
      R(ink, x, -h, 6, h)
      R('#594335', x + 1, -h + 1, 3, h - 2)
      R('#ca6f3c', x + 2, -5, 1, 4)
      R(ink, x + 2, -h - 2, 2, 2)
    }
    for (let i = 0; i < 17; i++) R('#3e3434', i, -6 - Math.floor(i * 0.58), 4, 3)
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

  if (k === 'capital') {
    // The camp is always a hall. Stone towers, arrow slits and a portcullis
    // belong to bought fortifications, even after reaching a new era.
    if (era === 1) {
      cottage(0, -8, 25, 25)
      cottage(-19, 2, 12, 17)
      cottage(21, 3, 11, 15)
      R(ink, -8, -18, 16, 21)
      R(c, -6, -17, 12, 5)
      R('#805038', -5, -11, 10, 14)
    } else {
      const fourth = era === 3
      const industrial = style === 'industry' || style === 'modern' || style === 'alien'
      const arcane = style === 'arcane' || style === 'magic' || style === 'mythic'
      const savage = style === 'savage' || style === 'monster' || style === 'horde'
      const wall = industrial ? '#a8aab0' : savage ? '#ce8950' : '#f5cc87'
      const beams = industrial ? '#4b556a' : savage ? '#79402f' : '#715047'
      // Timbered nave, shadowed cloister and broad stairs.
      oval(g, '#8e6840', 0, 1, 37, 9)
      R(ink, -33, -28, 66, 32)
      R(wall, -31, -26, 62, 28)
      for (const x of [-31, -23, -14, 12, 21, 29]) {
        R(beams, x, -25, 3, 27)
        R(light, x, -13, 1, 14)
        R(beams, x - 1, -2, 5, 5)
      }
      for (const x of [-26, -18, 17, 26]) window(x, -14)
      R(beams, -32, -22, 64, 4)
      R(ink, -11, -19, 22, 23)
      R('#7e4731', -9, -16, 18, 20)
      for (let x = -8; x < 9; x += 4) R('#4a3036', x, -15, 1, 19)
      R('#f3b856', -10, -11, 20, 2)
      R('#d48235', -10, -2, 20, 2)
      for (let i = 0; i < 3; i++) {
        R('#6c534a', -11 - i * 3, 2 + i * 2, 22 + i * 6, 3)
        R('#f1d18a', -10 - i * 3, 2 + i * 2, 20 + i * 6, 1)
      }
      // Half-hipped tiled roof. The serrated trim carries the team colour.
      for (let j = 0; j < 18; j++) {
        const half = 19 + j
        R(ink, -half - 2, j - 38, half * 2 + 4, 3)
        R(d, -half, j - 38, half * 2, 1)
        R(c, -half + 10, j - 38, half * 2 - 14, 1)
        if (j % 4 === 0) R(hi, -half + 8, j - 38, half * 2 - 9, 1)
        for (let x = -half + 6; x < half - 2; x += 9) R(d, x, j - 38, 1, 1)
      }
      R(ink, -38, -20, 76, 3)
      R(industrial ? '#e5914b' : arcane ? '#dfa4fc' : light, -36, -20, 72, 2)
      for (let x = -34; x < 35; x += 8) {
        R(d, x, -18, 5, 4)
        R(c, x + 1, -18, 4, 3)
        R(hi, x + 2, -18, 2, 2)
      }
      if (!style) {
        R(ink, -13, -43, 26, 16)
        R(wall, -12, -42, 24, 13)
        for (const x of [-7, 0, 7]) window(x, -39)
        cone(0, -42, 17, 11)
        R(ink, -11, -26, 22, 8)
        R(beams, -10, -25, 20, 6)
        R(light, -8, -24, 16, 2)
        if (fourth) {
          for (const dx of [-1, 1]) {
            R(ink, dx * 6 - 1, -63, 3, 14)
            R('#f7bd4c', dx * 6, -62, 1, 13)
          }
          R(ink, -9, -65, 18, 5)
          R(light, -8, -64, 16, 2)
          R('#ad6934', -6, -67, 12, 2)
          R(light, -4, -68, 8, 1)
          oval(g, '#ffcf5850', 0, -57, 12, 11)
          oval(g, '#ffcf58', 0, -57, 5, 5)
          R('#fffecc', -2, -60, 3, 8)
        }
      }
    }
    if (style) hallCrest(g, style, era, c, d)
    return
  }
  if (k === 'outpost') {
    // A signal shelter marks the objective. The adjacent armed post only
    // appears when the actual bastion is present in the snapshot.
    if (!era) hide(0, -4, 11)
    else cottage(-3, -3, 13, 14)
    stockade(-7, 3, 8)
    R(ink, 14, -32, 3, 35)
    R('#ddae60', 15, -31, 1, 32)
    R(ink, 9, -31, 12, 12)
    R(c, 10, -30, 10, 8)
    R(hi, 12, -27, 6, 2)
    return
  }
  if (k === 'bastion' || ((k === 'tower' || k === 'fort') && era < 2)) {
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
  if (k === 'keep' || k === 'castle' || k === 'fort') {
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
  } else if (k === 'tower') {
    tower(0, -2, 10, 34, true)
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
    if (!era) {
      hide(-12, -3, 10)
      hide(8, -6, 13)
      hide(17, 2, 8)
      return
    }
    if (era >= 2) {
      cottage(-14, -7, 12, 18)
      cottage(14, -5, 11, 15)
      cottage(0, 1, 9, 15)
      if (era === 3) {
        R(ink, -4, -39, 8, 10)
        R('#ffd466', -3, -38, 6, 8)
        R('#fff0b1', -1, -37, 2, 5)
      }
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
  } else if (k === 'wagon' || k === 'releasedWagon') {
    // Keep the broken lock and open door after a transfer. Only the trim
    // follows the flag. A second owner cannot rescue the family again.
    const empty = k === 'releasedWagon'
    R(ink, -19, -25, 39, 24)
    R('#67483b', -17, -22, 34, 19)
    for (let j = 0; j < 4; j++) R('#956042', -16, -20 + j * 4, 33, 3)
    R(ink, -22, -7, 44, 7)
    R('#964c33', -21, -6, 42, 5)
    R('#f2b65c', -21, -6, 41, 2)
    for (const x of [-13, 13]) {
      oval(g, ink, x, 1, 7, 7)
      oval(g, '#cf8446', x, 1, 5, 5)
      oval(g, '#6b4335', x, 1, 4, 4)
      R(light, x - 1, -4, 2, 10)
      R(light, x - 5, 0, 10, 2)
      R(ink, x - 1, 0, 3, 3)
    }
    if (!empty) {
      for (const x of [-10, -1, 9]) {
        R(ink, x - 3, -18, 7, 12)
        R('#df9454', x - 2, -16, 5, 6)
        R('#fde0a0', x - 1, -15, 4, 4)
        R('#553532', x + 1, -14, 1, 1)
        R(x === -1 ? '#d66f48' : '#568678', x - 2, -10, 5, 4)
      }
    } else {
      R(ink, -7, -21, 15, 15)
      R('#473a39', -5, -19, 11, 11)
      // Hinged door, open on the right. The chain lies in two pieces.
      for (let j = 0; j < 10; j++) {
        const y = -22 + Math.floor(j / 2)
        R(ink, 18 + j, y, 2, 18)
        R('#b37f50', 18 + j, y + 1, 1, 15)
        R(light, 18 + j, y + 3, 1, 2)
      }
      for (const x of [-5, -2, 7, 10, 13]) {
        R(ink, x, 6 + (x % 2), 4, 3)
        R('#cca875', x + 1, 6 + (x % 2), 2, 1)
      }
    }
    for (const x of [-17, -13, -6, 3, 12, 16]) {
      if (empty && x > -10 && x < 10) continue
      R(ink, x, -23, 3, 17)
      R('#7f7780', x, -22, 1, 15)
    }
    R(ink, -21, -28, 43, 7)
    R('#a56743', -20, -27, 41, 5)
    R('#e8b56f', -19, -27, 39, 2)
    if (empty) {
      R(c, -16, -24, 18, 3)
      R(hi, -14, -24, 11, 1)
    } else {
      R(ink, -5, -14, 9, 10)
      R('#f4a33c', -4, -13, 7, 8)
      R('#ffefa1', -4, -13, 7, 2)
      R(ink, -2, -11, 3, 3)
      R(ink, -1, -9, 1, 3)
      R(ink, -16, -42, 2, 17)
      for (let j = 0; j < 6; j++) {
        const w = 15 - Math.min(j, 5 - j) * 2
        R('#803c30', -14, -41 + j, w + 1, 2)
        R(j < 2 ? '#ffef9c' : '#ffa538', -14, -41 + j, w, 1)
      }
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

export function illustration(k: House, s: number, era = 0, style: Family | Path | null = null) {
  const g = canvas(88, 98)
  g.translate(44, 77)
  const neutral = s < 0
  house(
    g, k,
    neutral ? '#bd6541' : colors[s],
    neutral ? '#763c34' : darks[s],
    neutral ? '#ffc573' : lights[s],
    era, style,
  )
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
export function artFor(k: House, s: number, era = 0, style: Family | Path | null = null) {
  const tex = Texture.from(illustration(k, s, era, style))
  tex.source.scaleMode = 'nearest'
  return tex
}
export function buildingArt(p: Structure): House {
  return !p.hp ? 'rubble' : p.progress < 1 ? 'scaffold' : p.kind
}
