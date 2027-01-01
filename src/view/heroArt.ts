import { brace, bowDraw } from './bowArt'
import { lookSwatches, readLook, type Look } from '../game/appearance'
import type { Armor, Weapon } from '../game/content'
import type { Side } from '../game/model'
import type { Suit, Worn } from '../game/treasures'
import { colors, darks, lights, oval, rect, stamp, type Brush, type Pose } from './art'
import { alloy, bone, gleam, gold, handWeapon, ink } from './heroWeapon'
import { light, shine } from './treasureArt'

// The head, eyes, hands and feet use the same grid as the foot soldiers and
// townspeople. Cloth and equipment grow outwards while the feet stay planted.
const blend=(a:string,b:string,n:number) => '#'+[1,3,5].map(i=>{
  const channel=(c:string)=>parseInt(c.slice(i,i+2),16)
  return Math.round(channel(a)*(1-n)+channel(b)*n).toString(16).padStart(2,'0')
}).join('')

function colorsFor(l:Look,side:Side,rank:number,suit?:Suit){
  const hair=lookSwatches.color[l.color], coat=lookSwatches.top[l.top]
  const skin=lookSwatches.skin[l.skin], pants=lookSwatches.legs[l.legs], shoes=lookSwatches.boots[l.boots]
  return {
    ...alloy(rank),
    // Scarf and cape belong to the captain. The shirt is chosen in the lobby.
    t:colors[side], a:lights[side], z:darks[side],
    c:coat, l:blend(coat,bone,.45), j:blend(coat,ink,.5),
    f:skin, e:blend(skin,'#852637',.42), s:blend(skin,bone,.44),
    r:hair, i:blend(hair,'#faf3ff',.35), v:blend(hair,ink,.47),
    p:pants, o:blend(pants,ink,.42), q:blend(pants,bone,.32),
    x:shoes, y:blend(shoes,bone,.38),
    n:suit?shine(suit):rank>=2?alloy(rank).m:gold,
    u:suit?light(suit):rank>=2?alloy(rank).h:bone,
  }
}
type Palette=ReturnType<typeof colorsFor>
type Draw=(rows:string[],x:number,y:number)=>void

function wing(g:Brush,p:Palette,rank:number,fast:boolean,beat:number) {
  const plumes=rank>=11?4:rank>=9?3:rank>=7?2:1
  for(let j=plumes-1;j>=0;j--){
    const n=10+Math.floor((rank-5)*1.8)-j
    for(let i=0;i<n;i++){
      const x=-8-i
      const k=i/n
      const y=-12+Math.round(k*((fast?-6:-11)-(rank-5)*1.1+j*6+beat)+Math.sin(k*3.14)*3)
      const w=Math.min(5,1+Math.floor((n-i)*.66))
      // The next column is to the left. Keep the previous feather's
      // highlight visible instead of repainting it with the outline.
      rect(g,ink,x-1,y-1,2,w+2)
      rect(g,p.d,x,y,1,w)
      if(w>1)rect(g,p.m,x,y,1,w-1)
      if(w>2)rect(g,p.h,x,y,1,2)
      if(rank>=9 && w>3)rect(g,p.w,x,y,1,1)
    }
  }
  if(rank>=9)gleam(g,rank>=11?-27:-23,-21+beat,p.m)
}

function train(g:Brush,p:Palette,rank:number,pose:Pose) {
  const fast=pose==='sprint'||pose==='cut'
  const beat=pose==='walk'?1:pose==='stride'?-1:0
  // The starter scarf is almost hidden behind a full head of hair. Give
  // both players a visible flying end before the first armour promotion.
  const pennant=!!g.palette && rank===0
  const n=pennant ? fast?17:15 : rank ? 9+Math.min(15,rank*2)+(fast?2:0) : fast?12:8
  for(let i=0;i<n;i++){
    const k=i/n, x=-4-i
    const edge=Math.sin(k*6.3+beat*1.1+(fast?1:0))
    const y=-13+Math.round(k*(fast?-3:rank?4:1)+k*edge*2)
    const width=pennant?Math.round(9-k*(fast?4:3)):rank?Math.round(10+Math.min(rank,4)-k*(fast?8:6)):4
    rect(g,ink,x,y,1,width)
    if(i===n-1)continue
    rect(g,p.z,x,y+1,1,width-2)
    rect(g,p.t,x,y+1,1,pennant?width-3:Math.max(1,width-5+Math.round(edge)))
    rect(g,p.a,x,y+1,1,1)
    if(rank>=2)rect(g,rank>=6?p.h:gold,x,y+width-3,1,1)
    if(rank>=4 && i%5===1)rect(g,p.m,x,y+width-5,1,2)
  }
  if(rank>=5)wing(g,p,rank,fast,beat)
}

function legs(g:Brush,draw:Draw,l:Look,p:Palette,pose:Pose,rank:number) {
  const step=pose==='stride'||pose==='sprint'?2:pose==='walk'?-1:0
  for(const side of [-1,1]){
    const x=side*(3+step)
    const lift=pose==='walk'&&side<0||pose==='stride'&&side>0||pose==='sprint'&&side<0?1:0
    draw(['kkkkk','kqppk','kqpok','kpook','kkokk'],x-2,-7-lift)
    if(l.legs===1)rect(g,p.x,x-1,-5-lift,3,1)
    if(l.legs===4)draw(['kwqqk','.kqpk','..kk.'],x-2,-6-lift)
    draw(l.boots===1?['.kkkk..','.kyxk..','kxxxxkk','kkkkkkk']:
      l.boots===2?['kwykk..','kxxkk..','kyyyykk','kkkkkkk']:
      ['kkkkk..','kyxxkk.','kxxxxyk','kkkkkkk'],x-2,-3-lift)
    if(l.boots===3)rect(g,bone,x-1,-2-lift,2,1)
    if(l.boots===4||rank>=8)rect(g,p.g,x+1,-2-lift,1,2)
  }
  if(l.legs===3)draw(['.kppppppppk.','kqppopoppook','kpppopoppook','.kkkkkkkkkk.'],-6,-7)
}

function face(g:Brush,draw:Draw,l:Look,p:Palette,rank:number,suit?:Suit){
  // Jaw, eye line and brows stay visible even with a relic equipped.
  draw(l.gender?[
    '..kkkkkkkkk..','.kessssffffk.','kessssssfffek','kessfffffffek',
    'keffkkffkkffk','keffffffffffk','kefkwkffkwkfk','.kfkkkffkkkfk',
    '.kfeffffffefk','..kefffefffk.','...keefffek..','....kkkkkk...',
  ]:[
    '..kkkkkkkkk..','.kessssffffk.','kessssssfffek','kessfffffffek',
    'kefvvvffvvvfk','kefefvffvfeek','kefkkkffkkkfk','kefkwkffkwkfk',
    'kfeffffffeffk','.kevffffffvk.','.kveeeffeevk.','..kkkkkkkkk..',
  ],-6,-24)
  const hair=l.hair
  if(hair===0)draw([
    '....kk...kk.k..','..kkirkkkirkrk.','..kirriirrrrrk.','kkirrrrrrrrvvrk',
    'kirrrrvrrrvvvvk','kvrrvrrvvvkkvk.','.krvvkkvvk..k..','.kvvk..kk......','.kvk...........',
  ],-7,-28)
  if(hair===1)draw([
    '....kkkkkkkk....','..kkiriiirvrkk..','.kirirrrvrrrvvk.','.krrvrrvrrrvvvk.',
    'krrvrrrvrrrvvvvk','krvvrrvvrrvvvvvk','krvkkkkkkkkkkvvk','krvk........krvk',
    'krrk........krvk','krrk........krvk','.kvvk......kvvk.','.kvrk......krvk.',
    '..kk........kk..',
  ],-8,-26)
  if(hair===2||hair===3||hair===4)draw([
    '....kkkkkkkk..','..kkiriiirrrk.','.kirrirrrrvvrk','kirrrrrrvrrrvk',
    'krrrvrvrrvvvkk','krvrvkvvkkvk..','kvvvk.kk..k...','.kvk..........','.kk...........',
  ],-7,-26)
  if(hair===3)draw([
    '..kkkkkk..','.kirriirk.','kirrrrrrvk','krrrvvvvvk','.kvvvvvvk.',
    '..kggggk..','...kkkk...',
  ],-6,-31)
  if(hair===5)draw([
    '...kkkkkkk...','..kiirrrrrk..','.krrrrrrrrvk.','krvrvrvrvrvvk','kvfvfffffffvk','kvfffffffffvk',
  ],-6,-25)
  // Ears and hair pins are outside the face, regardless of the hair color.
  if(hair!==1)draw(['kk.','kef','kfe','.kk'],-7,-18)
  if(l.gender)rect(g,bone,-6,-15,1,2)
  if(rank>=2||suit){
    rect(g,ink,-6,-22,13,2)
    rect(g,p.n,-5,-22,11,1)
    draw(['.k.','kuk','.k.'],1,-23)
  }
  if(rank>=3||suit){
    draw(['..k..','.kuk.','knwnk','.kdk.','..k..'],-8,-24)
  }
  if(rank>=4){
    draw(['k....','khkk.','kmhmk','.kdmk','..kk.'],-11,-27)
    if(rank>=6)draw(['...k..','..khk.','.khwmk','khhmdk','kmdkk.','.kk...'],-10,-31)
  }
  if(rank>=7){
    draw(['.....k.....','k...khk...k','kh.khwmm.kh','kghhhhmhhgk','.kgggngggk.','..kkkgkkk..'],-4,-31)
    if(rank>=9)draw(['..k..','.khk.','khwmk','.kdk.','..k..'],-1,-33)
    if(rank>=10)gleam(g,9,-29,p.h,rank>10?3:2)
  }
  if(suit){
    // Small, distinct relic crests avoid replacing the selected hairstyle,
    // face or clothing with a closed helmet.
    const marks:Record<Suit,string[]>={
      phoenix:['k....k','kuk.kn','knunk.','.knk..'],
      ghost:['..kkk.','.kunk.','kunuk.','.kkk..'],
      thorn:['k....k','knk.kn','.knknk','..knk.'],
      grove:['..kk..','kkunk.','kunnkk','.kknuk'],
      tide:['..k...','kknkk.','kunnnk','.knnk.'],
      mooncap:['.kkkk.','kununk','knnnnk','.kkkk.'],
      gale:['k...k.','kukku.','knunk.','.knk..'],
    }
    draw(marks[suit],-10,-26)
  }
}

function hairBack(draw:Draw,l:Look,pose:Pose) {
  const fast=pose==='sprint'||pose==='cut', wave=pose==='stride'?-1:pose==='walk'?1:0
  if(l.hair===2) {
    draw(['....kkkkkkk..','..kkiriiirvkk','.kirrrrrrrrvk','kirrrrvvkkkkk',
      'krrrvvkk.....','krvvkk.......','kvvk.........','kvk..........','kk...........'],
      -17,-25+wave)
    draw(['.kkk.','kgugk','.kkk.'],-9,-24)
  }
  if(l.hair===4){
    for(let i=0;i<5;i++){
      const x=-9-i*(fast?2:1)+i%2,y=-22+(fast?1:3)*i+wave
      draw(['.kkk.','kirrk','krrvk','.kvk.','..k..'],x,y)
      if(i===4)draw(['kgggk','.krk.','.kkk.'],x,y+2)
    }
  }
}

function coat(g:Brush,draw:Draw,l:Look,p:Palette,armor:Armor,rank:number,suit?:Suit) {
  draw([
    '.kkkkkkkkkkk.','klllccccccjjk','klccccclcccjk','kcclccclcccjk',
    'kjccccccccjjk','.kjcccccccjk.','.kbbbgugbbbk.','..kkkkkkkkk..',
  ],-6,-14)
  if(l.top===1||l.top===4)draw(['.....ll','....llj','..lllj.','lllj...','lj.....'],-2,-13)
  if(l.top===2)draw(['ull.....llu','ul.......lu','ul.......lu'],-5,-13)
  if(l.top===3)draw(['ll...jj','lll.jj.','..ljj..','...lj..'],-2,-13)
  if(l.top===5)draw(['gg...gg','..g.g..','...w...','gg...gg'],-2,-13)
  if(l.top===0)draw(['.l...l.','..l.l..','...l...'],-2,-13)
  if(armor==='mail')draw(['d.m.m.d','.h.m.h.'],-3,-10)
  if(rank>=3)rect(g,p.n,-4,-8,9,1)
  if(rank>=4||suit)draw(['..k..','.kuk.','knwnk','.kdk.','..k..'],-1,-13)
  if(rank>=6||armor==='plate')draw(['m.......m','km.....mk','.kmgugmk.'],-4,-10)
  if(rank>=9)draw(['g...g','.ghg.','..g..'],0,-11)
  const shoulders=l.gender?5:6
  for(const side of [-1,1]){
    const x=side*shoulders-3
    if(rank>=3||suit)draw(['..kkk..','.kuunk.','kunnndk','knddddk','.kkkkk.'],x,-14)
    else if(armor==='plate'||rank>=1)draw(['.kkkkk.','khhmmmk','kmmdddk','.kkkkk.'],x,-13)
    else draw(['.kkkk.','kllcck','kccjjk','.kkkk.'],x,-13)
    if(rank>=8)rect(g,p.w,x+1,-12,2,1)
  }
  draw(['..kkkkkkkkk..','.kaatttttzzk.','..kkttttzzkk.','....kkkkkk...'],-6,-15)
}

function weapon(g:Brush,pose:Pose,id:Weapon,worn:Worn|undefined,rank:number,pitch:number) {
  const wind=pose==='lift', hit=pose==='cut', bow=id==='bow'
  const angle=bow?pitch:hit?Math.PI/2+pitch*.84:wind?id==='spear'?.9+pitch*.45:.05:
    pose==='follow'?(id==='spear'?1.36:1.95)+pitch*.6:pose==='sprint'?1.12:
    pose==='guard'?.28:pose==='walk'?.37:pose==='recoil'?.22:.54
  const x=bow?(wind?13:12)-Math.round(3*Math.abs(Math.sin(pitch))):
    wind?(id==='spear'?8:10):hit||pose==='sprint'?6:8
  const y=bow?-12+Math.round(6*Math.sin(pitch)):wind?-13:-10
  g.save()
  g.translate(x,y)
  g.rotate(angle)
  handWeapon(g,id,rank,worn?.weapon,pose)
  g.restore()
  return {x,y}
}

// Draw the same face and coat over the mounted pose's lance, boots and
// animated cape. The saddle has its own origin, six pixels above the feet.
export function mountedLook(g:Brush,look:number) {
  const l=readLook(look),p=colorsFor(l,0,0)
  const draw:Draw=(rows,x,y)=>stamp(g,rows,x,y,p)
  hairBack(draw,l,'idle')
  coat(g,draw,l,p,'lightArmor',0)
  face(g,draw,l,p,0)
}

export function heroPixels(g:Brush,side:Side,pose:Pose,id:Weapon,armor:Armor,
  rank:number,look:number,worn?:Worn,pitch=0) {
  const l=readLook(look),p=colorsFor(l,side,rank,worn?.armor)
  const draw:Draw=(rows,x,y)=>stamp(g,rows,x,y,p)
  const forward=pose==='sprint'||pose==='cut'||pose==='bash'
  const lift=pose==='lift'?-1:pose==='walk'||pose==='guard'?1:0
  const lean=forward?2:pose==='recoil'?-2:0
  oval(g,'#14223557',0,0,10,3)
  g.save()
  g.translate(lean,lift)
  train(g,p,rank,pose)
  hairBack(draw,l,pose)
  g.restore()
  legs(g,draw,l,p,pose,rank)
  g.save()
  g.translate(lean,lift)
  const grip=weapon(g,pose,id,worn,rank,pitch)
  // Extend the sleeve with the bow arm. The hand and riser share a pivot
  // even when aiming straight up or down.
  for(let i=0;i<grip.x-5;i++){
    const y=-11+Math.round((grip.y+11)*i/(grip.x-5))
    rect(g,ink,5+i,y-2,2,5)
    rect(g,p.c,5+i,y-1,2,3)
  }
  coat(g,draw,l,p,armor,rank,worn?.armor)
  if(id==='axes'){
    g.save()
    g.translate(-7,-8)
    g.rotate(pose==='lift'?-1.23:pose==='cut'?-1.84:-.68)
    handWeapon(g,id,rank,worn?.weapon,pose)
    g.restore()
  }
  const hand=rank>=2?['.kkk.','khhmk','kmdmk','.kkk.']:['.kkk.','ksffk','kfefk','.kkk.']
  if(id==='bow'&&pose==='lift'){
    const pull=brace+bowDraw
    draw(hand,grip.x-Math.round(pull*Math.cos(pitch))-2,grip.y-Math.round(pull*Math.sin(pitch))-1)
  }else draw(hand,id==='axes'?-9:-8,-9)
  face(g,draw,l,p,rank,worn?.armor)
  draw(hand,grip.x-2,grip.y-1)
  if(pose==='guard'||pose==='bash') {
    draw(['.kkkkkkkk.','kghhhhhhgk','kgtatttzgk','kgttggtzgk','kgtaungzgk','kgttggtzgk',
      'kgtttzzzgk','.kgzzzzgk.','..kgzzgk..','...kggk...','....kk....'],pose==='bash'?9:4,-14)
  }
  if(rank>=11)gleam(g,-18,-32,p.h,3)
  g.restore()
}
