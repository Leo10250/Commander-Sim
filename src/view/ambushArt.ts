import { TILT, clamp } from '../game/model'
import type { WarCue } from '../game/war'
import { rect, stamp, type Brush } from './art'

const ink='#27172c', silver='#bbdae4', shine='#fff9cb', rust='#b26638'
const tau=Math.PI*2
const smoke=[
  '....####....',
  '..##hlld#...',
  '.#hhlllld##.',
  '#hhlllllldd#',
  '#hllllllddd#',
  '#lllldldddd#',
  '.#ddddddd##.',
  '..##ddd##...',
  '....###.....',
]
const knife=['....######..','...#wwwwww#.','..#wsmmmmms#','.##s#######.','#gg#........','.##.........']
const iron={'#':ink,w:shine,m:silver,s:'#6a7292',g:'#ffbd47'}

function gleam(g:Brush,x:number,y:number,r:number,color:string) {
  rect(g,color,x-r,y-1,2*r+1,3)
  rect(g,color,x-1,y-r,3,2*r+1)
  rect(g,shine,x-1,y-1,3,3)
}

function screen(g:Brush,c:WarCue,t:number,quiet:boolean) {
  const p=c.ally ? {'#':'#17304a',h:'#b3f3ff',l:'#709abd',d:'#43567b'} :
    {'#':'#341831',h:'#ffbe93',l:'#ac7084',d:'#644165'}
  const spread=quiet ? .48 : 1-(1-t)**3
  // Leave an opening at ground level for the metal glint behind the runner.
  for(let i=0;i<(quiet?3:8);i++){
    const a=i*2.4, x=Math.cos(a)*spread*34, y=-13-(.5+Math.sin(a)*.5)*spread*28
    const size=Math.max(1,Math.round((3+i%3)*(1-Math.abs(spread-.64))))
    g.save()
    g.globalAlpha*=(quiet ? .35 : .84)*(1-t*t)
    g.translate(Math.round(x),Math.round(y))
    g.scale(size,size)
    stamp(g,smoke,-6,-4,p)
    g.restore()
  }
  if(quiet)return
  const dir=Math.atan2((c.ty-c.y)*TILT,c.tx-c.x)
  g.rotate(dir)
  g.globalAlpha*=1-t
  for(let j=0;j<7;j++){
    const x=spread*(15+j*10), y=Math.sin(j*3.7)*15
    rect(g,p.d,x-8,y,16,4)
    rect(g,p.h,x,y,6,2)
  }
}

// Seen edge-on among the tracks, then fully open as the pressure plate
// sinks. Two rows of teeth snap shut on the same frame as the hit test.
function jaws(g:Brush,opening:number,color:string) {
  rect(g,ink,-9,-3,18,8)
  rect(g,rust,-7,-1,14,5)
  rect(g,color,-4,-2,8,4)
  rect(g,shine,-2,-2,4,1)
  for (const side of [-1,1]) {
    for (let j=-3;j<=3;j++) {
      const y=side*(3+opening*(16-j*j)), x=6*j
      rect(g,ink,x-4,y-3,8,7)
      rect(g,'#61607a',x-3,y-2,7,4)
      rect(g,silver,x-3,y-2,7,2)
      rect(g,ink,x-2,y-side*5-2,5,5)
      rect(g,silver,x-1,y-side*5-2,3,4)
      rect(g,shine,x-1,y-side*7,2,2)
    }
    rect(g,ink,21*side-4,-5,8,10)
    rect(g,rust,21*side-3,-3,6,6)
    rect(g,shine,21*side-2,-2,3,2)
  }
}

export function ambushArt(g:Brush,c:WarCue,t:number,quiet:boolean) {
  const dx=c.tx-c.x, dy=(c.ty-c.y)*TILT
  const color=c.ally?'#63f9e3':'#ff5636', light=c.ally?'#b2faff':'#ffc64d'
  switch(c.kind) {
    case 'raidSmoke':
      screen(g,c,t,quiet)
      break
    case 'raidTeeth': {
      for(const side of [-1,1]){
        rect(g,ink,side*11-5,-1,10,4)
        rect(g,rust,side*11-4,0,8,2)
        rect(g,silver,side*9-1,-3,3,4)
      }
      rect(g,ink,-5,-4,10,8)
      rect(g,color,-3,-2,6,4)
      rect(g,light,-3,-3,6,2)
      if(quiet||t<.5)gleam(g,4,-4,quiet?4:Math.round(Math.sin(t*tau)*6),light)
      break
    }
    case 'raidTrigger':
      jaws(g,quiet?1:Math.min(1,.36+t*2),color)
      if(!quiet)g.globalAlpha*=.6+.4*Math.sin(Math.PI*t)
      for(let j=0;j<8;j++){
        g.rotate(Math.PI/4)
        rect(g,ink,25,-2,11,5)
        rect(g,color,26,-1,9,3)
        rect(g,shine,26,-1,5,2)
      }
      break
    case 'raidSnap': {
      const fade=clamp((1-t)*2,0,1)
      g.globalAlpha*=fade
      jaws(g,0,color)
      if(!quiet)for(let j=0;j<11;j++) {
        const angle=j*2.4, r=(14+(j%3)*8)*t
        rect(g,j%2?shine:light,r*Math.cos(angle),r*.6*Math.sin(angle)-Math.sin(t*Math.PI)*25,3,5)
      }
      break
    }
    case 'raidFlare': {
      const y=quiet?-38:-16-56*(1-(1-t)**3)
      g.globalAlpha*=Math.min(1,(1-t)*3)
      if(!quiet) for(let i=1;i<=8;i++)
        rect(g,i%2===0?light:color,Math.sin(i+t*11)*3,y+i*4,4,4)
      gleam(g,0,y,11,color)
      gleam(g,0,y,6,shine)
      for(const side of [-1,1]){
        g.save()
        g.translate(side*(quiet?12:12+t*32),y)
        g.scale(side,1)
        stamp(g,['...aa','.aaww','awww.','.aaww','...aa'],0,-2,{a:color,w:shine})
        g.restore()
      }
      break
    }
    case 'raidSlash': {
      const angle=Math.atan2(dy,dx)
      g.globalAlpha*=1-t*.8
      for(let i=0;i<15;i++) {
        const a=angle+(quiet?0:t-.5)+.8-i*.12
        const x=Math.cos(a)*32,y=Math.sin(a)*25-9
        rect(g,color,x-3,y-3,6,6)
        rect(g,i>7?light:shine,x-2,y-2,4,4)
      }
      break
    }
    case 'raidBullet':
    case 'raidArrow':
    case 'raidKnife': {
      const lift=c.kind==='raidArrow'&&!quiet?22:0
      g.translate(dx*t,dy*t-12-lift*Math.sin(Math.PI*t))
      g.rotate(Math.atan2(dy-Math.PI*lift*Math.cos(t*Math.PI),dx))
      if(c.kind==='raidBullet'){
        rect(g,ink,-23,-2,26,5)
        rect(g,light,-22,-1,20,3)
        rect(g,shine,-8,-1,10,3)
      }else if(c.kind==='raidKnife'){
        if(!quiet)g.rotate(t*tau)
        g.scale(1.5,1.5)
        stamp(g,knife,-6,-3,iron)
      }else{
        rect(g,ink,-23,-2,24,5)
        rect(g,light,-20,0,18,1)
        stamp(g,['a...','.aa.','..aa','.aa.','a...'],-24,-2,{a:color})
        stamp(g,['#....','#m##.','#hwm#','#m##.','#....'],-3,-2,{...iron,h:shine})
      }
      break
    }
  }
}
