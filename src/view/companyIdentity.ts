import type { Drill } from '../game/legion'
import { say } from '../i18n'
import { canvas, rect, stamp } from './art'

// The shield in Command and the standard carried in battle share a dye
// and an embroidered device. Neither depends on the current officer.
const ink='#201a35', brass='#ac552b', gold='#ffb831', light='#ffe184', white='#fffde4'
export const silk=[
  ['#122350','#174dc1','#47c5ff'],
  ['#092e3f','#078668','#5effc4'],
  ['#51133a','#c52e53','#ff8c5f'],
  ['#331856','#7125bd','#e89dff'],
].map(([d,c,h])=>({'#':ink,b:brass,g:gold,y:light,w:white,d,c,h}))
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

const orders:Drill[]=['iron','root','mountain','sky']
export function companyName(color:number){
  return [say('Iron Guard','铁卫军团'),say('Green Watch','绿荫卫队'),
    say('Mountain Guard','山岳卫队'),say('Star Hunters','猎星军团')][color]
}
export const companyHue=(color:number)=>silk[color].h

const badges:string[]=[]
export function companyBadge(color:number){
  if(badges[color])return badges[color]
  const g=canvas(25,25),p=silk[color]
  for(let y=0;y<25;y++){
    const edge=Math.max(0,y-13),w=12-Math.floor((edge+Math.max(0,edge-5)*2)/2)
    rect(g,ink,12-w,y,1+2*w,1)
    if(y===0||y===24)continue
    rect(g,y<3?light:gold,13-w,y,2*w-1,1)
    if(y<3||y>21)continue
    rect(g,p.d,14-w,y,2*w-3,1)
    if(y>=4&&y<21)rect(g,y===4?p.h:p.c,15-w,y,2*w-5,1)
  }
  const motif=crest[orders[color]]
  stamp(g,motif,6,8,{w:p.d,g:p.d,y:p.d})
  stamp(g,motif,6,6,p)
  return badges[color]=`<img class="company-badge" src="${g.canvas.toDataURL()}" width="25" height="25" alt="" draggable="false" style="vertical-align:middle;image-rendering:pixelated">`
}
