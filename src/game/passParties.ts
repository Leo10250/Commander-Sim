import type { Basin } from './basin'
import type { MountainPass } from './mountainPass'
import { dist2, foe, neutral, SIDES, type Input, type Side } from './model'
import { setPassPeer, shareTerrain, stepParties, type PassBattle } from './passBattle'
import { ascend, below, finishDepth, prepareDepth, resolveWatch, watchOrder } from './foundry'
import { advanceLetters } from './passLetters'
import { advanceRelief } from './passRelief'

type Visitor={seat:Side;s:MountainPass;p:PassBattle;input:Input}

export function otherPass(b:Basin){
  const g=b.game
  return g.partner?g.asCaptain(foe(g.seatId),()=>b.journey!.pass):undefined
}

// A treaty can be signed between ticks, including while a commander reads
// a local map. Do not advance the battle or consume a pending order here.
export function syncPassRelations(b:Basin){
  const g=b.game
  if(!g.partner||!b.realms)return
  const passes=SIDES.map(seat=>g.asCaptain(seat,()=>b.journey!.pass))
  const war=g.kingdoms==='war'
  for(const seat of SIDES){
    const s=passes[seat],other=passes[foe(seat)]
    if(!s?.expedition||s.expedition.outcome)continue
    const field=other?.expedition&&!other.expedition.outcome?other.expedition:undefined
    const mine=field&&other?below(other):undefined
    setPassPeer(s.expedition,field,war,!!mine)
    const room=below(s)
    if(room)setPassPeer(room,mine,war)
  }
}

// A ruler may still be at home, or may not even have founded a kingdom,
// when the pass opens. The road remains open for both, the heart does not.
export function openTrade(b:Basin,s:MountainPass){
  if(s.log?.outcome==='won'||s.forge)return
  if(b.realms)s.tradeOnly=true
  else s.charged=true
  s.invited=true
  s.log={outcome:'won',started:b.game.tick,before:[],after:[],village:true,took:0,returned:0}
  b.journey!.report({kind:'pass',result:s.tradeOnly?'trade':'won',count:0,losses:0})
  if(s.panel==='prepare'){
    delete s.lineup
    delete s.before
    delete s.panel
  }
}

export function joinPass(b:Basin,s:MountainPass){
  const p=s.expedition!,other=otherPass(b)?.expedition
  if(!other||other===p||other.outcome)return
  // Leave the entrance clear. In wartime the two captains should have a
  // chance to give orders before either army enters the other's charge radius.
  const spacing=b.game.kingdoms==='war'?720:86
  if(dist2(p.hero,other.hero)<spacing**2){
    const west=p.hero.x<other.hero.x
    // The camp is near the western edge. Use the northern trail instead
    // of placing the newcomers outside the map.
    const north=west&&p.hero.x<spacing+230
    for(const u of [p.hero,...p.troops]){
      if(north)u.y-=spacing
      else u.x+=west?-spacing:spacing
    }
  }
  if(p.peace||other.peace)return
  // Arrive at the shared front. The village has only one militia, even
  // if both captains had separately reached a checkpoint before joining.
  p.troops=p.troops.filter(u=>!u.local)
  shareTerrain(other,p)
}

export function leavePass(b:Basin,s:MountainPass){
  const other=otherPass(b),p=s.expedition!,field=other?.expedition
  if(field){
    delete field.companion
    if(other.depth)delete other.depth.room.companion
    // The local militia stays with the village and the remaining allied
    // commander. No returning traveler's roster or equipment is transferred.
    if(!field.outcome&&b.game.kingdoms!=='war'&&!field.troops.some(u=>u.local))
      field.troops.push(...p.troops.filter(u=>u.local))
  }
  if(other&&!b.realms&&s.foothold)other.foothold=s.foothold
}

function victory(b:Basin,winner:Visitor){
  const g=b.game
  for(const seat of SIDES)g.asCaptain(seat,()=>{
    const s=b.journey!.pass
    if(!s)return
    const p=s.expedition
    if(!p||p.peace){openTrade(b,s);return}
    if(below(s))ascend(s)
    if(b.realms&&seat!==winner.seat)s.tradeOnly=true
    s.invited=true
    p.outcome='won'
    p.warnings=[]
    delete s.panel
    delete s.reading
    delete s.news
  })
}

function playRoom(b:Basin,party:Visitor[]){
  // Surface garrisons continue defending the mine even when both heroes
  // are below. On either floor there is only one simulation of each enemy.
  const war=b.game.kingdoms==='war'
  const surface=party.map(({s,p,input})=>({p,input,watch:below(s)?watchOrder(p,s.depth!):undefined}))
  stepParties(surface,war)
  const winner=party.find(v=>v.p.outcome==='won'&&!v.p.peace)
  if(winner){victory(b,winner);return}
  const miners=party.filter(({s,input})=>{
    if(s.depth)resolveWatch(s.expedition!,s.depth)
    return below(s)&&prepareDepth(s,input)
  })
  if(miners.length){
    stepParties(miners.map(({s,input})=>({p:below(s)!,input})),war)
    for(const {s} of miners)finishDepth(s)
  }
  for(const {seat,s,p} of party){
    if(p.outcome){delete s.panel;continue}
    if(!p.peace)b.game.asCaptain(seat,()=>{
      advanceRelief(b,s)
      if(b.game.tick%6===0)advanceLetters(b,s)
    })
  }
}

// The host already advanced the calendar, the live home battle and carts.
// A menu consumes only its owner's input. It cannot pause the other player.
export function advancePasses(b:Basin){
  const g=b.game,party:Visitor[]=[]
  for(const seat of SIDES)g.asCaptain(seat,()=>{
    const s=b.journey!.pass,p=s?.expedition
    if(!s||!p||p.outcome)return
    const cmd=g.inputs[0]
    const input=s.panel?neutral():{...cmd}
    cmd.order=undefined
    cmd.press=0
    cmd.interact=undefined
    party.push({seat,s,p,input})
  })
  if(!party.length)return
  playRoom(b,party)
}
