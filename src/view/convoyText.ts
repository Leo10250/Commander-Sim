import type { Convoy } from '../game/convoy'
import { ESCORT_FEE, ESCORT_SHARE, escortPercent } from '../game/escortPay'
import { say } from '../i18n'

export function escortOffer(){
  return say('Ride at least '+ESCORT_SHARE+'% of the way and arrive together for +'+ESCORT_FEE+' coins.',
    '亲自跟车至少 '+ESCORT_SHARE+'%，随车送达另得 '+ESCORT_FEE+' 金币。')
}
export function escortHint(c:Convoy){
  if(c.wait)return say('Meet the wagon · ','会合倒计时 · ')+Math.ceil(c.wait/60)+'s'
  if(!c.escort)return say('Stay beside the wagon.','守在商车旁。')
  if(c.wait===0)return say('Missed departure · No escort fee','错过会合，无法领取护航报酬')
  const share=escortPercent(c.escort)
  const action=c.escort.beside?say('Ride to the gate','随车送达'):say('Catch up','跟上商车')
  return action+say(' · Escorted '+share+'% · Need '+ESCORT_SHARE+'%',' · 跟车占比 '+share+'% · 需 '+ESCORT_SHARE+'%')
}
