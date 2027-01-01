import {BANK, crossingWidth} from '../game/atlas'
import {obstaclesNear} from '../game/landscape'
import {wagonPosition} from '../game/frontier'
import type {Frame, Vec} from '../game/model'
import type {Watch} from '../game/patrol'
import {visibility} from '../game/vision'
import {oval, rect, stamp, type Brush} from './art'
import {wagonBanner} from './playerColors'
import {abandonedChest,brokenWheel,crew,memorial,protectedCrate,scene,shelter,trading} from './bridgeLife'

const colors={
  '#':'#19162e', a:'#126283', b:'#1ec4c0', c:'#87fdec',
  w:'#fffadb', g:'#ffd058', o:'#e5802e', r:'#ba4126',
  t:'#a95533', d:'#612d34', s:'#514961', m:'#987d80', h:'#ecbd88'
}
const merchant={...colors,a:'#984521',b:'#e58c21',c:'#ffda65'}
// Mara's white arrow flies over both the captain and her post.
const pennon=[
  '..#########..',
  '##ccbbbcbb###',
  '#bbbbbwwwwa##',
  '.#bbbbbwwwa##',
  '..#bbbwwawa##',
  '.#bbwwwbaaa##',
  '#aawwbaaaaa##',
  '###aaaa####..',
  '...####......',
]
const post=[
  '.......#...........',
  '......#w#..........',
  '.....#wgg#.........',
  '......#o#..........',
  '......#hd#.........',
  '......#ht#.........',
  '......#ht#.........',
  '......#td#.........',
  '......#ht#.........',
  '......#ht#.........',
  '......#td#.........',
  '.....#############.',
  '....#hggthhhhhhhtd#',
  '....#tootdttdtdtdd#',
  '.....#############.',
  '......#ht#td#..#...',
  '......#htdd#..#g#..',
  '......#htd#..#ogo#.',
  '......#ht#..#######',
  '......#td#...#msm#.',
  '......#ht#...#msm#.',
  '......#ht#...#msm#.',
  '.....#####..#######',
  '....#hhmmms#..#o#..',
  '....#mmssds#...#...',
  '..############.....',
  '.#hhhmshhmmsss#....',
  '.#mmss#mmssdss#....',
  '###############....',
]
const chest=[
  '....#########....',
  '..##gggwwgggo##..',
  '.#ggohggggohgo#..',
  '.#ogorrttrogor#..',
  '.#ogodrrrdogod#..',
  '.##############..',
  '.#wggg#www#ggg#..',
  '.#ooo#gwgwg#oo#..',
  '.#ogor#g#g#ogd#..',
  '.#ogodd###dogd#..',
  '.#oorrrrrrrood#..',
  '.##############..',
]

function glow(g:Brush,x:number,y:number,size:number){
  const light=g.createRadialGradient(x,y,0,x,y,size)
  light.addColorStop(0,'#fff991de')
  light.addColorStop(.52,'#ffb71c65')
  light.addColorStop(1,'#ff850000')
  g.fillStyle=light
  g.fillRect(x-size,y-size,size*2,size*2)
}

function watchPost(g:Brush,active:boolean,safe:boolean,trading:boolean,t:number){
  oval(g,'#16152d70',0,-1,13,3)
  stamp(g,post,-7,-29,colors)
  if(active)stamp(g,pennon,-13,-27+Math.round(Math.sin(t/15)),colors)
  if(safe){
    glow(g,8,-9,11+Math.sin(t/9))
    rect(g,colors.g,7,-10,3,3)
    rect(g,colors.w,8,-10,1,2)
  }
  if(trading){
    // The merchants leave a garland even after the company has gone home.
    rect(g,colors['#'],-15,-15,3,15)
    rect(g,colors.t,-14,-14,1,13)
    rect(g,colors.g,-14,-15,1,1)
    for(let i=0;i<15;i++){
      const y=-14+Math.round(3*Math.sin(i*Math.PI/14))
      rect(g,colors.d,-14+i,y,1,1)
      if(i%5===2){
        rect(g,colors['#'],i-16,y+1,5,3)
        rect(g,colors['#'],i-15,y+4,3,1)
        rect(g,i===7?colors.c:colors.g,i-15,y+1,3,2)
        rect(g,i===7?colors.b:colors.o,i-14,y+3,1,1)
      }
    }
    for(const x of [-10,9,12]){
      const y=x===9?-5:-3
      rect(g,'#346445',x,y,1,-y)
      rect(g,x===12?colors.g:colors.w,x-1,y,3,2)
      rect(g,colors.o,x,y,1,1)
    }
  }
}

type Screen=(p:Vec)=>Vec
function sparkle(g:Brush,x:number,y:number){
  rect(g,colors.g,x-2,y,5,1)
  rect(g,colors.g,x,y-3,1,7)
  rect(g,colors.w,x-1,y,3,1)
  rect(g,colors.w,x,y-1,1,3)
}

function aftermath(g:Brush,f:Frame,screen:Screen,z:number,w:Watch,t:number){
  if(visibility(f,0,w)!==2)return
  const beat=Math.floor(t/15)%4,active=w.ended===undefined
  const wounded=w.wounded!==undefined&&w.returned===undefined,fallen=w.duty==='lost'
  // Mara can return to your side. Leave votives for the rank and file.
  const losses=Math.min(5,Math.max(0,(w.casualties??0)-Number(w.wounded!==undefined)))
  const width=crossingWidth(w.y),h=screen(f.heroes[0])
  // Avoid the guild on the north approach and the original food stalls
  // on the south. Give a rider passing behind the scenery the foreground.
  const bank=(dx:number,dy:number,paint:()=>void)=>{
    const site={x:w.x+dx,y:w.y+dy}
    // Ridges sometimes run along the bank. Set the stall or tent at the
    // road's edge in those valleys, without changing the walkable terrain.
    if(obstaclesNear(site,54).some(o=>o.kind==='rock')){
      site.x=w.x+Math.sign(dx)*(BANK+235)
      site.y=w.y+(dy>0?width+13:-width+11)
    }
    if(visibility(f,0,site)!==2)return
    const p=screen(site)
    if(p.x< -80*z||p.x>g.canvas.width+80*z||p.y< -22*z||p.y>g.canvas.height+106*z)return
    g.save()
    if(Math.abs(h.x-p.x)<80*z&&h.y-p.y<40*z&&p.y-h.y<95*z)g.globalAlpha*=.34
    g.translate(Math.round(p.x),Math.round(p.y))
    g.scale(2*z,2*z)
    g.imageSmoothingEnabled=false
    paint()
    g.restore()
  }
  if(fallen||losses||wounded||w.safe!==undefined||w.duty==='hold'||w.notes.some(n=>n.kind==='hold')){
    bank(-BANK-192,-width-18,()=>{
      if(!fallen)watchPost(g,active,w.safe!==undefined,w.visits>0,t)
      if(fallen||losses||wounded)
        scene(g,'loss'+losses+fallen+wounded+beat,b=>memorial(b,losses,fallen,wounded,beat),2)
    })
  }
  if(w.families||w.raided){
    bank(-BANK-212,width+110,()=>{
      const count=Math.min(4,w.families??0)
      if(count)scene(g,'families'+count+beat,b=>shelter(b,count,beat),2)
      if(w.raided)brokenWheel(g,count?-30:0,4)
    })
  }
  if(w.visits||w.conclusion){
    bank(BANK+220,width+108,()=>{
      if(w.visits)scene(g,'trade'+(w.visits>1)+beat,b=>trading(b,w.visits>1,beat),2)
      if(w.conclusion==='recovered'){
        // A golden sign honours the recovery after the actual wagon has
        // moved on. Keep the stolen chest itself with its physical bearer.
        const x=w.visits?-5:0,y=w.visits?-48:-38
        if(!w.visits){
          oval(g,'#1d17396e',0,0,13,3)
          rect(g,colors['#'],-3,-33,6,34)
          rect(g,colors.t,-2,-32,4,32)
          rect(g,colors.h,-2,-32,1,31)
          stamp(g,post.slice(-4),-7,-4,colors)
          stamp(g,pennon,-14,-24,merchant)
        }
        glow(g,x,y+6,15+Math.sin(t/10))
        stamp(g,chest,x-8,y,colors)
        sparkle(g,x-9,y+beat)
        sparkle(g,x+9,y+5-beat)
      }else if(w.conclusion==='escaped')abandonedChest(g,w.visits?-27:0,2)
      else if(w.conclusion==='saved')protectedCrate(g,w.visits?-26:0,3)
    })
  }
}

export function patrolArt(g:Brush,f:Frame,screen:Screen,z:number,reduced:boolean){
  const b=f.basin!,j=b.journey!,w=j.posting?.watch,t=reduced?0:f.tick
  const active=!!w&&w.ended===undefined
  const mara=b.frontier?.fellowship?.find(c=>c.name==='Mara'&&!c.down)
  if(mara&&(j.posting?.offer||active&&mara.index===w.captain&&!w.wounded)){
    const u=f.heroes[0].slot===mara.index?f.heroes[0]:f.armies[0][mara.index]
    if(u?.hp&&visibility(f,0,u)===2){
      const p=screen(u),s=Math.max(1,Math.round(z*1.5))
      g.save()
      g.translate(Math.round(p.x-17*z),Math.round(p.y-12*z))
      g.scale(s,s)
      rect(g,colors['#'],-1,-13,3,14)
      rect(g,colors.g,0,-12,1,12)
      stamp(g,pennon,-13,-13+Math.round(Math.sin(t/11)),colors)
      g.restore()
    }
  }
  const sites=j.posting?.sites
  if(sites?.length)for(const site of sites)aftermath(g,f,screen,z,site,t)
  else if(w)aftermath(g,f,screen,z,w,t)
  const world=b.frontier
  if(world)for(const wagon of world.wagons??[]){
    if(wagon.recoveredAt===undefined||!wagon.load||wagon.returning||visibility(f,0,wagon)!==2)continue
    const spot=wagonPosition(wagon,world.towns[wagon.to],t)
    const p=screen(spot),step=wagon.stopped?0:Math.round(Math.sin(t/4))
    g.save()
    g.translate(Math.round(p.x),Math.round(p.y))
    g.scale((Math.cos(wagon.dir)<=-.48?-1:1)*1.42*z,1.42*z)
    g.globalAlpha*=Math.min(1,spot.near/45)
    g.save()
    if(wagonBanner(f,wagon)!==undefined)g.scale(-1,1)
    rect(g,colors['#'],-13,-37,3,26)
    rect(g,colors.g,-12,-37,1,25)
    stamp(g,pennon,-23,-37+step,wagon.recoveredByWatch?colors:merchant)
    g.restore()
    stamp(g,chest,-11,-26,colors)
    sparkle(g,-3,-29+step)
    if(wagon.recoveredByWatch)crew(g,-20,3,t,!wagon.stopped,reduced)
    g.restore()
  }
  const cargo=j.road?.cargo
  if(cargo&&visibility(f,0,cargo)===2){
    const carried=cargo.carrier!==undefined,p=screen(cargo),s=Math.max(1,(carried?1.2:2)*z)
    g.save()
    g.translate(Math.round(p.x),Math.round(p.y-(carried?34*z:0)))
    g.scale(s,s)
    if(!carried)oval(g,'#1e172a96',0,0,11,3)
    glow(g,0,-6,21+2*Math.sin(t/12))
    stamp(g,chest,-8,-11,colors)
    for(let i=0;i<3;i++){
      const x=(i-1)*9,y=(i===1?-19:-11)+Math.round(2*Math.sin(t/10+i*3))
      sparkle(g,x,y)
    }
    g.restore()
    if(carried&&cargo.cart&&visibility(f,0,cargo.cart)===2){
      const dest=screen(cargo.cart)
      g.save()
      g.translate(Math.round(dest.x),Math.round(dest.y-37*z+Math.sin(t/12)*3))
      g.scale(s,s)
      glow(g,0,-4,15)
      for(let i=0;i<5;i++)rect(g,colors.g,i-5,i-6,11-i*2,1)
      g.restore()
    }
  }
}
