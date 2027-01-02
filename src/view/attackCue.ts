import { alliedZone } from './playerColors'
import { TYPES, type BashStyle, type Zone } from '../game/content'
import { AXE, CHARGE_PREVIEW, CHARGE_TIME, MOVES, STAMINA, clamp, foe, inChop, isStrike, isWinding, type Fighter, type Frame, type Side } from '../game/model'
import { affected } from '../game/skirmish'
import { attackShape, inShape } from '../game/weapons'
import { STARFALL_RADIUS } from '../game/wilderness'
import { say } from '../i18n'
import { boundPose } from './releaseAim'
import type { Brush } from './art'
import { fieldLabels } from './fieldLabels'

export function strikeTiming(h:Fighter,style?:BashStyle){
  const drawing=h.act==='windup'&&!h.back&&h.time>=CHARGE_PREVIEW
  const move=drawing?'heavy':h.act
  if(!isStrike(move)||(!drawing&&!isWinding(h)))return
  const spec=attackShape(h,move,style)
  // A controlled siege weapon gets its actual ground cue at release.
  if(h.back&&h.kind&&move==='light'&&!['melee','ram','arrow','shot'].includes(TYPES[h.kind].attack))return
  const wind=h.wind??MOVES[move].wind
  const charge=move==='heavy'&&!h.wind?CHARGE_TIME:0
  const left=wind-h.time+(drawing?charge:0)
  return {move,spec,left,total:wind+charge}
}

function warning(z:Zone){
  switch(z.kind){
    case 'charge': return say('Sidestep tank','横移避开战车')
    case 'beam': return say('Sidestep beam','横移避开光束')
    case 'bolt': return say('Sidestep bolt','横移避开弩箭')
    case 'volley': return say('Arrow rain','躲开箭雨')
    case 'towerShot': return say('Tower blast','躲开塔炮')
    case 'shell': return z.trail==='fireDrake'?say('Drake breath','躲开龙焰'):
      z.trail==='sunwing'?say('Solar flare','躲开日焰'):say('Incoming shell','躲开炮弹')
    case 'dive': return z.source===-1&&z.owner===-1?say('Eruption','躲开喷发'):say('Dragon dive','躲开俯冲')
    case 'spell': return z.source===-1&&z.radius===STARFALL_RADIUS?say('Meteor','躲开陨星'):say('Spell burst','躲开法术')
    case 'slam': return z.trail==='troll'?say('Club smash','躲开重棒'):z.trail==='titan'?say('Titan slam','躲开巨神重击'):
      z.radius>=130?say('Quake · Run out','跑出地震范围'):say('Ground slam','躲开震击')
    case 'fire': return say('Leave the fire','离开火焰')
    case 'trap': return say('Trap','陷阱')
  }
}
type Cue={name:string;left:number;total:number;ready:boolean;zone?:Zone;threats:number}

// Keep just one instruction at the player's feet. An earlier deadline
// always wins, regardless of the order in which attacks were spawned.
export function escapeCue(f:Frame,me:Side):Cue|undefined{
  const h=f.heroes[me]
  if(!h.hp)return
  let name='',left=Infinity,total=0,threats=0
  let zone:Zone|undefined
  for(const z of f.basin?.zones??[]){
    if(alliedZone(f,me,z)||z.kind==='ward'||z.kind==='shot'||z.kind==='arrow'||!affected(z,h))continue
    threats++
    const ongoing=z.kind==='fire'||z.kind==='trap'
    if(ongoing?!!name:z.left>=left)continue
    name=warning(z)!
    zone=z
    if(!ongoing){left=z.left;total=z.total}
  }
  const side=foe(me), enemy=f.heroes[side], chop=f.chops[side], unit=chop&&f.armies[side][chop.slot]
  if(chop&&unit?.hp&&inChop(unit,chop.dir,h)){
    threats++
    if(AXE.wind-chop.time<left){
      name=say('Axe chop','躲开斧劈')
      zone=undefined
      left=AXE.wind-chop.time
      total=AXE.wind
    }
  }
  const strike=enemy.hp&&strikeTiming(enemy,f.basin?.teams[side].bashStyle)
  if(strike&&inShape(enemy,enemy.dir,h,strike.spec,f.basin?3:0)){
    threats++
    if(strike.left<left){
      name=strike.move==='rush'?say('Sidestep rush','横移避开冲锋'):
        strike.move==='bash'?say('Shield bash','躲开盾击'):strike.spec.lane?say('Sidestep shot','横移避开射击'):
          strike.move==='heavy'?say('Heavy swing','躲开重击'):say('Quick strike','躲开快攻')
      left=strike.left
      zone=undefined
      total=strike.total
    }
  }
  if(!name)return
  const cancel=h.act==='windup'||(h.act==='light'&&(isWinding(h)||h.time>=.21))
  const locked=boundPose(f,me)||h.act==='stagger'
  if(locked)name+=say(' · Dodge locked',' · 暂无法闪避')
  const ready=!locked&&(h.act==='idle'||h.act==='block'||cancel)&&
    (h.echoUntil!==undefined||(!h.dash&&h.stamina>=STAMINA.dash))
  return {name,left,total,ready,zone,threats}
}

// Parallel countdowns run in from both ends. No timing bar on live fire.
export function drawCue(g:Brush,cue:Cue,x:number,feet:number,offset:number,
  width:number,height:number,masks?:readonly DOMRectReadOnly[],direction=''){
  const {name,left,total,ready}=cue
  const hot=left<=.3, key=(direction?direction+' + ':'')+say('Space','空格')
  g.save()
  g.font='900 14px Barlow,"Microsoft YaHei",sans-serif'
  g.textAlign='center'
  g.textBaseline='middle'
  const keyWidth=ready?Math.ceil(g.measureText(key).width)+13:0
  const half=Math.ceil((g.measureText(name).width+keyWidth+20)/2)
  // The countdown extends 18px below its centre. Reserve the side arrows
  // before the final beat too, so the cue won't jump when they appear.
  const span=half+24
  x=clamp(x,span,width-span)
  let top=21, bottom=height-26
  if(masks)for(const panel of masks){
    if(panel.left>=x+span||panel.right<=x-span)continue
    if(panel.top>=feet)bottom=Math.min(bottom,panel.top-26)
    else if(panel.bottom<=feet)top=Math.max(top,panel.bottom+21)
  }
  // Prefer the side opposite a marked roll. Move closer on short screens,
  // keeping the commander's feet and overhead chevron unobstructed.
  const above=offset<0 ? feet-top>=60 : bottom-feet<35 && feet-top>=60
  const y=clamp(feet+(above?-1:1)*Math.abs(offset),top,bottom)
  fieldLabels(g)?.push({left:x-span,right:x+span,top:y-14,bottom:y+19})
  g.translate(Math.round(x),Math.round(y))
  g.fillStyle='#25132cf5'
  g.fillRect(-half,-13,2*half,total?31:26)
  g.fillStyle=hot?'#fffada':'#ff6240'
  g.fillRect(-half,-13,2*half,2)
  g.fillStyle='#fff7db'
  g.fillText(name,-keyWidth/2,0)
  if(ready){
    g.fillStyle=hot?'#fff9bd':direction?'#ffcf58':'#994035'
    g.fillRect(half-keyWidth-3,hot?-10:-8,keyWidth-2,hot?21:18)
    g.fillStyle=hot||direction?'#26142c':'#ffdf9d'
    g.fillText(key,half-keyWidth/2-4,0)
    if(hot){
      // A shape change as well as a brighter key on the last beat.
      for(const dir of [-1,1])for(const pad of [2,0])for(let i=0;i<4;i++){
        const dx=dir*(half+4+i*3)
        g.fillStyle=pad?'#25132c':'#fff9bd'
        g.fillRect(dx-1-pad,-2-i*2-pad,3+pad*2,5+i*4+pad*2)
      }
    }
  }
  if(total){
    const lit=Math.round(half*(1-left/total))
    for(let i=0;i<8;i++){
      const a=Math.round(half*i/8),b=Math.round(half*(i+1)/8)
      g.fillStyle='#694256'
      for(const dx of [-half+a,half-b])g.fillRect(dx+1,12,b-a-2,4)
      const width=Math.min(b-a-2,lit-a)
      if(width<=0)continue
      g.fillStyle=hot?'#fff9c9':b>=lit?'#ffda73':'#ff5c32'
      g.fillRect(-half+a+1,12,width,4)
      g.fillRect(half-a-1-width,12,width,4)
    }
  }
  g.restore()
}
