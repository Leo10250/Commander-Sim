import { Texture } from 'pixi.js'
import { canvas, oval, rect, stamp } from './art'

// The gait, pennants, ears, lanterns and trunk share an eight-frame cycle.
// Each pose is rasterized once, including the little garrison on the deck.
const textures:Texture[]=[]
const colors={
  k:'#19152c',z:'#2a203c',s:'#44334f',p:'#674a63',l:'#896079',h:'#bc8190',
  a:'#733531',t:'#b35331',r:'#b11f34',f:'#ed4834',o:'#ff8b2a',y:'#ffcb47',w:'#fff7bc',
  i:'#8a5070',b:'#c99473',c:'#ffe1a1',g:'#76a23f',v:'#bbeb50',e:'#f8f9ec'
}
export function walkingCity(tick:number,slam:boolean,reduced:boolean){
  const step=reduced?0:Math.floor(tick/6)%8,index=step+(slam?8:0)
  if(textures[index])return textures[index]
  const g=canvas(96,88)
  const angle=step*Math.PI/4, lift=slam?-2:Math.round(Math.sin(angle*2)*.85)
  const box=(ink:keyof typeof colors,x:number,y:number,w:number,h:number)=>rect(g,colors[ink],x,y,w,h)
  const disk=(ink:keyof typeof colors,x:number,y:number,w:number,h:number)=>oval(g,colors[ink],x,y,w,h)
  oval(g,'#3a152757',42,65,36,4)
  oval(g,'#22183172',40,65,29,3)
  for(const [i,x] of [26,50,16,41].entries()) {
    const phase=angle+[0,Math.PI,Math.PI,0][i], y=(i<2?62:66)-Math.max(0,Math.round(Math.sin(phase)*3))+(slam&&i%2?-4:0)
    const dx=Math.round(3*Math.cos(phase))
    for(let j=0;j<16;j++){
      const u=x+Math.round(dx*j/15)
      box('k',u-1,y-16+j,11,2);box(i<2?'z':'s',u,y-16+j,9,1)
      if(i>1)box('p',u+5,y-16+j,3,1)
    }
    const u=x+dx
    box('k',u-1,y-5,12,6);box('a',u,y-7,9,4);box('y',u,y-7,10,1)
    box('t',u+1,y-6,8,2);box('w',u+7,y-6,1,1)
    for(let j=0;j<3;j++)box(i<2?'b':'c',u+3*j+2,y-2,2,2)
  }
  g.save();g.translate(0,lift)
  for(let j=0;j<17;j++){
    const x=11-Math.round(j/5)-Math.round(Math.cos(angle)*j/6)
    box('k',x,39+j,3,2);box(j<13?'l':'z',x+1,39+j,1,1)
    if(j===16)disk('k',x+1,55,2,3)
  }
  disk('k',36,43,27,15);disk('s',36,42,26,14);disk('p',36,40,25,12)
  disk('l',36,37,22,8)
  for(let j=0;j<20;j++){
    const x=12+2*j, y=49+(j*13%7)
    box('s',x,y-5,2,5);box('z',x,y,2,4);box('k',x,y+4,1,2)
  }
  // Embroidered caparison and gold bells.
  box('k',15,32,33,17);box('a',16,33,31,15);box('r',17,34,29,13)
  for(const x of [17,24,31,38]){
    box('t',x,39,7,9);box('r',x+1,39,5,9)
    stamp(g,['kkkykkk','kyyoyyk','.koyok.','..kyk..','...k...','..kyk..','..kwk..'],x,44,colors)
  }
  stamp(g,['kkkyykkkkk','kyywwykkky','.kywcykkyk','..kkccyk..','...kyyk...','..kyyyyk..','.kyykkcyk.','kyykkkkyyk','kykkkkkkyk'],25,36,colors)
  g.save();g.translate(0,slam?-3:0)
  disk('k',59,40,15,13);disk('p',59,40,14,12);disk('l',61,39,12,10)
  // Curl the trunk up when the beast rears.
  for(let i=0;i<=27;i++){
    const a=i/27
    const x=68+Math.round(13*a*a+2*a*Math.sin(angle)),y=42+Math.round(18*Math.sin(a*2.05)-(slam?15:2)*a*a)
    disk('k',x,y,5-3*a,4-2*a);disk('p',x,y-1,4-3*a,3-2*a)
    box('l',x+1,y-2,2,1);if(i%4===1)box('s',x-2,y,4,1)
  }
  // Plated headpiece and a single bright eye.
  stamp(g,[
    '......kkkkkkkk......',
    '...kkkaatttyyykk....',
    '..kaattttyyyowyyk...',
    '.ktttttyykoywwoyyk..',
    'ktyyyyykaakywwykyyk.',
    'kyykkkaaaakoyyokkyyk',
    'kkkaaakkkaakooklpkky',
    '..kkkkpppkakykkpp...',
    '......ppplkaklpp....',
    '.....kkkkppkppp.....',
    '......kkkyykkkp.....',
    '.......kkwokklp.....',
    '....psppkkkkpl......',
  ],53,28,colors)
  const ear=45+(step===5||step===6?1:0)
  stamp(g,[
    '....kkkkkkkkk..','..kkpllllpplpk.','.kplhhhhllpppk.',
    'kplllpppppppsk.','klppppssssppsk.','kpppsssssssssk.',
    'kpppsszzsspsk..','kspsszzzsspsk..','ksssszzzssspk..',
    'ksssszzzsspk...','.ksszzzzspk....','.ksszzzzspk....',
    '..kszzzssk.....','..kzzzssk......','...kszsk.......',
    '....kkk........','.....kyk.......','....kywyk......','.....kyk.......'
  ],ear,33,colors)
  // Sweep the ivory to a sharp tip. The brass socket moves with the head.
  for(const paint of ['k','b','c','w'] as const)for(let i=0;i<=42;i++){
    const u=i/42
    const x=60+Math.round(Math.sin(u*1.38)*31), y=45+Math.round(Math.sin(u*Math.PI)*9)-Math.round(12*u**4)
    const w=Math.ceil(3.6*(1-u))
    if(paint==='k')disk(paint,x,y,w+1,w+1)
    if(paint==='b')disk(paint,x,y,w,w||1)
    if(paint==='c')disk(paint,x,y-1,Math.max(1,w-1),w||1)
    if(paint==='w')box(paint,x-1,y-w,2,1)
  }
  stamp(g,['..kkkyyyk...','..kyywwyykk.','..kyyoyoyyk.','...kkpppkkk.','...kkkkkkk..','...kwyrkk...','....kkk.....'],60,34,colors)
  stamp(g,['..kkkyk.','.kkyywk.','kkyyywkk','ktyyykk.','.kttkk..','..kk....'],57,41,colors)
  g.restore()
  // Ramparts. Every crenel is wide enough for one warrior.
  for(const [x,y,w] of [[12,21,10],[42,19,11],[23,14,17]]){
    box('k',x-1,y-1,w+2,32-y);box('a',x,y,w,31-y);box('t',x+1,y,2,30-y)
    for(let j=2;j<w-1;j+=5){
      box('k',x+j,y+3,3,5);box('o',x+j+1,y+4,1,3);box('w',x+j+1,y+5,1,1)
    }
    box('k',x-2,y-3,w+4,5);box('s',x-1,y-2,w+2,3);box('l',x-1,y-2,w+2,1)
    for(let j=-2;j<=w;j+=5){box('k',x+j,y-5,4,4);box('l',x+j+1,y-4,2,2)}
    box('y',x-1,y+1,w+2,1)
  }
  for(const [x,y] of [[16,13],[33,6],[50,11]]){
    box('k',x-1,y-5,2,14);box('y',x,y-5,1,13);box('w',x-1,y-5,2,1)
    for(let i=0;i<10;i++){
      const v=y-4+Math.round(Math.sin(angle+i*.45+x))
      box('k',x-1-i,v,1,7);box('r',x-1-i,v+1,1,5);box('f',x-1-i,v+1,1,1)
      if(i===4||i===5)box('w',x-1-i,v+2,1,3)
    }
  }
  for(const x of [10,21,33,45]) {
    box('k',x,24,1,6);box('c',x,23,1,2)
    stamp(g,['.kkk.','ksssk','ktytk','kvgvg','.kgk.'],x+2,24,colors)
  }
  box('k',9,29,48,7);box('a',10,30,46,4);box('o',10,30,46,1);box('y',11,34,44,1)
  for(let x=10;x<=55;x+=6){box('k',x,28,4,5);box('l',x+1,29,2,2);box('w',x+1,29,1,1)}
  g.restore()
  const texture=Texture.from(g.canvas)
  texture.source.scaleMode='nearest'
  return textures[index]=texture
}
