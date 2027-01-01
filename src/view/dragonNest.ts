import { oval, rect, stamp, type Brush } from './art'
import { dragonPassenger } from './beastArt'
import type { WildheartView } from '../game/wildheart'
import type { Side } from '../game/model'
import { playerColor } from './playerColors'
import { say } from './insight'

const ink='#221832',sun='#ffcd44',ivory='#fffac2'
export function saddle(g:Brush,time:number,temper:WildheartView['temper'],mounted:boolean,scale=1.91,attack=false,
  seat?:Side,look?:number){
  const dye=seat===undefined?undefined:playerColor(seat)
  const a=dye?.base??(temper==='guardian'?'#ff9d46':temper==='tempest'?'#bb8dff':'#67ffa9')
  g.save()
  g.translate(-3,-24)
  oval(g,ink,0,3,9,4)
  oval(g,'#87304c',0,2,8,3)
  for(const x of [-7,6]){
    rect(g,ink,x-1,0,4,9);rect(g,sun,x,0,2,9)
  }
  for(let i=0;i<16;i++){
    const y=Math.round(3*Math.sin(i*.36+time*.15))+(mounted?-7:0)
    const height=(dye?9:6)-i/6
    rect(g,ink,-5-i,y,2,height)
    rect(g,i<3?sun:a,-5-i,y+1,2,height-2)
    if(dye)rect(g,dye.light,-5-i,y+1,2,1)
  }
  if(mounted){
    dragonPassenger(g,0,Math.floor(time/4)&7,attack,scale,'hero',seat,look)
  }
  g.restore()
}

export function temperName(temper:WildheartView['temper']){
  return temper==='guardian'?say('Guardian','守护者'):temper==='tempest'?say('Tempest','风暴'):say('Hunter','猎手')
}

export function hoard(g:Brush,time:number){
  g.save()
  g.scale(1.6,1.6)
  oval(g,'#36243c66',0,1,31,10)
  for(let i=0;i<103;i++){
    const x=Math.sin(i*2.34)*(7+(i%16))
    const y=Math.cos(i*1.6)*5-(23-Math.abs(x))*(i%9)/14
    rect(g,i%3?ink:'#aa471e',x-3,y-2,6,4)
    rect(g,i%4?sun:'#ffa01b',x-2,y-2,5,3)
    rect(g,i%3?ivory:'#ffe385',x-2,y-2,3,1)
  }
  stamp(g,[
    '....ww.....','....ww.....','...#bw#....','...#bw#....',
    '...#bw#....','...#bw#....','...#bw#....','...#bw#....',
    '...#bw#....','...#bw#....','#yyybwyyy#.','...#yy#....',
    '....##.....','....yy.....',
  ],6,-23,{'#':ink,b:'#64e3ff',y:sun,w:ivory})
  for(let i=0;i<8;i++){
    const x=Math.round(20*Math.cos(2*i)), y=-5-Math.round(7*Math.sin(4*i))
    oval(g,ink,x,y,3,3)
    rect(g,i%2?'#fa4976':'#28dfde',x-2,y-2,4,4)
    rect(g,ivory,x-1,y-2,2,2)
    const r=Math.max(0,Math.sin(i*8+time*.11)*5-1)
    rect(g,ivory,x-r,y,2*r,1);rect(g,ivory,x,y-r,1,2*r)
  }
  g.restore()
}
