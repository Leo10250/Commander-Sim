import { Texture } from 'pixi.js'
import type { Kind } from '../game/content'
import type { Drill, LegionSpark, LegionView } from '../game/legion'
import { clamp, TILT, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { canvas, oval, rect, stamp, type Brush, type Pose } from './art'

const ink='#201a35', brass='#ac552b', gold='#ffb831', light='#ffe184', white='#fffde4'
const silk=[
  ['#122350','#174dc1','#47c5ff'],
  ['#092e3f','#078668','#5effc4'],
  ['#51133a','#c52e53','#ff8c5f'],
  ['#331856','#7125bd','#e89dff'],
].map(([d,c,h])=>({'#':ink,b:brass,g:gold,y:light,w:white,d,c,h}))
const hue:Record<Drill,string>={iron:'#ffb237',root:'#62ff91',sky:'#61efff',mountain:'#ffa080',oath:'#fff1a2'}
const both=[-1,1], tau=Math.PI*2
const sat=(t:number)=>clamp(t,0,1)
export const crest:Record<Drill,string[]>={
  iron:[
    'ww..wwwww..ww','ww..wwwww..ww','wwwwwwwwwwwww','yyyyyyyyyyyyy',
    '.wwwwwwwwwww.','.wwww...wwww.','.wwy.....yww.','..gy.....yg..',
    '...yg...gy...','....yyyyy....','......g......'
  ],
  root:[
    '......w......','.....www.....','.ww..wyw..ww.','.www..y..www.',
    '..yywwywwyy..','.....wyw.....','www...y...www','.yyww.y.wwyy.',
    '...gyyyyyg...','.....ywy.....','...ggg.ggg...'
  ],
  sky:[
    '......w......','w....www....w','www.wwwww.www','.yww..w..wwy.',
    '.wwyw.w.wyww.','..ywy.w.ywy..','..wwy.y.yww..','...gy.y.yg...',
    '.....ygy.....','....yy.yy....','....g...g....'
  ],
  mountain:[
    '......w......','.....www.....','.....wyw.....','..w.ww.ww.w..',
    '.wwwy...ywww.','.wy.w...w.yw.','wy..yw.wy..yw','w..yy...yy..w',
    '.ggy..g..ygg.','....gyyyg....','......g......'
  ],
  oath:[
    '......w......','.....www.....','.w...wyw...w.','.yw..wyw..wy.',
    '.yy..wyw..yy.','..gy.wyw.yg..','..yg..w..gy..','...yyyyyyy...',
    '..y..g.g..y..','......y......','.....gyg.....'
  ],
}

// Affix the collar and damaged enamel to the actual animated infantry
// sprite, so a soldier dragged through smoke or lifted by a drake keeps it.
const fittings=new Map<string,Texture>()
export function legionKit(l:LegionView,slot:number,kind:Kind,pose:Pose){
  const captain=l.captain===slot
  const shield=kind==='knight'||kind==='shield'||kind==='drakeGuard'||kind==='armored'
  const large=kind==='giant'
  const mounted=kind==='horseBow'||kind==='cavalry'||kind==='drakeKnight'||kind==='wolfRider'
  const up=pose==='guard'||pose==='lift', strike=pose==='cut'||pose==='bash'
  const key=[l.color,captain,large,mounted&&kind,shield&& (up?'up':strike?'cut':'down'),l.previous.length>0].join('/')
  const ready=fittings.get(key)
  if(ready)return ready
  const g=canvas(48,64),p=silk[l.color]
  g.translate(24,48)
  if(large)g.scale(1.33,1.33)
  if(mounted)g.translate(kind==='horseBow'?-7:-4,kind==='wolfRider'?-10:kind==='drakeKnight'?-11:-15)
  if(shield){
    // A chip through the lacquer, with a gold repair after succession.
    stamp(g,[
      'wwwwwy.yy','hccccd#bg','hcccy#bcc','cccywgbcd','dccygcccd','dcg#dccc.',
      '.ddbdccd.','..gdddd..','....g....',
    ],(up?-5:strike?0:-6)-3,up?-12:-10,{...p,b:l.previous.length?gold:brass})
  }else{
    stamp(g,['.#####..','#gyygg#.','#ghcdd#.','.cg###..','.dbb#...','..##....'],-11,-12,p)
  }
  if(captain){
    for(const d of both){
      g.save()
      g.scale(d,1)
      stamp(g,[
        '..........##','........##w#','......##www#','....##wwwym#','...#wwwyy##.',
        '..#wwyy##w#.','.#wyy##ww#.','#gy##wy##..','#g#yy##....','.###.......'
      ],3,-28,{...p,m:brass})
      g.restore()
    }
    stamp(g,[
      '......#......','.....#w#.....','....#wyw#....','####gyyyg####',
      'yygghwcwhggyy','ggbbghhhgbbgg','....#bgb#....','.....###.....'
    ],-6,-24,p)
  }
  const tex=Texture.from(g.canvas)
  tex.source.scaleMode='nearest'
  fittings.set(key,tex)
  return tex
}

// The first deed is the device on the field. Later honors hang as
// jewels from its hem. Both the town copy and the original use this bolt.
let bolt:{key:string;cloth:HTMLCanvasElement}|undefined
function embroidery(l:LegionView){
  const key=l.color+l.first+l.drills.join()+Math.min(l.previous.length,3)
  if(bolt?.key===key)return bolt.cloth
  const g=canvas(44,33),p=silk[l.color]
  for(let x=0;x<44;x++){
    const cut=Math.max(0,x-30)
    const stripe=x===3 || x===29
    for(const s of both){
      const len=13-cut
      const y=s===-1?1:14+cut
      rect(g,ink,x,y-1,1,len+2)
      if(len<2 || x===0)continue
      const crease=x<3 || x===8 || x===24 || x===25 || x>29
      rect(g,stripe?gold:crease?p.d:p.c,x,y,1,len)
      rect(g,s<0?light:gold,x,s<0?y:y+len-2,1,2)
      if(len>5 && !stripe)rect(g,s<0?p.h:ink,x,s<0?y+2:y+len-3,1,1)
    }
  }
  // Double the central embroidery vertically on selected rows to keep
  // the device readable against the folds at normal battle zoom.
  const motif=crest[l.first]
  for(let r=0;r<17;r++){
    const row=motif[Math.floor(r*motif.length/17)]
    for(let x=0;x<row.length;x++){
      const c=row[x]
      if(c==='.')continue
      const i=5+Math.round(x*1.75)
      rect(g,p.d,i,7+r,2,1)
      rect(g,c==='w'?white:c==='g'?gold:light,i,5+r,2,1)
    }
  }
  l.drills.forEach((d,i)=>{
    stamp(g,['#gyg#','#ywy#','#ygy#','.#g#.','..#..'],4+i*5,27,{...p,y:hue[d]})
  })
  for(let i=0;i<Math.min(l.previous.length,3);i++){
    stamp(g,['..#w','.#w.','#w..'],31+3*i,3,p)
  }
  bolt={key,cloth:g.canvas}
  return g.canvas
}

function glint(g:Brush,x:number,y:number,r:number,tone:string){
  rect(g,tone,x-r,y-1,2*r+1,3)
  rect(g,tone,x-1,y-r,3,r*2+1)
  rect(g,white,x-1,y-2,3,5)
  rect(g,white,x-2,y-1,5,3)
}

// Ripples travel down the swallowtails. Assemble at native pixel scale so
// fractional camera zoom can't cut hairline gaps through the fabric.
let fabric:Brush|undefined
export function standard(g:Brush,l:LegionView,time:number,raised:number,furled=false){
  const cloth=embroidery(l),p=silk[l.color]
  const pole=furled?43:63
  const q=fabric??=canvas(44,46)
  q.clearRect(0,0,44,46)
  for(let x=0;x<44;x++){
    const wave=Math.sin(time*.124-x*.19)+.46*Math.sin(time*.083-x*.34)
    const y=5+Math.round((.36+x*.04+Math.max(0,x-30)*.08)*wave)
    q.drawImage(cloth,x,0,1,33,x,y,1,33)
  }
  rect(g,ink,-2,-pole-4,5,pole)
  rect(g,brass,-1,-pole-4,3,pole-1)
  rect(g,light,-1,-pole-4,1,pole-1)
  for(let y=-pole;y< -12;y+=12)rect(g,gold,-1,y,3,3)
  const top=-pole+Math.round((1-raised)*23)
  for(const y of [top,top+24]){
    rect(g,ink,-4,y,9,5)
    rect(g,gold,-3,y+1,7,3)
    rect(g,white,-3,y+1,4,1)
  }
  const spread=(furled?.68:1)*(.25+.75*raised)
  g.save()
  g.translate(-1,top-5)
  g.scale(-spread,1)
  g.drawImage(q.canvas,0,0)
  g.restore()
  stamp(g,[
    '.....#.....','....#w#....','...#wyw#...','..#wygyg#..','..#wghgg#..',
    '#..#ygg#..#','#wg.#b#.gw#','.gyyywyyyg.','..#bbgbb#..','...#####...'
  ],-5,-pole-10,p)
  if(!furled && time%104<12)glint(g,0,-pole-6,6,gold)
}

export function legionTown(g:Brush,l:LegionView,rank:number,tick:number,quiet:boolean){
  g.save()
  g.translate(-[35,47,60,74,84][rank],19+rank*5)
  oval(g,'#29183269',0,1,19,6)
  stamp(g,['..#############..','.#wwwwwwwwwwwwy#.','#ggggggggggggggg#','#bbbbbbyyybbbbbb#',
    '#ddbbbywywbbbddd#','#ddddddgygdddddd#','#################'],-8,-6,silk[l.color])
  g.scale(1.14,1.14)
  standard(g,l,quiet?25:tick,1)
  g.restore()
}

let spirit:HTMLCanvasElement|undefined
function sentinel(){
  if(spirit)return spirit
  const q=canvas(31,37),p={'#':'#844224',b:'#dd7933',c:'#eea246',g:gold,y:light,w:white,d:'#955333'}
  // The slit of light through the helm is repeated on the shield.
  stamp(q,[
    '.......wwww....','....wwwyyyww...','..wwyyyggggw...','.wyyggg##gyw...',
    'wygg##...#yw...','w##..wwwwwwww..','...wwyyyyyyyyw.','...wyggggggyww.',
    '...wgggyyyyyyw.','...wy########w.','...wg#ww##www#.','...wg#########.',
    '....wgbygygy#..','.....wygggb#...','..wwwyywwwyywww','wwyyygyywygyggw',
    'wyggygggggggggw','yggygbbbcgygggw','ygbgcccbbbygggy','ygbgccccbbbyggy',
    'ygbcbbcbccgbygy','ygbcbccbcbygygy','ybbbcbccbcbyggy','ybbcbcbdccbybby',
    'gcbdbccbbcbgcby','gcbcbccbcbbbcby','gbdbccbcbdccbbg','bcbbdbbcbbddcbg',
    'ccbbd.bcb.bdcbb','.cbb..cb..bb.c.','.cb...bb...c...','..b...c........'
  ],2,2,p)
  rect(q,light,26,6,2,27)
  stamp(q,['..w..','..w..','.wyw.','.wyw.','wwygw','wygyw','.wyw.','..y..'],24,0,p)
  stamp(q,[
    '.wwwwwwwwwwwww.','wyygggggggggyyw','wybbbbbbbbbbbgy','wycwwwwwwwwwbgy',
    'wycyywwwwwyybgy','wycbgywwwygbbgy','wyccbywwwybbbgy','wyccbywwwybbbgy',
    'wyccbywwwybbbgy','wygbbywwwybbggy','.wygbgwwwgbgyy.','..wygbywybgyy..',
    '...wyggwggyy...','....wyygyyy....','......wyw......','.......y.......'
  ],9,15,p)
  spirit=q.canvas
  return spirit
}

const durations:Record<LegionSpark['kind'],number>={
  rise:68,fall:56,heir:78,learn:65,teach:73,rally:65,last:73,anchor:53,
}

function ripple(g:Brush,kind:'last'|'rally'|'anchor',age:number,quiet:boolean){
  const anchor=kind==='anchor',rally=kind==='rally'
  const extent=anchor?120:rally?224:173
  const progress=sat(age/28),r=quiet?extent:rally?Math.min(extent,14+age*5):extent*(1-(1-progress)**3)
  const count=anchor?14:rally?16:10
  g.save()
  g.globalAlpha*=sat((durations[kind]-age)/21)*sat(age/7)
  for(let i=0;i<74;i++){
    const a=tau*i/74,x=Math.cos(a)*r,y=Math.sin(a)*r*TILT
    rect(g,anchor?'#99463b':gold,x-3,y-1,7,3)
    rect(g,i%3?light:white,x-1,y-1,3,2)
  }
  for(let i=0;i<count;i++){
    const a=tau*i/count,dx=Math.cos(a),dy=Math.sin(a)
    g.save()
    g.translate(Math.round(dx*r),Math.round(dy*r*TILT))
    if(anchor){
      const height=quiet?10:Math.max(1,Math.round((10+7*(i%3))*Math.sin(age*Math.PI/durations.anchor)))
      rect(g,ink,-6,-height,13,height+2)
      rect(g,'#76506b',-4,-height,10,height)
      rect(g,'#ae7374',-4,-height,5,height)
      rect(g,light,-4,-height-2,9,4)
      rect(g,white,-3,-height-2,5,2)
      rect(g,gold,-2,-height*.72,2,Math.ceil(height*.6))
    }else{
      const bob=quiet?0:Math.round(3*Math.sin(i+age*.26))
      g.globalAlpha*=.78
      g.scale(dx<0?-1:1,1)
      g.drawImage(sentinel(),-15,-32+bob)
      if(!quiet)for(let n=0;n<3;n++){
        const t=(n*.37+age*.04+i*.17)%1
        rect(g,n===1?white:gold,9-12*t,-25+t*50,2,4)
      }
    }
    g.restore()
  }
  g.restore()
}

function spark(g:Brush,l:LegionView,c:LegionSpark,age:number,quiet:boolean){
  const {kind:k}=c
  if(k==='rally'||k==='last'||k==='anchor')return ripple(g,k,age,quiet)
  const t=sat(age/durations[k]),u=quiet?.74:1-(1-t)**3
  const color=hue[c.drill??l.first],fall=k==='fall',teach=k==='teach'
  g.globalAlpha*=sat((1-t)*4)
  if(k==='heir'){
    g.save()
    g.globalAlpha*=.65*(1-t)
    g.scale(1.55,1.55)
    g.drawImage(sentinel(),4,-23-u*20)
    g.restore()
  }
  if(!quiet){
    for(let i=0;i<(teach?48:23);i++){
      const a=i*2.4, r=(1-i%6*.09)*u*(teach?148:65)
      const x=Math.cos(a)*r,y=Math.sin(a)*r*TILT-(fall?24*(1-t):4*t*(1-t)*(26+i%8*9))
      if(i%7===0)glint(g,x,y,4,color)
      else rect(g,i%3?gold:color,x-1,y-2,2,5)
    }
    if(!fall && age<30){
      g.save()
      g.globalAlpha*=(1-age/30)*.28
      for(let n=-2;n<=2;n++){
        for(let i=0;i<28;i++)rect(g,n%2?light:color,n*i*.6-2,-i*4-7,5,5)
      }
      g.restore()
    }
  }
  if(k==='learn'||teach){
    g.save()
    g.translate(0,(teach?-80:-50)-u*44)
    g.scale(2,2)
    const motif=crest[c.drill??l.first]
    for(const d of both){
      stamp(g,motif,-6+d,-5,{y:ink,g:ink,w:ink})
      stamp(g,motif,-6,-5+d,{y:ink,g:ink,w:ink})
    }
    stamp(g,motif,-6,-5,{w:white,g:gold,y:color})
    g.restore()
  }
}

export function legionFX(g:Brush,f:Frame,l:LegionView,screen:(p:Vec)=>Vec,z:number,clock:number,quiet:boolean,
    carrier?:Vec,lift=0){
  const time=quiet?25:clock
  g.save()
  g.imageSmoothingEnabled=false
  for(const c of l.sparks){
    const age=clock-c.at
    if(age<0 || age>=durations[c.kind] || visibility(f,0,c)!==2)continue
    const p=screen(c)
    g.save()
    g.translate(Math.round(p.x),Math.round(p.y))
    g.scale(z,z)
    spark(g,l,c,age,quiet)
    g.restore()
  }
  const at=l.carried?carrier:l.fallen??carrier
  if(at){
    const p=screen(at)
    g.translate(Math.round(p.x),Math.round(p.y))
    g.scale(z,z)
    if(l.fallen && !l.carried){
      const stage=quiet?1:sat((clock-l.fallen.at)/18)
      oval(g,'#3620377b',-4,0,23,7)
      if(!quiet)for(let i=0;i<8;i++){
        const t=(i*.191+time/84)%1
        rect(g,i%2?light:gold,Math.cos(i*2.4)*17,-t*49,2,4)
      }
      g.save()
      g.rotate(-.47*stage)
      standard(g,l,time*.62,1-.38*stage,true)
      g.restore()
      stamp(g,[
        '...##########..','..#wwwyyyyygg#.','.#wwgggggggggb#','#wyggyyyyyyyyg#',
        '#ygbb##########','#ygb#ww###www#.','#gg###########.','.#byg#b#b#bg#..','..##########...'
      ],-5,-9,silk[l.color])
      glint(g,-20,-43,quiet?5:5+Math.sin(time*.15)*2,gold)
    }else{
      const raising=quiet?1:sat((clock-l.raised)/26),step=(l.carried?f.heroes[0]:f.armies[0][l.captain])?.moving&&!quiet
      const sway=step?Math.sin(time*.24):0
      g.translate(-14,Math.round(sway-lift)-2)
      g.rotate(-.038+sway*.04)
      standard(g,l,time,1-(1-raising)**3)
      stamp(g,['.#######..','#wyggbbg##','#ggbyyygg#','.####bbbb#','.....####.'],-2,-11,silk[l.color])
    }
  }
  g.restore()
}
