import { Rectangle, Texture } from 'pixi.js'
import { heroPixels } from './heroArt'
import { WEAPONS } from '../game/content'
import { companyCloth, companyMark, soldierDye, type CompanyDye } from './companyArt'
import { playerColor } from './playerColors'
import type { Worn } from '../game/treasures'
import { suit, wield } from './treasureArt'
import type { Frame, Side } from '../game/model'
import type { Creature, Kind, Weapon,TeamView,Loadout } from '../game/content'
import {livery,type Attire} from './livery'
import { skyDragon } from './skyDragon'
import { machineArt } from './machineArt'
import { beastArt } from './beastArt'
import { footArt } from './footArt'
import { cityStyle } from './cityArt'
import type { CityKind } from '../game/cityStates'
import { armor, barding, fittings, uniform } from './regalia'
import { caller, callerScale, colossus, giantScale } from './dreadArt'
import { legendaryBody, legendMantle, materials } from './legendArt'
import { canvas, colors, darks, drawKnight, lights, oval, rect, stamp, type Brush, type Pose } from './art'

type Variant = 'mountedDragon' | 'warDrummer' | 'raiderBow'
export type Figure = Kind | Creature | Weapon | Variant
const ink = '#171835'
const size = 72

export function isUndying(f:Frame,side:Side,slot:number) {
  const j=f.basin?.journey
  if(side!==0||!j)return false
  if(j.realms&&soldierDye(f,side,slot)!==j.realms.captain)return !!j.realms.otherUndying
  return !!j.founding?.undying
}

// Keep each veteran's weapons and silhouette. Bone, cold steel and a drifting
// wisp mark their new allegiance. Co-op colours stay on the coat and boots.
const burialCloth={
  [colors[0]]:'#634d93',[darks[0]]:'#302447',[lights[0]]:'#8dffe1',
  '#ffcb86':'#ecfff7','#bd6b46':'#83abbe','#9dce44':'#cdf6e7','#528232':'#65768e',
  '#f2b36e':'#8590b1','#ffce47':'#84ffda','#f3ffff':'#d0fff3',
}
export function soulLight(g:Brush,frame:number){
  const y=-10-Math.abs(frame-4)
  rect(g,'#483566',-13,y,5,5)
  rect(g,'#52ccb8',-12,y-1,3,5)
  rect(g,'#c4fff3',-11,y+1,2,2)
  rect(g,'#81efda',-11,y-3,1,2)
  rect(g,'#8dffe1',-14,y-5,1,1)
}

export function figureScale(id?:Figure,duel=false) {
  return id==='colossus' ? giantScale : id==='caller' ? callerScale
    : id==='dragon' || id==='mountedDragon' ? 1.34 : id==='drake' || id==='zombie' ? 1.16
    : id==='fireDrake' ? .9 : id==='scout' ? .85 : duel ? 1.24 : 1
}

export function mountedDragon(kind:Kind|undefined,slot:number,team?:Partial<Pick<TeamView,'phase'|'path'|'secondary'|'assetSlot'>>) {
  return kind==='dragon' && team?.phase===3 && team.path==='mythic' && team.secondary==='industry' && team.assetSlot!==slot
}

export function sprite(g: Brush, id: Figure, s: Side, pose: Pose, hero: boolean, neutral: boolean, era:number,team?:Attire,worn?:Worn,frame=0,look?:number,pitch=0) {
  const c = neutral ? '#b856d3' : colors[s],
    d = neutral ? '#593778' : darks[s],
    l = neutral ? '#f9bcff' : lights[s]
  const go = pose === 'walk' || pose === 'cut'
  const kit = uniform(team)
  const rank = hero ? team?.mastery ?? 0 : -1
  const tier = hero || neutral ? 0 : team?.gear ?? 0
  if (hero && (look !== undefined || team?.adventurer) && WEAPONS.includes(id as Weapon)) {
    heroPixels(g,s,pose,id as Weapon,team?.plan.armor ?? 'lightArmor',rank,look ?? 0,worn,pitch)
    if (team?.legend) legendMantle(g,team.legend.id,s,pose,true)
    return
  }
  const dress = () => {
    const blade=worn?.weapon
    drawKnight(g, s, hero, pose, false, id === 'axe', id, neutral, era, rank, tier,
      blade ? hand=>wield(hand,blade,pose) : undefined)
    if (neutral) return
    livery(g, id, s, pose, hero ? team : undefined)
    fittings(g, id, s, pose, era, kit, rank)
    if (tier) armor(g, id, s, pose, tier, kit)
    if (team?.legend) legendMantle(g,team.legend.id,s,pose,hero)
    if(worn?.armor) suit(g,worn.armor,pose)
  }
  if(team?.legend && !hero){
    const tint=materials[team.legend.id]
    oval(g,tint.h+'7a',0,0,11,3)
    rect(g,tint.a,-10,0,3,1)
    rect(g,tint.a,8,0,3,1)
  }
  if (legendaryBody(g,id,s,pose,frame)) {
    barding(g, tier, s, -12, id === 'graveKnight' ? -14 : -20)
    return
  }
  const p = {
    '#': ink,
    c,
    d,
    l,
    w: '#fffac7',
    g: '#fac173',
    s: '#628198',
    h: '#b2ccd5',
    m: '#809fb1',
    b: '#8c4b37',
    a: '#c58341',
  }
  if(id==='colossus')return colossus(g,pose,frame)
  if(id==='caller')return caller(g,pose,frame)
  if(id==='zombie'){
    // A forward lean, dragging feet and glowing hands read even when the
    // blood-moon grade turns the ground the same hue as the Red army.
    const z={...p,a:'#88ffad',h:'#daff9e',s:'#378770',b:'#37505c',r:'#ff3256',c:'#a23981',d:'#522857',l:'#dec5a0'}
    oval(g,'#2e122e91',0,0,10,3)
    const lean=pose==='cut'?5:pose==='recoil'?-3:go?2:0
    const drag=pose==='walk'||pose==='stride'?Math.round(2*Math.sin(frame*Math.PI/4)):0
    g.translate(drag,Math.round(Math.sin(frame*Math.PI/4)))
    rect(g,ink,-6-Number(go),-5,5,6)
    rect(g,ink,go?1:0,-6,5,7)
    rect(g,z.s,-5-Number(go),-5,2,4)
    rect(g,z.b,go?2:1,-5,3,3)
    stamp(g,['..#######..','.#sccdddc#.','#ccdlcldd##','#cdlllddcd#','#ddclddddd#','#c#dd#d##c#','##.##.#..#.'],-6+lean,-10,z)
    stamp(g,['...######....','..#hhaaaa##..','.#hhaaaaaas#.','#sahaassaaa#.','#saaa###aa###','#saas#rrsa#r#','.##aasaaaas#.','..#sasa####..','..#ssa#lhl#..','...#######...'],-5+lean,go?-18:-19,z)
    stamp(g,['.#####......##..','#hhha########h##','#aaaahaaaaaaha##','#sssaassssssaa#.','.##############.'],-6+lean,go?-9:-10,z)
    stamp(g,['..#.#.#','#ahhhha','.#sss#.','..###..'],7+lean,go?-10:-11,z)
    rect(g,'#daff9e',lean+1,go?-13:-14,2,1)
    if(pose==='cut'||pose==='lift')stamp(g,['..##','##a#','#sa#','#as#','###.'],12,-12,z)
    return
  }
  if (id==='dragon'||id==='drake'||id==='scout'||id==='fireDrake'||id==='mountedDragon')
    return skyDragon(g,id,s,pose,frame,era,tier)
  if(machineArt(g,id,s,pose,neutral,era,team,frame))return
  const loan=!hero?worn?.weapon:undefined
  if(beastArt(g,id,s,pose,neutral,era,team,frame,undefined,undefined,loan?{id:loan,pose,pitch}:undefined))return
  if(!hero&&footArt(g,id,s,pose,neutral,era,team,frame,undefined,loan,pitch))return
  dress()
}

// Reuse the same one-pixel rim for the commander's atlas and the pass canvas.
export function outlined(g:Brush,body:Brush,rim:Brush,color='#ffeb83'){
  const {width,height}=body.canvas
  rim.clearRect(0,0,width,height)
  rim.drawImage(body.canvas,0,0)
  rim.globalCompositeOperation='source-in'
  rect(rim,color,0,0,width,height)
  rim.globalCompositeOperation='source-over'
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]) g.drawImage(rim.canvas,dx-width/2,dy-height*3/4)
  g.drawImage(body.canvas,-width/2,-height*3/4)
}

// One shared sheet with lazily materialized poses. Allocate small pages so
// first load and rematches don't paint a complete atlas for every possible era.
export function basinAtlas() {
  const cells = new Map<string, Texture>()
  // The anchor is at (1/2, 3/4). Leave clearance for the longest
  // sword swings and the wizard's crest, including the takeover rim.
  const tile = size,
    columns = 8
  let sheet: Brush, base: Texture
  const body=canvas(tile,tile),rim=canvas(tile,tile)
  const dirty = new Set<Texture>()
  function figure(id: Figure, side: Side, hero: boolean, pose: Pose, neutral = false, local=false,
    era=-1,team?:TeamView,worn?:Worn,frame=0,dye?:CompanyDye,look?:number,pitch=0,undying=false,city?:CityKind) {
    const key = id + side + Number(hero) + pose + Number(neutral) + Number(local) + '/' + era + uniform(team)
      + (hero && team ? '/' + team.plan.armor + '/' + team.mastery : '/' + (team?.gear ?? 0)) + (team?.legend?.id ?? '')
      + (worn ? '/' + worn.weapon + '/' + worn.armor : '') + '/' + frame + '/' + (dye ?? '') + (pitch ? '/pitch'+pitch : '') + (hero ? '/' + (look ?? (team?.adventurer ? 0 : '')) : '')
      + (undying ? '/undying' : '') + (city?'/'+city:'')
    let texture = cells.get(key)
    if (texture) return texture
    const i = cells.size % (columns * columns)
    if (!i) {
      sheet = canvas(tile * columns, tile * columns)
      base = Texture.from(sheet.canvas)
      base.source.scaleMode = 'nearest'
    }
    const x = (i % columns) * tile,
      y = Math.floor(i / columns) * tile
    const cloth = dye===undefined || dye==='enemy' ? undefined : companyCloth[dye]
    const palette = undying ? {...burialCloth,...cloth} : cloth
    sheet.save()
    sheet.beginPath()
    sheet.rect(x, y, tile, tile)
    sheet.clip()
    sheet.translate(x + tile/2, y + tile*3/4)
    if (local) {
      // Cache the rim with each actual weapon/body pose, including takeover.
      body.clearRect(0,0,tile,tile)
      body.save()
      body.palette=palette
      body.translate(tile/2,tile*3/4)
      sprite(body,id,side,pose,hero,neutral,era,team,worn,frame,look,pitch)
      if(undying)soulLight(body,frame)
      body.restore()
      outlined(sheet,body,rim,typeof dye === 'number' ? playerColor(dye).base : undefined)
    } else {
      sheet.palette=palette
      sheet.save()
      if(city&&id==='guard'){
        const c=cityStyle[city]
        footArt(sheet,id,side,pose,true,era,team,frame,{main:c.base,shade:c.dark,highlight:c.paper,crest:c.miniature})
      }else sprite(sheet, id, side, pose, hero, neutral,era,team,worn,frame,look,pitch)
      if(undying)soulLight(sheet,frame)
      sheet.restore()
      sheet.palette=undefined
      if (dye !== undefined && !hero) companyMark(sheet,dye,id)
    }
    sheet.restore()
    dirty.add(base)
    texture = new Texture({ source: base.source, frame: new Rectangle(x, y, tile, tile) })
    cells.set(key, texture)
    return texture
  }
  // A new company can introduce dozens of poses in one render. Upload
  // each modified page once, just before Pixi consumes the sprites.
  figure.flush = () => {
    for (const page of dirty) page.source.update()
    dirty.clear()
  }
  return figure
}

// Portraits use the same pixels and poses as the in-world atlas. Trim
// transparent margins for a readable silhouette in a small book cell.
const portraits=new Map<string,string>()
export function miniFigure(id:Figure, side:Side=0, neutral=false,era=0,hero=false,plan?:Loadout,mastery=0,team?:Attire,worn?:Worn,look?:number,seat?:Side){
  const key=[id,side,neutral,era,hero,plan?.armor,mastery,uniform(team),team?.legend?.id,team?.gear ?? 0,worn?.weapon,worn?.armor,look ?? (team?.adventurer ? 0 : ''),seat].join('/')
  let src=portraits.get(key)
  if(!src){
    const g=canvas(size,size)
    if(seat!==undefined)g.palette=companyCloth[seat]
    g.save()
    g.translate(size/2,size*3/4)
    sprite(g,id,side,'idle',hero,neutral,era,team ?? (plan?{plan,phase:0,primary:null,path:null,era,mastery}:undefined),worn,0,look)
    g.restore()
    // With the starter outfit, the head and hands cover nearly all of the scarf.
    // Keep the same one-pixel player rim at every portrait size.
    if(seat!==undefined){
      const portrait=canvas(size,size)
      portrait.translate(size/2,size*3/4)
      outlined(portrait,g,canvas(size,size),playerColor(seat).base)
      src=strip(portrait,1)
    }else src=strip(g,1)
    portraits.set(key,src)
  }
  return `<img alt="" draggable="false" ${hero && look !== undefined ? `data-look="${look}"` : ''} src="${src}">`
}

export function companyFigure(id:Figure,seat?:Side){
  return miniFigure(id,0,false,0,false,undefined,0,undefined,undefined,undefined,seat)
}

// Crop a single union of the poses so the feet stay planted in the book.
function strip(g: Brush, count: number) {
  const width = size*count
  const pixels = g.getImageData(0,0,width,size).data
  let left=size,top=size,right=-1,bottom=-1
  for(let i=0;i<width*size;i++)if(pixels[i*4+3]){
    const x=i%size,y=Math.floor(i/width)
    left=Math.min(left,x);right=Math.max(right,x)
    top=Math.min(top,y);bottom=Math.max(bottom,y)
  }
  const w=right-left+1,h=bottom-top+1
  if(w<1||h<1)return ''
  const side=Math.max(w,h)
  const cut=canvas(count>1?side*count:w,count>1?side:h)
  for(let i=0;i<count;i++){
    const x=count>1?side*i+Math.floor((side-w)/2):0
    const y=count>1?Math.floor((side-h)/2):0
    cut.drawImage(g.canvas,i*size+left,top,w,h,x,y,w,h)
  }
  return cut.canvas.toDataURL()
}

const sequence: Pose[] = [
  'idle','idle','idle','idle','idle','idle','idle','idle',
  'walk','walk','walk','walk','stride','stride','stride','stride',
  'lift','lift','lift','cut','cut','follow','follow','idle',
]

export function figureStudy(id: Kind | Creature | Variant, neutral: boolean) {
  const key = 'study/' + id
  let src = portraits.get(key)
  if (!src) {
    const g = canvas(size*sequence.length,size)
    sequence.forEach((pose,i)=>{
      g.save()
      g.translate(size*(i+.5),size*.75)
      sprite(g,id,0,pose,false,neutral,neutral?-1:0,undefined,undefined,i%8)
      g.restore()
    })
    src=strip(g,sequence.length)
    portraits.set(key,src)
  }
  return src
}
