import { Street, workSeconds } from '../game/street'
import { inside, plot } from '../game/streetMap'
import { icon, sigil } from './icons'
import { StreetScene } from './streetScene'
import { zh as preferredChinese } from '../i18n'
import './street.css'

const crest=`<svg viewBox="0 0 24 28" shape-rendering="crispEdges" aria-hidden="true">
  <path fill="#1a3478" stroke="#ffbd50" stroke-width="2" d="M2 2h20v18l-10 6-10-6z"/>
  <path fill="#255ccc" d="M3 3h9v21l-9-5z"/>
  <path fill="#fff3a5" d="M11 5h2v5h2v2h4v2h-4v2h-2v5h-2v-5H9v-2H5v-2h4v-2h2z"/></svg>`
const hammer=`<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
  <path stroke="#352136" stroke-width="4" d="M2 14L11 5"/><path stroke="#da8042" stroke-width="2" d="M2 14L11 5"/>
  <path fill="#b4cbeb" stroke="#252039" d="M4 3L7 0H10L16 6V9L13 12Z"/><path fill="#fff9d9" d="M5 3L8 1H10L14 5L12 7Z"/><path fill="#f5af39" d="M8 7L11 4L13 6L10 9Z"/></svg>`
export function startStreet(){
  const lang=new URLSearchParams(location.search).get('lang')
  const zh=lang ? lang.startsWith('zh') : preferredChinese
  const say=(en:string,cn:string)=>zh?cn:en
  document.documentElement.lang=zh?'zh-CN':'en'
  document.title=say('Redwake · Moonwell Street','赤帆营 · 星泉街')+' — Commander Sim'
  const app=document.querySelector<HTMLElement>('#app')!
  const scene=new StreetScene()
  let s=new Street()
  let paused=false,hidden=false,reason='',until=0,overview=false
  const normal=()=>Math.max(1,Math.floor(Math.min(innerWidth/615,innerHeight/340)+.12))
  let zoom=normal()
  window.addEventListener('resize',()=>{zoom=normal()})
  app.innerHTML=`<div class="street">
    <div class="st-map"></div>
    <div class="st-controls">
      <div class="st-place st-glass">${crest}<div><b>${say('Moonwell Street','星泉街')}</b><small>${say('REDWAKE','赤帆营 · 魔法王国')}</small></div></div>
      <div class="st-camera st-glass">
        <button data-do="out" aria-label="${say('Zoom out','缩小')}">−</button>
        <button data-do="scale" title="${say('Default view','恢复默认视野')}" class="st-scale"></button>
        <button data-do="in" aria-label="${say('Zoom in','放大')}">+</button>
        <button data-do="pause" aria-label="${say('Pause','暂停')}">${icon('menu')}</button>
      </div>
      <button class="st-plot" data-do="build">${hammer}<span>${say('Watchtower','箭塔地基')}</span></button>
      <div class="st-dock">
        <div class="st-tip st-glass" aria-live="polite"></div>
        <div class="st-actions st-glass">
          <span class="st-move"><kbd>WASD</kbd>${say('Move','移动')}</span>
          <button data-do="guard">${sigil('block')}<span></span><kbd>1</kbd></button>
          <button data-do="attack">${sigil('attack')}${say('Slash','挥剑')}<kbd>J</kbd></button>
          <button class="st-work" data-do="build">${hammer}<span></span><kbd>B</kbd><i></i></button>
        </div>
      </div>
    </div>
    <div class="st-shade" hidden><section class="st-glass">
      <h2>${say('Paused','已暂停')}</h2>
      <p>${say('Walk with WASD or click the ground. Circle the hall and try crossing the river.','用 WASD 或点地面走动。试着绕到议会后面，再带队过桥。')}</p>
      <p>${say('B orders the tower. Its archer holds the bridge. Scroll to zoom. H hides the interface.','B 下令建塔，弓手会自动守桥。滚轮调节视野，H 隐藏界面。')}</p>
      <button data-do="pause">${say('Resume','继续行走')}<kbd>Esc</kbd></button>
      <button data-do="reset">${say('Restart street','重置街区')}<kbd>R</kbd></button>
      <button data-do="hide">${say('Hide controls','隐藏界面')}<kbd>H</kbd></button>
    </section></div>
  </div>`
  const find=<T extends HTMLElement=HTMLElement>(selector:string)=>app.querySelector<T>(selector)!
  const map=find('.st-map'),view=scene.g.canvas
  map.append(view)
  const marker=find('.st-plot'),work=find<HTMLButtonElement>('.st-work')
  const tip=find('.st-tip'),guard=find('[data-do="guard"] span')
  const status=find('.st-work span'),scale=find('.st-scale')
  const keys=new Set<string>()
  const stages=zh?['铺设地基','架设梁柱','砌筑塔身','铺设射台','屋顶封瓦']:['Foundation','Timber frame','Stonework','Firing deck','Blue tiles']
  function message(value:string){
    reason=value
    until=s.time+2.6
  }
  function togglePause(){
    paused=!paused
    keys.clear()
    find('.st-shade').hidden=!paused
  }
  function action(name:string){
    if(name==='pause'){togglePause();return}
    if(name==='hide'){
      hidden=!hidden
      find('.st-controls').hidden=hidden
      if(paused)togglePause()
      return
    }
    if(name==='reset'){
      if(paused)togglePause()
      s=new Street()
      zoom=normal()
      overview=false
      until=0
      return
    }
    if(paused)return
    if(name==='guard')s.formation()
    if(name==='attack')s.attack()
    if(['scale','in','out','attack'].includes(name))overview=false
    if(name==='scale')zoom=normal()
    if(name==='in')zoom=Math.min(7,zoom+1)
    if(name==='out')zoom=Math.max(1,zoom-1)
    if(name==='build'){
      if(s.finished)s.raid()
      else if(!s.built&&!s.build()){
        message(say('Step outside the marked plot first.','你正站在地基上，走出木桩再开工。'))
        return
      }
      until=0
      // Observe remote work without issuing a move order to the player.
      const right=scene.left+innerWidth/scene.scale,bottom=scene.top+innerHeight/scene.scale
      overview=overview||plot.x<scene.left+48||plot.x+172>right||
        plot.y-137<scene.top||plot.y+75>bottom-75/scene.scale
    }
  }
  const actions:Record<string,string>={KeyB:'build',Digit1:'guard',KeyJ:'attack',KeyR:'reset',Escape:'pause',KeyH:'hide',
    Equal:'in',Minus:'out',Digit0:'scale'}
  const moveKeys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight']
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return
    if(actions[e.code]||moveKeys.includes(e.code)){
      e.preventDefault()
      if(e.repeat)return
      if(!paused)keys.add(e.code)
      if(actions[e.code])action(actions[e.code])
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>keys.clear())
  app.addEventListener('click',e=>{
    const button=(e.target as Element).closest<HTMLButtonElement>('[data-do]')
    if(button){action(button.dataset.do!);button.blur()}
  })
  map.addEventListener('pointerdown',e=>{
    if(paused||e.button!==0)return
    const x=e.clientX/scene.scale+scene.left,y=e.clientY/scene.scale+scene.top
    if(!s.built&&inside(x,y,plot))action('build')
    else {overview=false;s.go({x,y})}
  })
  let lastWheel=0
  map.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey)return
    e.preventDefault()
    if(performance.now()-lastWheel<160)return
    lastWheel=performance.now()
    action(e.deltaY<0?'in':'out')
  },{passive:false})
  function label(el:HTMLElement,text:string){if(el.textContent!==text)el.textContent=text}
  function hud(){
    if(hidden)return
    label(guard,s.follow?say('Hold','原地驻守'):say('Follow','亲卫跟随'))
    label(scale,Number(scene.scale.toFixed(1))+'×')
    marker.hidden=s.built
    if(!s.built){
      marker.style.left=round((plot.x-scene.left)*scene.scale)+'px'
      marker.style.top=round((plot.y-32-scene.top)*scene.scale)+'px'
    }
    work.disabled=s.built&&(!s.finished||s.fighting)
    work.style.setProperty('--progress',(s.finished?0:s.progress*100)+'%')
    const remaining=Math.ceil((1-s.progress)*workSeconds)
    label(status,!s.built?say('Build tower','建造箭塔'):!s.finished?
      stages[Math.max(0,s.phase)]+' · '+remaining+say('s',' 秒'):s.fighting?say('Guarding','守桥中'):say('Another raid','再守一轮'))
    const text=s.time<until?reason:overview?
      say('Tower view  ·  Move to return to your ruler','箭塔视角　·　移动即可回到君主身边'):!s.built?
      (s.time<10?say('Click to walk  ·  B builds a watchtower in 7s to guard the bridge','点地面也能走动　·　箭塔 7 秒建成，弓手自动守桥'):
      say('Try walking behind the crescent hall.','试着绕到新月议会背后，看看屋檐下的自己。')):
      !s.finished?say('Builders at work  ·  Raiders will come from the east','工匠正在建塔　·　完工后，袭击者将从东桥来犯'):
      s.fighting?say('East bridge  ·  Repelled ','东桥迎敌　·　已击退 ')+(4-s.pending-s.foes.length)+' / 4':
      say('Bridge secured  ·  R to rebuild','东桥守住了　·　按 R 重置街区，再看一次施工')
    label(tip,text)
  }
  const {round}=Math
  let last=performance.now()
  const down=(a:string,b:string)=>Number(keys.has(a)||keys.has(b))
  function render(now:number){
    const elapsed=Math.min(.1,(now-last)/1000)
    last=now
    if(!paused){
      const x=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')
      const y=down('KeyS','ArrowDown')-down('KeyW','ArrowUp')
      if(x||y||s.finished&&!s.fighting)overview=false
      if(keys.has('KeyJ'))s.attack()
      for(let d=elapsed;d>0;d-=1/60)s.step(Math.min(1/60,d),x,y)
    }
    scene.frame(s,innerWidth,innerHeight,zoom,overview)
    hud()
    requestAnimationFrame(render)
  }
  requestAnimationFrame(render)
}
