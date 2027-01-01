import type { Basin } from './basin'
import { kindIndex } from './content'
import { defaultFlag, validFlag, type FlagDesign } from './flagDesign'
import { traditions, type Tradition } from './founding'
import type { Side } from './model'
import type { Control } from './runner'

type Rite = Extract<Control,{type:'rite'}>
type Decision =
  | {kind:'oath';town:number;oath:Tradition;flag:FlagDesign}
  | {kind:'undying';expect:number|'throne';convert?:boolean}
type Resolution='agreed'|'declined'|'withdrawn'|'changed'|'expired'
export type SharedDecision=Decision&{id:number;from:Side;until:number;result?:Resolution}

// A proposal belongs to the live room. Reloading a save cannot replay a
// teammate's approval. No inventory, bodies or land are reserved by a vote.
const decisions=new WeakMap<Basin,SharedDecision>()
let nextId=0
function resolve(b:Basin,d:SharedDecision,result:Resolution){
  d.result=result
  d.until=b.game.tick+4*60
}

export function decisionView(b:Basin){
  const d=decisions.get(b)
  if(!d||b.game.tick>=d.until)return
  return d
}

function valid(b:Basin,d:SharedDecision){
  const j=b.journey!,h=b.game.heroes[0]
  if(!h.hp||h.back||h.slot!==-1||j.pass?.expedition||j.dragon.mounted||
    j.walking.aboard||j.harvest.flight!==undefined)return false
  return d.kind==='undying'?j.unliving.requiresConsent(false,d.expect,d.convert):
    !!j.founding&&j.seat===d.town&&j.town===d.town&&j.ready&&traditions(j.founding).includes(d.oath)
}

export function updateDecision(b:Basin){
  const d=decisions.get(b),g=b.game
  if(!d)return
  if(g.tick>=d.until){
    if(d.result)decisions.delete(b)
    else resolve(b,d,'expired')
  }else if(!d.result&&g.tick%15===0&&!g.asCaptain(d.from,()=>valid(b,d)))resolve(b,d,'changed')
}

function propose(b:Basin, choice:Decision){
  const d=decisionView(b)
  if(d&&!d.result)return false
  const vote={...choice,from:b.game.seatId,id:++nextId,until:b.game.tick+60*60}
  if(!valid(b,vote))return false
  decisions.set(b,vote)
  return true
}

export function requestPledge(b:Basin,town:number,banner?:number,flag?:FlagDesign){
  const j=b.journey!
  if(town!==j.town)return false
  if(!b.game.partner||b.realms||town!==j.seat||!j.founding)return j.found(banner,flag)
  const oath=traditions(j.founding).find(k=>kindIndex[k]===banner)
  if(!oath||flag!==undefined&&!validFlag(flag))return false
  return propose(b,{kind:'oath',town,oath,flag:flag?{...flag}:defaultFlag(0,true)})
}

export function requestConversion(b:Basin,m:Rite){
  if(!b.journey!.unliving.requiresConsent(m.mercy,m.expect,m.convert))return
  if(m.graves||m.expect===undefined||m.expect==='crown'||(m.expect==='throne'&&m.convert))return false
  return propose(b,{kind:'undying',expect:m.expect,convert:m.convert})
}

export function answerDecision(b:Basin,id:number,accept:boolean){
  const d=decisionView(b),g=b.game
  if(!g.partner||b.realms||!d||d.result||id!==d.id)return false
  if(!accept){
    resolve(b,d,g.seatId===d.from?'withdrawn':'declined')
    return true
  }
  if(g.seatId===d.from||!g.heroes[0].hp||g.heroes[0].back)return false
  const done=g.asCaptain(d.from,()=>{
    if(!valid(b,d))return false
    const j=b.journey!
    return d.kind==='oath'?j.found(kindIndex[d.oath],d.flag):
      j.unliving.rite(false,d.expect,undefined,d.convert,true)
  })
  resolve(b,d,done?'agreed':'changed')
  return done
}
