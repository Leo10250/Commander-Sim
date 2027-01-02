import type { Kind } from './content'
import type { Side, Vec } from './model'
import type { Infantry } from './army'
import type { Basin } from './basin'
import type { Encounter, Lesson, Meeting } from './rivalry'

export const RELIEF_RESERVE=5
// In co-rule two different garrisons may serve the same town.
export const watchKey=(b:Basin,town:number)=>b.game.partner&&!b.realms&&b.game.seatId?~town:town
// Independent captains and rival columns on a clear road. The estimate
// must agree with the movement step, including different troop speeds.
export const FORCED_MARCH=2.1
export type StandingOrder='hold'|'protect'|'initiative'
export type Crisis='town'|'convoy'|'road'
export type ResponseEvent='sent'|'contact'|'danger'|'held'|'lost'|'withdraw'|'recalled'|'overridden'|'wounded'|'fallen'|'declined'|'sighted'|'missing'|'succession'
export type ResponseReason='watch'|'busy'|'late'|'outnumbered'|'home'|'orders'|'safe'
export type ResponseOption={
  side:Side; name:string; home:number; town:number; crisis:Crisis; target:Vec
  units:Infantry[]; foes:number; allies:number; order:StandingOrder
  wagon?:number; group:number; reason?:ResponseReason
  lesson?:Lesson
  raider?:string; passAt?:number
}
export type InitiativeReport={
  kind:'initiative'
  commander?:Side
  event:ResponseEvent
  side:Side
  name:string
  role:Kind
  home:number
  town:number
  crisis:Crisis
  at:number
  sent:number
  left:number
  foes?:number
  eta?:number
  reason?:ResponseReason
  assisted?:boolean
  lastSeenAt?:number
  reassigned?:number
  handoff?:{from:string;decision:'press'|'withdraw'}
  lesson?:Lesson
  raider?:string
}
export type Response=Omit<InitiativeReport,'kind'|'event'|'at'> & {
  slot:number; serial:number
  group:number; ordered:number
  ranks:{slot:number;serial:number}[]
  phase:'march'|'battle'|'return'
  point:Vec; target:Vec
  wagon?:number
  contact?:number; warned?:number
  seen?:number; lastSeen?:Vec
  lastContact?:number
  missing?:boolean
  returning?:number
  passAt?:number
  paused?:number
  homeAlarm?:number
}
export type Initiative={
  trial?:boolean
  rematchTrial?:boolean
  rivalries?:Encounter[]
  experience?:Encounter[]
  meeting?:Meeting
  watch?:Record<number,{serial:number;town:number;target:Vec;defend?:Vec;rear?:boolean}>
  sightings?:Record<number,{at:number;strength:number;open?:number}>
  officer?:{slot:number;serial:number;index:number}
  orders:Record<number,StandingOrder>
  active:Response[]
  history:InitiativeReport[]
  cooldown:Record<string,number>
  next?:number
  updated?:number
}

// Read the posting from both movement and recruitment without importing
// the command loop. Temporary orders suspend it, a reused slot loses it.
export function rivalStation(b:Basin,u:Infantry){
  if(!u.side||u.group||u.duty||u.guard)return
  const p=b.journey?.conquest?.rival?.initiative?.watch?.[u.slot]
  if(p?.serial===u.serial&&b.frontier?.towns[p.town]?.owner===1)return p.defend??p.target
}
