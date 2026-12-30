import type {Chapter,ChronicleView,KingdomStory} from '../game/chronicle'
import type {Frame} from '../game/model'
import type {Kind} from '../game/content'
import {visibility} from '../game/vision'
import {say} from '../i18n'
import {townName} from './frontierText'
import {crests,oathColors} from './oathBadge'
import {hasCrest} from './royalArms'

const lantern=[
  '....ggg....',
  '...g...g...',
  '..aaaaaaa..',
  '.#wwwwwww#.',
  '..#rrgrr#..',
  '..#rgwgr#..',
  '..#rgwgr#..',
  '..#rrgrr#..',
  '.#aaaaaaa#.',
  '....ggg....',
  '.....a.....',
]
type Seal=keyof typeof crests|'lantern'
const icons=new Map<Seal,string>()
function seal(key:Seal){
  if(!icons.has(key)){
    const rows=key==='lantern'?lantern:crests[key]
    const ink:Record<string,string>=key==='lantern'?{...oathColors('wolfRider'),r:'#fa6231',g:'#ffc838'}:oathColors(key)
    const pixels=rows.map((row,y)=>[...row].map((p,x)=>p==='.'?'':'<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="'+ink[p]+'"/>').join('')).join('')
    icons.set(key,'<svg aria-hidden="true" class="story-seal" viewBox="0 0 11 11" shape-rendering="crispEdges">'+pixels+'</svg>')
  }
  return icons.get(key)!
}
export function traditionSeal(kind:Kind){
  return hasCrest(kind)?seal(kind):''
}
export function royalSeal(f:Frame){
  const j=f.basin?.journey,kind=j?.heart?.coronation?.kind
  return hasCrest(kind,!!j?.opening)?seal(kind):''
}
const titles:Record<Chapter,[string,string]>={
  arrival:['Mira · Apprentice','米拉 · 学徒'],
  training:['Mira’s first remedies','米拉的第一批药'],
  medic:['Mira · Field medic','米拉 · 随队医师'],
  lantern:['Lantern Wolves','提灯狼骑'],
  teaching:['The lanterns spread','提灯相传'],
  visitor:['A new teacher','新来的师傅'],
  trophy:['The first trophy','首件猎物'],
  airlift:['Rescue by dragon','飞龙救援'],
  return:['Home from battle','重返家园'],
}
export function storyTitle(a:KingdomStory){return say(...titles[a.chapter])}
export function storySeal(a:KingdomStory){
  if(a.tradition==='wolfRider'||a.tradition==='fireDrake')return seal(a.tradition)
  return seal(a.chapter==='lantern'||a.chapter==='teaching'?'lantern':
    a.chapter==='trophy'?'wolfRider':a.chapter==='airlift'?'fireDrake':'healer')
}
function origin(f:Frame,a:KingdomStory){
  const t=f.basin!.frontier!.towns[a.town]
  return t&&visibility(f,0,t)?townName(t):''
}
// Leave the founding rescue on the cover until the player actually opens P.
export function unreadStory(history:ChronicleView|undefined,readAt:number){
  const stories=history?.chapters
  return stories?.find(a=>a.heard>readAt&&a.chapter==='lantern')??stories?.find(a=>a.heard>readAt)
}
// The clock starts on receipt. A late messenger still deserves a full notice.
export function latestStory(f:Frame){
  const stories=f.basin!.journey!.history?.chapters
  if(!stories?.length||!f.heroes[0].hp||f.heroes[0].back)return
  return stories.find(a=>a.chapter==='lantern'&&f.tick-a.heard<390)??
    stories.find(a=>f.tick-a.heard<300)
}
export function storyLines(f:Frame,a:KingdomStory){
  const town=origin(f,a),head=storyTitle(a)+(town?' · '+town:'')
  const hint=a.brief?say(...a.brief):
    a.chapter==='arrival'?say('She found shelter at the orchard','她在果园安顿下来'):
    a.chapter==='training'?say('Her training is complete','她学成出师了'):
    a.chapter==='trophy'?say('The pack returned from the hunt','狼群满载而归'):
    a.chapter==='airlift'?say('A stranded wagon is moving again','受困的马车重新上路'):
    a.chapter==='return'?say('A veteran returns to the ranks','老兵重返队伍'):
    say('A new page in your journal','日志中新增一篇故事')
  return [head,hint+'   ·   P']
}
function storyEntry(f:Frame,a:KingdomStory){
  const s=Math.max(0,Math.floor(a.at/60)),clock=Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
  const gift=a.chapter==='lantern'||a.chapter==='teaching'?'<div class="story-gift">'+seal('wolfRider')+
    say('Mounted medics ride farther and can cross the river on a fallen pine.','骑狼的医师能奔赴更远的战场，还能踏着倒下的松树过河。')+'</div>':''
  return '<div class="story-entry">'+storySeal(a)+'<div><strong>'+storyTitle(a)+'</strong><small>'+
    [origin(f,a),clock].filter(Boolean).join(' · ')+'</small></div><p>'+say(a.en,a.zh)+'</p>'+gift+'</div>'
}
export function storyBook(f:Frame,cover?:number){
  const stories=f.basin!.journey!.history?.chapters
  if(!stories?.length)return ''
  const featured=stories.find(a=>a.id===cover)??stories[0],others=stories.filter(a=>a!==featured)
  const label=featured===stories[0]?say('Earlier stories','往事'):say('Other stories','更多故事')
  const past=others.length?'<details><summary>'+label+' · '+others.length+
    ' <kbd>S</kbd></summary>'+others.map(a=>storyEntry(f,a)).join('')+'</details>':''
  return '<div class="story-book">'+storyEntry(f,featured)+past+'</div>'
}
