import type { Culture, FrontierTown } from '../game/frontier'
import type { JourneyView } from '../game/journey'
import { atlas } from '../game/atlas'
import { MID, TILT } from '../game/model'
import { layout } from '../game/rampart'
import { canvas, colors, darks, guardEmblem, lights, oval, random, rect, stamp, type Brush } from './art'
import { bannerPosts, oathGate, oathHouse, oathShade, type Oath } from './oathArt'
import { playerColor, townSeat } from './playerColors'
import { drapery, flagEmblem, kingdomBanner, playerPennant } from './townFlags'
import { arms } from './royalArms'
import { cityLights, citySkyline, cityStyle } from './cityArt'

type Lot = [x: number, y: number, rank: number]
type Detail = [kind: 'smoke' | 'mill' | 'wheel' | 'fire' | 'lamp' | 'embers' | 'work' | 'blossom' | 'hammer' | 'sluice', x: number, y: number]
type TownArt = { ground: HTMLCanvasElement; details: Detail[] }
type Dye = ReturnType<typeof playerColor>
type Banner = NonNullable<ReturnType<typeof townBanner>>

export function townBanner(t: FrontierTown, j?: JourneyView) {
  const seat = townSeat(t, j)
  const banner = kingdomBanner(j, seat)
  if (banner) return { ...banner, rival: j?.realms?.mode === 'war' && j.realms.captain !== seat }
}

// All coordinates are on the projected town sheet, two screen units per
// pixel. New homes extend these lanes instead of replacing the old cluster.
const camps: Lot[] = [
  [-33, -17, 0], [33, -15, 0], [-60, 38, 1], [55, 42, 1],
  [-62, -30, 2], [62, -33, 2], [-26, 55, 2], [20, 65, 2],
  [-77, -9, 3], [76, -10, 3], [-83, 49, 3], [81, 51, 3],
  [-50, 72, 4], [53, 76, 4],
]
const village: Lot[] = [
  [-39, -17, 0], [42, -15, 0], [63, 48, 1], [16, -48, 1],
  [-53, 47, 2], [-16, 66, 2], [74, -12, 2], [50, -48, 2],
  [19, 59, 3], [-72, -21, 3], [84, 73, 3],
  [99, -34, 4], [-44, 81, 4], [52, 80, 4],
]
const foundry: Lot[] = [
  [44, -17, 0], [-45, -14, 0], [67, 48, 1], [11, -47, 1],
  [-56, 50, 2], [82, -18, 2], [-22, -54, 2], [36, 77, 2],
  [79, -55, 3], [-13, 78, 3], [-80, -21, 3], [103, 48, 3],
  [113, -13, 4], [77, 86, 4], [-50, 83, 4],
]
const ink = '#2a1f30', wood = '#77412d', oak = '#bc723c', straw = '#ffe089'
const sun = '#fff3c4', gold = '#ffbb38', shadow = '#231d3266'
const both = [-1, 1]
const palette = {
  orchard: ['#958a41', '#76512d', '#d89850', '#f2c976', '#ffe4a5'],
  forge: ['#776363', '#413644', '#806d61', '#ac9382', '#d5bba3'],
  raider: ['#a57140', '#7b3e2e', '#c17842', '#eaaa56', '#ffe392'],
  orc: ['#6b5440', '#402e32', '#935939', '#b6784e', '#e0ad6b'],
}
const cache = new Map<string, TownArt>()

function line(g: Brush, color: string, x: number, y: number, u: number, v: number, n = 1) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y))))
  for (let i = 0; i <= steps; i++) rect(g, color, x + (u - x) * i / steps, y + (v - y) * i / steps, n, n)
}

function ground(g: Brush, t: FrontierTown, houses: Lot[]) {
  const level = t.rank, rand = random(827)
  const [soil, dark, path, paving, stone] = palette[t.culture]
  const forge = t.culture === 'forge'
  // Build the town from overlapping house gardens, leaving natural pockets
  // of the local soil between streets and around the edge of the settlement.
  const yards = t.culture === 'orchard' ? [[-89,62],[-74,39],[-96,-33],[-66,-42],[-25,-38],[83,36],[40,47]] :
    forge ? [[-91,55],[-64,49],[-46,29],[-62,-42],[-96,-47],[87,23],[24,36]] : []
  for (const [x,y] of [...houses, ...yards, [0,0], [-19,23], [19,23]]) {
    oval(g, soil + '87', x, y - 6, 23, 17)
    for(let i=0; i<43; i++){
      const a=i*2.4, d=Math.sqrt(rand())
      const u=x+Math.cos(a)*24*d, v=y-7+Math.sin(a)*21*d
      oval(g,soil+(d>.86?'40':'99'),u,v,3+rand()*4,3+rand()*3)
      rect(g,(i%3?dark:stone)+'76',u,v,2+rand()*3,1)
    }
  }
  function lane(x:number, y:number, endX:number, endY:number, r:number, main=false){
    const n=Math.ceil(Math.hypot(endX-x,endY-y))
    if(main){
      // A broken edge of cobbles blends the trade route into the main
      // street. No cap sits on the through road, even at the long gate.
      for(let i=0;i<=n;i++){
        const k=i/n, u=x+(endX-x)*k, v=y+(endY-y)*k
        const width=r+Math.sin(k*12)*.8
        g.globalAlpha=Math.min(1, k*2.35)
        rect(g,dark+'77',u,v-width-1,1,width*2+3)
        rect(g,level>=2?paving:path,u,v-width,1,width*2+1)
        for(const side of both)if(rand()<.27){
          rect(g,side<0?stone:dark,u,v+side*(width+rand()*3),2+rand()*2,1)
        }
      }
      if(level>0)for(let i=0;i<=n;i+=5){
        const k=i/n, u=x+(endX-x)*k, v=y+(endY-y)*k
        g.globalAlpha=Math.min(1,k*2.35)
        for(let j=-2;j<=2;j++){
          const py=v+j*3
          if(rand()>k+.16)continue
          const px=u+Math.abs(j)%2*2
          rect(g,dark+'71',px,py,4,3)
          rect(g,rand()>.3?paving:stone,px,py,4,2)
        }
      }
      g.globalAlpha=1
      return
    }
    for(const edge of [true,false])for(let i=0;i<=n;i++){
      const k=i/n, u=x+(endX-x)*k, v=y+(endY-y)*k+Math.sin(k*Math.PI*2)*1.6
      if(edge)oval(g,dark+'29',u,v,r+2,r+1)
      else oval(g,path,u,v,r+.5,r)
    }
    for(let i=0;i<n;i++){
      const k=rand(), u=x+(endX-x)*k, v=y+(endY-y)*k
      rect(g,(i%3?stone:dark)+'70',u+(rand()-.5)*r,v+(rand()-.5)*r*1.7,1+rand()*2,1)
    }
  }
  const gates=t.site>=0?layout(t.site,0)?.gates:undefined
  if(t.culture==='orchard'||forge){
    lane(-92,45,-49,33,3)
    lane(-49,33,-46,2,3)
    lane(-93,-30,-49,-28,3)
    lane(-49,-28,-34,0,3)
    lane(-33,-41,-24,-13,3)
    lane(82,29,49,29,3)
    lane(49,29,38,3,3)
    if(!forge){
      lane(34,51,39,23,3)
      if(level>2)lane(-42,76,9,77,3)
    }
  }
  for(const side of both){
    const gate=gates?.find(p=>Math.sign(p.x-t.x)===side)
    // Fades onto the road at the exact portal, including mirrored villages.
    const gx=gate?(gate.x-t.x)/2:side*95, gy=gate?(gate.y-t.y)*TILT/2:0
    for(const [x,y] of houses)if(Math.sign(x)===side)
      lane(x,y,x*.79,gy*x*.79/gx,2.8)
    lane(gx,gy,0,0,9+level*.5,true)
  }
  lane(0,0,0,25+level*9,6)
  const r=20+level*2
  oval(g,dark,0,2,r+1,r*.7)
  oval(g,stone,0,1,r+1,r*.7)
  oval(g,level<2?path:paving,0,1,r-1,r*.7-2)
  for(let y=-r*.6;y<r*.68;y+=3)for(let x=-r+(Math.floor(y)%2)*3;x<r;x+=6){
    if(Math.hypot(x,y*1.52)>=r-4)continue
    rect(g,(rand()<.16?dark:stone)+(forge?'81':'69'),x,y,5,2)
  }
}

// Fences are open where the service lane turns in. The varied widths and
// slight stagger keep the rows aligned with a field rather than a tile grid.
function fence(g: Brush, x:number, y:number, n:number, rise:number) {
  for(let i=0;i<=n;i++){
    const u=x+i*9,v=y+rise*i
    if(i<n)for(const h of [2,5]){
      line(g,wood,u,v-h,u+9,v+rise-h,2)
      line(g,'#f5c37d',u,v-h,u+9,v+rise-h)
    }
    rect(g,wood,u-1,v-7,3,9)
    rect(g,oak,u,v-7,1,8)
    rect(g,straw,u-1,v-7,3,2)
  }
}

function barley(g: Brush, x:number,y:number,n:number) {
  const rand=random(244+n)
  for(let row=0;row<n;row++){
    const u=x+row*6
    for(let i=0;i<36;i++){
      const v=y+i-row*1.5, p=u-Math.floor(i*.27)
      rect(g,'#6f5339',p,v,8,2)
      rect(g,i%4===0?'#d28e32':'#ac6b2b',p,v,6,2)
      if(i%3===0)for(let j=0;j<2;j++){
        const a=p+j*2,h=3+Math.round(rand()*3)
        rect(g,'#f5aa30',a,v-h,2,h)
        rect(g,rand()>.5?'#ffe572':'#ffca44',a,v-h,2,3)
        rect(g,'#fff5ab',a+1,v-h-1,1,1)
      }
    }
  }
  fence(g,x-11,y+38,Math.floor(n*2/3),-2)
}

function blossom(g: Brush, x:number,y:number, details: Detail[]) {
  oval(g,shadow,x,y,15,5)
  rect(g,ink,x-2,y-17,5,18)
  rect(g,oak,x-1,y-15,2,15)
  for(const side of both)line(g,wood,x,y-6,x+side*9,y-16,2)
  const rand=random(x*37+y*7)
  for(const [dx,dy,r] of [[-8,-15,9],[7,-15,11],[-2,-22,11],[4,-24,8]]){
    const a=x+dx,b=y+dy
    oval(g,'#843758',a,b,r+1,r-2)
    oval(g,'#d15775',a,b-1,r,r-3)
    oval(g,'#fb8894',a+1,b-3,r-1,r-5)
    for(let i=0;i<11;i++)rect(g,i%3?'#ffbead':'#fff2da',a+(rand()-.5)*r*1.5,b-2-rand()*(r-5),1+rand()*3,2)
  }
  for(let j=0;j<16;j++)rect(g,j%2?'#ff9a99':'#ffe7c0',x+(rand()-.5)*34,y+(rand()-.5)*10,2,1)
  details.push(['blossom',x,y-20])
}

function orchardYards(g: Brush, level:number, details:Detail[], expanded:boolean) {
  // The orchard stays in production when the streets spread to the south.
  barley(g,-101,45,level>=2?6:4)
  if(level>1)barley(g,37,-84,6)
  if(level>=3&&!expanded)barley(g,-12,84,8)
  fence(g,-107,-60,4,1)
  for(const side of both){
    const x=side<0?-104:88
    for(let i=0;i<(side<0?2:1);i++)tree(g,x+i*22,-53+i*4)
  }
  blossom(g,-97,-27,details)
  blossom(g,89,38,details)
  if(level>0){
    blossom(g,-67,-49,details)
    fence(g,78,45,3,1)
    // A weathered pump and bucket beside the lower path.
    oval(g,shadow,35,51,8,3)
    oval(g,ink,35,48,7,5)
    oval(g,'#d1c19c',35,46,7,4)
    oval(g,'#3e92af',35,46,5,2)
    for(const d of both)rect(g,wood,35+d*5,34,2,13)
    rect(g,oak,28,34,16,2)
    rect(g,wood,35,36,1,6)
    rect(g,ink,33,40,5,4)
    rect(g,gold,34,41,3,2)
  }
  if(level>2&&!expanded)blossom(g,18,87,details)
}

function ironworks(g: Brush, level:number, details:Detail[]) {
  // Water race feeding the foundry wheel, forged rims and suspended ore.
  const rand=random(719)
  for(let i=0;i<84;i++){
    const u=-104+i, y=-55+Math.round(Math.sin(i*.08)*2)
    rect(g,'#554556',u,y-7,2,16)
    rect(g,'#ad9585',u,y-6,2,13)
    rect(g,'#235668',u,y-4,2,9)
    rect(g,'#279aab',u,y-3,2,6)
    if(i%7===0)rect(g,'#9ee9ce',u,y+rand()*4-2,3,1)
  }
  oval(g,'#584353',-104,-56,14,11)
  oval(g,'#95807e',-104,-57,13,10)
  oval(g,'#285a68',-104,-57,11,8)
  oval(g,'#279aab',-104,-56,10,6)
  details.push(['sluice',-104,-56])
  for(let i=0;i<(level<2?1:2);i++){
    const x=i?-92:90, y=i?74:30
    oval(g,shadow,x,y,20,6)
    for(let j=0;j<18;j++){
      const d=(rand()-.5)*28, v=y-rand()*(12-Math.abs(d)*.5)
      oval(g,'#332937',x+d,v,4,3)
      rect(g,'#656174',x+d-2,v-2,4,2)
      rect(g,j%4?'#8d8da1':gold,x+d-1,v-2,2,1)
    }
    fence(g,x-14,y+3,3,0)
  }
  // Heavy wooden gantry beside the hammer yard.
  for(const x of [-104,-87]){
    rect(g,ink,x,24,5,31)
    rect(g,oak,x+1,24,3,29)
    line(g,wood,x+2,39,-95,25,3)
    for(const y of [32,48])rect(g,'#638397',x-1,y,7,4)
  }
  rect(g,ink,-110,20,46,6)
  rect(g,oak,-109,21,44,4)
  rect(g,straw,-108,21,42,1)
  for(const x of [-78,-74])rect(g,ink,x,26,1,16)
  oval(g,ink,-76,42,6,4)
  rect(g,'#fc651f',-81,40,11,3)
  rect(g,straw,-80,40,9,1)
  if(level>=1)details.push(['hammer',27,43])
  if(level>=2)details.push(['embers',-76,40])
}
function tree(g: Brush, x: number, y: number) {
  oval(g, shadow, x, y, 10, 4)
  rect(g, ink, x - 2, y - 9, 5, 10)
  rect(g, oak, x - 1, y - 8, 2, 8)
  for (const [dx, dy, r] of [[-4, -10, 6], [4, -11, 7], [0, -16, 6]]) {
    oval(g, '#305134', x + dx, y + dy, r + 1, r)
    oval(g, '#629638', x + dx, y + dy - 1, r, r - 2)
    oval(g, '#a1c53a', x + dx - 2, y + dy - 3, r - 3, 2)
    for (const d of both) {
      rect(g, '#a53027', x + dx + d * 3 - 1, y + dy, 3, 3)
      rect(g, '#ff6543', x + dx + d * 3 - 1, y + dy, 2, 2)
      rect(g, straw, x + dx + d * 3 - 1, y + dy, 1, 1)
    }
  }
}

function truss(g: Brush) {
  rect(g, wood, -13, -4, 27, 6)
  rect(g, oak, -12, -3, 25, 2)
  for (const x of [-11, 0, 11]) {
    rect(g, ink, x - 1, -17, 3, 17)
    rect(g, straw, x - 1, -17, 1, 17)
  }
  for (const side of both) {
    line(g, ink, -13 * side, -16, 0, -25, 3)
    line(g, straw, -13 * side, -16, 0, -25)
    line(g, oak, -10 * side, -15, 9 * side, -3, 2)
  }
  for (const y of [-17, -10]) {
    rect(g, wood, -15, y, 31, 3)
    rect(g, '#ffbf60', -15, y, 31, 1)
  }
  for (const x of [7, 12]) rect(g, ink, x, -12, 2, 15)
  for (let i = -12; i <= 2; i += 3) rect(g, straw, 7, i, 6, 1)
}

function windowPair(g: Brush, y: number, c: string) {
  for (const x of [-9, 5]) {
    rect(g, ink, x, y, 5, 6)
    rect(g, c, x + 1, y + 1, 3, 4)
    rect(g, sun, x + 1, y + 1, 1, 3)
    rect(g, wood, x, y + 3, 5, 1)
    rect(g, straw, x, y + 6, 5, 1)
  }
}

// A half-timbered frame with projecting eaves and a cross gable.
function cottage(g: Brush, high: boolean, yellow: boolean) {
  const y = high ? -20 : -12
  rect(g, ink, -12, y, 25, 2 - y)
  rect(g, '#c17d49', -11, y, 23, -y)
  rect(g, '#ffe4a5', -10, y, 19, -y)
  for (const x of [-11, -4, 3, 10]) rect(g, wood, x, y, 2, -y)
  rect(g, ink, -3, -7, 7, 8)
  rect(g, wood, -2, -6, 5, 6)
  rect(g, gold, 1, -4, 1, 1)
  rect(g, straw, -4, 0, 9, 1)
  windowPair(g, -8, gold)
  if (high) {
    rect(g, wood, -13, -11, 27, 2)
    windowPair(g, -18, '#6fbbbf')
    rect(g, oak, -2, -17, 5, 6)
  }
  rect(g, ink, -10, y - 11, 5, 10)
  rect(g, '#d69a75', -9, y - 10, 3, 10)
  rect(g, wood, -11, y - 12, 7, 3)
  rect(g, straw, -11, y - 12, 7, 1)
  for (let i = 0; i < 11; i++) {
    const w = 9 + Math.ceil(i * .6)
    rect(g, ink, -w, y - 9 + i, w * 2 + 1, 2)
    rect(g, i % 3 ? yellow ? '#f1a332' : '#de5731' : yellow ? '#b66a29' : '#a3392a',
      1 - w, y - 9 + i, w * 2 - 1, 1)
    rect(g, yellow ? '#ffe575' : '#ff9861', 1 - w, y - 9 + i, 3, 1)
  }
  for (let i = 0; i < 10; i++) {
    rect(g, wood, 3 - i, y - 10 + i, i * 2 + 1, 2)
    if (i > 1) rect(g, straw, 5 - i, y - 10 + i, i * 2 - 3, 1)
    rect(g, sun, 3 - i, y - 10 + i, 1, 1)
  }
  rect(g, wood, 1, y - 6, 5, 5)
  rect(g, '#4c98a3', 2, y - 5, 3, 3)
  rect(g, sun, 2, y - 5, 1, 2)
  for (const x of [-9, 5]) {
    rect(g, '#496d30', x, -3, 5, 2)
    rect(g, '#ff5b59', x + 1, -4, 2, 2)
  }
}

function windmill(g: Brush) {
  for (let i = 0; i < 34; i++) {
    const r = 7 + Math.floor(i / 5)
    rect(g, ink, -r - 1, i - 33, r * 2 + 3, 2)
    rect(g, '#c4814b', -r, i - 33, r * 2 + 1, 1)
    rect(g, i % 6 ? '#ffdfa3' : '#dea76d', 1 - r, i - 33, r * 1.3, 1)
  }
  for (let y = -30; y < -4; y += 10) rect(g, wood, -11, y, 23, 2)
  for (let i = 0; i < 13; i++) {
    rect(g, ink, -i - 1, i - 43, i * 2 + 3, 2)
    rect(g, '#c44231', -i, i - 43, i * 2 + 1, 1)
    rect(g, '#ff8852', -i, i - 43, i, 1)
  }
  windowPair(g, -8, '#609499')
  rect(g, wood, -3, -8, 7, 9)
}

function smithy(g: Brush, high: boolean, foundry: boolean, copper = false) {
  const y = high ? -22 : -13
  for (const s of both) {
    if (copper && s < 0) continue
    const x = s * 8, top = y - (foundry ? 20 : 12) - (s < 0 ? 4 : 0)
    rect(g, ink, x - 3, top, 7, y - top)
    rect(g, '#5d5360', x - 2, top, 5, y - top)
    rect(g, '#b7aaa5', x - 2, top, 2, y - top)
    for (let i = top; i < y - 2; i += 6) {
      rect(g, ink, x - 4, i, 9, 4)
      rect(g, '#cc6229', x - 3, i + 1, 7, 2)
      rect(g, gold, x - 3, i + 1, 3, 1)
    }
    rect(g, '#ff741e', x - 2, top, 5, 1)
  }
  rect(g, ink, -13, y, 27, 2 - y)
  for (let i = y; i < 0; i += 3) for (let j = -11; j < 10; j += 6)
    rect(g, i % 2 ? '#916057' : '#af7760', j + (i % 2 ? 1 : 0), i, 5, 2)
  for (const x of [-12, 9]) {
    rect(g, '#425166', x, y, 4, -y)
    rect(g, '#a8bfbe', x, y, 1, -y)
    for (let i = y; i < 0; i += 4) rect(g, straw, x + 2, i, 1, 1)
  }
  for (let i = 0; i < 9; i++) {
    const w = 8 + i
    rect(g, ink, -w - 1, y - 7 + i, w * 2 + 3, 2)
    rect(g, copper ? '#9e4c32' : '#33606d', -w, y - 7 + i, w * 2 + 1, 1)
    rect(g, copper ? '#d97436' : i % 3 ? '#5c96a1' : '#345764', -w, y - 7 + i, w + 3, 1)
    if (copper) for (const x of [-5, 0, 5]) rect(g, '#ffb86e', x, y - 7 + i, 1, 1)
    for (const s of both) rect(g, '#ffc362', s * w - 1, y - 7 + i, 2, 1)
  }
  rect(g, '#bc5926', -16, y + 2, 33, 2)
  rect(g, gold, -16, y + 2, 26, 1)
  if (high) windowPair(g, -17, '#ff752f')
  oval(g, ink, 0, -6, 7, 6)
  rect(g, ink, -7, -6, 15, 7)
  for (let i = 0; i < 3; i++) {
    oval(g, ['#bd3416', '#ff7b23', '#ffdd5c'][i], 0, -4 + i, 5 - i, 4 - i)
  }
  for (const x of [-3, 0, 3]) rect(g, wood, x, -8, 1, 8)
  rect(g, gold, -6, 0, 13, 1)
}

function pavilion(g: Brush, high: boolean, palace: boolean, silk = false, owner = -1) {
  const w = palace ? 26 : 14, h = palace ? 41 : high ? 29 : 22
  for (const s of both) {
    line(g, ink, s * 7, 9 - h, s * (w + 4), 0)
    rect(g, wood, s * (w + 4) - 1, -4, 3, 6)
    rect(g, straw, s * (w + 4) - 1, -4, 3, 1)
  }
  oval(g, ink, 0, -2, w, 5)
  for (let i = 0; i <= h; i++) {
    const top = i / h, r = Math.round(w * (1 - (1 - top) ** 1.35))
    rect(g, ink, -r - 1, i - h, r * 2 + 3, 2)
    const trim = i === h - 3 || i === h - 2 || i === Math.ceil(h * .61)
    rect(g, trim ? gold : owner >= 0 ? darks[owner] : silk ? '#ad5232' : '#a61f36', -r, i - h, 2 * r + 1, 1)
    rect(g, trim ? straw : silk ? '#ffd78b' : owner >= 0 ? colors[owner] : '#eb4237', -r, i - h, r * 1.35, 1)
    for (const s of both) {
      const u = s * r * .6
      rect(g, owner >= 0 ? silk ? colors[owner] : lights[owner] : silk ? '#d33738' : s < 0 ? '#ffb13a' : '#f4772c', u, i - h, Math.max(1, r * .18), 1)
      if (i > h * .6) {
        const mouth = (i - h * .6) * .51
        rect(g, ink, -mouth, i - h, mouth * 2 + 1, 1)
        rect(g, straw, s * mouth, i - h, 1, 1)
      }
    }
  }
  for (let x = -w + 3; x < w; x += 5) {
    rect(g, wood, x, -h * .39, 1, 4)
    rect(g, gold, x - 1, 3 - h * .39, 3, 2)
  }
  rect(g, ink, -1, -h - 7, 3, 9)
  rect(g, gold, 0, -h - 7, 1, 8)
  if (palace) {
    stamp(g, ['..##.......', '.#ww#......', '#ww#.......', '#wg#.......', '#wg#....#..',
      '#wgg#..#w#.', '.#wggggg#..', '..######...'], -4, -h - 11, { '#': ink, w: sun, g: gold })
  } else if (silk) {
    oval(g, ink, 0, -h - 5, 3, 3)
    oval(g, gold, 0, -h - 5, 2, 2)
  } else {
    rect(g, ink, 1, -h - 7, 9, 6)
    rect(g, colors[owner] ?? '#eb3a28', 1, -h - 6, 8, 4)
    rect(g, straw, 1, -h - 6, 4, 1)
  }
}

function lodge(g: Brush, high: boolean, keep: boolean, hide = false, owner = -1) {
  const w = keep ? 23 : 12, h = keep ? 36 : high ? 26 : 19
  for (let x = -w; x < w; x += 4) {
    const top = -h - Math.round(2 * Math.sin(x))
    rect(g, ink, x, top, 5, 2 - top)
    rect(g, '#8d4232', x + 1, top + 1, 3, -top)
    rect(g, '#c36a31', x + 1, top + 1, 1, -top)
    line(g, ink, x + 2, top - 5, x + 2, top - 1, 2)
    rect(g, straw, x + 1, top - 2, 3, 3)
  }
  for (const y of [-4, -h + 3]) {
    rect(g, ink, -w - 1, y, 2 * w + 3, 4)
    rect(g, '#728282', -w, y + 1, 2 * w, 1)
    for (let x = -w + 1; x < w; x += 4) rect(g, gold, x, y + 1, 1, 1)
  }
  oval(g, ink, 0, -h * .59, w, h * .42)
  oval(g, darks[owner] ?? '#4b594c', 0, -h * .63, w - 2, h * .31)
  rect(g, ink, -w * .5, -h * .52, w, h * .55)
  for (const s of both) {
    for (let i = 0; i < h; i++) {
      const x = Math.round(s * w * (.61 + .53 * Math.sin(i / h * 2.25)))
      const r = Math.floor((1 - i / h) * w * .21)
      rect(g, ink, x - r - 1, -h * .25 - i - 1, r * 2 + 3, 2)
      rect(g, '#daa266', x - r, -h * .25 - i, r * 2 + 1, 1)
      rect(g, sun, x - r, -h * .25 - i, r + 1, 1)
    }
    rect(g, '#d9b979', s * (w - 1) - 1, -10, 3, 8)
  }
  g.save()
  g.translate(0, -h + 1)
  if (keep) g.scale(2, 2)
  if (hide) stamp(g, [
    '...#########...', '..#wgggggggh#..', '.#wgggggggghh#.', '.#gggghhhgggh#.',
    '#gg#ggghggg#gh#', '#g###ggggg###h#', '#gg#gg###gg#gh#', '.#ggggg#ggghh#.',
    '..##ggggggh##..', '...#hgggghh#...', '...#hghghgh#...', '....#.#.#.#....',
  ], -7, 0, { '#': ink, w: sun, h: darks[owner] ?? '#a94423', g: colors[owner] ?? '#8bad40' })
  else stamp(g, [
    '...#########...', '..#wwwwwwwwh#..', '.#wwwwwwwwwhh#.', '.#wwwggggwwhh#.',
    '#w####ggg####h#', '#w#gg##g##gg#h#', '#w####ggg####h#', '.#wwwgg#ggwhh#.',
    '..##gg###gh##..', '...#hwwwwhh#...', '...#h#w#w#h#...', '....#.#.#.#....',
  ], -7, 0, { '#': ink, w: sun, h: '#d89957', g: lights[owner] ?? '#a4bb64' })
  g.restore()
  rect(g, lights[owner] ?? '#91ff7b', -w * .42, -1, w * .84, 1)
}

// The last city tier raises a pair of tall landmarks on the ridge.
// The silhouette stays local even after a foreign banner goes up.
function tower(g: Brush, culture: Culture) {
  const forge = culture === 'forge', orc = culture === 'orc', silk = culture === 'raider'
  const wall = forge ? '#567483' : orc ? '#8f4b2d' : silk ? '#d95735' : '#ffda93'
  const trim = forge ? '#e38d3b' : orc ? '#c0cf89' : silk ? '#fff2aa' : '#9f4a2a'
  rect(g, ink, -10, -37, 21, 39)
  rect(g, wall, -9, -36, 19, 36)
  rect(g, ink + '70', 4, -35, 6, 35)
  for (const x of [-9, 7]) rect(g, trim, x, -36, 2, 36)
  for (const y of [-36, -17, -4]) {
    rect(g, ink, -12, y, 25, 4)
    rect(g, trim, -11, y + 1, 23, 2)
    rect(g, straw, -11, y + 1, 16, 1)
  }
  for (const x of [-5, 2]) {
    rect(g, ink, x, -11, 4, 8)
    rect(g, gold, x + 1, -10, 2, 6)
    rect(g, sun, x + 1, -10, 1, 4)
  }
  if (forge) {
    for (let i = 0; i < 3; i++) {
      const y = -46 - i * 4, w = 7 + i * 2
      rect(g, ink, -w, y, w * 2 + 1, 12)
      rect(g, '#d4692a', 1 - w, y + 1, w * 2 - 1, 9)
      rect(g, gold, 3 - w, y + 1, 3, 9)
    }
    oval(g, ink, 0, -54, 12, 4)
    oval(g, '#ff6222', 0, -54, 10, 2)
    oval(g, straw, 0, -54, 7, 1)
    for (let x = -6; x <= 6; x += 4) {
      rect(g, ink, x - 1, -31, 4, 13)
      rect(g, '#ff602b', x, -30, 2, 11)
      rect(g, gold, x, -24, 2, 5)
    }
  } else if (orc) {
    for (const s of both) {
      for (let i = 0; i < 21; i++) {
        const x = s * (7 + Math.sin(i * .127) * 7)
        const w = Math.floor(4 - i / 6)
        rect(g, ink, x - w - 1, -35 - i, 2 * w + 3, 1)
        rect(g, sun, x - w, -35 - i, 2 * w + 1, 1)
      }
    }
    for (let i = -10; i <= 10; i++) {
      const w = Math.round((10 - Math.abs(i)) * .52)
      rect(g, ink, -w - 1, i - 42, 2 * w + 3, 1)
      rect(g, '#54e46d', -w, i - 42, 2 * w + 1, 1)
      rect(g, '#e8ff91', -w, i - 42, w + 1, 1)
    }
    for (const s of both) line(g, straw, 4 * s, -29, -5 * s, -21, 2)
  } else {
    for (let i = 0; i <= 21; i++) {
      const w = Math.round((silk ? .74 : .61) * i)
      rect(g, ink, -w - 1, i - 57, 2 * w + 3, 2)
      rect(g, i % 4 ? '#c94128' : '#952a29', -w, i - 57, w * 2 + 1, 1)
      rect(g, silk ? gold : '#ff8f4a', -w, i - 57, w, 1)
      rect(g, straw, -w, i - 57, 2, 1)
      if (silk) rect(g, '#ff6743', -w * .6, i - 57, w * .5, 1)
    }
    oval(g, ink, 0, -58, 3, 3)
    oval(g, gold, 0, -58, 2, 2)
    if (silk) {
      rect(g, ink, -8, -31, 17, 11)
      for (const x of [-6, 5]) rect(g, gold, x, -31, 2, 11)
      for (const x of [-11, 11]) {
        rect(g, ink, x - 2, -32, 5, 23)
        rect(g, '#f53544', x - 1, -31, 3, 21)
        rect(g, gold, x - 1, -14, 3, 2)
      }
    } else {
      oval(g, ink, 0, -25, 8, 8)
      oval(g, gold, 0, -25, 7, 7)
      oval(g, sun, 0, -25, 6, 6)
      line(g, ink, 0, -25, 0, -30)
      line(g, ink, 0, -25, -3, -22)
    }
  }
}

function market(g: Brush, x: number, y: number, culture: Culture) {
  const cloth = { orchard: '#d34045', raider: '#9d1661', forge: '#23858d', orc: '#747c38' }[culture]
  oval(g, shadow, x, y, 13, 4)
  rect(g, ink, x - 10, y - 9, 21, 10)
  rect(g, oak, x - 9, y - 4, 19, 4)
  rect(g, ink, x - 12, y - 14, 25, 7)
  for (let i = 0; i < 7; i++) {
    const u = x - 10 + 3 * i
    rect(g, i % 2 ? cloth : sun, u, y - 13, 3, 6 + i % 2)
    rect(g, i % 2 ? gold : '#ff6633', u, y - 5 - i % 2, 2, 2)
    rect(g, straw, u, y - 5 - i % 2, 1, 1)
  }
}

function skyline(t: FrontierTown, building: boolean, owner: number, oath?: Oath, dye?: Dye) {
  const {culture,rank:level} = t
  const g = canvas(576, 512), details: Detail[] = []
  if (dye) {
    const trim = drapery(dye.seat)
    g.palette = { [colors[owner]]: trim.base, [darks[owner]]: trim.dark, [lights[owner]]: trim.light }
  }
  g.translate(288, 256)
  g.scale(2, 2)
  const orchard = culture === 'orchard', forge = culture === 'forge', orc = culture === 'orc'
  // In the full town the actual workshops and outer streets replace
  // the extra painted cottages. Leave the council and garrison visible.
  const expanded=atlas.expandedTowns&&t.site>=0&&level>=2
  const houses: Lot[] = (orchard ? village : forge ? foundry : camps).filter(([x,y,rank]) =>
    rank<=level&&(!expanded||Math.abs(x)>=32&&Math.abs(x)<=68&&y<60)&&(!t.city||y>=-20))
  ground(g, t, houses)
  const mature = level >= 3
  const district = (x: number, y: number, paint: () => void) => {
    g.save()
    g.translate(x, y)
    oval(g, shadow, 0, 1, 16, 5)
    paint()
    g.restore()
  }
  if(t.city){
    citySkyline(g,t.city.kind)
    if(t.city.kind==='citadel')details.push(['smoke',-77,-96],['smoke',77,-96])
  }else if (orc || culture === 'raider') {
    if (orc) {
      const r = 46 + level * 10
      for (let j = -r; j <= r; j += 5) {
        const y = -41 - 4 * level + Math.round(16 * (j / r) ** 2)
        const h = 8 + level * 3 + 3 * Number(j % 3 === 0)
        rect(g, ink, j, y - h, 6, h)
        rect(g, wood, j + 1, y - h + 1, 4, h - 2)
        rect(g, oak, j + 1, y - h + 3, 1, h - 3)
        rect(g, straw, j + 1, y - h, 3, 3)
        rect(g, sun, j + 2, y - h - 2, 1, 3)
      }
    } else if (level > 0) {
      for (let i = -60; i <= 60; i++) {
        const y = -64 - 3 * level + 9 * Math.sin(Math.abs(i) / 19)
        rect(g, ink, i, y, 1, 1)
        if (!(i % 7)) for (let j = 0; j < 4; j++)
          rect(g, i % 2 ? colors[owner] ?? '#de274c' : gold, i + j * .5, y + 1 + j, 4 - j, 1)
      }
      for (const x of [-60, 60]) rect(g, wood, x, -64 - 3 * level, 2, 50)
    }
    if (!oath) district(0, -42, () => {
      if (!mature) g.scale(.8, .8)
      if (orc) lodge(g, true, true, false, owner)
      else pavilion(g, true, true, false, owner)
    })
    if (mature) houses.push([-33, -50, 3], [33, -50, 3])
  } else if (orchard) {
    orchardYards(g,level,details,expanded)
    if (level > 0) {
      district(-26,-45,() => windmill(g))
      details.push(['mill', -26,-72])
    } else tree(g, -15, -33)
  } else {
    ironworks(g,level,details)
    district(-61,-42,() => smithy(g, true, true))
    details.push(['smoke', -69,-88], ['wheel', -61,-56])
  }
  if (oath) {
    if(!t.city&&(!expanded||!mature))district(orchard ? 13 : 0, -42, () => oathHouse(g, oath, mature, true))
    for (const side of both) {
      const x = side * (expanded ? 104 : level > 2 ? 118 : level > 0 ? 96 : 66)
      oathGate(g, oath, x, 24)
      if (oath === 'healer') details.push(['blossom', x, -4])
      if (oath === 'fireDrake') details.push(['embers', x, 1])
    }
  }
  for (const [x, y, rank] of houses.sort((a, b) => a[1] - b[1])) {
    if (oath && y < -40 && Math.abs(x) < 28) continue
    const high = (mature || (rank === 1 && y < 0)) && y < 0 && Math.abs(x) < 75
    const local = (x < 0) !== ((rank + Math.abs(x)) % 3 === 1)
    const landmark = level === 4 && (orchard ? x===50 : forge ? x===79 : Math.abs(x)===62)
    district(x, y, () => {
      if (building && (rank === level || landmark)) {
        truss(g)
        details.push(['work', x, y])
      } else if (oath && (rank < 2 || y > 0 || landmark || !local)) {
        oathHouse(g, oath, high || landmark, false, local)
      } else if (landmark) {
        tower(g, culture)
        if (forge) details.push(['smoke', x, y - 55], ['embers', x, y - 54])
        if (orc) details.push(['fire', x, y - 53])
      } else if (orchard) {
        cottage(g, high, local)
        if (x === 42 || x === -72) details.push(['smoke', x - 8, y - (high ? 32 : 24)])
      } else if (forge) {
        smithy(g, high, false, local)
        if (x === 44 || x === 67 || x === 82) details.push(['smoke', x + 8, y - (high ? 34 : 25)])
        if (x === 44 || x === -56) details.push(['embers', x, y - 2])
      } else if (orc) lodge(g, high, false, local, owner)
      else pavilion(g, high, false, local, owner)
    })
  }
  for (const s of both) {
    if (level > 0 && !(s===1&&forge)) market(g, s * 21, 27, culture)
    const x = s * (level ? 37 : 23), y = level ? 23 : 18
    rect(g, ink, x - 1, y - 10, 3, 11)
    rect(g, oak, x, y - 10, 1, 10)
    rect(g, ink, x - 4, y - 12, 9, 5)
    rect(g, gold, x - 4, y - 9, 9, 1)
    details.push([orchard ? 'lamp' : 'fire', x, y - 11])
  }
  return { ground: g.canvas, details }
}

function townArt(t: FrontierTown, tick: number, reduced: boolean, oath?: Oath, owner = t.owner, dye?: Dye) {
  const building = !!t.built && tick - t.built < 126 && !reduced
  if (t.culture !== 'orc' && t.culture !== 'raider') {
    owner = -1
    dye = undefined
  }
  const key = (t.city?.kind??'') + t.culture + t.rank + (building ? 'frame' : '') + '/' + owner + (t.site>=0&&t.x>MID.x?'east':'') +
    (atlas.expandedTowns&&t.site>=0?'city':'') + (oath ?? '') + (dye?.base ?? '')
  let art = cache.get(key)
  if (!art) {
    art = skyline(t, building, owner, oath, dye)
    cache.set(key, art)
  }
  return art
}

const takingColors = (t: FrontierTown, tick: number, reduced: boolean) =>
  !reduced && (t.culture === 'orc' || t.culture === 'raider') && t.owner >= 0 && t.changed && tick - t.changed < 42
export function frontierArt(t: FrontierTown, tick: number, reduced: boolean, oath?: Oath, banner?: Banner) {
  return (takingColors(t, tick, reduced) ? townArt(t, tick, reduced, undefined, -1) : townArt(t, tick, reduced, oath, t.owner, banner?.dye)).ground
}

// A stored town has no last-seen player seat. The live ownership lists
// cannot be used to reconstruct its standard through the fog.
export function townMemory(t: FrontierTown) {
  return townArt(t, 0, true, undefined, -1).ground
}

function rotor(g: Brush, mill: boolean, time: number) {
  g.save()
  if (!mill) {
    oval(g, ink, 0, 0, 12, 12)
    oval(g, '#ca7439', 0, 0, 10, 10)
    oval(g, '#3f434e', 0, 0, 8, 8)
  }
  g.rotate(time + .57)
  const n = mill ? 4 : 8
  for (let i = 0; i < n; i++) {
    g.rotate(Math.PI * 2 / n)
    if (mill) {
      rect(g, ink, -1, -20, 3, 20)
      rect(g, ink, -2, -20, 8, 13)
      rect(g, straw, -1, -19, 6, 11)
      rect(g, sun, 0, -19, 4, 11)
      for (let j = 0; j < 3; j++) rect(g, oak, -1, -18 + 4 * j, 6, 1)
    } else {
      rect(g, '#e09a4e', -1, -11, 3, 11)
      rect(g, gold, -2, -13, 5, 3)
      rect(g, straw, -2, -13, 5, 1)
    }
  }
  oval(g, ink, 0, 0, 4, 4)
  oval(g, gold, 0, 0, 2, 2)
  g.restore()
}

const sigils = {
  orchard: ['...#...', '..##.#.', '.##.#..', '...#...', '.#####.', '#######', '#######', '.#####.', '..#.#..'],
  forge: ['.......', '##...##', '#######', '.#####.', '..###..', '..###..', '.#####.', '#######'],
  raider: ['..##...', '.##....', '##.....', '##.....', '##.....', '###...#', '.#####.', '..###..'],
  orc: ['.#####.', '#######', '#######', '#..#..#', '#######', '.##.##.', '..###..', '..#.#..'],
}
function standard(g: Brush, t: FrontierTown, time: number, raised: number, oath?: Oath, banner?: Banner) {
  const s = t.owner
  const h = (banner ? 40 : 32) + t.rank * 2, y = -h + Math.round(13 * (1 - raised))
  oval(g, shadow, 0, 2, 10, 4)
  rect(g, ink, -5, -4, 11, 7)
  rect(g, oak, -4, -3, 9, 4)
  rect(g, straw, -4, -3, 9, 1)
  rect(g, ink, -2, -h - 6, 4, h + 6)
  rect(g, gold, -1, -h - 5, 2, h + 4)
  for (let i = 0; i < 7; i++) {
    const r = i < 4 ? i : 6 - i
    rect(g, ink, -r - 1, -h - 9 + i, r * 2 + 3, 1)
    rect(g, i < 3 ? sun : gold, -r, -h - 9 + i, 2 * r + 1, 1)
  }
  if (banner) {
    const length = banner.design ? 38 : Math.ceil((31 + t.rank) * (.66 + .34 * raised))
    playerPennant(g, 2, y, banner.dye.seat, length, banner.design ? 22 : 20, time, banner.shared, banner.design)
    if (banner.rival) {
      // Crossed swords mark a hostile player without changing their colours.
      rect(g, ink, -6, -h - 22, 13, 13)
      for (const side of both) {
        line(g, sun, -4 * side, -h - 20, 3 * side, -h - 13, 2)
        line(g, gold, side, -h - 11, 5 * side, -h - 15)
      }
    }
    return
  }
  const city=s===-1&&t.city ? cityStyle[t.city.kind] : undefined
  const light = city?.light ?? (oath ? arms[oath][1] : t.orcs ? '#b3ff47' : s === -1 ? '#f9dd98' : lights[s])
  const cloth = city?.base ?? (oath ? arms[oath][0] : t.orcs ? '#3d2257' : s === -1 ? '#986036' : colors[s])
  const shade = city?.dark ?? (oath ? oathShade[oath] : t.orcs ? '#20172f' : s === -1 ? '#6f4432' : darks[s])
  const length = Math.ceil((23 + t.rank) * (.39 + .61 * raised))
  const crest = city?.crest ?? (oath ? arms[oath][2] : sigils[t.orcs ? 'orc' : t.culture])
  for (let i = 0; i < length; i++) {
    const wave = Math.sin(i * .28 - time * 4)
    const top = y + Math.round(wave * (1.1 + i * .06))
    const x = i + 2
    const cut = Math.max(0, i + 6 - length)
    const face = wave > .73 ? shade : cloth
    if (cut) {
      rect(g, ink, x, top - 1, 1, 10 - cut)
      rect(g, ink, x, top + 7 + cut, 1, 10 - cut)
      rect(g, face, x, top, 1, 8 - cut)
      rect(g, face, x, top + 8 + cut, 1, 8 - cut)
    } else {
      rect(g, ink, x, top - 1, 1, 18)
      rect(g, face, x, top, 1, 16)
      for (let j = 0; j < crest.length; j++) if (crest[j][i - 5] === '#')
        rect(g, t.orcs ? light : sun, x, top + 4 + j, 1, 1)
    }
    rect(g, light, x, top, 1, 2)
    rect(g, t.orcs ? '#7c4994' : gold, x, top + 14, 1, 2)
  }
}

// Towers carry a hanging version of the chosen device.
const hangings = new Map<string, HTMLCanvasElement>()
function hanging(s: number, oath?: Oath, dye?: Dye, emblem?: number) {
  const key = (dye?.base ?? colors[s]) + (emblem ?? oath ?? '')
  const cached = hangings.get(key)
  if (cached) return cached
  const g = canvas(23, 36)
  const trim = dye && drapery(dye.seat)
  const cloth = trim?.base ?? colors[s], shade = trim?.dark ?? darks[s]
  rect(g, ink, 0, 2, 23, 4)
  rect(g, gold, 1, 3, 21, 2)
  rect(g, sun, 1, 3, 21, 1)
  for (let i = 0; i < 19; i++) {
    const x = i + 2, h = 35 - Math.round(Math.abs(9 - i) * .83)
    rect(g, ink, x, 5, 1, h - 4)
    if (i === 0 || i === 18) continue
    rect(g, i < 4 || i > 14 ? shade : cloth, x, 5, 1, h - 5)
    if (i === 2 || i === 16) rect(g, gold, x, 5, 1, h - 5)
    rect(g, shade, x, h - 5, 1, 3)
    rect(g, gold, x, h - 2, 1, 2)
  }
  for (const x of [4, 10, 16]) {
    rect(g, ink, x, 0, 3, 7)
    rect(g, trim?.light ?? lights[s], x + 1, 1, 1, 5)
  }
  if (emblem !== undefined) {
    flagEmblem(g, emblem, 11, 16)
  } else if (oath) {
    rect(g,ink,5,9,13,14)
    rect(g,gold,6,10,11,12)
    rect(g,arms[oath][0],7,11,9,10)
    stamp(g,[...arms[oath][2]],8,12,{'#':arms[oath][1]})
  }else{
    g.translate(5, 10)
    guardEmblem(g, cloth, shade)
  }
  hangings.set(key, g.canvas)
  return g.canvas
}

function pole(g: Brush, x: number, top: number, base: number) {
  oval(g, shadow, x, base, 5, 2)
  rect(g, ink, x - 2, top, 5, base - top + 1)
  rect(g, oak, x - 1, top, 2, base - top)
  rect(g, gold, x - 2, base - 3, 5, 2)
  stamp(g, ['...k...', '..kwk..', '.kwwgk.', 'kwwgggk', '.kwggk.', '..kgk..'], x - 3, top - 5,
    { k: ink, w: sun, g: gold })
}

function regalia(g: Brush, t: FrontierTown, age: number, oath?: Oath, banner?: Banner) {
  const s = t.owner
  if (s === -1) return
  // Keep the town's traditional crest inside the owner's colours.
  const dye = banner?.dye
  const trim = dye && drapery(dye.seat)
  const cloth = trim ? trim.base : oath ? arms[oath][0] : colors[s]
  const shade = trim ? trim.dark : oath ? oathShade[oath] : darks[s]
  const unfurl = (delay: number) => 1 - (1 - Math.min(1, Math.max(0, (age - delay) / 29))) ** 2
  const runner = Math.round([30, 44, 51, 55, 62][t.rank] * unfurl(4))
  // The carpet unrolls from the new standard down the south road.
  if (runner) {
    rect(g, ink, -9, 2, 19, runner + 2)
    rect(g, shade, -8, 2, 17, runner + 1)
    rect(g, cloth, -5, 2, 11, runner)
    for (const side of both) rect(g, gold, 7 * side, 2, 1, runner)
    for (let y = 8; y < runner - 8; y += 18) {
      if (oath) stamp(g, [...arms[oath][2]], -3, y + 1, { '#': arms[oath][1] })
      else stamp(g, ['....g....', '...ggg...', '..gg.gg..', '.gg.w.gg.', 'gg.www.gg',
        '.gg.w.gg.', '..gg.gg..', '...ggg...', '....g....'], -4, y, { g: straw, w: sun })
    }
    rect(g, gold, -8, 1 + runner, 17, 2)
    for (let x = -8; x <= 8; x += 2) rect(g, straw, x, 2 + runner, 1, 2)
  }
  const {x,y} = bannerPosts(t.rank)
  for (const side of both) {
    const image = hanging(s, oath, banner?.shared && side > 0 ? playerColor(1) : dye, banner?.design?.emblem)
    const u = x * side, h = Math.round(36 * unfurl(12))
    if (h) {
      if (t.rank < 4) pole(g, u, y, t.rank >= 2 ? -22 : -10)
      g.drawImage(image, 0, 0, 23, h, u - 11, y, 23, h)
    }
    if (t.rank > 0 && age >= 24) {
      for (let j = -1; j <= 1; j++) {
        const stripe = side * 21 + j * 6 - 1
        rect(g, cloth, stripe, 14, 3, 7)
        rect(g, shade, stripe, 18, 3, 3)
        rect(g, gold, stripe, 20, 3, 1)
      }
    }
    if (t.rank >= 2) {
      const v = Math.round(24 * unfurl(26))
      if (v) {
        pole(g, 43 * side, 24, 54)
        g.drawImage(image, 0, 0, 23, v * 1.5, side * 43 - 7, 24, 15, v)
      }
    }
  }
  if (t.culture === 'orc' && !oath && age >= 24) {
    // Crown the old skull above the longhouse door.
    stamp(g, [
      '........k........', '.k.....kwk.....k.', 'kwk...kwgwk...kwk',
      '.kgk.kwgsgwk.kgk.', '.kgwkwgggggwkwgk.', '.kgggggggggggggk.',
      '..kgsssssssssgk..', '..kwwggwwwggwwk..', '..kkkkkkkkkkkkk..',
    ], -8, t.rank >= 3 ? -82 : -76, { k: ink, w: sun, g: gold, s: cloth })
  }
  // A pair of salutes over the roofs as the cloth drops, then a shower
  // of bits of gold over the market. No looping particles once settled.
  if (age >= 132) return
  g.save()
  const confetti = [sun, cloth, gold, dye?.light ?? lights[s]]
  for (const side of both) for (let i = 0; i < 52; i++) {
    const plaza = i >= 20
    const p = (age - (plaza ? 29 : 8) - i % 7 * 2) / (plaza ? 90 : 72)
    if (p < 0 || p >= 1) continue
    const a = 17 * i + side
    const u = side * ((plaza ? 26 : x) + Math.sin(a) * (plaza ? 65 : 44) * Math.sqrt(p) + 4 * Math.sin(i + p * 8))
    const v = (plaza ? 12 : y + 17) + 45 * p - (plaza ? 101 : 54) * 4 * p * (1 - p) * (.68 + .32 * Math.cos(a))
    g.globalAlpha = Math.min(1, (1 - p) * 4)
    if (i % 6 === 0) {
      rect(g, gold, u - 1, v - 3, 3, 8)
      rect(g, sun, u, v - 5, 1, 12)
      rect(g, sun, u - 4, v, 9, 1)
    } else {
      rect(g, confetti[i % 4], u, v, i % 3 + 1, 3)
      rect(g, sun, u, v, 2, 1)
    }
  }
  g.restore()
}

// Occupation leaves the old town recognisable underneath a line of stakes.
function stakes(g: Brush) {
  for (const s of both) {
    g.save()
    g.scale(s, 1)
    for (let i = 0; i < 6; i++) {
      const x = 13 + i * 6, y = 9 + i, h = i % 2 ? 13 : 17
      oval(g, shadow, x, y, 5, 2)
      line(g, ink, x - 2, y - 4, x + 1, y - h, 5)
      line(g, '#773f46', x - 1, y - 4, x + 2, y - h, 3)
      line(g, oak, x - 1, y - 4, x + 2, y - h, 1)
      stamp(g, ['....k..', '...kwk.', '..kwwk.', '.kwwyk.', 'kwwyyyk', 'kkkkkkk'], x + 1, y - h - 4,
        { k: ink, w: sun, y: straw })
    }
    line(g, ink, 10, 2, 42, 7, 4)
    line(g, '#957182', 11, 3, 42, 8, 1)
    for (let i = 0; i < 6; i++) rect(g, straw, 14 + i * 6, 4 + i, 1, 1)
    g.restore()
  }
}

function ashes(g: Brush, time: number) {
  for (const side of both) {
    g.save()
    g.translate(33 * side, -19)
    oval(g, '#26173080', 0, -5, 16, 10)
    line(g, ink, -10, -14, 5, 0, 3)
    line(g, ink, 9, -10, 1, 0, 3)
    for (let i = 0; i < 17; i++) {
      const phase = (time * .32 + i / 17 + side * .13 + 1) % 1
      const x = phase * 24 + Math.sin(i * 8 + time) * (3 + 10 * phase)
      const r = 4 + phase * (i % 2 ? 8 : 12) + (i % 4)
      g.globalAlpha = .92 * (1 - phase)
      oval(g, i % 3 ? '#362839' : '#675663', x, -9 - phase * 57, r, r - 2)
    }
    for (let i = 0; i < 16; i++) {
      const phase = (time * .97 + i * .38) % 1
      const x = Math.sin(i * 13) * 8 + phase * 7
      g.globalAlpha = 1 - phase
      rect(g, i % 3 ? '#ff5b26' : gold, x, -3 - phase * (11 + i), 2, 4)
      rect(g, sun, x, -3 - phase * (11 + i), 1, 1)
    }
    g.restore()
  }
}

// Families rebuild a piece of home by the south-west road. Four small
// sprites serve every combination of host settlement, rank and owner.
const quarters = new Map<Culture, HTMLCanvasElement>()
function quarter(g: Brush, t: FrontierTown, tick: number, time: number, reduced: boolean) {
  const culture = t.quarter
  if (!culture) return
  let image = quarters.get(culture)
  if (!image) {
    const q = canvas(64, 64)
    q.translate(32, 52)
    oval(q, shadow, 0, 2, 23, 8)
    oval(q, palette[culture][2], 0, 1, 22, 7)
    if (culture === 'orchard') {
      windmill(q)
      tree(q, -14, 4)
    } else if (culture === 'forge') smithy(q, true, true)
    else if (culture === 'raider') pavilion(q, true, true)
    else lodge(q, true, true)
    image = q.canvas
    quarters.set(culture, image)
  }
  const age = reduced || !t.founded ? 1 : Math.max(0, Math.min(1, (tick - t.founded) / 74))
  g.save()
  g.translate(-[42, 57, 61, 81, 81][t.rank], [43, 49, 54, 64, 64][t.rank])
  g.scale(.81, .81 * (1 - .86 * (1 - age) ** 3))
  g.imageSmoothingEnabled = false
  g.drawImage(image, -32, -52)
  if (culture === 'orchard' || culture === 'forge') {
    g.save()
    g.translate(0, culture === 'orchard' ? -27 : -14)
    rotor(g, culture === 'orchard', time)
    g.restore()
  }
  if (age < 1) for (let i = 0; i < 18; i++) {
    const phase = (age + i * .13) % 1
    g.globalAlpha = 1 - age
    rect(g, i % 2 ? gold : sun, Math.sin(i * 2.4) * 23, -phase * 49, 2, 3)
  }
  g.restore()
}

function tripHammer(g:Brush,time:number) {
  // Driven by the wheel. A lifting cam drops the head hard onto the billet.
  const t=(time*.67)%1
  const lift=Math.min(1,t*1.7,Math.max(0,(.71-t)*12))
  oval(g,shadow,0,0,16,5)
  for(const x of [-9,6]){
    rect(g,ink,x-2,-12,6,14)
    rect(g,oak,x-1,-12,4,12)
    rect(g,straw,x,-12,1,12)
  }
  rect(g,ink,-14,-14,28,5)
  rect(g,'#849193',-13,-13,26,2)
  rect(g,ink,-13,-4,18,5)
  rect(g,'#829aa6',-12,-3,16,2)
  rect(g,'#ff6928',-14,-6,15,2)
  rect(g,sun,-10,-6,8,1)
  const y=-9-12*lift
  line(g,ink,-6,y-1,11,-17,5)
  line(g,oak,-6,y,11,-16,3)
  rect(g,ink,-9,y-4,9,8)
  rect(g,'#468198',-8,y-3,7,6)
  rect(g,'#add7cb',-8,y-3,3,5)
  if(t<.71)return
  const u=(t-.71)/.29
  g.globalAlpha=1-u
  oval(g,'#ffbe4655',-6,-6,14,9)
  for(let i=0;i<11;i++)
    rect(g,i%3?gold:sun,-5+Math.sin(i*7)*u*18,-6-u*(8+i*2)+u*u*9,2,2)
}

// Animated parts are separate from the expensive town sheets. A still
// frame works for fog memory and for players using reduced motion.
export function frontierFlags(g: Brush, t: FrontierTown, tick: number, reduced: boolean, oath?: Oath, banner?: Banner) {
  const time = reduced ? 0 : tick / 60 + t.id * 1.37
  const art = townArt(t, tick, reduced, oath, t.owner, banner?.dye)
  g.save()
  // A wave of light travels out of the square. The canvas and carved
  // shields behind it take the new colours, even after the army leaves.
  if (takingColors(t, tick, reduced)) {
    const radius = Math.max(0, tick - t.changed) * 6.8
    g.save()
    g.beginPath()
    g.arc(0, 0, radius, 0, Math.PI * 2)
    g.clip()
    g.drawImage(art.ground, -art.ground.width / 2, -art.ground.height / 2)
    g.restore()
    for (let i = 0; i < 80; i++) {
      const r = radius - i * 7 % 28
      if (r < 0 || r > 200) continue
      const x = r * Math.cos(i * 2.4), y = r * Math.sin(i * 2.4)
      rect(g, i % 2 ? gold : sun, x - 2, y - 3, 4, 6)
      if (i % 7 === 0) rect(g, sun, x - 7, y - 1, 14, 2)
    }
  }
  g.scale(2, 2)
  if(t.city)cityLights(g,t.city.kind,time)
  for (const [kind, x, y] of art.details) {
    g.save()
    g.translate(x, y)
    if(kind==='hammer')tripHammer(g,time)
    if(kind==='blossom' && !reduced)for(let i=0;i<7;i++){
      const p=(time*.31+i/7)%1
      g.globalAlpha=Math.min(1,(1-p)*4)
      rect(g,i%2?'#ffb4c3':'#fff4d7',Math.cos(i*4)*9+Math.sin(p*9+i)*5+p*18,p*27,2,1+Number(Math.sin(i+p*12)>.65))
    }
    if(kind==='sluice'){
      for(let i=0;i<6;i++){
        const p=(time*.63+i/6)%1
        rect(g,'#99ffe5',1+p*28,i%3*2-1,3,1)
      }
    }
    if (kind === 'mill' || kind === 'wheel') rotor(g, kind === 'mill', time * (kind === 'mill' ? .66 : -1.2))
    if (kind === 'smoke' && !t.scorched) {
      for (let i = 0; i < 6; i++) {
        const phase = (time * .61 + i / 6 + Math.abs(x) * .73) % 1
        const r = 2 + phase * 4
        g.globalAlpha = .63 * (1 - phase)
        const forge=t.culture==='forge'
        oval(g, forge ? '#514558' : '#fff0dc',
          Math.sin(time * 2 + phase * 7) * 2 + phase * (forge?18:10), -phase * (forge?34:22), r, r - 1)
      }
    }
    if (kind === 'lamp' || kind === 'fire' || kind === 'embers') {
      const color = t.culture === 'orc' ? t.owner === -1 ? '#8dff50' : banner?.dye.light ?? lights[t.owner] : '#ff8324'
      oval(g, color + '38', 0, -2, 9, 8)
      if (kind === 'lamp') {
        rect(g, ink, -3, -6, 7, 7)
        rect(g, gold, -2, -5, 5, 5)
        rect(g, sun, -1, -4, 3, 3)
      } else {
        for (let i = -2; i <= 2; i++) {
          const h = 7 - Math.abs(i * 2) + Math.round(Math.sin(time * 12 + i * 5) * 2)
          rect(g, color, i, -h, 2, h + 1)
          rect(g, sun, i, -h / 2, 1, h / 2 + 1)
        }
      }
    }
    if (kind === 'work') {
      for (let i = 0; i < 12; i++) {
        const phase = (i / 12 + time * 1.45) % 1
        g.globalAlpha = 1 - phase
        rect(g, i % 3 ? straw : sun, 12 * Math.sin(i * 12) + phase * 5, -3 - phase * 29, 2, 2)
      }
    }
    g.restore()
  }
  const age = t.changed && !reduced ? Math.max(0, tick - t.changed) : Infinity
  regalia(g, t, age, oath, banner)
  quarter(g, t, tick, time, reduced)
  if (t.scorched) ashes(g, time)
  if (t.orcs) stakes(g)
  standard(g, t, time, Math.min(1, age / 34), oath, banner)
  g.restore()
}
