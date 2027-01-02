import { ageAction, agePaths, ageSite, awaitingPatient, gateWindow, jobProgress, type AgeOrder, type AgePath, type FirstAge } from '../game/firstAge'
import { dist2, type Frame, type Vec } from '../game/model'
import { say } from '../i18n'
import { canvas, oval, random, rect } from './art'
import { drawAgeSprite } from './ageSprites'
import './firstAge.css'

function tradition(path:AgePath) {
  if(path==='magic')return {
    name:say('Magic','魔法'), monument:say('Tide arches','引潮水廊'),
    west:say('Borrow current','借流术'),east:say('Stone seal','定形印'),
    lead:say('Give the stream a purpose','让河流听从你的法令'),
    pitch:say('Divert a spring and seal the rock. Water the high fields or wait for the wounded.','引水灌溉药圃，稳住石台。让水廊灌溉高田，或在伤员到来时施放治疗。')}
  if(path==='clan')return {
    name:say('Clans','部落'), monument:say('Ox gate','兽力重闸'),
    west:say('Twin yoke','双牛并轭'), east:say('Snare','活结绳套'),
    lead:say('Bring the last wagon home','让最后一辆牛车回家'),
    pitch:say('Free a cart and snare a boar. Drop the gate behind the convoy before the herd breaks through.','合力拖出粮车，设绳套拦住野兽。放车进寨，抢在追兽冲入之前落闸。')}
  return {
    name:say('Great beasts','巨兽'),monument:say('Shore hoist','重载索台'),
    west:say('Whistle','短笛引象'),east:say('Blue harness','蓝绳分力'),
    lead:say('Move what no one can carry','与猛犸一道搬山'),
    pitch:say('Lead a mammoth by whistle. Harness two beasts to raise beams, then lift timber or steel.','吹笛引象，把倒木拖回工地。用蓝绳让双象合力，再选木材或钢料吊上高台。')}
}

const prints=new Map<AgePath,string>()
function vignette(path:AgePath){
  const existing=prints.get(path)
  if(existing)return existing
  const g=canvas(180,108),r=random(32)
  const [sky,sun,far,hill,ground,leaf]=path==='magic'?
    ['#544d99','#ffdfa0','#5d5891','#303866','#20424a','#5aaf98']:
    path==='clan'?['#d66f4d','#ffe595','#ad4643','#673b43','#674035','#d78742']:
    ['#51749f','#f6e4ac','#596481','#334460','#253c50','#7fa19b']
  const light=g.createLinearGradient(0,0,0,89)
  light.addColorStop(0,sky);light.addColorStop(1,sun)
  g.fillStyle=light;g.fillRect(0,0,180,108)
  oval(g,sun,path==='clan'?143:35,31,12,12)
  for(let i=0;i<33;i++)rect(g,'#fff2b961',r()*194-24,10+r()*42,10+r()*30,1+r()*2)
  for(let x=0;x<180;x++){
    const height=29+Math.sin(x*.076)*10+Math.cos(x*.02)*16
    rect(g,far,x,34+height*.55+r()*2,1,58)
    rect(g,hill,x,49+height*.47+r()*4,1,49)
  }
  for(let i=0;i<32;i++){
    const x=r()*180,h=12+r()*40
    for(let j=0;j<h;j++)rect(g,hill,x-j*.16,80-h+j,j*.32+1,1)
  }
  rect(g,ground,0,80,180,28)
  for(let i=0;i<168;i++)rect(g,i%3?leaf:hill,r()*180,80+r()*28,r()*7,1)
  drawAgeSprite(g,path==='magic'?'aqueduct':path==='clan'?'gate':'hoist',94,87,99,.52,true)
  drawAgeSprite(g,path==='magic'?'mage':path==='clan'?'ox':'mammoth',35,97,path==='magic'?34:54,.4,true)
  drawAgeSprite(g,path==='magic'?'reed':path==='clan'?'flag':'timber',151,98,34,0,true)
  const png=g.canvas.toDataURL()
  prints.set(path,png)
  return png
}

export function firstAgeLobby(){
  const help=matchMedia('(pointer:coarse)').matches?
    say('Move with the stick · Tap an action or delegate','摇杆移动　·　点按行动或委托居民'):
    say('WASD move　·　O act　·　Or delegate to the town','WASD 移动　·　O 行动　·　也可委托居民完成')
  const cards=agePaths.map(path=>{
    const t=tradition(path)
    return `<button data-act="start" class="age-choice" data-first-path="${path}">
      <img alt="" src="${vignette(path)}">
      <span><b>${t.name}　·　${t.monument}</b><strong>${t.lead}</strong><small>${t.pitch}</small></span>
      <em>${say('Begin','开始试玩')}　→</em></button>`
  }).join('')
  return `<div class="age-intro"><span>${say('REDWAKE    /    I → II','赤帆营　 /　古代 → 工械时代')}</span>
    <strong>${say('The first royal work','加冕后的第一座工程')}</strong>
    <p>${say('Two towns have sworn allegiance. Choose a tradition, try both crafts and put the landmark to work.','两座城镇刚刚宣誓效忠。选择一条路线，试用两门技艺，再让第一座王国工程真正运转。')}</p></div>
    <div class="age-choices">${cards}</div>
    <div class="age-foot">${help}<span>${say('Local rehearsal · No saves','本地演练 · 不读写战役存档')}</span></div>`
}

function direction(h:Vec,target:Vec){
  const dx=target.x-h.x,dy=target.y-h.y
  return ['→','↘','↓','↙','←','↖','↑','↗'][Math.round(Math.atan2(dy,dx)*4/Math.PI+8)%8]
}

function instructions(v:FirstAge,h:Vec,tick:number){
  const t=tradition(v.path)
  if(v.lost)return say('Redwake has fallen. Reclaim the town to resume.','赤帆营失守。收复城镇后可继续。')
  if(v.escort&&!v.auto){
    if(dist2(h,v.escort)>320**2)return direction(h,v.escort)+say(' Return to the mammoth.',' 回到猛犸身边，重新领路。')
    return Math.abs(h.x-v.x)<48&&Math.abs(h.y-v.y-30)<66?say('Wait for the mammoth to catch up.','在工地等猛犸跟上来。'):
      direction(h,v)+say(' Lead your mammoth to the middle.',' 带猛犸回到中央工地。')
  }
  if(v.job?.kind==='left')return v.path==='magic'?say('The herb garden is drinking from the spring.','泉水正流入西侧药圃。'):
    v.path==='clan'?say('Both oxen are pulling the cart free.','两头牛正合力拖出粮车。'):say('A handler is guiding the mammoth.','驭兽人正在引象拖木。')
  if(v.job?.kind==='right')return v.path==='magic'?say('The seal binds the loose stone.','东侧石台正在定形。'):
    v.path==='clan'?say('The hunters tighten their snare.','猎手正在收紧活结。'):say('The pair are raising a beam.','双象正在合力抬起长梁。')
  if(v.stage==='study'){
    if(v.left&&v.right)return say('Both crafts proved. Issue a charter now or when you return.','两项技艺均已奏效。现在立项，或等你远征归来。')
    const act=ageAction(v,h,tick)
    if(act==='left')return v.path==='magic'?say('Draw water into the herb garden.','把西泉引入药圃，收获月果。'):
      v.path==='clan'?say('Yoke the oxen to rescue a cart.','合轭拉出陷在泥里的粮车。'):say('Whistle, then lead the mammoth to the centre.','吹笛后带猛犸回到中央工地。')
    if(act==='right')return v.path==='magic'?say('Seal the pier to ward nearby troops for 12s.','固定桥脚，为附近将士撑起 12 秒护阵。'):
      v.path==='clan'?say('Trap the boar. Leave a snare for pursuers.','套住野兽，在东侧留下对敌陷阱。'):say('Share the beam between two mammoths.','用蓝绳把长梁分挂在两头象身上。')
    const touch=matchMedia('(pointer:coarse)').matches
    if(!v.left&&!v.right&&dist2(v,h)<240**2)return touch?say('Walk to either sign, then tap its action here.','用摇杆走近任一标记，点按面板里的技艺。'):
      say('Walk to either marker with WASD. Use O to try its craft.','用 WASD 走近左右任一标记，按 O 试用技艺。')
    const side=v.left?'right':'left'
    return direction(h,ageSite(v,side))+say(' Approach ',' 走近')+(v.left?t.east:t.west)+(touch?say(' and tap its action.','，点按行动。'):say(' and press O.','，按 O 行动。'))
  }
  if(v.stage==='building')return say('The builders have taken over. First use will prove the design.','工匠已接手。建成后成功运转一次即可跨代。')
  if(v.stage==='failed')return say('Too late! The herd got in. Call the next convoy.','落闸晚了，追兽闯进寨子。可直接再接一队。')
  if(v.stage==='running'){
    if(v.path==='clan')return gateWindow(v,tick)==='drop'?say('The cart is clear. Drop the gate now!','牛车已过，立刻落闸！'):say('Wait for the cart. Drop the gate when prompted.','先等车通过，见到提示再落闸。')
    if(awaitingPatient(v,tick))return say('No wounded nearby. Leave it armed or switch to crops.','暂无伤员。可留阵等待，或改道灌溉。')
    return v.path==='titan'?say('The load is rising to the upper street.','重载索台正将货物吊上高台。'):
      v.mode==='heal'?say('Water seeks a wounded ally.','水廊正在寻找负伤的友军。'):say('Water rises over the high fields.','水流正越过高处农田。')
  }
  if(v.stage==='complete')return say('Works completed · ','成功运转 ')+v.uses+say(' · Try it again or choose another path.',' 次。可以再次启用，或换一条路线。')
  return v.path==='clan'?say('Admit the cart. Shut out the herd.','开闸迎车，等车通过后落闸。'):
    v.path==='magic'?say('Irrigate for fruit or heal nearby allies.','灌溉高田收获月果，或设阵治疗附近伤员。'):say('Choose a load for the new hoist.','选择要吊运入库的物资。')
}

function receipt(v:FirstAge){
  const r=v.result
  if(!r)return ''
  if(r.healed)return say('Healed ','治疗 +')+Math.round(r.healed)+say(' HP',' 生命')
  const cargo=r.good==='steel'?say('Steel','钢料'):r.good==='fruit'?say('Moonfruit','月果'):say('Timber','木材')
  return (r.added?cargo+' +'+r.added:'')+(r.added<2?say('  Overflow to town','  余货留给居民'):'')+
    (v.path==='clan'?say('  · Rally 10s',' · 全军攻速提升 10 秒'):'')
}

export function updateAgeHUD(root:HTMLElement,f:Frame,send:(order:AgeOrder|'restart')=>void){
  const v=f.basin!.firstAge!,h=f.heroes[0],tick=f.tick,t=tradition(v.path)
  let panel=root.querySelector<HTMLElement>('#age-work')
  if(!panel){
    panel=document.createElement('section')
    panel.id='age-work'
    panel.dataset.firstPath=v.path
    panel.innerHTML='<div class="age-info"></div><div class="age-progress"><i></i></div><div class="age-actions"></div><div class="age-flourish"></div>'
    panel.onpointerdown=e=>e.stopPropagation()
    panel.onclick=e=>{
      const btn=(e.target as Element).closest('button')
      if(!btn)return
      btn.blur()
      if(btn.dataset.orderAge)send(btn.dataset.orderAge as AgeOrder|'restart')
      else panel!.classList.toggle('folded')
    }
    root.querySelector('#road-hud')!.append(panel)
  }
  const title=v.era===1?say('I · Ancient','Ⅰ 古代'):say('II · Mechanics','Ⅱ 工械时代')
  const act=ageAction(v,h,tick)
  const button=(id:AgeOrder|'restart',text:string,main=false)=>`<button data-order-age="${id}"${main?' class="age-main"':''}>${main?'<kbd>O</kbd> ':''}${text}</button>`
  const labels={left:t.west,right:t.east,build:say('Commission','批准立项'),drop:say('Drop gate','落闸'),
    use:v.path==='clan'?say('Open gate','开闸接车'):v.mode==='timber'?say('Lift timber','吊运木材'):
      v.mode==='steel'?say('Lift steel','吊运钢料'):v.mode==='heal'?say('Arm healing','设治疗阵'):say('Irrigate','引水上田')}
  let actions=''
  if(!v.lost){
    if(act)actions+=button(act,labels[act],true)
    if((act==='use'||awaitingPatient(v,tick))&&v.path!=='clan')actions+=button('switch',v.mode==='timber'?say('Steel','换钢料'):
      v.mode==='steel'?say('Timber','换木材'):v.mode==='heal'?say('Irrigate','改灌溉'):say('Heal','改治疗'))
    if(v.era===1)actions+=v.auto?button('manual',say('Take over','接手')):button('delegate',say('Delegate','委托居民'))
  }
  actions+=button('restart',say('New run','重选路线'))
  const auto=v.auto?say(' · Delegated',' · 已委托'):''
  const info=`<button class="age-top"><strong>${title}</strong><span>${t.name} · ${t.monument}${auto}</span><i></i></button>
    ${v.era===1?`<div class="age-sites"><span class="${v.left?'proved':''}">${v.left?'✓':'←'} ${t.west}</span><span class="${v.right?'proved':''}">${v.right?'✓':'→'} ${t.east}</span></div>`:
      `<div class="age-gain">${receipt(v)}</div>`}
    <p>${instructions(v,h,tick)}</p>`
  const replace=(sel:string,html:string)=>{
    const el=panel!.querySelector<HTMLElement>(sel)!
    if(el.dataset.content!==html){el.innerHTML=html;el.dataset.content=html}
  }
  replace('.age-info',info)
  replace('.age-actions',actions)
  const bar=panel.querySelector<HTMLElement>('.age-progress i')!
  bar.style.transform='scaleX('+(v.escort?Math.max(0,Math.min(1,1-Math.sqrt(dist2(v.escort,v))/192)):jobProgress(v,tick))+')'
  panel.classList.toggle('drop',act==='drop')
  replace('.age-flourish',v.ascended!==undefined&&tick-v.ascended<320?
    `<strong>${say('A new age · Mechanics','王国进入工械时代')}</strong><span>${t.monument}　·　${receipt(v)}</span>`:'')
}
