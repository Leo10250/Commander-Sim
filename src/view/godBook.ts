import type { ForgottenView, God, Shrine } from '../game/forgotten'
import { dist2, type Frame } from '../game/model'
import { say, t } from '../i18n'
import { godPortrait } from './godFigures'
import { blessing, godColor, godName, relicName } from './godNames'
import type { Tale } from './trails'

const title=()=>say('The Forgotten Gods','被遗忘的诸神')
const known=(s:Shrine)=>s.seen || s.earned!==undefined
const seals=(v:ForgottenView)=>v.shrines.filter(s=>s.kind!=='overlord'&&s.earned!==undefined).length
const progress=(v:ForgottenView)=>say('Relics','圣物')+' · '+v.shrines.filter(s=>s.earned!==undefined&&!s.partnerOwned).length+'/'+v.shrines.length
const locked=(v:ForgottenView,s:Shrine)=>s.kind==='overlord'&&seals(v)<4
const key=(s:Shrine)=>'shrine/'+s.kind
const seek=(f:Frame)=>f.basin?.journey?.opening?say('F  Sense the next shrine','F  感应下一座神殿'):say('8  Seek the next shrine','8  感应下一座神殿')
const gather=()=>say('Walk into the light','走进光柱拾取圣物')
const wake=(f:Frame)=>f.basin?.journey?.opening?say('Press F to awaken the guardian','按 F 唤醒守护神'):say('Press 8 to awaken the guardian','按 8 唤醒守护神')

export function counter(k:God){
  switch(k){
    case 'mirror':return say('Face the echo · K on gold to break its guard','面向镜像 · 变金时按 K 破防')
    case 'architect':return say('Break the link · Q stops repairs','切断石链 · Q 打断修复')
    case 'storm':return say('Ground lightning at a gold rod','在金色导雷柱旁引雷')
    case 'sorcerer':return say('Find the gold shadow · Q to bash','找到金色影子 · Q 盾击')
    case 'overlord':return say('Eclipse · Stand in the bright ring','日蚀降临时站在光环内')
  }
}

function tactic(k:God){
  switch(k){
    case 'mirror':return say('It copies your last three attacks, even Crown volleys. Face the echo, press K on gold, then strike while it’s exposed.',
      '它会记住最近三招，连万剑王冠也会模仿。面朝镜像，变金时按 K 招架，趁其破防反击。')
    case 'architect':return say('It draws from walls, rubble and pillars. Break the linked stone or bash the Architect with Q before the stone arrives.',
      '它会吸收城墙、碎石和石柱。打碎相连的石块，或及时按 Q 盾击造物主。')
    case 'storm':return say('Lightning jumps between armored soldiers. Return it from a gold rod or a line of braced pikes.',
      '闪电会在重甲士兵间跳跃。借助金色引雷柱或架稳的长枪阵反弹雷击。')
    case 'sorcerer':return say('The Magus turns your soldiers against you. Bash the figure with the gold shadow using Q, or sound the horn with R to free nearby troops.',
      '法师会操纵你的士兵。找到投下金色影子的真身，按 Q 盾击，或按 R 吹响号角解救身边的士兵。')
    case 'overlord':return say('Press R to free bewitched troops. Resist the eclipse and strike from the bright ring. Stay inside it to stun the Overlord.',
      '按 R 解救被控制的士兵。抵抗日蚀的引力，站在光环上攻击，坚持到日蚀消退即可击晕霸主。')
  }
}

function guardian(f:Frame,s:Shrine){
  if(s.id!==undefined)return f.basin!.creatures.find(m=>m.id===s.id && m.hp)
}

// Only a known shrine can be a map destination. After a kill, a pinned
// trail follows that god's relic even if the fight ended far from the altar.
export function godTrail(f:Frame,pinned?:string,preview?:God):Omit<Tale,'kind'>{
  const v=f.basin!.journey!.forgotten!
  const use=f.basin!.journey!.opening?'F':'8'
  const sites=v.shrines.filter(known)
  const open=sites.filter(s=>s.earned===undefined && !s.partnerOwned && !locked(v,s))
  const s=sites.find(s=>s.kind===preview)??open.find(s=>key(s)===pinned)??
    open.find(s=>s.kind===v.focus)??open[0]??sites.find(s=>s.kind==='overlord')??
    sites.sort((a,b)=>(b.earned??0)-(a.earned??0))[0]
  const chapter=title()
  if(!s || s.earned!==undefined || locked(v,s)){
    const all=sites.some(q=>q.kind==='overlord' && q.earned!==undefined)
    const count=seals(v)
    return {title:chapter,mark:s?godName(s.kind):chapter,target:s&&key(s),hint:all?'':count?seek(f):say('Find the four relics','搜寻四件圣物'),
      status:all?say('Complete','已完成'):progress(v),
      story:all?say('You bear the Worldseal. Press O to revisit the gods and their powers.','你已获得世界之印。按 O 查看诸神与圣物之力。'):
        count?say(`Press ${use} in battle to sense another shrine. O shows your relics.`,`战斗中按 ${use} 感应下一座神殿。按 O 查看已获圣物。`):
        say('The final shrine awaits four relics. Explore the world to find their guardians.','集齐四件圣物才能开启最后的神殿。探索世界，寻找守护神。')}
  }
  const name=godName(s.kind)
  const illusions=s.kind==='sorcerer' && f.basin!.creatures.some(m=>m.divinity==='illusion'&&m.hp)
  const route={title:chapter,target:key(s),place:s.loot??(illusions?s:guardian(f,s)??s)}
  if(s.loot)return {...route,mark:relicName(s.kind),hint:gather(),radius:60,
    story:say(`${name} fell. Walk into the light to claim the ${relicName(s.kind)}.`,`${name}已陨落。走进光柱，拾取${relicName(s.kind)}。`)}
  return s.woke===undefined?{...route,mark:name,hint:wake(f),
    story:say(`Press ${use} at the shrine to wake the ${name}. Press O to study the guardian.`,`在神殿附近按 ${use} 唤醒${name}。按 O 了解这位守护神。`)}:
    {...route,mark:name,hint:counter(s.kind),story:tactic(s.kind)}
}

// Interrupt the usual road note only for a live threat. Idle statues and
// relic information have lower priority than accepting a town's pledge.
export function godDanger(f:Frame){
  const v=f.basin?.journey?.forgotten,h=f.heroes[0]
  if(!v?.discovered || !h.hp || h.back)return
  for(const q of v.signs){
    if(q.ally || f.tick>=q.at+q.wind)continue
    const d=dist2(h,q.to)
    if(q.kind==='eclipse' && d<q.radius**2){
      if(v.puppets.length&&q.at+q.wind-f.tick>75&&f.basin!.teams[0].horn>=100)
        return [say('Eclipse','日蚀'),say('R  Free your soldiers','R 解救被控制的士兵')]
      const move=d<113**2?say('Move out to the bright ring','向外走到光环上'):
        d>195**2?say('Move in to the bright ring','向内走到光环上'):
        say('Stay here · Strike from the ring','留在光环上攻击')
      return [say('Eclipse','日蚀'),move]
    }
    if(q.kind==='thunder' && dist2(h,q)<500**2){
      if(f.basin!.journey!.dragon.mounted||f.basin!.journey!.walking?.aboard)
        return [say('Thunderstrike','雷击'),say('Dismount to use a rod','下地后可用导雷柱')]
      const safe=v.rods.some(p=>dist2(p,h)<55**2)
      return [say('Thunderstrike','雷击'),safe?say('Stay at the rod to reflect it','留在导雷柱旁反弹雷击'):say('Run to a gold rod!','快跑到金色导雷柱旁！')]
    }
    if(q.kind==='rebuild' && d<350**2)return [
      q.source==='wall'?say('Draining a wall','正在吸收城墙'):q.source==='ruin'?say('Drawing rubble','正在吸收废墟碎石'):say('Drawing stone','正在吸收石柱'),
      say('Q  Bash the Architect','Q  盾击造物主')]
    if(q.kind==='meteor' && d<q.radius**2)return [say('Falling star','陨星'),say('Dodge out of the mark','闪出落点')]
  }
  if(v.scars.some(p=>f.tick<p.until && dist2(p,h)<p.radius**2))
    return [say('Burning ground','灼热地面'),say('Leave the crater','离开陨石坑')]
  const n=v.puppets.filter(p=>p.until>f.tick && f.armies[0][p.slot]?.hp && dist2(f.armies[0][p.slot],h)<472**2).length
  if(n&&v.shrines.some(s=>s.kind==='overlord'&&s.id!==undefined))
    return [say('Bewitched','被操纵'),say('R  Break the spell','R 解除控制')]
  if(n)return [say(`Bewitched · ${n}`,`士兵被操纵 · ${n}`),say('Q  Bash the Magus   R  Horn','Q 盾击法师　R 号角解救')]
}

export function godHint(f:Frame){
  const j=f.basin?.journey,v=j?.forgotten,h=f.heroes[0]
  if(!v?.discovered || !h.hp || h.back || h.slot!==-1 || j?.harvest?.flight!==undefined)return
  for(const s of v.shrines){
    if(!s.seen || s.earned!==undefined || s.partnerOwned)continue
    const m=guardian(f,s)
    const d=dist2(h,s.loot??m??s)
    if(d>440**2)continue
    if(s.loot)return [relicName(s.kind),j?.dragon.mounted||j?.walking?.aboard?say('Dismount to claim the relic','下地拾取圣物'):gather()]
    const name=godName(s.kind)
    if(locked(v,s))return [say('Sealed shrine','封印神殿')+' · '+seals(v)+'/4',seals(v)?seek(f):say('Find the four relics','搜寻四件圣物')]
    if(s.woke===undefined){
      if(j?.dragon.mounted || j?.walking?.aboard)return
      return [name,d<270**2?wake(f):say('Approach the shrine · P → O','靠近神殿 · P → O')]
    }
    if((s.stagger??0)>f.tick)return [name,say('Staggered · Strike now!','破绽大开 · 快攻击！')]
    return [name,counter(s.kind)]
  }
  const last=v.shrines.find(s=>s.earned && f.tick-s.earned<345)
  if(!last && f.tick<245 && v.shrines.some(s=>s.kind==='overlord'&&s.earned===0))
    return [relicName('overlord'),blessing('overlord')]
  if(last){
    if(f.tick-last.earned!<185 || last.kind==='overlord')return [relicName(last.kind),blessing(last.kind)]
    return seals(v)===4?[godName('overlord'),say('Final shrine revealed · P → O','最终神殿已现身 · P → O')]:
      [progress(v),seek(f)]
  }
}

function battleNote(f:Frame,v:ForgottenView,s:Shrine){
  const cast=v.signs.find(q=>q.god===s.kind && !q.ally && q.at+q.wind>f.tick)
  const remaining=cast?' · '+((cast.at+cast.wind-f.tick)/60).toFixed(1)+say('s',' 秒'):''
  switch(s.kind){
    case 'mirror':return s.blades?say('Crown of Blades','万剑王冠')+remaining:say('Copied weapon · ','模仿武器 · ')+t(s.weapon??f.heroes[0].weapon??'sword')
    case 'architect':return cast?.kind==='rebuild'?say('Repair','修复')+remaining:
      say('Pillars standing · ','石柱 · ')+f.basin!.creatures.filter(m=>m.divinity==='pillar'&&m.hp).length
    case 'storm':return cast?.kind==='thunder'?say('Thunderstrike','雷击')+remaining:
      say('Gold rods · ','导雷柱 · ')+v.rods.length
    case 'sorcerer':return say('Bewitched soldiers · ','被操纵的士兵 · ')+v.puppets.length
    case 'overlord':return cast?.kind==='eclipse'?say('Eclipse','日蚀')+remaining:
      say('Burning craters · ','灼热陨石坑 · ')+v.scars.length
  }
}

export function godRecord(page:HTMLElement,f:Frame,path:Tale,index:number,tracked:boolean){
  const v=f.basin!.journey!.forgotten!,s=v.shrines.find(q=>key(q)===path.target)
  if(!s){page.textContent=path.story;return}
  const k=s.kind,m=guardian(f,s),claimed=s.earned!==undefined
  const rank=s.partnerOwned?say('Partner’s shrine','另一位领主的神殿'):claimed?say('Relic claimed','已获圣物'):locked(v,s)?say('Sealed','封印中'):s.loot?say('Relic awaits','等待拾取'):
    m?(s.stagger??0)>f.tick?say('Staggered','失衡'):say('In battle','战斗中'):say('Dormant','沉睡中')
  const track=path.place?`<button id="gods-track"><kbd>${index+1}</kbd> ${tracked?say('Untrack','取消追踪'):say('Track','追踪')}</button>`:''
  const count=seals(v)
  const tabs=v.shrines.map(q=>{
    if(!known(q))return `<i aria-label="${say('Undiscovered','未发现')}">?</i>`
    return `<button data-god="${q.kind}" title="${godName(q.kind)}" aria-label="${godName(q.kind)}"
      style="--glow:${godColor[q.kind]}" aria-pressed="${q===s}">${q.earned!==undefined?'<b>✓</b>':''}</button>`
  }).join('')
  const route=claimed?count<4?seek(f):v.shrines.some(q=>q.kind==='overlord' && q.earned!==undefined)?say('All five powers are active','五种神力均已生效'):say('The last shrine is open','最终神殿已开启'):
    m?battleNote(f,v,s):path.hint
  page.innerHTML=`<div class="god-book" style="--glow:${godColor[k]}">
    <div class="god-strip">${title()}<span>${progress(v)}</span></div>
    <div class="god-tabs">${tabs}</div>
    <div class="god-sheet">
      <div class="god-print"></div>
      <div class="walk-condition">
        <small>${rank}</small><strong>${godName(k)}</strong>
        ${m?`<div class="walk-gauge" style="--tone:var(--glow);--hp:${100*m.hp/m.max}%">
          ${say('Health','生命')}<b>${Math.ceil(m.hp)} / ${m.max}</b><i></i></div>`:''}
        ${track}
      </div>
    </div>
    <div class="roll god-notes">
      <div class="cry">${route}</div>
      ${!claimed && !s.loot && !locked(v,s)?`<p>${tactic(k)}</p>`:''}
      <h4>${relicName(k)}</h4>
      <p>${blessing(k)}</p>
    </div>
  </div>`
  for(const btn of page.querySelectorAll<HTMLButtonElement>('[data-god]')){
    const q=v.shrines.find(r=>r.kind===btn.dataset.god)!
    btn.append(godPortrait(q.kind,f.tick,q.weapon,q.worn))
  }
  page.querySelector('.god-print')!.append(godPortrait(k,f.tick,s.weapon,s.worn))
}
