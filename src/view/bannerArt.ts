import type { BannerPost } from '../game/bannerRules'
import { companyCenter } from './reinforcementMap'
import { fieldLabels } from './fieldLabels'
import { TYPES, type Kind } from '../game/content'
import { CAMPS, clamp, dist2, type Frame, type Vec } from '../game/model'
import { say } from '../i18n'
import { rect, type Brush } from './art'
import { postName } from './reinforcementText'
import { ring, standard, trail, type Project } from './standards'
import { invading } from '../game/rivalCampaign'
import { localSeat, playerColor } from './playerColors'

const ink='#07152d', gold='#ffcf6c', sky='#83daff', white='#fff6cf'
// Keep the town's device visible above the captain's stripe or stripes.
const devices={
  block: ['..###..','..###..','..###..','..###..','.......','..###..','..###..'],
  rival: ['#.....#','##...##','.##.##.','...#...', '.##.##.','.#...#.','#.....#'],
  crown: ['...#...','#..#..#','##.#.##','#######','.#####.','.......','.#####.'],
  shield:['..###..','#######','##.#.##','#..#..#','##.#.##','.#####.','..###..'],
  medic: ['..###..','..###..','#######','#######','#######','..###..','..###..'],
  arrow: ['...####','....###','...##.#','..##..#','#.##...','###....','..#....'],
  horse: ['..#.#..','..###..','.##.##.','#######','##..###','...###.','..####.'],
  axe:   ['.##.#..','#######','.##.##.','...##..','..##...','.##....','##.....']
}
function crest(k:Kind){
  if(TYPES[k].attack==='heal')return devices.medic
  if(TYPES[k].job==='raid')return devices.horse
  if(TYPES[k].job==='support')return devices.arrow
  if(k==='giant'||k==='axe'||k==='orc')return devices.axe
  return devices.shield
}

function pennant(g:Brush,rows:string[],edge:string,dye?:ReturnType<typeof playerColor>){
  const rival=rows===devices.rival||rows===devices.block
  // Square pixels on the overlay stay legible at the widest command zoom.
  rect(g,ink,-2,-14,28,5)
  rect(g,gold,-1,-13,26,2)
  rect(g,white,0,-13,3,2)
  rect(g,white,21,-13,3,2)
  for(let i=0;i<12;i++){
    const h=dye?.seat?28-Math.min(i,11-i):22+Math.min(i,11-i)
    rect(g,ink,i*2,-10,2,h)
    if(!i||i===11)continue
    rect(g,edge,i*2,-10,2,h-2)
    if(i>1&&i<10)rect(g,dye?.base??(rival?'#aa283a':i===2?'#16408d':'#2156bb'),i*2,-9,2,h-5)
  }
  for(let i=0;i<rows.length;i++)for(let j=0;j<rows[i].length;j++)
    if(rows[i][j]==='#')rect(g,dye?.seat?dye.edge:white,5+j*2,-7+i*2,2,2)
  if(dye){
    rect(g,dye.edge,5,7,14,5)
    if(dye.seat){
      rect(g,white,7,8,3,3)
      rect(g,white,14,8,3,3)
    }else rect(g,white,10,8,4,3)
  }
}

export function bannerArt(g:Brush,f:Frame,screen:Project,z:number,reduced:boolean,command:boolean){
  const b=f.basin,a=b?.journey?.banners
  if(!a||!b?.frontier)return
  const towns=b.frontier.towns
  // The roster snapshot has already been filtered to the viewer's troops,
  // including at posts where two captains share the same town.
  const own=f.partner?playerColor(localSeat(f)):undefined
  const target=a.rally??f.heroes[0]
  const hero=screen(f.heroes[0])
  const now=reduced?0:performance.now()
  g.save()
  g.font='800 14px Barlow,"Microsoft YaHei",sans-serif'
  g.textBaseline='middle'
  g.textAlign='left'
  const reserved=[{x:hero.x,y:hero.y-23,w:45,h:49}]
  const name=(q:BannerPost)=>postName(f,q.town)
  function tag(at:Vec,title:string,n:number|string,device:string[],edge:string,progress?:number){
    if(at.y<0||at.y>innerHeight||at.x<0||at.x>innerWidth)return
    const count=String(n)
    const width=Math.ceil(g.measureText(count).width)
    const half=Math.ceil((37+width+(title?g.measureText(title).width+9:0))/2)
    const x=at.x
    const danger=device===devices.rival||device===devices.block
    const dye=danger?undefined:own
    const offsets=danger?[0,34,-34,68,-68,102,-102]:[0,34,-34]
    const y=offsets.map(offset=>at.y+offset).find(cy=>
      cy>14&&cy<innerHeight-17&&!reserved.some(p=>Math.abs(p.x-x)<half+p.w+4&&Math.abs(p.y-cy)<p.h+16))
    if(y===undefined)return
    reserved.push({x,y,w:half,h:16})
    fieldLabels(g)?.push({left:x-half,right:x+half,top:y-16,bottom:y+16})
    g.save()
    g.translate(Math.round(x)-half,Math.round(y))
    rect(g,ink,5,-12,half*2-5,25)
    rect(g,danger?'#542134':'#183252',23,-10,half*2-25,20)
    rect(g,dye?.base??edge,23,-11,half*2-24,dye?2:1)
    if(progress!==undefined){
      rect(g,ink,23,8,half*2-24,4)
      rect(g,'#7effd9',23,8,(half*2-24)*progress,3)
    }
    pennant(g,device,dye?.light??edge,dye)
    g.fillStyle='#e4f3ff'
    if(title)g.fillText(title,29,-1)
    g.fillStyle=dye?.ink??edge
    g.fillText(count,half*2-width-6,-1)
    g.restore()
  }
  const support=a.mode&&a.support
  const grouped=(p:BannerPost)=>support?.columns.some(c=>c.town===p.town)
  // Routes begin at the men currently marching, never the garrison they
  // left behind. Use the same river crossing preview as ordinary squads.
  if(command){
    for(const p of a.posts)if(p.marching&&!grouped(p)&&dist2(p.center,target)>105**2)
      trail(g,f,p.center,{x:target.x,y:target.y,site:-1,post:-1,mission:'guard'},screen,own?.base??sky,now)
    const invasion=b.journey?.conquest?.invasion
    if(invasion&&invading(invasion)){
      const town=towns[invasion.town],p=screen(town),red='#ff9c82'
      ring(g,p,Math.max(22,122*z),red)
      const center=invasion.center
      if(center&&dist2(center,town)>170**2){
        trail(g,f,center,{x:town.x,y:town.y,site:-1,post:-1,mission:'guard'},screen,red,now)
      }
      // This is a scout report. Never sample hidden soldier positions.
      const at=screen(center??town)
      const x=clamp(at.x,Math.min(415,innerWidth*.5),innerWidth-87),y=clamp(at.y-Math.max(44,82*z),123,innerHeight-147)
      const away=center&&(at.x!==x||at.y<90||at.y>innerHeight-95)
      const bearing=away?['→','↘','↓','↙','←','↖','↑','↗'][(Math.round(Math.atan2(at.y-y,at.x-x)*4/Math.PI)+8)%8]+' ':''
      if(center||at.x>0&&at.x<innerWidth&&at.y>0&&at.y<innerHeight)
        tag({x,y},bearing+(center?say('Rival army','敌国大军'):say('Incoming','来袭')),invasion.count,devices.rival,red)
    }
  }
  if(support){
    for(const block of support.blocks){
      const at=screen(block),tint=block.patrol?own?.base??gold:'#ff9c82'
      ring(g,at,Math.max(18,65*z),tint)
      const label=block.patrol?say('Patrol','巡逻队'):say('Road blocked','道路受阻')
      const amount=block.patrol||(command&&block.count?say(block.count+' waiting',block.count+' 人待命'):'')
      // Avoid placing a label over the clock. The enemies in the ring
      // and the reinforcements waiting at the town have separate counts.
      const dy=Math.max(54,z*75),below=at.y-dy<110
      if(at.y>=0)tag({x:at.x,y:at.y+(below?dy:-dy)},(command?postName(f,block.town)+' · ':'')+label,
        amount,block.patrol?devices.shield:devices.block,tint)
    }
    for(const c of support.columns){
      const center=companyCenter(f.armies[0],c)
      if(!center||dist2(center,target)<94**2)continue
      const at=screen(center),edge=c.medicine?'#7effd9':gold
      if(command)trail(g,f,center,{x:target.x,y:target.y,site:-1,post:-1,mission:'guard'},screen,own?.base??edge,now)
      const lead=Object.keys(c.units)[0] as Kind|undefined
      const device=c.medicine?devices.medic:lead?crest(lead):devices.shield
      tag({x:at.x,y:at.y-Math.max(47,z*65)},postName(f,c.town)+' »',c.count,device,edge)
    }
  }
  const note=a.note
  if(note&&!reduced&&(note.kind==='arrived'||note.kind==='army')){
    const age=(f.tick-note.at)/65
    if(age>=0&&age<1){
      const p=screen(target),r=(44+age*57)*z
      g.save()
      g.globalAlpha=(1-age)**2
      ring(g,p,r,gold)
      for(let i=0;i<16;i++){
        const angle=i*Math.PI/8
        const x=p.x+Math.cos(angle)*r,y=p.y+Math.sin(angle)*r*.62-age*age*46
        rect(g,i%2?white:gold,x-1,y-3,3,7)
        rect(g,i%2?white:gold,x-3,y-1,7,3)
      }
      g.restore()
    }
  }
  if(a.rally){
    const p=screen(a.rally)
    ring(g,p,Math.max(21,54*z),own?.base??gold)
    if(dist2(p,hero)>65**2)standard(g,p,0,now,true,own?.seat)
    tag({x:p.x,y:p.y+Math.max(29,45*z+14)},say('At rally','已集结'),a.joined,devices.crown,gold)
  }
  // Collapsing the companies to a single tally at the rally point keeps
  // their names from piling up on the player and the final melee.
  for(const p of a.posts)if(p.marching&&!grouped(p)&&dist2(p.center,target)>94**2){
    const at=screen(p.center)
    const title=command&&p.captain&&z>.6?p.captain+' · '+name(p):p.captain??name(p)
    tag({x:at.x,y:at.y-Math.max(47,z*65)},title+' »',p.marching,crest(p.role),gold)
  }
  for(const p of a.posts){
    if(!command&&f.basin?.starAge&&p.town===0&&!p.returning)continue
    const training=p.town>=0&&!p.paused&&p.nextBatch>0
    if(!p.stationed&&!(training&&p.drill>0))continue
    const base=p.town<0?CAMPS[0]:towns[p.town]
    if(p.returning){
      const start=screen(p.returning)
      if(command)trail(g,f,p.returning,{x:base.x,y:base.y,site:-1,post:-1,mission:'guard'},screen,own?.base??sky,now)
      tag({x:start.x,y:start.y-Math.max(47,z*65)},'→ '+name(p),p.returning.count,crest(p.role),sky)
    }
    const at=screen({x:base.x,y:base.y+170})
    // The crest advertises the specialty. The number counts the whole
    // mixed garrison, not just its knights, riders or healers.
    const title=z<.4?'':command||p.town<0?name(p):say('Garrison','驻军')
    const rows=Math.ceil(Math.sqrt(p.stationed))
    const trained=a.note?.kind==='trained'&&a.note.town===p.town&&f.tick-a.note.at<100
    tag({x:at.x,y:at.y+Math.max(25,rows*11*z+15)},title,p.stationed-(p.returning?.count??0),
      p.town<0?devices.crown:crest(p.role),trained?gold:sky,training?p.drill:undefined)
  }
  g.restore()
}
