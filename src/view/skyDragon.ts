import { colors, darks, lights, oval, rect, stamp, type Brush, type Pose } from './art'
import { companyCloth } from './companyArt'
import type { Side } from '../game/model'

type Point=[number,number]
const outline='#180f2a', bone='#fff6bd', brass='#ffb334'
const skins={
  sapphire:['#22245e','#224cab','#2596e3','#6bf7fc','#40205a','#823374','#ee6688'],
  topaz:['#492735','#bd8118','#ffe42b','#fff69d','#683629','#ad6914','#efb414'],
  bronze:['#482537','#974c30','#df8742','#ffe1a4','#622f30','#8c4332','#efa053'],
  ruby:['#551733','#ad233f','#f14a37','#ff9c52','#41214e','#94356a','#ff7d66'],
  coal:['#251d40','#46346d','#8463a4','#e5baff','#81243a','#ed461d','#ffac28'],
  ember:['#371435','#912540','#e13331','#ffac43','#561535','#bc2332','#ff722c'],
  reef:['#17224a','#145977','#189f9b','#89f4c1','#273989','#1576bd','#52daf7'],
  violet:['#361b5a','#802f87','#c24499','#ffa1a1','#581f4f','#af3535','#ff9066'],
  wild:['#331743','#a3204a','#fa4c30','#ffce56','#6a1d4e','#ff912b','#ffe068'],
}

// Pixel strokes and filled sails use the same integer joints even at the
// bottom of a wingbeat. No canvas rotation or resampling at atlas size.
function between([x,y]:Point,[u,v]:Point,t:number):Point {
  return [Math.round(x+(u-x)*t),Math.round(y+(v-y)*t)]
}
function line(g:Brush,c:string,[x,y]:Point,[u,v]:Point,width=1) {
  const n=Math.max(1,Math.abs(u-x),Math.abs(v-y)), pad=width>>1
  for(let i=0;i<=n;i++)rect(g,c,x+(u-x)*i/n-pad,y+(v-y)*i/n-pad,width,width)
}
function fill(g:Brush,c:string,p:Point[]) {
  let lo=p[0][1],hi=lo
  for(const [,y] of p){lo=Math.min(lo,y);hi=Math.max(hi,y)}
  for(let y=lo;y<hi;y++){
    const xs:number[]=[]
    for(let i=0;i<p.length;i++){
      const [x1,y1]=p[i],[x2,y2]=p[(i+1)%p.length]
      if((y1>y)!==(y2>y))xs.push(Math.round(x1+(x2-x1)*(y-y1)/(y2-y1)))
    }
    xs.sort((a,b)=>a-b)
    for(let k=1;k<xs.length;k+=2)rect(g,c,xs[k-1],y,1+xs[k]-xs[k-1],1)
  }
}

export function skyDragon(g:Brush,id:string,s:Side,pose:Pose,frame:number,era:number,tier:number) {
  const wild=id==='drake', fire=id==='fireDrake', wyvern=id==='scout', rider=id==='mountedDragon'||wyvern
  const major=!wild&&!fire&&!wyvern
  const dye=wild||s?undefined:g.palette
  const company=dye===companyCloth[1]?skins.topaz:dye===companyCloth.neutral?skins.bronze:
    dye===companyCloth.enemy?skins.ruby:dye?skins.sapphire:undefined
  const [dark,mid,scale,glint,web,sail,rib]=company??(wild?skins.wild:fire?s?skins.ember:skins.coal:
    wyvern?s?skins.violet:skins.reef:s?skins.ruby:skins.sapphire)
  const membrane=dye?.[darks[0]]??sail,vein=dye===companyCloth.shared?dye[lights[0]]:dye?.[colors[0]]??rib
  const tint=s?'#ff5059':dye?.[colors[0]]??'#1785ff',light=s?'#ffc185':dye?.[lights[0]]??'#81f6ff'
  const p={'#':outline,d:dark,m:mid,c:scale,l:glint,b:brass,w:bone,h:'#af522c',r:'#711730',f:'#ff5920',a:tint,t:light}
  const beat=frame*Math.PI/4
  const hurt=pose==='recoil', wind=pose==='lift', bite=pose==='cut'||pose==='bash', run=pose==='sprint'
  const drop=hurt ? 1 : run ? .38 : (1-Math.cos(beat))*.5
  const y= -18 + Math.round(1.8*Math.sin(beat+.4)) + (hurt?6:wind?-2:bite?2:0)
  const hx=bite?12:wind?7:wyvern?12:fire?8:10, hy=y-(hurt?4:wind?14:bite?4:wyvern?4:fire?7:9)+Math.round(Math.sin(beat-.55))
  const shoot=fire||wild
  oval(g,'#17233352',0,0,17-Math.round(drop*3),4)
  oval(g,'#1723333a',0,0,10,2)

  // Fingers trail the wrist. Each web curves back between its two ribs
  // with a darker fold near the body and light catching the edge.
  const lag=run ? .48 : drop-.13*Math.sin(beat)
  const wing=(far:boolean)=>{
    const shoulder:Point=far?[2,y-3]:[-3,y-1]
    const elbow:Point=far?[-1,y-10+Math.round(9*drop)]:[-10,y-10+Math.round(12*drop)]
    const wrist:Point=far?[1+Math.round(6*drop),y-20+Math.round(16*drop)]:
      [-7-Math.round((wyvern?10:6)*drop),y-(wyvern?18:20)+Math.round((fire?18:22)*drop)]
    const tip=(x:number,up:number,dx:number,down:number):Point=>
      [x+Math.round(dx*lag),y+Math.round((up+down)*lag-up)]
    const ends:Point[]=far?[
      tip(9,27,2,-4),tip(11,17,2,0),tip(9,8,0,2),shoulder,
    ]:wyvern?[
      tip(-32,15,0,8),tip(-25,5,1,14),tip(-17,-2,3,16),shoulder,
    ]:fire?[
      tip(-23,24,-4,7),tip(-25,13,2,14),tip(-21,4,4,16),tip(-14,-1,4,13),shoulder,
    ]:[
      tip(-30,20,-1,7),tip(-27,11,2,14),tip(-23,3,5,17),tip(-15,-1,5,15),shoulder,
    ]
    const lead=ends[0], arch=between(wrist,lead,.45)
    arch[1]-=Math.round((far?1:5)*(1-drop))
    fill(g,far?web:membrane,[lead,arch,wrist])
    fill(g,web,[wrist,elbow,shoulder])
    for(let j=1;j<ends.length;j++){
      const a=ends[j-1],b=ends[j]
      const cut=between(between(a,b,.55),wrist,j===ends.length-1 ? .08 : .18)
      fill(g,membrane,[wrist,a,cut,b])
      fill(g,web,[wrist,between(a,cut,far ? .35 : .86),cut,b])
      if(!far)fill(g,vein,[between(wrist,a,.25),a,between(a,cut,.7)])
      line(g,outline,a,cut);line(g,outline,cut,b)
    }
    for(let j=1;j<ends.length-1;j++){
      const end=ends[j]
      line(g,outline,wrist,end,2)
      line(g,far?dark:mid,wrist,end)
      if(!far)line(g,scale,between(wrist,end,.58),end)
    }
    const knuckle=between(wrist,arch,.55)
    if(!far)knuckle[1]-=Math.round(1.5*(1-drop))
    fill(g,web,[wrist,knuckle,arch])
    const bones=[lead,arch,knuckle,wrist,elbow,shoulder]
    for(const width of [4,2,1]){
      const tone=width===4 ? outline : width===2 ? (far?mid:scale) : (far?scale:glint)
      for(let i=1;i<bones.length;i++){
        const [x1,y1]=bones[i-1],[x2,y2]=bones[i],dy=width===1?-1:0
        line(g,tone,[x1,y1+dy],[x2,y2+dy],width)
      }
    }
    if(far)return
    const [x,v]=wrist
    stamp(g,['...##','..#w#','.#wb#','#lbh#','#ccm#','.dm#.'],x-2,v-5,p)
    for(let i=0;i<ends.length-1;i++){
      const [u,z]=ends[i]
      if(fire){
        stamp(g,[(frame+i)%2?'..b..':'.f...','..bf.','.fwb.','.fbf.','..#..'],u-2,z-4,p)
      }else if(wild||!i){
        stamp(g,['##..','#wb#','.#h#'],u-1,z-1,p)
      }
    }
  }
  wing(true)

  // Draw a tapering tail in columns. Delay the curl towards the tip.
  const tail=(n:number):Point=>{
    const t=n/22
    const curl=wyvern?Math.sin(t*4.7)*8:fire?Math.sin(t*3.4)*8:Math.sin(t*3.9)*6
    return [-6-n,y+Math.round(3+curl+t*4*Math.sin(beat-4*t))]
  }
  for(const edge of [true,false])for(let n=0;n<=22;n++){
    const [x,v]=tail(n), r=5-Math.round(n*4/22)
    if(edge)rect(g,outline,x-1,v-r-1,3,2*r+3)
    else{
      rect(g,dark,x,v-r,1,2*r+1)
      rect(g,mid,x,v-r,1,Math.round(1.5*r))
      rect(g,scale,x,v-r,1,1+(r>>1))
      if(n%4===1)stamp(g,['##.','#b#','.hc'],x-1,v-r-2,p)
    }
  }
  const [tx,ty]=tail(22)
  stamp(g,wyvern?[
    '...####.','..#tttt#','.#tt####','#ta#....','#ta##...','.#aat##.','..#mma#.',
  ]:shoot?[
    '..b.....','..wb..f.','..fwbf..','f#bwwb#.','#fbwwbf#','.#ffbf#.','..##hh#.',
  ]:[
    '#.......','##...#..','#w###b#.','.#bwwb#.','.#hbbc##','..##cmmd','....##d#',
  ],tx-4,ty-5,p)

  function claw(x:number,back:boolean,far:boolean){
    const v=y+(far?3:5),dx=back?-3:bite?4:0
    const tuck=wind||bite?0:Math.round(Math.sin(beat+(back?0:.6)))
    const root:Point=[x,v-3],elbow:Point=[x+(back?1:-3)+dx,v+2]
    const tip:Point=[x+(back?-3:1)+dx-tuck,v+(wind?4:bite?9:7)-Number(far)-tuck]
    for(const edge of [true,false]){
      const tone=edge?outline:far?dark:mid
      line(g,tone,root,elbow,edge?6:4)
      line(g,tone,elbow,tip,edge?4:2)
    }
    if(!far){
      stamp(g,['.ccc.','clllc','cclcc','mmmcm','ddmm.'],x-3,v-4,p)
      line(g,scale,elbow,tip)
    }
    stamp(g,[
      '.####..','#mccm##','#dmmbb#','.#wb#w#','.#b#.#.','..#....',
    ],tip[0]-2,tip[1]-2,far?{...p,c:mid,m:dark,b:p.h,w:brass}:p)
  }
  claw(0,true,true)
  if(!wyvern)claw(11,false,true)
  stamp(g,[
    '.......##########......',
    '.....##llcccccllc##....',
    '...##cllccmcccccclc#...',
    '..#ccllcmcllcccccccm#..',
    '.#mcclccccccmmcclccmm#.',
    '.mccmccmmcccmcccccmmm#.',
    '.mmmmmcmmmccmmmmmmmmm#.',
    '.dmmmmmmcmmmmmmmmdddm#.',
    '..ddddmmmmmmdmdddbbbh#.',
    '...ddddddddhhbbhbbwwh#.',
    '....#hbbhbbbhwbbhbbh#..',
    '.....#hhbhbbhbbhhbh#...',
    '......##hhhbhhhh###....',
    '........########.......',
  ],-11,y-6,p)
  // Keep the plated underside on the outside of the neck bend.
  const neck=(t:number):Point=>[
    Math.round(4+hx*t),
    Math.round(y+(hy-y+1)*t-2*Math.sin(t*Math.PI)),
  ]
  for(const edge of [true,false])for(let i=0;i<=6;i++){
    const [x,v]=neck(i/6),r=i<2?6:5
    oval(g,edge?outline:mid,x,v,r+Number(edge),r+Number(edge))
    if(!edge)oval(g,scale,x-1,v-1,r-1,r-1)
  }
  const glow=wind||bite?bone:frame<4?brass:'#ff7521'
  const plates=fire?{...p,b:glow,h:'#bb3518',w:glow}:p
  for(let i=0;i<=5;i++){
    const [x,v]=neck(i/6)
    stamp(g,['.hhhhh#','hbbbwb#','bbwwb#.','hbbbh#.','..###..'],x,v+2,plates)
    if(i%2===1){
      stamp(g,['##..','#b#.','.#hc','..#c'],x-6,v-7,p)
      stamp(g,['.ll','clm','mm.'],x-3,v-2,p)
    }
  }
  if(!wyvern)claw(4,false,false)
  claw(-7,true,false)
  wing(false)
  if(rider) {
    const base=y-5
    if(!bite){
      // Keep the raised lance clear of the horns when the head lifts.
      const reach=wind?3:13
      line(g,outline,[0,base],[reach,base-19],3)
      line(g,brass,[0,base],[reach,base-19])
      stamp(g,['....##','...#w#','..#tw#','.#ttw#','.#aw#.','#at#..','.#b#..'],reach-2,base-24,p)
    }
    stamp(g,[
      '....#####.....','..##wwbbb##...','.#bbbh#wwtt#..','#bh###wttaa#..',
      '##...#taaad##.','.....#wwwwww#.','.....#md####..','.....#mdb#t#..',
      '....##ddbb##..','..##atbbaab##.','.#ttabwwbaaab#','#aadabbhb#bh#.',
      '###.#dddb###..','....#mmbba#...','....##ddd##...',
    ],-10,base-14,p)
  }
  if(!wild) {
    stamp(g,['.#####.','#ttaat#','#aabba#','.aadad#','..#dd#.','...##..'],0,y-3,p)
    if(tier||era>=2)stamp(g,['..#..','.#w#.','#wbw#','.#b#.','..#..'],2,y-4,p)
    if(tier)stamp(g,['.####.','#wtat#','#tbaa#','.#ah#.','..##..'],-4,y-3,p)
    if(tier>1)stamp(g,['#.......','#w##....','.#wb####','..#bbbw#','...#bh#.','....##..'],-7,y-7,p)
  }
  const open=bite||wind
  g.save()
  g.translate(hx,hy)
  // Far horn, articulated jaw and the cheek behind the near brow.
  stamp(g,[
    '#.........','##........','.#w##.....','.#bww##...','..#bbww##.',
    '...#hbbb#.','....#hbh#.','.....#hm#.',
  ],wild?-1:1,wild?-13:-12,p)
  if(open) {
    stamp(g,[
      '############.', '#hfffrhhhhd#.', '#hffffrrrhd#.', '.#hfffffffh#.',
      '.#mwbbbwwwb#.', '..#mmcbbbh#..', '...##dmhh#...', '.....####....',
    ],5,2,p)
    if(shoot)stamp(g,['....b....','..fwwwbf.','bbwwwwwbf','fbbbbbf..','..ff.....'],11,3,p)
  } else stamp(g,[
    '.############.', '#mcwbwwwwwbb#.', '.#mmcbbbbbb##.','..#mmwwwwwb#..','...##hhhhh#...','.....#####....',
  ],4,2,p)
  stamp(g,[
    '.......######.........',
    '...####lllllc##.......',
    '....#cclccclllc#...##.',
    '##..#mmclllcccm#..#w#.',
    '#l##cmmccccllcc###wb#.',
    '.#clccm######ccllllcc#',
    '..#mclcc#wwbb#ccc##mc#',
    '..#mcclcm#bw#mcmmmmm#.',
    '.#mcclccmd##dm######..',
    '#clcmmmccmm##ww##w#...',
    '##ddmmmmmdd#.#b#.#....',
    '..#mmd####....#.......',
    '.####.................',
  ],-4,-6,p)
  if(wyvern)stamp(g,[
    '###.........','.#t###......','..#ttt####..','...#taattt##',
    '....#daaaac#','.....##dmmc#',
  ],-7,-8,p)
  else if(fire)stamp(g,[
    '...b.....f...','...#b....fb..','#..#wb...#b..','#b.#fb#..#w#.',
    '.#wwffb##fb#.','..#hbbbfbbh#.','..#mhfffhmcc#','.#ffhmmccclc#',
  ],-5,-11,p)
  else {
    stamp(g,[
      '#..........','##.........','.#w#.......','.#ww##.....',
      '..#bww###..','...#bbwww##','....#hbbbc#','.....##hmm#',
    ],-5,wild?-11:-10,p)
    if(major)stamp(g,[
      '....#....','...#w#...','#..#b#.##','#b#wb##b#',
      '.#bwtbb#.','.#hbbbh#.','..#####..',
    ],4,-12,p)
    if(wild)stamp(g,['...###..','..#wb#..','.#bh##..','#bh##...','####....'],0,3,p)
  }
  if(hurt)rect(g,outline,4,0,5,2)
  if(wind&&shoot){
    rect(g,'#ff602a',16,2,5,5)
    rect(g,bone,17,1,2,6)
    rect(g,bone,15,4,6,2)
  }
  g.restore()
  if(rider&&bite){
    // Keep the lance in front of the drake's muzzle at full extension.
    line(g,outline,[0,y-2],[29,y+1],3)
    line(g,brass,[0,y-2],[29,y+1])
    stamp(g,['###...','#at##.','.#tw##','.#bbh#','..###.'],-2,y-5,p)
    stamp(g,['#t#........','#h########.','#ttwwwwwwt#','#taatttt##.','#t######...'],23,y-1,p)
  }
}
