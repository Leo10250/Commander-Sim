import { Texture } from 'pixi.js'
import { envoyPost, isRoyal, specialists, type Role } from '../game/peopleRules'
import { TILT, type Frame } from '../game/model'
import { visibility } from '../game/vision'
import { canvas, oval, rect, stamp, type Brush } from './art'
import type { Draw } from './frontierLife'
import { guildFigure } from './guildFigures'
import { drawRoyal, royalBust, royalVariant } from './royalFigures'

type Portrait=Role|'child'|'governor'
const cloth:Record<Portrait,[string,string]>={
  princess:['#5a69c8','#aebaef'],prince:['#357491','#6edbe5'],queen:['#80518e','#e5a1e1'],king:['#a72c51','#ff878a'],
  guild:['#296b60','#6ee3bd'],surgeon:['#bb4451','#f6b69d'],engineer:['#7a4a31','#ffa24c'],
  grafter:['#4a792f','#a6d678'],minter:['#375a90','#7aa6de'],local:['#a05336','#ec9464'],
  governor:['#4068a3','#8de1eb'],child:['#885a91','#edb5cc'],
}
const ink='#201c33',gold='#ffbf53',linen='#fff4cb'
const frames=new Map<string,Texture>(),portraits=new Map<string,string>()
function drawBoots(g:Brush,step:number){
  oval(g,'#1510255e',0,0,8,2)
  for(const side of [-1,1]){
    const x=side*3-2+(step?side*2:0)
    rect(g,ink,x-1,-7,6,7)
    rect(g,'#65373a',x,-6,4,5)
    rect(g,ink,x+1,-2,5,2)
    rect(g,gold,x+1,-4,3,1)
  }
}
function drawFigure(g:Brush,role:Exclude<Portrait,'guild'>,seed:number,step=0){
  drawBoots(g,step)
  if(step)g.translate(0,-1)
  if(role!=='child'&&role!=='governor'&&isRoyal(role))return drawRoyal(g,role,seed)
  const [coat,light]=cloth[role]
  const skin=['#eeae79','#e8995d','#bb6844','#f6c697'][seed%4],hair=['#602f30','#462132','#8b452b','#352942','#b76a2e'][seed%5]
  const p={k:ink,s:skin,h:hair,c:coat,l:light,g:gold,w:linen,f:'#a34839',d:'#734331'}
  if(role==='governor'){
    for(let i=0;i<15;i++){
      rect(g,ink,-6-i*.38,-18+i,15+i*.62,2)
      rect(g,coat,-5-i*.38,-18+i,13+i*.62,1)
      rect(g,light,-5-i*.38,-18+i,1,1)
    }
    rect(g,gold,-10,-4,19,1)
  }
  stamp(g,[
    '...kkkkkkkkk...','..klwwgcgwwlk..','.kllccwgwclllk.','kllkcccgccckllk','kcckllcgcclkcck',
    'kcckccccccckcck','kwwkddgggddkwwk','ksskdkgwgkdkssk','.kkkllgggllkkk.','...kcccgccck...',
    '...klllglllk...','...kkkkkkkkk...',
  ],-7,-16,p)
  if(role==='grafter'||role==='child'){
    rect(g,ink,-7,-24,14,13)
    rect(g,hair,-6,-23,12,12)
    rect(g,light,-6,-15,2,4)
  }
  stamp(g,[
    '...kkkkkkk...','..khhhhhhhk..','.khhhhhhhhhk.','khhhhhhghhhhk','khhhhkhhhsssk',
    'khhhssssssssk','khhhssskssksk','kshhssskssksk','.kkhssssssssk','..kkssssfssk.',
    '....kksssskk.','......kkkk...',
  ],-6,-26,p)
  if(role==='engineer'||role==='minter'){
    stamp(g,['hhssssh','hhhhhhh','khhhhk.','.kkkk..'],0,-17,p)
  }
  if(role==='surgeon'){
    stamp(g,['..wwwwwwww..','.wwwwwffwwww.','wwwwffffffwww','wwwwwwffwwwww','kkkkkkkkkkkkk'],-6,-27,p)
    stamp(g,['wwwww','wwfww','wfffw','wwfww','wwwww'],-3,-14,p)
  }
  if(role==='engineer'||role==='minter'){
    stamp(g,['....kkkkkk...','..kkllllllk..','.kllccccccck.','kccccccccccck','kgggggggggggk','.kkkkkkkkkkk.'],-6,-28,p)
    if(role==='engineer')stamp(g,['..kkkkkkk','..kwwgggk','..kkkkdkk','.....kd..','....kd...','...kd....','..kd.....','.kd......'],4,-16,p)
    else stamp(g,['..kkk..','.kgwgk.','kgwgggk','kgggggk','.kgggk.','..kkk..'],3,-12,p)
  }
  if(role==='grafter'){
    stamp(g,['..kkkkkk..','.kggwwggk.','kggggggggk','kcccccccgk','gggggggggg'], -5,-28,p)
    rect(g,gold,-9,-24,19,2)
    stamp(g,['.....k..','....klk.','klk.kck.','kclkkk..','.kkkd.kk','...kdklk','...kdkk.','...kd...','...kd...','...kd...'],5,-18,p)
  }
  if(role==='governor')stamp(g,['...kwk...','..kgwgk..','.kgggggk.','kkkkkkkkk'],-4,-27,p)
}
export function peoplePortrait(role:Portrait,seed:number,worldSeed?:number){
  if(role==='guild')return guildImage(seed,worldSeed,false)
  const look=role!=='child'&&role!=='governor'&&isRoyal(role)?royalVariant(role,worldSeed):seed
  const key=role+look
  let image=portraits.get(key)
  if(!image){
    const g=canvas(36,36)
    g.translate(17,33)
    drawFigure(g,role,look)
    image='<img alt="" data-portrait="'+role+'" src="'+g.canvas.toDataURL()+'">'
    portraits.set(key,image)
  }
  return image
}
function guildImage(id:number,worldSeed:number|undefined,bust:boolean){
  const {gender,variant,figure}=guildFigure(id,worldSeed)
  const size=bust?48:36,key='guild:'+gender+':'+variant+':'+size
  let image=portraits.get(key)
  if(!image){
    const g=canvas(size,size)
    if(bust)stamp(g,figure.portrait,0,0,figure.palette)
    else{
      g.translate(17,33)
      drawBoots(g,0)
      stamp(g,figure.body,-12,-33,figure.palette)
    }
    image='<img alt=""'+(bust?' class="court-portrait"':'')+' data-portrait="guild" data-gender="'+gender+'" src="'+g.canvas.toDataURL()+'">'
    portraits.set(key,image)
  }
  return image
}
export function guildPortrait(id:number,worldSeed?:number){
  return guildImage(id,worldSeed,true)
}
export function royalPortrait(role:Role,worldSeed?:number){
  if(!isRoyal(role))return ''
  const variant=royalVariant(role,worldSeed),key=role+':'+variant
  let image=portraits.get(key)
  if(!image){
    image='<img alt="" class="court-portrait" data-portrait="'+role+'" src="'+royalBust(role,variant).canvas.toDataURL()+'">'
    portraits.set(key,image)
  }
  return image
}
function sprite(key:string,paint:(g:Brush)=>void){
  let tex=frames.get(key)
  if(!tex){
    const g=canvas(64,64)
    g.translate(32,48)
    paint(g)
    tex=Texture.from(g.canvas);tex.source.scaleMode='nearest'
    frames.set(key,tex)
  }
  return tex
}
function wreck(g:Brush){
  oval(g,'#36253564',0,-1,23,6)
  for(const x of [-12,10]){
    oval(g,ink,x,-6,7,7);oval(g,'#b4683f',x,-6,6,6);oval(g,ink,x,-6,4,4)
    rect(g,'#efb153',x-5,-7,11,2);rect(g,'#efb153',x-1,-11,2,11)
  }
  for(let i=0;i<4;i++){
    rect(g,ink,-18-i,-12-3*i,31,4)
    rect(g,i%2?'#984636':'#c7783c',-17-i,-11-3*i,29,2)
  }
  rect(g,ink,-17,-39,3,28);rect(g,'#f7b35c',-16,-38,1,26)
  stamp(g,['ffffffffffffff','fwwwwwwwwwwwwff','fwwwwffwwwwwf','fwwffffffwwf','fwwffffffwwff','fwwwwffwwwwwff','fwwwwwwwwwwwwff','ffffffffffffff'],-14,-38,{f:'#ea5451',w:linen})
}
function sign(g:Brush){
  stamp(g,['...kkkkk...','..kwwwwwk..','..kwgggwk..','..kwgggwk..','..kwgggwk..','..kwgggwk..','..kwgggwk..','...kwgwk...','....kkk....','...kwwwk...','...kwgwk...','....kkk....'],-5,-12,{k:ink,w:linen,g:gold})
}

// An embassy standard and two guards are a single cached sprite. They
// defend the town independently and have no selectable formation.
function reliefCompany(g:Brush,role:Role,step:number){
  const [coat,light]=cloth[role]
  const colors={k:ink,w:linen,p:coat,l:light,g:gold,s:'#a7bdcf',d:'#536784'}
  oval(g,'#16162f52',0,0,26,5)
  rect(g,ink,-2,-40,4,39)
  rect(g,gold,-1,-41,2,39)
  stamp(g,['..k..','.kgk.','kgwgk','.kgk.','..k..'],-2,-45,colors)
  for(let i=0;i<4;i++){
    const dy=step&&i%3===2?1:0,x=i*4+1
    rect(g,ink,x,-39+dy,4,13-i%2)
    rect(g,coat,x,-38+dy,4,10-i%2)
    rect(g,light,x,-29+dy-i%2,4,1)
  }
  stamp(g,['g.g.g','ggggg','.gwg.','ggggg'] ,5,-36,colors)
  for(const x of [-13,13]){
    rect(g,ink,x-7,-11,14,9)
    rect(g,coat,x-6,-10,12,7)
    for(const dx of [-4,2])rect(g,ink,x+dx,-4,4,5)
    stamp(g,['....kkk....','..kkgwgkk..','.ksssgsssk.','ksssdgdsssk','kddgdgdgddk',
      'kkkkkgkkkkk','.kwkkgkkwk.','.kdskgksdk.','..kssdssk..','...kkkkk...'],x-5,-20,colors)
    stamp(g,['.kkkkkkk.','kglllllgk','klppppplk','klppgpplk','klpgggplk','klppgpplk','.klppplk.',
      '..kgpgk..','...kgk...','....k....'],x-8,-11,colors)
    if(role==='queen'){
      rect(g,linen,x-4,-9,1,5)
      rect(g,linen,x-6,-7,5,1)
    }else{
      rect(g,ink,x+7,-19,3,17)
      rect(g,gold,x+8,-18,1,15)
      stamp(g,['..k..','.kwk.','kwsdk','.ksk.'],x+6,-22,colors)
    }
  }
}

// Only static sites, the escort and occupied posts are considered. A
// tiny pose cache keeps drawing independent of army size.
export function drawPeople(f:Frame,ox:number,oy:number,z:number,width:number,height:number,quiet:boolean,draw:Draw,actor:Draw=draw){
  const b=f.basin!,j=b.journey!,v=j.people
  if(!v)return
  const towns=b.frontier!.towns,time=quiet?0:f.tick
  for(const p of v.specialists){
    const escort=p.seat!==undefined&&p.town===undefined
    const at=p.town!==undefined?towns[p.town]:escort?p.seat===v.seat?f.heroes[0]:f.partner:j.wealth!.riches.fields[p.field]
    if(!at||escort&&'hp' in at&&!at.hp)continue
    const x=ox+at.x*z,y=oy+at.y*TILT*z
    if(x<-145*z||x>width+145*z||y<-145*z||y>height+145*z||visibility(f,0,at)!==2)continue
    const role=specialists[p.id].role,frame=escort&&'moving' in at&&at.moving?Math.floor(time/9)%2:0
    const body=sprite(role+frame,g=>drawFigure(g,role,p.id,frame))
    if(p.town!==undefined){
      if(towns[p.town].danger)continue
      actor(body,x+(-82+p.id*48)*z,y+98*z,1.16*z)
    }else if(escort){
      const right=Math.cos(f.heroes[0].dir)>0
      actor(body,x+(right?-43:43)*z,y+21*z,z*1.3,1,!right)
    }else{
      draw(sprite('wreck',wreck),x-58*z,y+13*z,1.6*z)
      actor(body,x-34*z,y+24*z,1.47*z)
      draw(sprite('sign',sign),x-34*z,y-(29+3*Math.sin(time/15))*z,1.62*z)
    }
  }
  const spouse=v.family?.spouse,relief=spouse?.relief
  if(spouse&&relief&&f.tick<relief.until){
    const t=towns[relief.town]
    if(t.danger&&j.pledged.includes(t.id)&&visibility(f,0,t)===2){
      const p=envoyPost(t,v.seat),role=spouse.person.role,step=Math.floor(time/18)%2
      const art=sprite('ally'+role+step,g=>reliefCompany(g,role,step))
      actor(art,ox+p.x*z,oy+p.y*TILT*z,1.4*z)
    }
  }
  for(const [i,c] of (v.family?.children??[]).entries()){
    const t=c.town===undefined?undefined:towns[c.town]
    if(!t||!j.pledged.includes(t.id)||t.danger||visibility(f,0,t)!==2)continue
    actor(sprite('governor'+i,g=>drawFigure(g,'governor',i+1)),ox+(t.x+101)*z,oy+(t.y*TILT+72)*z,1.4*z)
  }
}
