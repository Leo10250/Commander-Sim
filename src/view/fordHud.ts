import { MID, SIDES, clock, dist2, type Frame, type Vec } from '../game/model'
import { FORD_DEPART, FORD_HOLD, FORD_TIME } from '../game/fordRules'
import type { FieldGoal } from '../game/fieldCommand'
import { say } from '../i18n'
import { townName } from './frontierText'
import { icon } from './icons'
import './fordHud.css'

const groups = ['horse','line','archers'] as const
const positions = [
  {x:0,y:0,en:'Bridge',zh:'桥心'},
  {x:172,y:-115,en:'North flank',zh:'北翼'},
  {x:172,y:115,en:'South flank',zh:'南翼'},
  {x:-154,y:0,en:'West bank',zh:'西岸'},
]
export function fordTarget(p:Vec) {
  const mark=positions.find(m=>dist2(MID,{x:p.x-m.x,y:p.y-m.y})<1)
  if(mark)return say(mark.en,mark.zh)
}

export function fordGroup(f:Frame,slots:number[],key:string) {
  if(!groups.some(g=>g===key))return
  return slots.filter(i=>{
    const k=f.armies[0][i].kind
    return key===(k==='cavalry'?'horse':k==='archer'||k==='catapult'?'archers':'line')
  })
}

export function fordOrders(f:Frame,slots:number[],selected:Set<number>,goals:FieldGoal[]) {
  const names=[say('Cavalry','骑兵'),say('Infantry & medics','步兵和医师'),say('Archers & siege','弓手和投石车')]
  const forces=groups.map((g,i)=>{
    const units=fordGroup(f,slots,g)!
    const active=units.length===selected.size&&units.every(id=>selected.has(id))
    return `<button data-direct="${g}" aria-pressed="${active&&!!units.length}" ${units.length?'':'disabled'}>${names[i]}<kbd>${units.length}</kbd></button>`
  })
  const orders=[say('Hold the bridge','守住桥心'),say('Take north flank','抢占北翼'),say('Take south flank','抢占南翼'),say('Cover from west bank','西岸掩护')]
  const buttons=positions.map((p,i)=>{
    goals.push({x:MID.x+p.x,y:MID.y+p.y,site:-1,post:-1,mission:'guard'})
    return `<button data-direct="war/${i}" class="march" ${selected.size?'':'disabled'}>${orders[i]}${i?'':'<kbd>F</kbd>'}</button>`
  })
  return '<b>'+say('Select from main force','选择主力兵种')+'</b>'+forces.join('')+'<b>'+
    (selected.size?say('Send selected · ','派遣士兵 · ')+selected.size:say('Choose troops to send','请先选择部队'))+'</b>'+buttons.join('')
}

const suffix=()=>say('s','秒')
export function mountFordHud(hud:HTMLElement) {
  const touch=matchMedia('(pointer: coarse)').matches
  const opening=touch?say('Tap Charge to take the bridge or Command to split your forces.','点“冲锋”夺桥，或点“指挥”分兵。'):
    say('3  Charge the bridge    ·    Tab  Split your forces','3  冲上桥面    ·    Tab  分兵指挥')
  const horn=touch?say('Tap Horn to heal nearby troops','点“号角”治疗附近的士兵'):
    say('R  Sound the horn to heal nearby troops','R  吹响号角，治疗附近的士兵')
  hud.classList.add('kingsford')
  const panel=document.createElement('section')
  panel.className='ford-status'
  const team=(side:number)=>`<div class="ford-army ui-card">
    <div>${icon('people')}<b></b>${side?say('Voss','沃斯'):say('You','我方')}<strong></strong></div>
    <div class="ford-meter"><i></i></div><small></small>
  </div>`
  panel.innerHTML=team(0)+`<div class="ford-center ui-card"><header>${say('Kingsford','王渡桥')}<time></time></header>
      <b></b><div><em></em>${say('in ring','圈内战力')}<em></em></div></div>`+team(1)+'<aside></aside>'
  hud.append(panel)
  hud.querySelector('#charge-hint')!.textContent=say('Send the main force to seize the bridge.','派主力夺取桥梁。')
  hud.querySelector('#follow-hint')!.textContent=say('Hold to recall all squads.','长按召回所有小队。')
  const timer=panel.querySelector('time')!, title=panel.querySelector('.ford-center b')!, tip=panel.querySelector('aside')!
  const teams=[...panel.querySelectorAll('.ford-army')].map((el,s)=>({
    troops:el.querySelector('b')!, meter:el.querySelector('i')!, score:el.querySelector('strong')!,
    news:el.querySelector('small')!, pressure:panel.querySelectorAll('em')[s]
  }))
  function set(node:Element,value:string){
    if(node.textContent!==value)node.textContent=value
  }
  return (f:Frame)=>{
    const b=f.basin!, v=b.ford!, h=f.heroes[0], sec=f.tick/60
    set(timer,clock(Math.max(0,Math.ceil(FORD_TIME-sec))))
    set(title,v.control===0?say('You hold','我方控桥'):v.control===1?say('Voss holds','敌方控桥'):
      v.pressure[0]?say('Contested','争夺中'):say('Take the bridge','夺取桥梁'))
    const control=String(v.control)
    if(panel.dataset.control!==control)panel.dataset.control=control
    for(const s of SIDES){
      const el=teams[s], r=v.reserves[s]
      set(el.troops,String(v.field[s]))
      set(el.pressure,String(v.pressure[s]))
      set(el.score,Math.floor(v.score[s])+' / '+FORD_HOLD+suffix())
      const fill='scaleX('+Math.min(1,v.score[s]/FORD_HOLD).toFixed(3)+')'
      if(el.meter.style.transform!==fill)el.meter.style.transform=fill
      const place=townName(b.frontier!.towns[r.town])
      set(el.news,!r.sent?place+' · '+r.count+say(' leave in ',' 人出发倒计时 ')+Math.ceil(FORD_DEPART[s]-sec)+suffix():
        !r.count?say('No reserves left','援军耗尽'):!r.arrived?place+' · +'+r.count+say(' marching',' 人行军中'):
        place+say(' joined the fight',' 援军已参战'))
    }
    set(tip,h.back>0?say('Commander returns in ','统帅归来倒计时 ')+Math.ceil(h.back)+suffix():
      h.buff>0?say('Horn sounded · Troops attack faster','号角吹响 · 全军加速攻击')+' · '+Math.ceil(h.buff)+suffix():
      !h.orderTick && sec<12?opening:
      sec<6?say('Fight inside the ring to help your army hold it','身处圈内，协助部队控桥'):
      v.general[0]&&!h.horn&&b.teams[0].horn>=100?horn:'')
  }
}
