import { say } from '../i18n'

export const titanBattles=['titans','titanSiege','titanRelief'] as const
export const titanDemo = (mode?: string) => titanBattles.some(key=>key===mode)
const views=['fixed','original'] as const
export type BattlefieldView=typeof views[number]

// Older links for the resizing experiments open the updated battlefield.
export function demoView(search=location.search):BattlefieldView{
  return new URLSearchParams(search).get('ranks')==='original'?'original':'fixed'
}

const viewName=(view:BattlefieldView)=>view==='original'?say('Original','原版战场'):say('Updated','新版战场')
const otherView=(view:BattlefieldView)=>view==='original'?'fixed':'original'

export function selectView(value?:string){
  const view=views.find(v=>v===value) ?? otherView(demoView())
  const url=new URL(location.href)
  url.searchParams.set('ranks',view)
  history.replaceState(history.state,'',url)
  return view
}

export function demoViews(){
  const selected=demoView()
  const detail=selected==='original'?
    say('Original troop drawing order, labels and combat effects.','原有的部队绘制顺序、标签和战斗特效。'):
    say('Clearer silhouettes, fewer overlapping labels and lighter spell effects.','部队轮廓更清楚，标签更少重叠，法术特效更淡。')
  return '<div class="segments titan-views" role="group" aria-label="'+say('Battlefield view','战场显示')+'">'+
    views.map(view=>'<button data-act="rank-view" data-view="'+view+'" aria-pressed="'+(selected===view)+'">'+viewName(view)+'</button>').join('')+
    '</div><p>'+detail+'<br>'+say('Press \\ during battle to compare views.','战斗中按 \\ 切换显示方式。')+'</p>'
}

export function showDemoView(hud:HTMLElement,view:BattlefieldView){
  const map=hud.querySelector('.mini')
  if(!map)return
  let button=map.querySelector<HTMLButtonElement>('.titan-switch')
  if(!button){
    button=document.createElement('button')
    button.className='titan-switch'
    button.dataset.act='rank-view'
    button.setAttribute('aria-keyshortcuts','\\')
    map.append(button)
  }
  button.title=say('Compare with ','对比')+viewName(otherView(view))
  button.innerHTML='<kbd>\\</kbd>'+viewName(view)
  button.setAttribute('aria-label',button.title+' · '+viewName(view))
}
