import { oval, rect, stamp, type Brush, type Pose } from './art'
import type { Side } from '../game/model'

type Point=[number,number]
const outline='#180f2a', bone='#fff6bd', brass='#ffb334'
const skins={
  sapphire:['#22245e','#224cab','#2596e3','#6bf7fc','#40205a','#823374','#ee6688'],
  ruby:['#551733','#ad233f','#f14a37','#ff9c52','#41214e','#94356a','#ff7d66'],
  coal:['#251d40','#46346d','#8463a4','#e5baff','#81243a','#ed461d','#ffac28'],
  ember:['#371435','#912540','#e13331','#ffac43','#561535','#bc2332','#ff722c'],
  reef:['#17224a','#145977','#189f9b','#89f4c1','#273989','#1576bd','#52daf7'],
  violet:['#361b5a','#802f87','#c24499','#ffa1a1','#581f4f','#af3535','#ff9066'],
  wild:['#331743','#a3204a','#fa4c30','#ffce56','#6a1d4e','#ff912b','#ffe068'],
}

// Pixel strokes and filled sails use the same integer joints even at the
// bottom of a wingbeat. No canvas rotation or resampling at atlas size.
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
  const [dark,mid,scale,glint,web,membrane,vein]=wild?skins.wild:fire?s?skins.ember:skins.coal:
    wyvern?s?skins.violet:skins.reef:s?skins.ruby:skins.sapphire
  const tint=s?'#ff5059':'#1785ff',light=s?'#ffc185':'#81f6ff'
  const p={'#':outline,d:dark,m:mid,c:scale,l:glint,b:brass,w:bone,h:'#b35128',f:'#ff5920',a:tint,t:light}
  const beat=frame*Math.PI/4
  const hurt=pose==='recoil', wind=pose==='lift', bite=pose==='cut'||pose==='bash', run=pose==='sprint'
  const drop=hurt?1:run?.38:(1-Math.cos(beat))*.5
  const y= -18 + Math.round(1.8*Math.sin(beat+.4)) + (hurt?6:wind?-2:bite?2:0)
  const hx=bite?12:wind?7:wyvern?12:fire?8:10, hy=y-(hurt?4:wind?14:bite?4:wyvern?4:fire?7:9)+Math.round(Math.sin(beat-.55))
  const shoot=fire||wild
  oval(g,'#17233352',0,0,17-Math.round(drop*3),4)
  oval(g,'#1723333a',0,0,10,2)

  // The rear wing beats on the far side of the back. The nearer wing
  // sweeps toward the viewer and the fingers trail the wrist.
  const wing=(far:boolean)=>{
    const shoulder:Point=far?[1,y-3]:[-5,y-2]
    const f=drop, sweep=Math.round((wyvern?10:6)*f), bend=Math.round((fire?17:22)*f)
    const wrist:Point=far?[1+sweep,y-19+Math.round(14*f)]:[-7-sweep,y-19+bend]
    const lag=run?15:Math.round(31*drop-4*Math.sin(beat))
    const tip=(x:number,up:number,down:number):Point=>[x,Math.round(y-up+(up+down)*lag/31)]
    const ends:Point[]=far?[
      tip(9,24,-5),tip(12,14,-4),tip(11,8,0),[9,y+1],shoulder,
    ]:wyvern?[
      tip(-32,16,12),tip(-25,8,11),tip(-17,0,15),[-8,y+2],shoulder,
    ]:fire?[
      tip(-16,24,11),tip(-23,16,14),tip(-22,8,15),tip(-15,0,12),[-8,y+4],shoulder,
    ]:[
      tip(-26,23,5),tip(-29,15,13),tip(-25,6,18),tip(-16,0,16),[-9,y+4],shoulder,
    ]
    for(let j=1;j<ends.length;j++){
      const a=ends[j-1],b=ends[j]
      const ix=Math.round((a[0]*2+b[0]*2+wrist[0])/5),iy=Math.round((a[1]*2+b[1]*2+wrist[1])/5)
      const notch:Point=[ix,iy]
      fill(g,far?web:membrane,[wrist,a,notch,b])
      fill(g,far?dark:web,[wrist,notch,b])
      if(!far&&j<4)line(g,vein,[ix,iy-1],a)
      if(!far)fill(g,vein,[wrist,a,[ix-2,iy]])
      line(g,outline,a,notch);line(g,outline,notch,b)
    }
    ends.forEach((pt,i)=>{
      const spine=i===0||i===ends.length-1
      line(g,outline,wrist,pt,spine?4:2)
      line(g,far?mid:scale,wrist,pt,spine?2:1)
      if(spine)line(g,far?scale:wild?bone:glint,[wrist[0],wrist[1]-1],[pt[0],pt[1]-1])
      if(!far&&i<4)rect(g,bone,pt[0]-1,pt[1]-1,2,2)
      if(wild&&!far&&i<3)stamp(g,['..#..','.##..','#hw#.','.#bh#','..##.'],pt[0]-3,pt[1]-4,p)
      if(fire&&!far&&i<3){
        const flicker=(frame+i)%3
        rect(g,'#ff5912',pt[0]-1,pt[1]-3-flicker,2,3+flicker)
        rect(g,bone,pt[0],pt[1]-2,1,3)
      }
    })
    const [x,v]=wrist
    stamp(g,['..##.','.#w#.', '#wb#.','#bc##','.##m#'],x-2,v-4,p)
  }
  wing(true)

  // The tail counterbalances the head, with motion delayed toward its tip.
  const tail=(n:number):Point=>{
    const t=n/22
    const curl=wyvern?Math.sin(t*5)*10:fire?Math.sin(t*3.4)*9:Math.sin(t*4.2)*7
    return [-6-n,y+Math.round(3+curl+t*4*Math.sin(beat-4*t))]
  }
  for(const edge of [true,false])for(let n=0;n<=22;n++){
    const [x,v]=tail(n), r=4-Math.round(n*3/22)
    oval(g,edge?outline:mid,x,v,r+Number(edge),r+Number(edge))
    if(!edge){
      rect(g,scale,x-1,v-r,2,1)
      if(n%4===1)rect(g,brass,x,v-r-2,2,2)
    }
  }
  const [tx,ty]=tail(22)
  stamp(g,wyvern?['.####...','#httt##.','#t#..#t#','.#...#a#','.....#a#','....#am#','....#am#']:shoot?['..w...','..wb..','.#fbb.','#bfwb#','#fbwf#','.#ff#.','..##..']:
    ['#......','##...#.','#wb##b#','#bbhl#.','.#bcm#.','..###..'],tx-2,ty-4,p)

  function claw(x:number,back:boolean,far:boolean){
    const v=y+(far?3:5),dx=back?-3:bite?4:0
    const a:Point=[x,v-2],b:Point=[x+(back?2:-1)+dx,v+3]
    const tip:Point=[x+(back?-3:1)+dx,v+(wind?4:bite?9:7)-Number(far)]
    for(const edge of [true,false]){
      const tone=edge?outline:far?dark:scale
      line(g,tone,a,b,edge?5:3);line(g,tone,b,tip,edge?4:2)
    }
    stamp(g,['.####.','#mmmd#','#w#w#w','.##.#.'],tip[0]-2,tip[1]-1,p)
  }
  claw(-4,true,true)
  if(!wyvern)claw(7,false,true)
  oval(g,outline,0,y,12,8)
  oval(g,mid,0,y,11,7)
  oval(g,scale,1,y-2,10,4)
  oval(g,'#cb7035',1,y+3,8,3)
  rect(g,brass,-6,y+2,13,2)
  for(let i=-5;i<9;i+=3)rect(g,'#974131',i,y+3,1,3)
  const neck=(i:number):Point=>[Math.round(6+(hx+3)*i/14),Math.round(y+(hy-y)*i/14-2*Math.sin(i*.23))]
  for(const edge of [true,false])for(let i=0;i<=14;i++){
    const [x,v]=neck(i)
    oval(g,edge?outline:scale,x,v,edge?6:5,edge?6:5)
    if(!edge){
      rect(g,i%3===0?'#c0592b':brass,x+1,v+2,3,4)
      rect(g,glint,x-2,v-4,2,2)
    }
  }
  for(let i=0;i<3;i++){
    const [x,v]=neck(i*3+2)
    stamp(g,['#...','#b#.','.#hc','..#m'],x-6,v-7,p)
    rect(g,i%2?mid:dark,x-1,v,2,1)
    rect(g,glint,x,v-1,2,1)
  }
  if(fire){
    const glow=wind||bite?'#fffbac':frame<4?'#ffbd2c':'#ff7521'
    for(let i=0;i<4;i++){
      rect(g,'#a52629',6+i,y+6-i*3,6,3)
      rect(g,glow,7+i,y+6-i*3,5,2)
    }
  }
  if(!wyvern)claw(6,false,false)
  claw(-7,true,false)
  wing(false)
  // One strong silhouette cue per species: the storm lance and pilot,
  // the great dragon's crown, or a burning frill and furnace throat.
  if(rider) {
    const base=y-5
    if(!bite){
      line(g,outline,[0,base],[19,base-12],3)
      line(g,brass,[0,base],[19,base-12])
      stamp(g,['...#ttw#','..#ttw#.','.#tww#..','#ww##...'],16,base-15,p)
    }
    stamp(g,[
      '...#####......','..#wwbbb##....','.#bbbbh#tt#...','#b#..#ttta#...','....#waaaa#...',
      '....#ddddd##..','....#wt#tt#...','.....#ddb#....','...##baab##...','..#ttbaatab#..',
      '.#taabbbaab#..','#aa##dddb##...','###..#bba#....','.....#ddd#....',
    ],-9,base-13,p)
  }
  if(!wild) {
    stamp(g,['.#####.','#ttaat#','#aabba#','.aadad#','..#dd#.','...##..'],0,y-3,p)
    if(tier||era>=2)stamp(g,['..#..','.#w#.','#wbw#','.#b#.','..#..'],2,y-4,p)
  }
  const open=bite||wind
  g.save()
  g.translate(hx,hy)
  if(shoot){
    stamp(g,['#....#....','##...##...','#b#..#w#..','.#fh##b#..','..#fbbhf#.','.##hffhm#.','#bbfhmmmmm','.#hffmmmmm'], -6,-10,p)
  }
  stamp(g,['.#########.....','#mmbbbdddd###..','.#bbwwbbbwwbb#.','..#hhbbbhhh##..','...########....'],4,open?6:3,p)
  if(open){
    rect(g,outline,6,3,10,4)
    rect(g,'#ff5125',7,4,9,3)
    rect(g,bone,8,4,6,2)
    if(bite&&shoot)stamp(g,['....#f.','..bbf..','bfwwbff','bbwbff.','hffbf..'],12,3,p)
  }
  stamp(g,[
    '#........#..........','##...#..#w#.........','#wb###b#wb#.........',
    '.#wbbhbbbh###.......','..#hhhcllclc#.......','.##mclllllcmm##.....',
    '#mmccddmcccccll###..','.#mcdd##dmmcccccll#.', '#mmmd#wwb#mcmm##cc#.',
    '.#dmm##bb#mccmmmmd#.', '#mcmmm####dddddd##..','.#dmcccmm##w##w#....',
    '..##mmdd#..#..#.....','....###.............',
  ],-2,-7,p)
  if(wild) {
    stamp(g,['#.....#...','##....##..','.#w#..#w#.','.#hw###hw#','..#hwb#bh#','...#hbbhh#','....#hhcc#','.....#cccm'],-5,-14,p)
    stamp(g,['...###..','..#hb#..','.#bh##..','#bh##...','####....'],1,4,p)
  }
  if(fire)stamp(g,['...#...#..','..#f#.#b#.','.#bf#.#wb#','#fwf##wf#.','#bbfbbfh#.','.#hfhhhm#.','..#hmmmmm.','...#mcmm..'],-4,-11,p)
  if(major)stamp(g,['..#...#...#','..##.#w#.##','..#b#wbw#b#','..#bbbtbbb#','..#hbbbbbh#','...#######.'],0,-10,p)
  if(wyvern)stamp(g,['#..##.....','#t#tt#....','.#aata###.','..#tttaaa#','...#tt###.','....##....'],-4,-8,p)
  if(hurt)rect(g,outline,4,1,4,2)
  if(wind&&shoot){
    rect(g,'#ff602a',16,2,5,5)
    rect(g,bone,17,1,2,6)
    rect(g,bone,15,4,6,2)
  }
  g.restore()
  if(rider&&bite){
    // Keep the lance in front of the drake's muzzle at full extension.
    line(g,outline,[0,y-5],[29,y+1],4)
    line(g,brass,[0,y-5],[29,y+1],2)
    stamp(g,['#t#........','#h########.','#ttwwwwwwt#','#taatttt##.','#t######...'],23,y-1,p)
  }
}
