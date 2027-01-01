import { Texture } from 'pixi.js'
import { clamp, TILT, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { canvas, rect, stamp, type Brush } from './art'
import { marshalPlan } from './marshalText'
import { fieldLabels, labelFits, originalMasks } from './fieldLabels'

const paint: Record<string,string> = {
  k:'#151329', a:'#342945', s:'#575576', t:'#9b9fbc',
  b:'#aa502d', g:'#ffad37', l:'#ffe080', w:'#fff9d9',
  d:'#8c1636', r:'#e62e40', o:'#ff7144',
}

// Vaska's helm has two gilded wings and a scarlet horsehair crest.
// Repeat the silhouette on the rider even when the rival changes era.
const helm = [
  '...........kkkkkkkk.............',
  '........kkkooooooorkk...........',
  '......kkorrroorrrrdrrk..........',
  '....kkorrddrrrrdddrrrdk.........',
  '...korddkddrddkkkdrdddk.........',
  '..kordkk.drkkkgggkkkkk..........',
  '..krdk..kdkkglwwlgbkk...........',
  '.kdk...kkkssskgkbkasskk...kk....',
  '.kk..kkkasttskggbkassask.klk....',
  '.....kaassatkglggbkaaaakklgk....',
  '..kkkksasssakglrgbkaaaaklgk.....',
  '..klwkkassskbgloggbkaaklgkkk....',
  '...kglwkkkkbgllwllgbkklgkglk....',
  '...kbglwwlllgwwgwwlgglgkglk.....',
  '....kkbgggggggbkbgggggbgbkk.....',
  '...kllkkaaakkkkkgkkkkkkbglk.....',
  '....kgglbkkaaakbgkakkklgbk......',
  '.....kbbglkwwlkkgklwwklbk.......',
  '....kkaskgkgggkbgkgggkbk........',
  '....kasskbgkaklwgakakggk........',
  '...kkasakgbkallggbaskgbk........',
  '...kasskkgbkasgggbakbkkk........',
  '..krrddkkkbkakbgkakkkddkk.......',
  '.korrrorrrkkkkkbkkkdrroorkk.....',
  '.kdddrrroorrddddrrrooorrddk.....',
  '..kkkgkdddrrroooorrrdddkggkk....',
  '.kglwwlgkkddrrrdddddkkglwwlgkk..',
  'klgbbbglwgkkkkkkkkkkgllgbbbglgk.',
  'kbtsssabggkkgrddkkkglgbastttsgbk',
  'ksssssaabgkglgrdkakgbkassssaaabk',
  'kaaaakkbbgkbggrdkaagbkkaaakkbbbk',
  'kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk',
]
export const marshalPortrait = '<svg aria-hidden="true" viewBox="0 0 32 32" shape-rendering="crispEdges">' +
  Object.entries(paint).map(([key, color]) => {
    const runs = helm.map((row,y) => [...row.matchAll(new RegExp(key + '+', 'g'))]
      .map(run => `M${run.index} ${y}h${run[0].length}v1H${run.index}z`).join('')).join('')
    return `<path fill="${color}" d="${runs}"/>`
  }).join('') + '</svg>'

const raven = [
  'klgggggggggk','kkkggggkkkgk','gkkkggkkwkkk','ggkkkkkkkkgg',
  'kgakkkkkkggg','gkkaskkkgggg','ggkkakkggggg','gggkkkgggggg',
  'ggkkakgggggg','gkkggkkggggg','kkgggggggggg',
]

export function marshalPin(g:Brush, p:Vec) {
  const x=Math.round(p.x),y=Math.round(p.y)
  rect(g,paint.k,x-11,y-11,22,20)
  rect(g,paint.k,x-8,y+9,16,2)
  rect(g,paint.k,x-4,y+11,8,2)
  rect(g,paint.o,x-9,y-9,18,16)
  rect(g,paint.r,x-9,y-7,18,13)
  rect(g,paint.d,x-6,y+6,12,3)
  rect(g,paint.l,x-6,y-6,12,12)
  stamp(g,raven,x-6,y-5,paint)
  rect(g,paint.g,x-2,y+9,4,2)
}

// An overlay on the regular cavalry atlas, at the saddle's pixel pitch.
const fittings = new Map<number,Texture>()
export function marshalKit(frame:number) {
  const ready=fittings.get(frame)
  if (ready) return ready
  const g=canvas(96,84)
  g.translate(48,63)
  drawMarshalKit(g,frame)
  const kit=Texture.from(g.canvas)
  kit.source.scaleMode='nearest'
  fittings.set(frame,kit)
  return kit
}

export function drawMarshalKit(g:Brush,frame=0){
  rect(g,paint.k,-15,-54,3,35)
  rect(g,paint.g,-14,-54,1,34)
  stamp(g,['..k..','.kwk.','kwlgk','.kgk.','..k..'],-16,-58,paint)
  for (let i=0;i<27;i++) {
    const x=-16-i,y=-52+Math.round(i/12*Math.sin(frame*Math.PI/4-i/5))
    const cut=Math.max(0,i-18)
    rect(g,paint.k,x,y,1,19-cut)
    rect(g,i<3||i>18?paint.d:paint.r,x,y+1,1,17-cut)
    rect(g,paint.l,x,y+1,1,1)
    rect(g,paint.g,x,y+17-cut,1,1)
  }
  stamp(g,raven,-31,-48,paint)
  stamp(g,[
    '...kkkkkkk....','..korrrrddk...','.krdkkkgkk....','kdk.kssgask...',
    'kkkkssklkakk.k','kllkkakgkakklk','.kglglglglglk.','..kbgggkgggbk.',
    '..kgkkkggkkgk.','...kgkwgkwgbk.','...kgakgkagk..','....kkkgkkk...',
  ],-11,-39,paint)
}

export function visibleMarshal(f:Frame, visual=f) {
  const m=f.basin?.journey?.conquest?.rival?.marshal
  if (!m?.rider || f.outcome!==null || visibility(f,0,m.rider)!==2) return
  // Use authoritative, cached sight. Only the rendered feet interpolate.
  const rider=visual.basin?.journey?.conquest?.rival?.marshal?.rider??m.rider
  const name=say('Vaska','瓦斯卡')
  const state=rider.fleeing?say('Retreat','撤退'):marshalPlan(m.deployed===false?'advance':m.plan)
  return { rider, name, caption:name+' · '+state, hero:visual.heroes[0] }
}

// Rurik is a real member of the watch. Anchor his name to that soldier,
// only while our scouts see him and the same column still has command.
export function visibleOfficer(f:Frame,visual:Frame){
  const v=f.basin,watch=v?.journey?.conquest?.rival?.initiative?.active.find(r=>r.side===1)
  if(!watch||f.outcome!==null||watch.seen===undefined||watch.missing||f.tick-watch.seen>=60)return
  // FieldIntel removes all enemy dispatches, even for sighted units.
  const u=f.armies[1][watch.slot]
  if(!u?.hp||u.group!==watch.group||visibility(f,0,u)!==2)return
  const action=watch.phase==='return'?say('Withdrawing','回防'):watch.crisis==='town'?say('Relief','援军'):say('Guard','守卫')
  return {rider:visual.armies[1][watch.slot]??u,caption:watch.name+' · '+action,hero:visual.heroes[0]}
}

// Position from the interpolated feet, independent of saddle bob and
// facing. Leave room for the player's body and for existing HUD panels.
export function marshalLabel(g:Brush, leader:{rider:Vec;caption:string;hero:Vec&{hp:number}},
  ox:number,oy:number,z:number) {
  if (z<.46) return
  const {rider,caption,hero}=leader
  const original=originalMasks(g)
  let x=ox+rider.x*z, y=oy+rider.y*z*TILT
  if(original){x=Math.round(x);y=Math.round(y)}
  const dpr=g.getTransform().a, w=g.canvas.width/dpr, h=g.canvas.height/dpr
  if (x<0||x>w||y<0||y>h) return
  g.save()
  g.font='800 15px Barlow, "Microsoft YaHei", sans-serif'
  g.textAlign='center'
  g.textBaseline='middle'
  const half=Math.ceil(g.measureText(caption).width/2)+11
  const cx=clamp(x,half+4,w-half-4),left=cx-half
  const reserved=fieldLabels(g)??[]
  for (const top of [y-Math.round(60*z)-26,y+Math.round(10*z)]) {
    const box={left,right:cx+half,top,bottom:top+26}
    if(top<2||top+26>h)continue
    if(original){
      const hx=ox+hero.x*z,hy=oy+hero.y*z*TILT
      if(hero.hp&&Math.abs(cx-hx)<half+25*z&&top<hy+10*z&&top+26>hy-46*z)continue
      if(original.some(r=>left<r.right&&cx+half>r.left&&top<r.bottom&&top+26>r.top))continue
    }else if(!labelFits(reserved,box))continue
    reserved.push(box)
    rect(g,'#1c1126f5',left,top,half*2,26)
    rect(g,paint.r,left,top,4,26)
    rect(g,paint.g,left+4,top,half*2-4,2)
    g.fillStyle=paint.l
    g.fillText(caption,Math.round(cx)+1,Math.round(top)+14)
    break
  }
  g.restore()
}
