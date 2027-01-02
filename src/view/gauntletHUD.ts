import {rounds, type Gauntlet, type PracticeAction, type SparringRound} from '../game/gauntlet'
import type {Support} from '../game/allyPractice'
import {GROVE_RADIUS} from '../game/chronicle'
import {dist2, HERO_HP, type Frame} from '../game/model'
import {SKILLS} from '../game/skillRules'
import {affected} from '../game/skirmish'
import {say} from '../i18n'
import './gauntletHUD.css'

const patterns:Record<SparringRound,[string,string]> = {
  tank:['Tank charge','战车冲锋'], wizard:['Spell burst','法术爆裂'], troll:['Club smash','巨魔棒击'],
  ufo:['Saucer beam','飞碟光束'], volley:['Arrow rain','箭雨'], titan:['Titan slam','巨神震击'],
  fireDrake:['Drake breath','龙焰吐息'], bolt:['Piercing bolt','穿刺弩箭'], catapult:['Catapult shell','投石机炮击'],
  tower:['Tower blast','塔炮轰击'], sunwing:['Solar flare','日焰爆发'], starfall:['Meteor shower','陨星雨'],
  quake:['Earthquake','地震'], axe:['Axe chop','斧劈'], heavy:['Heavy swing','重剑横扫'],
  rush:['Sword rush','持剑突进'], bash:['Shield bash','盾击'], light:['Quick strike','快攻'],
  trap:['Spell + traps','法术与陷阱'], crossfire:['Arrows + charge','箭雨与冲锋'], dragonfire:['Dive + beam','俯冲与光束'],
}

function hint(p:SparringRound){
  switch(p){
    case 'tank': case 'rush': case 'ufo': case 'bolt':return say('Move across the lane','横穿攻击路线')
    case 'quake':return say('Start running early','提前跑出范围')
    case 'starfall':return say('Watch the other two impacts','注意另外两处落点')
    case 'fireDrake': case 'sunwing':return say('Stay clear of the embers','避开地上余火')
    case 'trap':return say('Avoid the open jaws','避开张开的捕兽夹')
    case 'crossfire':case 'dragonfire':return say('Keep moving after the first hit','第一次攻击后继续移动')
    case 'heavy':case 'axe':case 'bash':case 'light':return say('Get behind the attacker','绕到敌人身后')
    default:return say('Leave the marked area','离开标记范围')
  }
}

function allyName(attack:Support['attack']){
  if(attack==='shockwave')return say('Hammer slam','重锤震地')
  if(attack==='starfall')return say('Falling star','星陨')
  if(attack==='dragon')return say('Dragon dive','巨龙俯冲')
  if(attack==='trap')return say('Jaw trap','捕兽夹')
  return say(...patterns[attack==='beam'?'ufo':attack])
}

function supportHint({gift,healed}:Support,f:Frame){
  const b=f.basin!, team=b.teams[0], h=f.heroes[0]
  if(gift==='rage'){
    const bonus=Math.round(100*(SKILLS.ragePower-1))+'%'
    return team.rageUntil>f.tick?
      say('Rage · Hold J for +'+bonus+' damage','狂怒 · 长按 J 重击伤害 +'+bonus):say('Rage ended','狂怒结束')
  }
  if(gift==='horn'){
    if((team.rallyStrike??0)>f.tick&&b.gauntlet?.pattern==='troll')return say('Tap J · Hit both knights','轻按 J · 同时攻击两名骑士')
    if(h.buff>0)return say('Rally · Faster troops','鼓舞中 · 友军加速')
    return b.gauntlet?.pattern==='troll'?say('R then J · Hit both knights','先 R 后 J · 同时攻击两名骑士'):say('R · Speed up allies','R · 友军加速')
  }
  // The roll prompt follows the hero, including after overshooting a gift.
  const roll=(dx:number,dy:number)=>(Math.abs(dx)>Math.abs(dy)?dx>0?'D':'A':dy>0?'S':'W')+say(' + Space · ',' + 空格 · ')
  if(gift==='grove'){
    const grove=b.journey?.history?.sites.find(a=>a.stage==='grove'&&a.id===-1)
    if(!grove)return ''
    if(h.hp>=HERO_HP)return say('Full health · +'+healed+' HP','已满血 · 恢复 '+healed+' 生命')
    if(dist2(grove,h)<GROVE_RADIUS**2)return say('Healing · +55 HP/s','治疗中 · 每秒 +55 生命')
    return roll(grove.x-h.x,grove.y-h.y)+say('Enter grove','进入树林')
  }
  const reduction=Math.round(100*(1-SKILLS.wardHero))+'%'
  if(team.ward>0)return say('Moving ward · −'+reduction+' damage','随身结界 · 减伤 '+reduction)
  const wards=b.zones.filter(z=>z.kind==='ward'&&z.owner===0&&z.left>0)
  if(wards.some(z=>affected(z,h)))return say('Warded · −'+reduction+' damage','结界内 · 减伤 '+reduction)
  if(!wards.length)return say('Q · Raise a ward','Q · 展开结界')
  return roll(wards[0].tx-h.x,wards[0].ty-h.y)+say('Enter ward','进入结界')
}

export function updateGauntlet(hud:HTMLElement,s:Gauntlet,send:(action:PracticeAction)=>void,f:Frame){
  let panel=hud.querySelector<HTMLElement>('#gauntlet')
  if(!panel){
    panel=document.createElement('section')
    panel.id='gauntlet'
    panel.className='ui-card'
    panel.innerHTML=`<header><b></b><select aria-label="${say('Choose an attack','选择攻击')}"></select></header>
      <strong class="ally"></strong><strong class="gift"></strong><span></span>
      <div><button class="ui-button" data-step="-1">[ ${say('Prev','上一轮')}</button>
      <button class="ui-button" data-step="loop"></button><button class="ui-button" data-step="1">${say('Next','下一轮')} ]</button></div>`
    panel.onpointerdown=e=>e.stopPropagation()
    const select=panel.querySelector('select')!
    select.onchange=()=>{
      send({index:select.selectedIndex})
      select.blur()
    }
    panel.onclick=e=>{
      const btn=(e.target as Element).closest('button')
      if(!btn)return
      btn.blur()
      send(btn.dataset.step==='loop'?'loop':btn.dataset.step==='1'?1:-1)
    }
    hud.querySelector('#road-hud')!.append(panel)
  }
  const gift=s.support?supportHint(s.support,f):''
  const key=[s.index,s.jump,s.loop,s.result,s.support?.attack,gift,say('en','zh')].join('-')
  if(panel.dataset.key===key)return
  panel.dataset.key=key
  panel.querySelector('b')!.textContent=String(s.index+1).padStart(2,'0')+' / '+s.total
  const select=panel.querySelector('select')!, lang=say('en','zh')
  if(select.lang!==lang){
    select.lang=lang
    select.replaceChildren(...rounds.map(p=>new Option(say(...patterns[p]))))
  }
  select.selectedIndex=s.index
  if(s.support){
    panel.dataset.gift=s.support.gift
    panel.querySelector('.ally')!.textContent=say('Ally · ','友军 · ')+allyName(s.support.attack)
    panel.querySelector('.gift')!.textContent=gift
  }else delete panel.dataset.gift
  panel.dataset.result=s.result===undefined||s.jump!==undefined?'':s.result?'hit':'clear'
  panel.querySelector('span')!.textContent=s.jump!==undefined?say('Next · ','下一轮 · ')+say(...patterns[rounds[s.jump]]):
    s.result===undefined?hint(s.pattern):s.result?say('Hit  −'+s.result+' HP','受击  −'+s.result+' 生命'):say('Clean dodge!','完美闪避！')
  const loop=panel.querySelector('[data-step=loop]')!
  loop.textContent=(s.loop?say('Looping','重复中'):say('Repeat','重复'))+'  \\'
  loop.setAttribute('aria-pressed',String(s.loop))
}
