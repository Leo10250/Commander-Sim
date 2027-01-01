import { dist2, type Frame } from '../game/model'
import { fieldBlade, handoffRange, pieces, type Legacy, type RelicId, type RelicView } from '../game/relics'
import { slotOf } from '../game/treasures'
import { say, t } from '../i18n'
import './captainGear.css'

function effect(id:RelicId){
  switch(id){
    case 'conduit':return say('Chain lightning','连锁闪电')
    case 'caldera':return say('Eruption and knockback','熔岩击退')
    case 'harvest':return say('Sweep and heal on hit','环斩回血')
    case 'vortex':return say('Pull enemies closer','旋斩聚敌')
    case 'vein':return say('Stun foes in a line','直线击晕')
    case 'glacier':return say('Fan of five ice arrows','五箭冰冻')
    case 'sunfall':return say('Sunfall slash','剑气横扫')
    case 'phoenix':return say('Revive once a minute','每分钟可复活一次')
  }
}

const nearby=(f:Frame,r:Legacy)=>{
  const h=f.heroes[0]
  return (r.holder==='captain'||r.holder==='ally')&&h.hp>0&&!h.back&&h.slot<0&&dist2(h,r)<=handoffRange**2
}

// Co-op is live while the armory is open. A captain can approach or ride
// away without any change to the bag. Do not rebuild the panel every tick.
export function handoffKey(f:Frame,v:RelicView){
  return [...v.officers.map(o=>o.serial+'-'+o.merit),
    ...pieces(v).filter(r=>nearby(f,r)).map(r=>r.id)].join(',')
}

export function handoff(f:Frame,r:Legacy){
  const j=f.basin!.journey!,v=j.relic!
  const history=r.past.map(p=>p.holder==='enemy'?say('Rival army','敌军'):p.name||say('You','你'))
  const held=r.holder==='you',active=r.holder==='captain'||r.holder==='ally'
  if(!held)history.push(r.name||(r.holder==='courier'?say('Your squad','你的小队'):say('Lost','失落')))
  if(r.tainted&&(held||r.holder==='ally'))history.push(say('Marked by the Unliving','亡者烙印'))
  const names=history.length?'<small class="kit-past">'+history.join(' → ')+'</small>':''
  const ability=effect(r.id)+(fieldBlade(r.id)?say(' · every 2s',' · 每 2 秒一次'):'')
  if(!held){
    const call=nearby(f,r)?'<button class="ui-button primary" data-kit="take-'+r.id+'-'+r.serial+'">'+say('Take back & equip','取回并装备')+'</button>':''
    const state=active?ability+(call?'':say(' · Meet to recover',' · 会合后可取回')):
      r.holder==='ground'?say('Press F at the drop or send a squad.','到掉落处按 F，或派小队找回。'):say('Follow the relic on the map.','在地图上追踪这件装备。')
    return '<div class="kit-loan" role="status">'+names+'<small>'+state+'</small>'+call+'</div>'
  }
  const candidates=v.officers.filter(o=>(!j.company||j.company.includes(o.slot))&&
    !pieces(v).some(a=>a.holder==='captain'&&a.serial===o.serial&&slotOf(a.id)===slotOf(r.id)))
  if(!candidates.length)return names
  const risk=fieldBlade(r.id)?say('Drops if they fall.','阵亡时掉落。'):
    candidates.some(p=>p.companion)?say('Companions lose automatic revival.','同伴携带时无法自动复活。'):say('Recover from the fallen.','阵亡后需找回。')
  const slot=slotOf(r.id)
  const fallback=slot!=='familiar'&&j.hoard.worn[slot]===r.id?say('You switch to ','你将换回 ')+t(j.hoard.original[slot])+' · ':''
  const buttons=candidates.map(o=>{
    const kind=f.armies[0][o.slot]?.kind
    const caption=[kind&&t(kind),o.merit!==undefined?t('merit')+' '+o.merit:''].filter(Boolean).join(' · ')
    return '<button class="ui-button" data-kit="give-'+r.id+'-'+o.serial+'"><span>'+
      say('Entrust to ','托付给 ')+o.name+'<small>'+caption+'</small></span></button>'
  }).join('')
  return '<div class="kit-loan">'+names+'<small>'+say('Captain','队长')+' · '+ability+'</small><small>'+
    fallback+risk+'</small><div class="kit-recipients">'+buttons+'</div></div>'
}
