import {say} from '../i18n'
import {bellReady,type BellHouse} from '../game/bellHouse'
import {dist2,type Frame} from '../game/model'
import {visibility} from '../game/vision'

function ready(f:Frame,h:BellHouse){
  const u=f.heroes[0],j=f.basin!.journey!
  return u.hp&&!u.back&&u.slot===-1&&!u.horn&&f.basin!.teams[0].horn>=100&&
    bellReady(h,u,f.tick,!!j.walking?.breaches.some(g=>g.y===h.bridge),j.heart?.coronation?.kind==='fireDrake')
}

export function bellLabel(f:Frame,h:BellHouse,watching:boolean){
  if(!watching&&dist2(f.heroes[0],h)>650**2)return
  if(h.hostile)return say('Bell House occupied','守望钟楼已失守')
  if(h.runner&&!h.runner.back)return say('Help on the way','救援在路上')
  const stock=say(h.stores+(h.stores===1?' pack':' packs'),h.stores+' 份补给')
  if(!watching&&ready(f,h))return say('R   Call for aid','R   鸣钟求援')+' · '+stock
  if(h.rescues)return say('Bell House · '+h.rescues+(h.rescues===1?' aid run':' aid runs'),'守望钟楼 · 已救援 '+h.rescues+' 次')
  return h.stores?say('Bell House','守望钟楼')+' · '+stock:
    say('Awaiting supplies','等待商队补给')
}

export function bellHint(f:Frame){
  const j=f.basin!.journey!,u=f.heroes[0]
  if(!j.founded||!u.hp||u.back)return
  for(const h of j.road?.bells??[]){
    if(h.hostile)continue
    const a=h.aid,r=h.runner
    if(a&&f.tick-a.at<215&&dist2(u,a)<575**2&&visibility(f,0,a)===2){
      const who=a.fromFamilies?say('The families returned the favor','获救的平民赶来相助'):
        a.watch?say('The bell answered Mara','钟楼驰援玛拉'):say('The bell answered your horn','钟楼回应了你的号角')
      return [who,(a.healed?say('Group +'+Math.round(a.healed)+' HP · ','共恢复 '+Math.round(a.healed)+' 生命 · '):'')+
        say('70% less damage inside the ring','光环内受到的伤害降低 70%')]
    }
    if(r&&!r.back&&dist2(u,r)<565**2&&visibility(f,0,r)===2)
      return [say('The Bell House','守望钟楼'),say('A runner is bringing help','信使正携带补给赶来')]
    if(h.trial&&h.stores===1&&h.lit===undefined&&ready(f,h)&&visibility(f,0,h)===2&&j.posting?.offer)
      return [say('One pack at the Bell House','守望钟楼仅剩一份补给'),
        say('R   Call for aid   ·   Shift + F   Send Mara','R   鸣钟求援   ·   Shift + F   派玛拉守桥')]
  }
}
