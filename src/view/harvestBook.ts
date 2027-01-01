import { canBoardBeam, panel, type HarvestView, type Machine } from '../game/harvesters'
import { dist2, type Frame } from '../game/model'
import { say, t } from '../i18n'
import { townName } from './frontierText'
import { hardwareName, machinePortrait } from './harvestArt'

const count=(v:HarvestView,role:Machine['role'])=>v.machines.filter(m=>m.hp&&m.role===role).length
const partnerForge=(f:Frame)=>f.basin?.journey?.realms?.mode==='war'?
  say('The rival player commands the machines.','机甲军团由敌对玩家指挥。'):say('Your partner commands the machines.','机甲军团由队友指挥。')
const order=(v:HarvestView,f:Frame)=>v.partnerForge && f.basin?.journey?.realms?.mode==='war'?say('Rival kingdom','敌对王国'):v.partnerForge?({
  escort:say('Escorting your partner','护送队友'),guard:say('Guarding the forge','守卫熔炉'),hunt:say('Hunting the fleet','猎杀舰队')
})[v.mode]:({
  escort:say('Escort me','护送我'),guard:say('Guard the forge','守卫熔炉'),hunt:say('Hunt the fleet','猎杀舰队')
})[v.mode]
const title=()=>say('The Harvesters','收割者')
const captive=(m:Machine)=>m.prisoner?.name??(m.prisoner?t(m.prisoner.kind):say('Captive','俘虏'))
const voyage=()=>say('Stay aboard to reach the mothership. Press Space to jump free.','搭乘飞碟直达母舰。按空格键可提前脱身。')

// Keep the moving rescue target and the permanent sites on one trail.
// A rescue can take priority over a forge the player already knows.
function target(v:HarvestView){
  const p=v.trail
  if(v.flight!==undefined)return v.mother
  if(!p)return
  const flight=v.machines.find(m=>m.hp&&(m.role==='cage'||m.role==='harvester'||m.role==='yard')&&dist2(p,m)<4)
  if(flight)return flight
  return v.foundry&&(!v.fleet||dist2(p,v.forge)<dist2(p,v.mother))?v.forge:v.mother
}

export function harvestTrail(f:Frame){
  const use=f.basin?.journey?.opening?'F':'6', orders=f.basin?.journey?.opening?'F':'7'
  const v=f.basin!.journey!.harvest!,m=target(v)
  const route={title:title(),place:v.flight!==undefined?v.mother:v.trail,mark:m?hardwareName(m.role):title()}
  if(!m)return {...route,status:say('Silent','已平息'),hint:'',
    story:v.liberated&&v.fleet?say(`The ship fell. ${v.freed} prisoners walked free.`,`母舰坠毁，${v.freed} 名俘虏重获自由。`):
      say('The forge has gone cold. Its drones no longer collect wreckage.','熔炉已经熄灭，工蜂不再收集残骸。')}
  if(v.flight!==undefined)return {...route,hint:say('Space  Jump free','空格  脱身'),story:voyage()}
  if(v.gate?.open)return {...route,place:v.gate,radius:76,mark:say('Return pad','返航台'),hint:say(`${use}  Escape with the rescued`,`${use}  带上获救者撤离`),
    story:say('Use the green pad at the south end of the deck to return to where the beam caught you.','使用甲板南端的绿色返航台，带获救的人回到被掳走的地点。')}
  if(m.role==='yard')return {...route,hint:hardwareName('yard'),story:m.ally?
    say('Allied drones feed this foundry with local scrap.','友军工蜂会用附近的残骸为铸造厂提供原料。'):
    say('It builds walkers even without the Sun Forge. Destroy it or intercept the drones.','即使失去烈日熔炉，它仍会制造机甲。摧毁铸造厂或拦截工蜂。')}
  if(m.role==='forge'){
    if(m.ally&&v.partnerForge)return {...route,radius:133,hint:order(v,f),story:partnerForge(f)}
    if(m.ally)return {...route,radius:133,hint:say(`${orders}  Orders   R  Volley`,`${orders}  切换命令   R  齐射`),
      story:say('The forge works for you. Follow the drones back to the machines they build.','熔炉已归你所有。跟随工蜂返回工厂，查看新造的机甲。')}
    const left=count(v,'relay')
    return {...route,radius:133,hint:left?say(`Destroy the relays · ${left} left`,`摧毁中继塔 · 剩 ${left} 座`):say(`${use}  Take the forge`,`${use}  接管熔炉`),
      story:left?say(`Break both relays. Spare the forge and press ${use} beside it to claim its army.`,`击碎两座中继塔，保留熔炉。在炉旁按 ${use} 接管机甲军队。`):
        say(`The relays are down. Press ${use} at the forge before it falls.`,`中继塔已毁。在熔炉倒下前靠近按 ${use} 接管。`)}
  }
  if(m.role==='harvester')return {...route,hint:say('Q  Break the beam','Q  打断牵引光束'),
    story:say('A captive is still in the air. Interrupt the saucer or follow it home.','俘虏还在空中。打断飞碟的牵引，或跟它返回母舰。')}
  if(m.role==='cage')return {...route,mark:captive(m),radius:94,hint:say(`${use}  Open the cage`,`${use}  打开囚笼`),
    story:say(`Free ${captive(m)}. Each cage powers the mothership’s shield.`,`救出 ${captive(m)}。每个囚笼都在为母舰护盾供能。`)}
  const pods=count(v,'cage')
  return {...route,hint:pods?say(`${use}  Free the captives`,`${use}  解救俘虏`):say('Destroy the mothership','摧毁母舰'),
    story:pods&&!canBoardBeam(v,f.visiting)?say(`Press ${use} by each cage beneath the ship to bring down its shield.`,`靠近母舰下方的囚笼，按 ${use} 逐个打开，解除护盾。`):
      pods?say(`Ride a beam with ${use}. Open the cages beneath the ship to bring down its shield.`,`在飞碟旁按 ${use} 搭乘光束。打开母舰下方的囚笼，解除护盾。`):
      say('The shield is down. Destroy the ship to end the abductions.','护盾已破。摧毁母舰，终止掳掠。')}
}

// Only immediate hazards can displace throne and mount prompts.
export function harvestDanger(f:Frame){
  const use=f.basin?.journey?.opening?'F':'6'
  const h=f.heroes[0],v=f.basin?.journey?.harvest
  if(!v?.discovered||!h.hp||h.back)return
  if(v.flight!==undefined)return [say('Bound for the mothership','正前往母舰'),say('Space  Jump free','空格  提前脱身')]
  if(v.gate&&(panel(v,h)?.role==='cage'||v.gate.open&&dist2(h,v.gate)<76**2))return harvestHint(f)
  for(const m of v.machines){
    const c=m.cast
    if(m.ally||!m.hp||!c||dist2(c.to,h)>(c.kind==='fuse'?c.r+36:c.r)**2)continue
    if(c.kind==='fuse')return [say('Walker overloading!','机甲即将自爆！'),say('Get out of the blast','快离开爆炸范围')]
    if(c.kind==='lock')return [say('The beam has me!','我被锁定了！'),canBoardBeam(v,f.visiting)?say(`Dodge or press ${use} to ride`,`闪避，或按 ${use} 搭乘`):say('Dodge the beam','闪避牵引光束')]
    if(c.kind==='pulse'||c.kind==='scorch')return [hardwareName(m.role),say('Dodge the marked ground','快闪出标记区域')]
  }
}

export function harvestHint(f:Frame){
  const use=f.basin?.journey?.opening?'F':'6', orders=f.basin?.journey?.opening?'F':'7'
  const j=f.basin?.journey,v=j?.harvest,h=f.heroes[0]
  if(!v?.discovered||!h.hp||h.back||h.slot!==-1||j?.dragon.mounted||j?.walking?.aboard)return
  const last=v.last&&f.tick-v.last.at<150?v.last.kind:undefined
  const m=panel(v,h)
  if(m?.role==='cage')return [captive(m),m.cast?.product?say(`${use}  Rescue before the copy hatches`,`${use}  在复制完成前救出俘虏`):
    m.prisoner?.kind==='fireDrake'?say(`${use}  Unleash the dragon`,`${use}  释放火龙`):say(`${use}  Free them · Weaken the shield`,`${use}  解救俘虏，削弱护盾`)]
  if(v.gate?.open)return dist2(h,v.gate)<76**2?[say('Return pad','返航台'),say(`${use}  Escape with the rescued`,`${use}  带上获救者撤离`)]:
    [say('Return pad online','返航台已开启'),say('Green rings · South deck','前往甲板南端绿色光环')]
  if(last==='escaped')return [say('Prison break','越狱成功'),say('Survivors returned safely','幸存者平安归来')]
  if(m?.role==='forge'&&!m.ally&&!count(v,'relay'))return [say('Relays down','中继塔已毁'),say(`${use}  Claim the forge and its army`,`${use}  接管熔炉和机甲军队`)]
  if(last==='freedom')return [say('The mothership fell','母舰坠毁'),say('The skies are clear','掳掠结束了')]
  const forgeHint=()=>v.partnerForge?[partnerForge(f),order(v,f)]:[
    last==='bound'?say('The machines are yours','机甲军团已听你指挥'):hardwareName('forge')+' · '+order(v,f),
    say(`${orders}  Orders   R  Volley`,`${orders}  切换命令   R  齐射`)]
  if(last==='bound'||last==='orders')return forgeHint()
  if(last==='rescue')return [say('Prisoner freed','俘虏获救'),say('P → H  Rescue log','P → H  救援记录')]
  if(last==='ruins')return [say('Forge destroyed','熔炉已毁'),say('Production has stopped','生产已停止')]
  if(last==='taken'){
    const name=target(v)?.prisoner?.name
    return [name?say(`${name} was taken`,`${name} 被掳走了`):say('A prisoner was taken','有人被掳走了'),say('P → H  Track the cage','P → H  追踪囚笼')]
  }
  if(m?.role==='harvester'&&!canBoardBeam(v,f.visiting))return [hardwareName(m.role),say('Q  Cut the beam','Q  切断光束')]
  if(m?.role==='harvester')return m.loaded||m.cast?.kind==='lock'?
    [say('They’re taking someone!','有人正被掳走！'),say(`Q  Cut the beam   ${use}  Ride`,`Q  切断光束   ${use}  搭乘`)]:
    [hardwareName(m.role),say(`${use}  Ride to the mothership`,`${use}  搭乘飞碟前往母舰`)]
  if(v.fleet&&v.mother.hp&&dist2(v.mother,h)<311**2){
    const left=count(v,'cage')
    return left?[say(`Shielded · ${left} cages`,`护盾开启 · ${left} 个囚笼`),say(`Approach a cage and press ${use}`,`靠近囚笼按 ${use} 解救俘虏`)]:
      [say('Shield down','护盾已破'),say('Attack the mothership','攻击母舰')]
  }
  if(v.foundry&&v.forge.hp&&dist2(v.forge,h)<337**2){
    if(v.forge.ally)return forgeHint()
    const left=count(v,'relay')
    return left?[say(`Relays left · ${left}`,`剩余中继塔 · ${left}`),say('Break them to take the forge','击碎中继塔，接管熔炉')]:
      [say('Relays down','中继塔已毁'),say(`Approach the forge and press ${use}`,`靠近熔炉按 ${use} 接管`)]
  }
  if(v.machines.some(m=>m.hp&&!m.ally&&m.role==='sentinel'&&(m.shield??0)>f.tick&&dist2(m,h)<235**2))
    return [say('Shots reflect!','护盾会反射弹丸！'),say('Flank the sentinel or bash with Q','绕到哨卫身后，或按 Q 破防')]
  if(v.machines.some(m=>m.hp&&!m.ally&&m.cast?.product==='yard'&&dist2(m,h)<325**2))
    return [say('Building a foundry','正在建立铸造厂'),say('Q  Interrupt the drone','Q  打断工蜂建造')]
  const yard=v.machines.find(q=>q.stores&&q.hp&&dist2(q,h)<249**2)
  if(yard)return [hardwareName('yard'),yard.ally?say('Drones bring scrap here','工蜂运送残骸至此'):say('Intercept drones to stop production','拦截工蜂，阻止生产')]
  if(v.machines.some(m=>m.hp&&!m.ally&&m.loaded&&m.role==='drone'&&dist2(m,h)<218**2))
    return [say('Salvage drone','拾荒工蜂'),say('Follow the scrap to the forge','跟随工蜂找到熔炉')]
}


function signal(m:Machine,state:string,rows:[string,number][]){
  return `<div class="harvest-signal" data-source="${m.ally?'royal':m.role}">
    <div class="harvest-print"></div>
    <div class="walk-condition">
      <small>${state}</small><strong>${hardwareName(m.role)}</strong>
      <div class="walk-gauge" style="--tone:var(--signal);--hp:${100*Math.max(0,m.hp)/m.max}%">
        ${say('Hull','耐久')}<b>${Math.max(0,Math.ceil(m.hp))} / ${m.max}</b><i></i>
      </div>
      ${rows.map(([name,n])=>`<div class="harvest-row">${name}<b>${n}</b></div>`).join('')}
    </div>
  </div>`
}

function fleetLog(f:Frame,v:HarvestView){
  const use=f.basin?.journey?.opening?'F':'6'
  const cages=v.machines.filter(m=>m.hp&&m.role==='cage')
  const people=cages.filter(m=>m.prisoner).map(m=>{
    const person=m.prisoner!,town=person.from===undefined?undefined:f.basin!.frontier!.towns[person.from]
    const home=town?townName(town):person.slot!==undefined?say('Our company','我军'):t(person.kind)
    const name=captive(m)
    const copy=m.learned==='shield'?say('Shield link','联盾哨卫'):m.learned==='repair'?say('Rebuilder','重构者'):hardwareName('wyrm')
    const scan=m.cast?.product?' → '+copy+' · '+Math.ceil((m.cast.at+m.cast.wind-f.tick)/60)+say('s',' 秒'):''
    return `<div class="harvest-row"><b>${name}</b>${scan||(name===home?say('Captive','俘虏'):home)}</div>`
  }).join('')
  const carried=v.machines.filter(m=>m.hp&&m.role==='harvester'&&m.loaded&&m.id!==v.flight).length
  const state=v.liberated?say('Destroyed','已摧毁'):cages.length?say('Shield active','护盾开启'):say('Exposed','护盾已破')
  const actions=v.flight!==undefined?voyage():
    v.gate?.open?say(`Press <kbd>${use}</kbd> in the green rings to take the survivors back.`,`在绿色光环中按 <kbd>${use}</kbd> 带幸存者返航。`):
    v.liberated?say('The ship fell. Every cage opened.','母舰坠落，所有囚笼都打开了。'):
    !canBoardBeam(v,f.visiting)?say(`<kbd>${use}</kbd> Open a cage. <kbd>Q</kbd> Interrupt the saucer.`,`<kbd>${use}</kbd> 打开囚笼　<kbd>Q</kbd> 打断飞碟牵引`):
    say(`<kbd>${use}</kbd> Ride a beam or open a cage. <kbd>Q</kbd> Interrupt the saucer.`,
       `<kbd>${use}</kbd> 搭乘飞碟或打开囚笼　<kbd>Q</kbd> 打断飞碟牵引`)
  return signal(v.mother,state,[[say('Cages','囚笼'),cages.length],[say('New captives','新俘虏'),v.stolen],[say('Freed','获救'),v.freed]])+
    `<div class="roll harvest-notes">
      <div class="cry">${actions}</div>
      ${people||carried?`<h4>${say('Prisoners','被囚者')}</h4>
        ${carried?`<div class="harvest-row">${say('In transit','运送中')}<b>${carried}</b></div>`:''}${people}`:''}
      ${v.liberated?'':`<p>${cages.length?say('The cages feed the shield. Release the prisoners first.','囚笼为母舰护盾供能。先解救俘虏。'):
        say('The shield is down. Strike before another captive arrives.','护盾已破。趁新的俘虏到达前发动攻击。')}</p>
        ${count(v,'sentinel')?`<p>${say('Sentinels reflect shots. Flank them or bash with Q.','哨卫会反射弹丸。绕到身后或按 Q 破防。')}</p>`:''}`}
    </div>`
}

function forgeLog(f:Frame,v:HarvestView){
  const use=f.basin?.journey?.opening?'F':'6', orders=f.basin?.journey?.opening?'F':'7'
  const mill=v.forge,left=count(v,'relay')
  const state=!mill.hp?say('Ruins','废墟'):mill.ally?order(v,f):left?say('Shield active','护盾开启'):say('Ready to claim','可接管')
  const yard=v.machines.find(q=>q.hp&&q.stores?.known)
  const actions=!mill.hp?(yard?say('The field foundry is still active.','前线铸造厂仍在运转。'):say('The forge is cold. The production line lies silent.','熔炉熄灭，工厂已经停产。')):
    mill.ally&&v.partnerForge?partnerForge(f):
    mill.ally?say(`<kbd>${orders}</kbd> Escort, guard or hunt　<kbd>R</kbd> Call a volley`,`<kbd>${orders}</kbd> 护送、守卫或猎杀　<kbd>R</kbd> 召唤齐射`):
    left?say(`Destroy the relays. Press <kbd>${use}</kbd> by the forge to seize its machines.`,`击碎中继塔，在炉旁按 <kbd>${use}</kbd> 接管机甲军队。`):
      say(`The relays fell. Press <kbd>${use}</kbd> beside the forge to take command.`,`中继塔已毁，在炉旁按 <kbd>${use}</kbd> 接管机甲军队。`)
  const army=(['drone','walker','wyrm','sentinel'] as const).map(role=>{
    const n=v.machines.filter(m=>m.hp&&m.role===role&&m.origin!=='fleet').length
    return `<div>${hardwareName(role)} <b>${n}</b></div>`
  }).join('')
  const work=mill.cast?.kind==='build'?say('Assembling','正在组装'):say('Blueprint','图纸')
  const product=mill.cast?.product??v.design??(v.level>=3?'wyrm':'walker')
  return signal(mill,state,[[say('Tier','等级'),v.level],[say('Scrap','库存残骸'),v.stock],[say('Delivered','已运抵'),v.delivered]])+
    `<div class="roll harvest-notes"><div class="cry">${actions}</div>
      <h4>${mill.ally?say('Our machines','我方机甲'):say('Machines','机甲军团')}</h4>
      <div class="harvest-units">${army}</div>
      ${yard?`<p><b>${hardwareName('yard')}</b> · ${say('Scrap','库存残骸')} ${yard.stores!.stock} · ${yard.cast?.product?hardwareName(yard.cast.product):say('Awaiting salvage','等待残骸运抵')}</p>`:''}
      ${mill.hp?`<p><b>${work} · ${hardwareName(product)}</b> · ${say('2 scrap','2 份残骸')}</p>
        <p>${v.design?say('A recovered blueprint changes the next machine.','从残骸中回收的图纸将改变下一台机甲。'):v.level>=3?say('Drones bring wreckage back to build steel wyrms.','工蜂将残骸运回熔炉，铸造钢铁飞龙。'):
          say('Follow the drones. On the sixth delivery the forge can build steel wyrms.','跟随工蜂。运抵六份残骸后，熔炉就能制造钢铁飞龙。')}</p>`:''}
    </div>`
}

function objective(v:HarvestView,m:Machine){
  if(m.role==='forge'){
    const left=count(v,'relay')
    return m.ally?say('Return to the forge','返回熔炉'):left?say(`Break the relays · ${left} left`,`摧毁中继塔 · 剩 ${left} 座`):
      say('Claim the forge','接管熔炉')
  }
  if(m.role==='cage')return say(`Free ${captive(m)}`,`救出 ${captive(m)}`)
  if(m.role==='harvester')return say('Intercept the saucer','拦截飞碟')
  if(m.role==='yard')return hardwareName('yard')
  return count(v,'cage')?say('Free the prisoners','解救俘虏'):say('Destroy the mothership','摧毁母舰')
}

export function harvestRecord(page:HTMLElement,f:Frame,index:number,tracked:boolean){
  const v=f.basin!.journey!.harvest!,focus=target(v)
  const first=focus?.role==='forge'||!v.fleet
  const fleet=v.fleet?fleetLog(f,v):'',forge=v.foundry?forgeLog(f,v):''
  const route=focus||v.gate?.open?`<div class="harvest-target">${v.gate?.open?say('Return pad','返航台'):objective(v,focus!)}
    <button id="harvest-track"><kbd>${index+1}</kbd> ${tracked?say('Untrack','取消追踪'):say('Track','追踪')}</button></div>`:''
  page.innerHTML=route+(first?forge+fleet:fleet+forge)
  for(const slot of page.querySelectorAll('.harvest-print')){
    const key=slot.parentElement!.dataset.source
    slot.append(machinePortrait(key==='mother'?'mother':'forge',f.tick,key==='royal'))
  }
}
