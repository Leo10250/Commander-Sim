import {canvas,oval,rect,stamp,random,type Brush} from './art'
import {shaft,wagon} from './frontierPeople'

const ink='#151630',cream='#fff8ce',gold='#ffbf36'
const p={k:ink,w:cream,g:gold,b:'#914032',a:'#ee7830',f:'#ffae6a',s:'#7b82ae',i:'#d7ecff',
  d:'#153d85',m:'#1873e1',l:'#78e6ff',u:'#115061',t:'#16a4a1',h:'#7cf5d7',r:'#bd3452'}

function glow(g:Brush,x:number,y:number,size:number){
  const light=g.createRadialGradient(x,y,1,x,y,size)
  light.addColorStop(0,'#ffe4779e')
  light.addColorStop(.36,'#ffae3640')
  light.addColorStop(1,'#ff733000')
  g.fillStyle=light
  g.fillRect(x-size,y-size,size*2,size*2)
}
function star(g:Brush,x:number,y:number,r:number){
  rect(g,gold,x-r,y,r*2+1,1)
  rect(g,cream,x,y-r,1,r*2+1)
}

function valley(g:Brush){
  const r=random(842)
  const sky=g.createLinearGradient(0,0,0,68)
  sky.addColorStop(0,'#172055')
  sky.addColorStop(.45,'#6352a1')
  sky.addColorStop(.75,'#ee7888')
  sky.addColorStop(1,'#ffd578')
  g.fillStyle=sky
  g.fillRect(0,0,400,108)
  for(let i=0;i<114;i++)rect(g,'#ffedc388',r()*400,r()*34,1,1)
  oval(g,'#ffc6ad24',142,30,26,26)
  oval(g,'#ffd9ae26',142,30,21,21)
  oval(g,'#ffefb9',142,30,17,17)
  for(let i=0;i<35;i++){
    const x=r()*415-35,y=r()*28+16
    rect(g,'#ed869551',x,y,15+r()*48,2)
    rect(g,'#ffc58391',x-9,y+2,9+r()*21,1)
  }
  for(let j=0;j<2;j++)for(let x=0;x<400;x++){
    const y=49+j*10+7*Math.sin(x*.05+j)+Math.sin(x*.12)*2-Math.abs(186-x)*.14+r()*2
    rect(g,j?'#2c2552':'#654278',x,y,1,73-y)
    if(!j)rect(g,'#f19486',x,y,1,1)
  }
  for(let i=0;i<132;i++){
    const x=r()*400,h=9+r()*(12+Math.max(0,Math.abs(196-x)-88)*.41)
    for(let j=0;j<h;j++){
      const w=j*.22*(j%9<3?.62:1)
      rect(g,i%2?ink:'#272550',x-w,68-h+j,1+2*w,1)
    }
  }
  // Lamps in the houses on the far bank.
  for(let i=0;i<16;i++){
    const x=r()*400,y=58+r()*9
    rect(g,'#422543',x,y,13,14)
    for(let j=0;j<7;j++)rect(g,ink,x+6-j,y-6+j,j*2+2,1)
    for(const d of [2,8])rect(g,'#ffb64a',x+d,y+3,2,3)
  }
  rect(g,'#282354',0,71,400,37)
  for(let i=0;i<182;i++)rect(g,i%4?'#574286':'#f08b76',r()*400,71+r()*37,1+r()*21,1)
  for(let x=0;x<400;x++){
    const d=Math.abs(x-181)
    const height=d>67?28:6+22*(1-Math.sqrt(1-(d/67)**2))
    rect(g,ink,x,81,1,height)
    if(d<67)rect(g,'#966485',x,81+height,1,1)
  }
  rect(g,'#926158',0,74,400,10)
  rect(g,'#f89050',0,73,400,1)
  for(let i=0;i<127;i++)rect(g,i%4?'#603753':'#ffad55',r()*400,74+r()*10,r()*14,1)
  for(let x=0;x<400;x+=14){
    rect(g,'#52314d',x,85,12,3)
    rect(g,'#a55653',x,85,12,1)
  }
  for(const x of [123,250]){
    rect(g,ink,x-4,66,9,42)
    rect(g,'#894141',x-2,66,2,42)
    rect(g,gold,x-2,62,5,5)
    rect(g,cream,x-1,62,3,4)
    glow(g,x,64,11)
  }
  for(let i=0;i<186;i++){
    const x=i%2?r()*108:256+r()*144
    rect(g,ink,x,94+r()*12,2,17)
    rect(g,i%7?'#356077':'#fd8763',x,94+r()*10,2,2)
  }
}

function tower(g:Brush){
  g.save()
  g.translate(298,0)
  for(const side of [-1,1]){
    const x=side*24
    rect(g,ink,x-4,24,9,58)
    rect(g,'#894133',x-2,26,5,53)
    rect(g,'#ffb541',x-side*2,26,2,52)
    shaft(g,x,45,-side*13,-15,p.b)
    for(const y of [37,63,76])stamp(g,['kkkkkkkkk','kagggggbk','kbbbbbbbk','kkkkkkkkk'],x-4,y,p)
    rect(g,ink,x,9,1,18)
    stamp(g,['kkkkkkkkkkkkkk.','klllmmmmmmmmkk.','.kdmllddddkk...','..kmmmdddddkk..','...kkkkkkkkkkk.'],x,10,p)
    star(g,x,8,2)
  }
  rect(g,ink,-32,25,65,7)
  rect(g,'#b75332',-31,28,63,2)
  for(let i=0;i<21;i++){
    const w=2+Math.round(Math.pow(i/20,1.5)*33)
    rect(g,ink,-w-2,5+i,2*w+5,4)
    rect(g,i%5===4?p.u:p.t,-w,5+i,2*w+1,1)
    rect(g,p.u,0,5+i,w,1)
    rect(g,i%5===4?gold:p.h,-w,5+i,Math.min(w,4),1)
    rect(g,p.t,w-2,5+i,3,1)
  }
  rect(g,gold,-36,26,73,1)
  star(g,0,5,3)
  glow(g,0,47,58)
  // The broad flared lip, shadow and clapper keep the bell distinct
  // from the nearby shop roofs at the smallest lobby size.
  g.scale(2,2)
  stamp(g,[
    '......kkk......','.....kagak.....','....kkwwwkk....','...kwwggggak...',
    '...kwggggaak...','..kwgggggaabk..','..kwgggggaabk..','..kggggggaabk..',
    '..kaaggggaabk..','..kwwwwggggak..','.kwggggggggaak.','kwgggggggggaaak',
    'kwwwwwwwwgggggk','.kkbbbbbbbbbkk.','...kkkagakk....','......kkk......',
  ],-7,15,p)
  g.restore()
  star(g,287,43,3)
  for(const x of [280,316])for(let y=-9;y<=9;y++){
    rect(g,gold,x+Math.sign(x-298)*(3-y*y/22),49+y,1,1)
  }
}

function ruler(g:Brush){
  g.save()
  g.translate(79,84)
  g.scale(2,2)
  oval(g,'#24193499',-3,0,22,2)
  stamp(g,[
    '...........kkkkkk....','.........kklmmdmmk...','.......kklmmddkkdk...',
    '......kllmmddkdddk...','....kkmmmddkkddmdk...','...klmmddkkdddmdk....',
    '..kmmddkkdddmmdk.....','.kddkkddddmmddk......','kkkkkkkkkkkkkk.......',
  ],-23,-9,p)
  shaft(g,10,0,2,-14,'#acbeee')
  shaft(g,7,-11,8,1,gold)
  stamp(g,[
    '........k.........','...k...kwk...k....','...kwkkwgakkwk....','...kwggggggaak....',
    '...kwwgmmgggak....','...kaagllaaabk....','...ksiiiiiiisk....','...kskkkfffkkk....',
    '...ksiffkffkfk....','....kswfffffkk....','...kkkskkkkkk.....','..kiiigmmddkk.....',
    '.kiwiskkggssikk...','.kisskimmkkisskkk.','..kkkdsiigkkkkffk.','...kdksiggggkkkk..',
    '..ksikdmkkksik....','.ksiikdk..kiisk...','ksskkkdk..ksssk...','kkkkkkkk..kkkkkk..',
  ],-5,-20,p)
  stamp(g,['.kkk..','kwwik.','kiirik','.kirik','..kkk.'],-5,-7,p)
  g.restore()
  star(g,85,47,2)
}

function runner(g:Brush){
  g.save()
  g.translate(174,82)
  g.scale(2,2)
  oval(g,'#261931aa',0,0,10,1)
  stamp(g,[
    '....kkkkkk...........','...kwhhhhtkk.........','..khhtttttttk........',
    '..ktkkkktttuk........','..kkfkffkttuk........','..kffkffkttuk....kkkk',
    '..kfffffkttukkukkthhk','...kkkkkhhhttthhtukk.','...khhttttukkkttk....',
    'kkkhtkhiitukk.kk.....','kffkkthwttkk.........','.kk.ktgaakukkk.......',
    '...ktuuukkkibk.......','..ksukk....kk........','..kik................',
    '.kbsk................','kkkk.................',
  ],-7,-17,p)
  stamp(g,['..kkk..','.kgagk.','kgggggk','kbwwwbk','kbwwwbk','kgggggk','.kkkkk.'],-13,-12,p)
  g.restore()
  glow(g,155,65,23)
  star(g,154,66,3)
}

export function bellScene(){
  const g=canvas(400,108),r=random(626)
  valley(g)
  tower(g)
  g.save()
  g.translate(377,79)
  g.scale(-1,1)
  wagon(g,'trade',0,0)
  g.restore()
  for(const x of [340,355]){
    stamp(g,['..kkkkk..','.kgaaaak.','kgggggggk','.kfkfkfk.','.kfffffk.','..kkkkk..',
      '.khhttuk.','khkkkktuk','kkkkkkkkk','kagggggbk','kbabbabbk','kagggggbk','kkkkkkkkk','.kk...kk.'],x-4,67,p)
  }
  for(let x=150;x<279;x++){
    const t=(x-150)/129,y=67-t*17-Math.sin(t*Math.PI)*16
    rect(g,'#ff982537',x,y-4,1,10)
    rect(g,gold,x,y,1,2)
    rect(g,cream,x,y,1,1)
    if(x%9<6)rect(g,'#ffe5a7',x,y+5+Math.sin(t*11)*3,1,1)
    rect(g,x%2?gold:cream,x,y+r()*22-11,1,1)
  }
  for(const [x,y] of [[224,44],[263,47],[115,53],[200,49],[46,54],[346,41]])star(g,x,y,2)
  ruler(g)
  runner(g)
  return g.canvas.toDataURL()
}
