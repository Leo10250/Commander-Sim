import { Texture } from 'pixi.js'
import type { FrontierTown } from '../game/frontier'
import { canvas, oval, rect, stamp } from './art'
import type { Draw } from './frontierLife'
import { districtPerson } from './starDistrict'

const wardrobe=new Map<string,Texture>()
// Feet meet the ground at three quarters of the sheet, as in FrontierLife.
function apprentice(era:1|2,staff:boolean,step:number){
  const key=era+'/'+staff+'/'+step
  let texture=wardrobe.get(key)
  if(texture)return texture
  const g=canvas(22,32)
  const colors={
    k:'#251f34',d:era===1?'#503478':'#25418a',m:era===1?'#9b63ce':'#298cd8',h:era===1?'#dbaaff':'#88ecff',
    w:'#fff6cf',g:'#f6b539',b:'#874832',s:staff?'#cd8159':'#ecab74',f:staff?'#ffce8d':'#ffdb9b',
    l:'#99d348',p:'#40965d',a:'#98f7fe',
  }
  oval(g,'#261b415f',11,24,7,2)
  const dx=[0,1,0,-1][step]
  for(const d of [-1,1])rect(g,colors.k,9+d*(2+dx),21,3,3)
  const y=step%2===0?1:0
  stamp(g,[
    '.....kkk......',
    '....kmmdk.....',
    '...khmmmdk....',
    '..khmmmmddk...',
    '..kgggggggk...',
    'kkmmmmmmmmmdkk',
    '.kkddddddddkk.',
    '...kwwsffsfk..',
    '...kwwsfkfk...',
    '...kwwsffsfk..',
    '..kmdwggggk...',
    '..khdmwdgdmk..',
    '..kmdmwdgdmk..',
    '..ksddwdgdkk..',
    '.kmdggggggk...',
    '.kmmdmwdhdmk..',
    'khmmdmwdhdmk..',
    'kmmmddwdhddk..',
    'kgggggggggggk.',
    '.kkkkkkkkkkk..',
  ],3,2+y,colors)
  if(staff)stamp(g,[
    '..k..','.kak.','khwak','.kak.','kgggk','..b..','..b..','..b..',
    '.ksk.','.kfk.','..b..','..b..','..b..','..b..','..k..',
  ],15,8+y,colors)
  else stamp(g,[
    '..k..k..','.klklphk','kplplpk.','kggggggk','kbgggbbk','.kbbbbk.','..kkkk..',
  ],12,12+y,colors)
  texture=Texture.from(g.canvas)
  texture.source.scaleMode='nearest'
  wardrobe.set(key,texture)
  return texture
}

// Endpoints lie on the garden path, herb market, east ward and stone bridge.
const rounds=[
  [-108,0,-110,54], [103,17,139,35], [-32,-4,-73,21],
  [7,79,60,74], [21,0,54,17], [-68,71,-21,66],
  [114,-2,83,17], [-133,24,-150,21], [-7,33,-7,61],
]

export function starResidents(t:FrontierTown,era:1|2,tick:number,x:number,y:number,z:number,quiet:boolean,draw:Draw){
  if(t.danger||!t.population)return
  const n=Math.min(t.population,era===1?6:rounds.length)
  for(let i=0;i<n;i++){
    const [a,b,c,d]=rounds[i]
    const u=(i*.712+(quiet?0:tick/(277+i*9)))%2
    const fraction=Math.min(1,Math.min(u,2-u)*1.28)
    const step=quiet||fraction===1?0:Math.floor(tick/7+i)%4
    const citizen=districtPerson((i+(era===2?2:0))%4)
    const px=x+(a+(c-a)*fraction)*z*2,py=y+(b+(d-b)*fraction)*z*2
    draw(citizen??apprentice(era,i%2===1,step),px,py-(citizen?8+step%2:0)*z,
      citizen?z*40/citizen.height:z*1.55,1,(u<1)===(a>c))
  }
}
