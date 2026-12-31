import { say } from '../i18n'
import { HOST } from '../game/passSiege'
import { hostCount, type Dispatch, type FieldOrder } from '../game/skadi'
import type { PassBattle } from '../game/passBattle'
import { drawSkadiPortrait } from './skadiArt'

function words(key:Dispatch){
  switch(key){
    case 'beacon':return say('The beacon burns. Wolves, hold the bridge!','烽火已燃。狼骑，守住大桥！')
    case 'bridge':return say('Wolves, hold the bridge! Stop them at the river.','狼骑，守住大桥！把他们挡在河边。')
    case 'pen':return say('The bridge is lost. Guard the prisoners!','大桥失守。守住囚营！')
    case 'ferry':return say('They took the ferry! Ride south, cut them off.','他们坐船过河了！南下截住他们。')
    case 'ford':return say('Tracks on the ice. Riders, turn north!','冰面上有足迹。狼骑，向北转！')
    case 'village':return say('The smiths escaped. Fall back to Frosthaven!','铁匠逃了。退守霜港村！')
    case 'mine':return say('They want a ram. Keep them out of the mine!','想造攻城锤？守住余烬矿场！')
    case 'ridge':return say('Our towers need that ridge. Hold it!','没有烽火岭，哨塔就废了。守住山岭！')
    case 'guard':return say('Frosthaven fell. Get those arrows to my gate!','霜港村失守。快把箭送到城门！')
    case 'ambush':return say('Back to the wagon! The archers need those arrows.','回去护送箭车！弓手还等着用箭。')
    case 'recall':return say('Enough. Bring my soldiers back to the gate.','够了。把我的士兵带回城门。')
    case 'broken':return say('We lost the whole column. Close ranks!','派出去的人全没了。收紧阵线！')
    case 'burned':return say('The arrows are gone. No volleys. Draw steel!','箭车被毁，无法齐射。拔刀！')
    case 'delivered':return say('The arrows are here. Mark their commander!','箭送到了。瞄准他们的统帅！')
    case 'bell':return say('They dare ring my bell? Take back the square!','竟敢敲我的钟？夺回广场！')
    case 'below':return say('Their leader went below. Take the mine!','他们的统帅下矿了。夺下矿口！')
    case 'ram':return say('Shields forward! Stop that ram!','盾兵上前！拦住攻城锤！')
    case 'mortar':return say('Wolves, circle behind them. Silence that mortar!','狼骑，绕到后面，摧毁臼炮！')
    case 'flank':return say('No engine left to stop us. Sweep the flanks!','没有攻城器械挡路了。两翼包抄！')
    case 'rally':return say('The gate is cracking. Infantry, fall back!','城门快撑不住了。步兵回防！')
    case 'breach':return say('They broke through. Their leader is mine!','他们攻进来了。统帅交给我！')
  }
}

function orderName(key:FieldOrder){
  switch(key){
    case 'bridge':return say('Bridge','大桥')
    case 'pen':return say('Prison camp','囚营')
    case 'ferry':return say('Ferry','渡口')
    case 'ford':return say('Ice crossing','冰渡口')
    case 'village':return say('Frosthaven','霜港村')
    case 'mine':return say('Ember Mine','余烬矿场')
    case 'ridge':return say('Signal Ridge','烽火岭')
    case 'guard':return say('Arrow wagon','箭车')
    case 'recall':return say('Retreat','撤回城门')
  }
}

export function skadiNotice(p:PassBattle){
  const s=p.siege,c=s?.command
  if(!s||!c||s.fallen!==undefined)return ''
  // Losing the train matters more than the recall it triggers in the same tick.
  const latest=c.reports.findLast(q=>p.tick-q.at<310&&(q.key==='burned'||q.key==='delivered'))??c.reports.at(-1)
  if(!latest||p.tick-latest.at>=660)return ''
  return '<div class="skadi-order"><canvas width="64" height="64"></canvas><span><strong>'+
    say('Marshal Skadi','统帅斯卡蒂')+'</strong>'+words(latest.key)+'</span></div>'
}

export function paintOrder(el:HTMLElement){
  const face=el.querySelector('canvas')
  if(!face||face.dataset.drawn)return
  drawSkadiPortrait(face.getContext('2d')!)
  face.dataset.drawn='1'
}

function ammunition(p:PassBattle){
  const s=p.siege!,phase=s.command?.train?.phase
  return phase==='moving'?say('Destroy the arrow wagon to stop siege volleys.','摧毁箭车，阻止攻城时的齐射。'):
    phase==='destroyed'?say('Wagon destroyed · No siege volleys','箭车已毁 · 敌军无法齐射'):
    phase==='delivered'?s.ridge?say('Arrows delivered · Weakened volleys','箭矢送达 · 齐射已减弱'):
      say('Arrows delivered · Full volleys','箭矢送达 · 齐射全开'):''
}

export function skadiStatus(p:PassBattle){
  const s=p.siege,c=s?.command
  if(!s||!c?.reports.length||s.fallen!==undefined||s.started!==undefined)return ''
  const {alive,away}=hostCount(p)
  const route=c.force&&away?away+' → '+orderName(c.force.order):say('Gate defenders','城门守军')+' · '+alive
  const losses=alive<HOST?'<span>'+say((HOST-alive)+' fewer guards at the siege','攻城时守军减少 '+(HOST-alive)+' 人')+'</span>':''
  const wagon=c.train?.phase==='moving'?'<span>'+say('Intercept arrow wagon','截击箭车')+' · '+
    Math.ceil(100*c.train.hp/c.train.max)+'%</span>':''
  return '<button class="skadi-status" data-pass="route"><kbd>M</kbd>'+say('Skadi','斯卡蒂')+' · '+route+(wagon||losses)+'</button>'
}

export function skadiReport(p:PassBattle){
  const s=p.siege,c=s?.command
  if(!c?.reports.length)return ''
  const {alive,away}=hostCount(p)
  const losses=c.valleyLosses??HOST-alive
  const quote=s?.fallen!==undefined?say('Skadi fell at the citadel.','斯卡蒂已在要塞战死。'):
    '“'+words(c.reports.at(-1)!.key)+'”'
  const info=c.valleyLosses!==undefined?
    say('At the horn · '+(HOST-losses)+' defenders · '+alive+' still fighting','吹响号角时守军 '+(HOST-losses)+' 人 · 仍在作战 '+alive+' 人'):
    say('Gate '+(alive-away)+' · Deployed '+away+' · Lost '+losses,'城门 '+(alive-away)+' · 在外 '+away+' · 阵亡 '+losses)
  const effect=s?.fallen!==undefined?'':ammunition(p)||say('Every rider you defeat here weakens the citadel.','在山谷击败的每名狼骑，攻城时都会少一名。')
  return '<div class="skadi-report"><strong>'+say('Skadi','斯卡蒂')+' · '+info+'</strong>'+quote+
    (effect?'<small>'+effect+'</small>':'')+'</div>'
}
