import type { Creature, Kind, Owner } from '../game/content'
import type { Frame } from '../game/model'
import { canvas, type Brush, type Cloth, type Pose } from './art'
import { beastArt, type PackGear } from './beastArt'
import { gait } from './fieldPose'
import { footArt } from './footArt'
import { companyPaint, garrisonDye, type CompanyDye } from './companyArt'

// Only the fabric changes allegiance. Skin, steel, leather and animals keep
// the army's materials, highlights and outlines.
const captainCloth = (dye:CompanyDye) => {
  const p=companyPaint(dye)
  return {main:p.base,shade:p.dark,highlight:p.light}
}
const dyes = {
  blue: undefined, red: undefined,
  host: captainCloth(0), guest: captainCloth(1),
  shared: captainCloth('shared'), neutral: captainCloth('neutral'),
  gold: { main:'#ed9b2b', shade:'#9d4636', highlight:'#ffec8b' },
  plum: { main:'#9859ce', shade:'#522e79', highlight:'#e4a3ff' },
  jade: { main:'#24ac86', shade:'#12616a', highlight:'#abffc0' },
  trade: { main:'#23a0a9', shade:'#285071', highlight:'#8bffdf' },
  slate: { main:'#7586a7', shade:'#364369', highlight:'#e0efff' },
  ochre: { main:'#c26b36', shade:'#74364a', highlight:'#ffd98b' },
} satisfies Record<string, Cloth | undefined>
export type NpcPalette = keyof typeof dyes

// Road wardens, lodge packs and charter riders serve their home town.
// Independent travellers can pass through an occupied town without joining it.
const patrols = {0:'host',1:'guest',enemy:'red',neutral:'neutral',shared:'shared'} as const
export function townLivery(f:Frame,id:number,owner?:Owner) {
  return patrols[garrisonDye(f,id,owner)]
}

type Actor = Kind | Creature
type Outfit = {
  x:number; y:number; dir:number; moving:boolean; seed:number
  time:number; palette:NpcPalette; quiet?:boolean; pose?:Pose; scale?:number
  pack?:PackGear
}

// Used directly in the settlement atlas and cached once per pose for canvas
// overlays. The origin and cell match the combat renderer's foot pivot.
export function npcFrame(g:Brush,kind:Actor,palette:NpcPalette,pose:Pose,frame:number,pack?:PackGear) {
  const side=palette==='red'?1:0
  const cloth=dyes[palette]
  if(!beastArt(g,kind,side,pose,false,0,undefined,frame,cloth,pack))
    footArt(g,kind,side,pose,false,0,undefined,frame,cloth)
}

const cells=new Map<string,HTMLCanvasElement>()
export function npc(g:Brush,kind:Actor,o:Outfit) {
  // The world overlays count 60 Hz ticks. Army animation uses milliseconds.
  const frame=gait(kind,o.seed,o.time*1000/60,o.moving,!!o.quiet)
  const pose=o.pose??(o.moving&&!o.quiet?(frame<4?'walk':'stride'):'idle')
  const key=kind+'/'+o.palette+'/'+pose+'/'+frame+(o.pack?'/'+o.pack.coat+Number(o.pack.mail):'')
  let body=cells.get(key)
  if(!body) {
    const tile=canvas(72,72)
    tile.translate(36,54)
    npcFrame(tile,kind,o.palette,pose,frame,o.pack)
    body=tile.canvas
    cells.set(key,body)
  }
  const scale=o.scale??1
  g.save()
  g.translate(o.x,o.y)
  g.scale(Math.cos(o.dir)<0?-scale:scale,scale)
  g.imageSmoothingEnabled=false
  g.drawImage(body,-36,-54)
  g.restore()
  return {frame,pose}
}
