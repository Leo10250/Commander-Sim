import { bowPixels } from './bowArt'
import type { Weapon } from '../game/content'
import type { Blade } from '../game/treasures'
import { canvas, rect, stamp, type Brush, type Pose } from './art'
import { light, shine, wield } from './treasureArt'

// Every stage has its own alloy. A found weapon keeps its signature element
// in the blade, with the same metal at the hilt as the wearer's regalia.
const metals = [
  ['#f0faff','#b4cce1','#5e7594'], ['#fff1ba','#f8b95a','#a35035'],
  ['#eaffff','#83ebff','#3479c0'], ['#eaffef','#62efb7','#237678'],
  ['#ffe5ff','#c190ff','#6539ae'], ['#ffd4d1','#ff7352','#a2334b'],
  ['#fff8bf','#ffbe38','#c86229'], ['#d5feff','#5db7ff','#3d46c5'],
  ['#fcddff','#ff78d8','#903eb3'], ['#fff6c5','#ff8a38','#cc3141'],
  ['#eaffff','#83fdfa','#2878cd'], ['#fffbce','#ffcc44','#e47924'],
]
export const ink = '#191630'
export const bone = '#fff7d7'
export const gold = '#ffb440'
export function alloy(rank:number) {
  const [h,m,d]=metals[rank] ?? metals[0]
  return {k:ink,w:'#fffef4',h,m,d,g:gold,b:'#7a3f30',u:'#9f633c',c:'#39456d'}
}
type Metal = ReturnType<typeof alloy>
const art = new Map<string,HTMLCanvasElement>()
const icons = new Map<string,string>()

export function gleam(g:Brush,x:number,y:number,color:string,r=2) {
  rect(g,color,x-r,y,2*r+1,1)
  rect(g,color,x,y-r,1,2*r+1)
  rect(g,bone,x,y,1,1)
}

function crossguard(g:Brush,p:Metal,rank:number,base:number) {
  const r=rank>=6?6:rank>=2?5:4
  rect(g,ink,-r,base,2*r+1,3)
  rect(g,rank?p.m:gold,1-r,base+1,r*2-1,1)
  for(const dir of [-1,1]) {
    g.save(); g.scale(dir,1)
    if(rank>=6)stamp(g,['.....k','....kh','...khm','..khmk','.khmdk','khmdk.'],1,base-4,p)
    else if(rank>=2)stamp(g,['..kk','.khk','khmk','.kk.'],r-3,base-1,p)
    g.restore()
  }
  if(rank)stamp(g,['.kkk.','khhhk','kmwmk','.kdk.','..k..'],-2,base-1,p)
}

function broadsword(g:Brush,p:Metal,rank:number,big:boolean) {
  const n=(big?19:14)+Math.floor(rank*.7)
  const half=(big?2:1)+(rank>=4?1:0)+(rank>=9?1:0)
  for(let i=0;i<n-3;i++){
    const y=i-n
    const r=Math.min(half,Math.floor(i*.65))
    rect(g,ink,-r-1,y,2*r+3,1)
    if(!i)continue
    rect(g,p.h,-r,y,r+1,1)
    if(r)rect(g,p.m,1,y,r,1)
    if(r>1)rect(g,p.d,1,y,1,1)
    if(i>4 && i<n-5)rect(g,rank>=3?p.w:p.m,0,y,1,1)
  }
  if(rank>=3) {
    for(let i=0;i<Math.floor(rank/3);i++)
      stamp(g,['.d.','mwm','.d.'],-1,-8-i*4,p)
  }
  if(rank>=7)for(const dir of [-1,1]){
    g.save();g.scale(dir,1)
    stamp(g,['...k','..kh','.khm','khmd','kmdd','kmdk','kdk.','kk..'],half,-15,p)
    g.restore()
  }
  crossguard(g,p,rank,-4)
}

function pole(g:Brush,p:Metal,rank:number,spear:boolean) {
  if(spear){
    const tip=-20-Math.floor(rank*.5)
    stamp(g,['...k...','..kwk..','..khmk.','.kwhmk.','.kwhmdk','kwhhmdk','.khmdk.','..kgk..'],-3,tip,p)
    if(rank>=4)for(const dir of [-1,1]){
      g.save();g.scale(dir,1)
      stamp(g,['....k','...kh','...km','..khm','.khmk','khmdk','kmdk.','kkk..'],1,tip+2,p)
      g.restore()
    }
    stamp(g,['kkkkkkk..','khhhmmmkk','kmmdddmmk','kddkkkkdk','kkk....kk'],0,tip+8,p)
  } else {
    stamp(g,[
      '.kkk.......kkk.','khhmkkkkkkkhhmk','kwhmhhhhhhhmmdk',
      'kwhmmddddmmmdkk','khmmddwddmmmdkk','khmmdmmmdmmmdkk',
      'khmmddddddmmdkk','khhdkkkkkkkmddk','.kkk.......kkk.',
    ],-7,-18,p)
    if(rank>=3)stamp(g,['..k..','.khk.','khwmk','kmdmk','.kdk.','..k..'],-2,-21,p)
    if(rank>=6)for(const dir of [-1,1]){
      g.save();g.scale(dir,1)
      stamp(g,['..kk.','.khk.','kwhmk','khmdk','kmdkk','kkhmk','kwhmk','khmdk','kmddk','.kkk.'],5,-19,p)
      g.restore()
    }
  }
  if(rank>=2)crossguard(g,p,rank,-5)
}

function axe(g:Brush,p:Metal,rank:number) {
  stamp(g,['..kkk.......k','..khmkkk...kh','.khmmhhmkkkhm','khhmmmhhmmhwm',
    '.kmddmmhmmhwm','..kkkdkmmmkhm','.....k.kkk.km','...........kk'],-5,-15,p)
  if(rank>=3)stamp(g,['....kkk','..kkhhm','.khhmmd','khhmmdd','kwwhmmk','.kkhmdk','...kkmk','.....kk'],-8,-16,p)
  if(rank>=6)stamp(g,['..k..','.khk.','.khk.','khwmk','kmdmk','.kdk.','..k..'],-2,-20,p)
  if(rank>=2)crossguard(g,p,rank,-5)
}

function bow(g:Brush,p:Metal,rank:number,pose:Pose) {
  const n=9+Math.floor(rank/3)
  bowPixels(g,pose,n,rank?p:{...p,m:gold})
  if(rank>=2)for(const dir of [-1,1]){
    g.save();g.scale(1,dir)
    stamp(g,['....k','..kkh','.khhm','khmdk','kmdk.','kkk..'],-4,-n,p)
    if(rank>=6)stamp(g,['....k','...kh','..khm','.kwhm','khmmk','kmdk.','kkk..'],0,-n+3,p)
    g.restore()
  }
}

function make(gear:Weapon,id:Blade|undefined,rank:number,pose:Pose) {
  const g=canvas(52,60),p=alloy(rank)
  g.translate(25,32)
  if (id) {
    // Keep the original silhouette and change the setting, element crystal,
    // shaft and crown instead of recoloring a named relic each time.
    wield(g,id,pose)
    if(rank>0){
      if(id==='glacier'){
        for(const dir of [-1,1]){
          g.save();g.scale(1,dir)
          stamp(g,['...kk','..khk','.khmk','khmdk','kmdk.','kkk..'],-4,-11,p)
          if(rank>=4)stamp(g,['..k..','.khk.','khwmk','.kdk.','..k..'],0,-8,p)
          g.restore()
        }
      } else {
        crossguard(g,p,rank,-5)
        if(rank>=3)stamp(g,['.k.','khk','kwk','kmk','.k.'],-1,-12,p)
        if(rank>=5)for(const dir of [-1,1]){
          g.save();g.scale(dir,1)
          stamp(g,['...k','..kh','.khm','khmd','kmdk','kkk.'],3,-13,p)
          g.restore()
        }
      }
    }
  } else if(gear==='bow')bow(g,p,rank,pose)
  else {
    const long=gear==='spear'||gear==='hammer'
    const y=long?-17:gear==='axes'?-12:-6
    rect(g,ink,-2,y,5,-y+(long?8:5))
    rect(g,p.b,-1,y+1,3,-y+(long?6:3))
    rect(g,p.u,-1,y+1,1,-y+(long?6:3))
    rect(g,rank?p.m:gold,-1,long?5:2,3,2)
    if(long)pole(g,p,rank,gear==='spear')
    else if(gear==='axes')axe(g,p,rank)
    else broadsword(g,p,rank,gear==='greatsword')
  }
  const ray=id?shine(id):p.m
  // Keep bright details close to the limbs so the one-pixel player rim
  // does not turn a loose cluster of sparks into a second silhouette.
  if(gear==='bow'){
    if(rank>=7)gleam(g,4,-7,ray)
    if(rank>=8)stamp(g,['..k..','.khk.','khwmk','.kdk.','..k..'],-2,6,p)
    if(rank>=9)rect(g,p.w,2,-5,1,2)
    if(rank>=10)gleam(g,-6,-12,ray)
    if(rank>=11)gleam(g,4,6,p.w)
    return g.canvas
  }
  if(rank>=7)gleam(g,-6,-16,ray,rank>9?3:2)
  if(rank>=8)stamp(g,['..k..','.khk.','khwmk','.kdk.','..k..'],3,-20,{...p,h:id?light(id):p.h})
  if(rank>=9){
    rect(g,p.h,-6,-10,2,2)
    rect(g,p.w,8,-13,1,2)
  }
  if(rank>=10)gleam(g,-1,-23,ray,3)
  if(rank>=11){
    gleam(g,-8,-9,p.w,2)
    rect(g,p.m,4,-22,2,2)
  }
  return g.canvas
}

// Rotate a single cached image about its grip. No fractional-pixel strokes
// are made at the attack angle, even with non-integer world zoom.
export function handWeapon(g:Brush,gear:Weapon,rank:number,id?:Blade,pose:Pose='idle') {
  const key=(id??gear)+'/'+rank+'/'+(gear==='bow'?pose:'')
  let tile=art.get(key)
  if(!tile)art.set(key,tile=make(gear,id,rank,pose))
  g.drawImage(tile,-25,-32)
}

export function weaponIcon(gear:Weapon,rank:number,id?:Blade) {
  const key=(id??gear)+'/'+rank
  let src=icons.get(key)
  if(!src){
    const g=canvas(44,44)
    if(gear==='bow'){
      g.translate(22,22)
      g.scale(1.25,1.25)
      handWeapon(g,gear,rank,id)
    }else if (gear==='axes'){
      for(const dir of [-1,1]){
        g.save();g.translate(22+dir*4,29);g.rotate(dir*.58)
        handWeapon(g,gear,rank,id)
        g.restore()
      }
    }else{
      g.translate(15,29);g.rotate(.74)
      if(gear==='sword' && !id && rank<5)g.scale(1.35,1.35)
      handWeapon(g,gear,rank,id)
    }
    src=g.canvas.toDataURL()
    icons.set(key,src)
  }
  return `<img alt="" draggable="false" data-level="${rank+1}" src="${src}">`
}
