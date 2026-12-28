import { Rectangle, Texture } from 'pixi.js'
import type { Side } from '../game/model'
import type { Creature, Kind, Weapon,TeamView,Loadout } from '../game/content'
import {apparatus,livery,type Attire} from './livery'
import { armor, barding, fittings, standard, uniform } from './regalia'
import { caller, colossus } from './dreadArt'
import { legendaryBody, legendMantle, materials } from './legendArt'
import { canvas, colors, darks, drawKnight, lights, oval, rect, stamp, type Brush, type Pose } from './art'

type Figure = Kind | Creature | Weapon | 'mountedDragon'
const ink = '#171835'
function sprite(g: Brush, id: Figure, s: Side, pose: Pose, hero: boolean, neutral: boolean, era:number,team?:Attire) {
  const c = neutral ? '#b856d3' : colors[s],
    d = neutral ? '#593778' : darks[s],
    l = neutral ? '#f9bcff' : lights[s]
  const go = pose === 'walk' || pose === 'cut',
    rise = pose === 'lift'
  const kit = uniform(team)
  const rank = hero ? team?.mastery ?? 0 : -1
  const tier = hero || neutral ? 0 : team?.gear ?? 0
  const dress = () => {
    drawKnight(g, s, hero, pose, false, id === 'axe', id, neutral, era, rank, tier)
    if (neutral) return
    livery(g, id, s, pose, hero ? team : undefined)
    fittings(g, id, s, pose, era, kit, rank)
    if (tier) armor(g, id, s, pose, tier, kit)
    if (team?.legend) legendMantle(g,team.legend.id,s,pose,hero)
  }
  if(team?.legend && !hero){
    const tint=materials[team.legend.id]
    oval(g,tint.h+'7a',0,0,11,3)
    rect(g,tint.a,-10,0,3,1)
    rect(g,tint.a,8,0,3,1)
  }
  if (legendaryBody(g,id,s,pose)) {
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
  if(id==='colossus')return colossus(g,pose)
  if(id==='caller')return caller(g,pose)
  if(id==='zombie'){
    // A forward lean, dragging feet and glowing hands read even when the
    // blood-moon grade turns the ground the same hue as the Red army.
    const z={...p,a:'#88ffad',h:'#daff9e',s:'#378770',b:'#37505c',r:'#ff3256',c:'#a23981',d:'#522857',l:'#dec5a0'}
    oval(g,'#2e122e91',0,0,10,3)
    const lean=pose==='cut'?4:go?2:0
    rect(g,ink,-6-Number(go),-5,5,6)
    rect(g,ink,go?1:0,-6,5,7)
    rect(g,z.s,-5-Number(go),-5,2,4)
    rect(g,z.b,go?2:1,-5,3,3)
    stamp(g,['..#######..','.#sccdddc#.','#ccdlcldd##','#cdlllddcd#','#ddclddddd#','#c#dd#d##c#','##.##.#..#.'],-6+lean,-10,z)
    stamp(g,['...######....','..#hhaaaa##..','.#hhaaaaaas#.','#sahaassaaa#.','#saaa###aa###','#saas#rrsa#r#','.##aasaaaas#.','..#sasa####..','..#ssa#lhl#..','...#######...'],-5+lean,go?-18:-19,z)
    stamp(g,['.#####......##..','#hhha########h##','#aaaahaaaaaaha##','#sssaassssssaa#.','.##############.'],-6+lean,go?-9:-10,z)
    stamp(g,['..#.#.#','#ahhhha','.#sss#.','..###..'],7+lean,go?-10:-11,z)
    rect(g,'#daff9e',lean+1,go?-13:-14,2,1)
    if(pose==='cut')stamp(g,['..##','##a#','#sa#','#as#','###.'],12,-12,z)
    return
  }
  if (apparatus(g,id,s,pose)) {
    if (!neutral) {
      const large = id === 'troll' || id === 'titan' || id === 'behemoth'
      standard(g, s, era, kit, large ? -24 : -17, large ? -39 : -22)
      barding(g, tier, s, large ? -17 : -12,
        large ? -20 : id === 'repairDrone' || id === 'aegisDrone' ? -19 : -10)
    }
    return
  }
  if (['ufo', 'saucer', 'interceptor'].includes(id)) {
    oval(g, '#15334266', 0, 1, 15, 4)
    g.translate(0, go ? -22 : -20)
    if (id === 'interceptor') g.scale(0.75, 0.75)
    if(id==='ufo'){
       for(const x of [-22,17])stamp(g,['.##..','#ss#.','#ll##','#cccc','#llll','.###.'],x,-6,p)
       if(rise)oval(g,'#58ffceaa',0,8,9,7)
    }
    oval(g, ink, 0, 0, 20, 7)
    oval(g, d, 0, 1, 18, 5)
    oval(g, p.h, 0, -2, 17, 5)
    oval(g, ink, 0, -6, 11, 8)
    oval(g, c, 0, -6, 9, 6)
    oval(g, l, 2, -8, 5, 3)
    rect(g, p.w, 3, -10, 5, 2)
    for (let i = -2; i <= 2; i++) rect(g, go ? l : p.g, i * 6 - 2, 0, 3, 2)
    for (let i = -1; i <= 1; i++) rect(g, l, i * 6 - 2, 6, 3, go ? 5 : 3)
    if (!neutral) standard(g, s, era, kit, -18, -17)
    barding(g, tier, s, -17, -5)
    return
  }
  if (['tank', 'artillery', 'ram', 'catapult'].includes(id)) {
    oval(g, '#15334255', 0, 1, 19, 4)
    if (id === 'tank' || id === 'artillery') {
      rect(g, ink, -17, -11, 34, 12)
      rect(g, '#34435b', -15, -9, 30, 8)
      for (let i = -12; i <= 12; i += 6) {
        oval(g, p.s, i, -5, 3, 3)
        rect(g, p.h, i + (go ? 1 : -1), -6, 2, 2)
      }
      rect(g, ink, -19, -16, 36, 9)
      rect(g, c, -17, -14, 32, 5)
      rect(g, l, -16, -14, 28, 2)
      rect(g, ink, -11, -24, 22, 11)
      rect(g, d, -9, -22, 18, 8)
      rect(g, c, -8, -22, 16, 5)
      rect(g, p.w, -6, -21, 4, 4)
      standard(g, s, era, kit, -21, -29)
      barding(g, tier, s, -14, -17)
      g.translate(7, -17)
      if (id==='tank'){
        if (era < 1) { rect(g,ink,-22,-12,3,15);rect(g,c,-22,-11,10,6);rect(g,l,-22,-10,9,2) }
        if(rise)rect(g,'#ffd768',-7,-10,11,3)
      }
      if (id === 'artillery') g.rotate(rise ? -0.8 : -0.49)
      rect(g, ink, 0, -3, 21, 6)
      rect(g, p.m, 0, -2, 20, 3)
      rect(g, p.h, 1, -2, 18, 1)
      rect(g, ink, 18, -4, 4, 8)
    } else {
      for (const x of [-9, 9]) {
        oval(g, ink, x, -4, 6, 6)
        oval(g, p.a, x, -4, 4, 4)
        rect(g, p.w, x - 1, -5, 2, 2)
      }
      rect(g, ink, -15, -12, 31, 7)
      rect(g, p.b, -14, -11, 29, 4)
      rect(g, p.a, -12, -11, 22, 1)
      standard(g, s, era, kit, -19, -27)
      barding(g, tier, s, -10, -13)
      if (id === 'ram') {
        for (const x of [-11, 7]) rect(g, p.b, x, -18, 3, 11)
        rect(g, ink, -15, -23, 33, 6)
        rect(g, c, -14, -22, 31, 4)
        rect(g, p.m, 14, -14, 6, 8)
      } else {
        g.translate(2, -10)
        g.rotate(go ? 0.7 : -0.59)
        rect(g, ink, -3, -19, 6, 21)
        rect(g, p.a, -2, -18, 3, 19)
        oval(g, ink, 0, -18, 6, 5)
        oval(g, p.m, 1, -20, 4, 3)
      }
    }
    return
  }
  if (id === 'dragon' || id === 'drake' || id === 'scout' || id==='fireDrake' || id === 'mountedDragon') {
    oval(g, '#163b434f', 0, 0, 18, 4)
    g.translate(0, go ? -19 : -17)
    if (id === 'scout'||id==='fireDrake') g.scale(id==='scout'?.64:.76, id==='scout'?.64:.76)
    else if (id !== 'drake') g.scale(1.17,1.08)
    for (let j = 0; j < 16; j++) {
      const y = Math.sin(j * 0.35) * 4
      rect(g, ink, -j - 8, y - 2, 5, 5)
      rect(g, c, -j - 7, y - 1, 3, 3)
    }
    for (const dir of [-1, 1]) {
      g.save()
      g.scale(dir, 1)
      g.translate(1, -1)
      g.rotate(rise ? -0.3 : go ? -0.12 : 0.29)
      for (let j = 1; j < 20; j++) {
        const y = -Math.round(j * 0.92),
          size = Math.ceil((20 - j) * 0.72) + 3
        rect(g, ink, j, y, 2, size)
        rect(g, j % 6 < 2 ? id==='fireDrake'?'#ff9b43':l : d, j, y + 2, 1, size - 3)
      }
      g.restore()
    }
    oval(g, ink, 0, -2, 11, 8)
    oval(g, c, 0, -3, 10, 6)
    stamp(
      g,
      [
        '..g...g.....',
        '..gg..gg....',
        '..#cccc#....',
        '.##cllcc##..',
        '#ccccc#w###.',
        '#ccccccccc##',
        '.##ggggggg#.',
        '...#w####w..',
      ],
      5,
      -11,
      p,
    )
    if(id==='dragon'||id==='mountedDragon'){
      for(const i of [-1,1]){
        g.save()
        g.scale(i,1)
        stamp(g,['......w.','.....wg.','....wg..','..ggg...','ggg.....'],10,rise?-22:go?-19:-14,p)
        g.restore()
      }
    }
    rect(g, p.g, -3, -1, 8, 4)
    if (!neutral && era > 0) {
      // Harness the wing roots, never obscure a rider or a flame attack.
      for (const sign of [-1,1]) {
        g.save()
        g.scale(sign, 1)
        stamp(g, ['..##.', '.#gl#', '#glg#', '#lg#.', '###..'], 4, -8, p)
        g.restore()
      }
      if (era >= 2) stamp(g, ['..#..', '.#l#.', '#lwl#', '.#l#.', '..#..'], -2, -6, p)
      if (era >= 3) stamp(g, ['...w....', '..ww..g.', '.gww.gg.', '#gggggg#', '#dgggdd#'], 7, -16, p)
    }
    if(id==='fireDrake')stamp(g,['..g...','gawg.g','gwwgag','.ag...'],16,-11,p)
    barding(g, tier, s, -11, -5)
    if (id === 'mountedDragon'||id==='scout') {
      g.translate(-3, -6)
      g.scale(0.72, 0.72)
      drawKnight(g, s, false, pose, false, false, 'knight', false, era, -1, tier)
      fittings(g, 'knight', s, pose, era, kit, -1)
      if (tier) armor(g, 'knight', s, pose, tier, kit)
    }
    return
  }
  if (['wolf', 'swarm', 'beast', 'wolfRider', 'cavalry', 'horseBow','drakeKnight'].includes(id)) {
    const horse = id === 'horseBow' || id === 'cavalry'
    const hide = horse ? '#b16b46' : id === 'beast' ? '#864c42' : '#6e7e92'
    oval(g, '#15334255', 0, 1, 16, 4)
    for (const x of [-9, 7]) rect(g, ink, x + (go ? 1 : -1), -7, 4, 9)
    oval(g, ink, 0, -8, 14, 7)
    oval(g, hide, 0, -8, 12, 5)
    rect(g, ink, -15, -12, 6, 4)
    rect(g, c, -6, -12, 10, 9)
    stamp(
      g,
      [
        '#....#.....',
        '#m..#m#....',
        '#mmmmmm##..',
        '#mmmm#w###.',
        '#mmmmmmmm##',
        '#mmmmmmmmm#',
        '.##cccc###.',
        '..#ccc#....',
      ],
      6,
      -17,
      { ...p, m: hide },
    )
    if(id==='drakeKnight')for(const x of [-10,-6,-2,2,6])stamp(g,['.g.','agg','bba'],x,-18,p)
    barding(g, tier, s, -9, -11)
    if (['wolfRider', 'cavalry', 'horseBow','drakeKnight'].includes(id)) {
      g.translate(-3, -11)
      dress()
    } else if (!neutral) standard(g, s, era, kit, -16, -18)
    return
  }
  if(id==='wizard'){
    oval(g,'#c477ffa0',0,-2,14,4)
    for(const x of [-13,-10,10,13]){
      const y=rise?-25:-14+(Math.abs(x)===13?4:0)
      stamp(g,['.l.','lwl','.l.'],x,y,p)
    }
  }
  if (['giant', 'overlord'].includes(id)) g.scale(1.37, 1.37)
  dress()
  if(id==='wizard'){
    stamp(g,['.........##....','.......##m#....','......#mm#.....','.....#mlm#.....','....#mlmlm#....','...#mlwwwlm#...','..##lcccccc##..','.#############.'],-7,rise?-28:-26,{...p,m:'#904acb'})
  }
}

// One shared sheet with lazily materialized poses. Allocate small pages so
// first load and rematches don't paint a complete atlas for every possible era.
export function basinAtlas() {
  const cells = new Map<string, Texture>()
  const tile = 64,
    columns = 16
  let sheet: Brush, base: Texture
  const body=canvas(tile,tile),rim=canvas(tile,tile)
  return (id: Figure, side: Side, hero: boolean, pose: Pose, neutral = false, local=false, era=-1,team?:TeamView) => {
    const key = id + side + Number(hero) + pose + Number(neutral) + Number(local) + '/' + era + uniform(team)
      + (hero && team ? '/' + team.plan.armor + '/' + team.mastery : '/' + (team?.gear ?? 0)) + (team?.legend?.id ?? '')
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
    sheet.save()
    sheet.beginPath()
    sheet.rect(x, y, tile, tile)
    sheet.clip()
    sheet.translate(x + 32, y + 48)
    if (local) {
      // Cache the rim with each actual weapon/body pose, including takeover.
      body.clearRect(0,0,tile,tile)
      body.save()
      body.translate(32,48)
      sprite(body,id,side,pose,hero,neutral,era,team)
      body.restore()
      rim.clearRect(0,0,tile,tile)
      rim.drawImage(body.canvas,0,0)
      rim.globalCompositeOperation='source-in'
      rect(rim,'#ffeb83',0,0,tile,tile)
      rim.globalCompositeOperation='source-over'
      for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]) sheet.drawImage(rim.canvas,dx-32,dy-48)
      sheet.drawImage(body.canvas,-32,-48)
    } else sprite(sheet, id, side, pose, hero, neutral,era,team)
    sheet.restore()
    base.source.update()
    texture = new Texture({ source: base.source, frame: new Rectangle(x, y, tile, tile) })
    cells.set(key, texture)
    return texture
  }
}

// Portraits use the same pixels and poses as the in-world atlas. Trim
// transparent margins for a readable silhouette in a small book cell.
const portraits=new Map<string,string>()
export function miniFigure(id:Figure, side:Side=0, neutral=false,era=0,hero=false,plan?:Loadout,mastery=0,team?:Attire){
  const key=[id,side,neutral,era,hero,plan?.armor,mastery,uniform(team),team?.legend?.id,team?.gear ?? 0].join('/')
  let src=portraits.get(key)
  if(!src){
    const g=canvas(64,64)
    g.save()
    g.translate(32,48)
    sprite(g,id,side,'idle',hero,neutral,era,team ?? (plan?{plan,phase:0,primary:null,path:null,era,mastery}:undefined))
    g.restore()
    const pixels=g.getImageData(0,0,64,64).data
    let left=64,top=64,right=-1,bottom=-1
    for(let i=0;i<4096;i++)if(pixels[i*4+3]){
      const x=i%64,y=Math.floor(i/64)
      left=Math.min(left,x);right=Math.max(right,x)
      top=Math.min(top,y);bottom=Math.max(bottom,y)
    }
    const w=right-left+1,h=bottom-top+1
    if(w<1||h<1)return ''
    const cut=canvas(w,h)
    cut.drawImage(g.canvas,left,top,w,h,0,0,w,h)
    src=cut.canvas.toDataURL()
    portraits.set(key,src)
  }
  return `<img alt="" draggable="false" src="${src}">`
}
