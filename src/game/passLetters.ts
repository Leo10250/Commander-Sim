import type { Basin } from './basin'
import type { FrontierTown } from './frontier'
import type { MountainPass } from './mountainPass'
import type { StewardView } from './stewards'
import { dist2,type Vec } from './model'
import { plot } from './townWorks'
import { ground } from './raids'
import { SETTLEMENTS } from './kingdom'
import { refreshHome } from './passRelief'

export const LETTER_REACH=155
type Scene='watch'|'refuge'
type Sender={
  name:string; role:'captain'|'successor'|'resident'
  gift?:StewardView['gift']; pupil?:string
}
export type HomeDuty=Sender & {scene:Scene;town:number;at:number}
export type HomeLetter=HomeDuty & {
  site:Vec;win:boolean;people:number;guards:number;loss:number
  read?:true
}

// The beacon draws six travelers down the pass. The watch and the shelter
// are two chapters of the same journey, even in a kingdom with only one town.
function service(b:Basin,t:FrontierTown,scene:Scene){
  const j=b.journey!,a=j.banners!,post=a.posts.find(q=>q.town===t.id)
  const guards=(post?.slots??[]).filter(slot=>{
    const u=b.units(0)[slot]
    return a.homeSlots.includes(slot)&&dist2(u,t)<480**2
  })
  const halls=j.stewards!.filter(v=>v.town===t.id)
  const captain=halls.find(v=>v.slot!==undefined&&guards.includes(v.slot)&&v.state==='working')
  const craft=(gift:StewardView['gift'])=>scene==='refuge'?gift==='oath':gift!=='oath'
  const hall=halls.find(v=>craft(v.gift)&&v.line?.inherited!==undefined)
  const local=t.life!.projects.find(w=>w.kind===scene&&w.done!==undefined)
  const lodge=scene==='refuge'&&j.memory?.town===t.id?j.memory:undefined
  const pupil=lodge?.successor??hall?.line?.heir.name??(local?.line?.inherited!==undefined?local.line.heir.name:undefined)
  const resident=local?.lead??t.life!.residents.find(r=>r.craft===scene)??t.life!.residents[0]
  const sender:Sender=captain?{role:'captain',name:captain.name,gift:captain.gift,pupil}:
    pupil?{role:'successor',name:pupil}:{role:'resident',name:resident.name}
  const works=!!local||!!lodge?.lodge||halls.some(v=>v.stage>0&&craft(v.gift))||
    j.opening!.works.some(w=>w.town===t.id&&w.kind===(scene==='watch'?'tower':'infirmary')&&w.done<=b.game.tick&&w.paused===undefined)
  // Choose a post for its specialty. Its actual strength is checked again
  // when the incident ends, after training and any convoy departure.
  const fit=captain&&craft(captain.gift)
  const priority=(fit?12:captain?3:0)+(pupil?5:0)+(works?3:0)+
    (scene==='watch'?Math.min(guards.length,4):t.culture==='orchard'?2:0)
  return {t,guards,captain,sender,works,fit,pupil,priority}
}

function begin(b:Basin,s:MountainPass,scene:Scene){
  const towns=b.frontier!.towns.filter(t=>t.life&&!t.danger&&b.journey!.opening!.construction.held(t))
  const candidates=towns.map(t=>service(b,t,scene))
  const score=(c:typeof candidates[number])=>c.priority-(c.t.id===s.letters?.[0]?.town?6:0)
  const best=candidates.sort((a,b)=>score(b)-score(a))[0]
  if(best)s.duty={...best.sender,scene,town:best.t.id,at:b.game.tick}
}

function resolve(b:Basin,s:MountainPass){
  const {scene,town}=s.duty!,j=b.journey!,front=b.frontier!,t=front.towns[town]
  refreshHome(b,s)
  const {guards,captain,sender,works,fit,pupil}=service(b,t,scene)
  const settlement=front.settlements[town]
  const site=plot(b,t,[...j.opening!.works,...j.stewards!,...j.memory!.districts],true,
    scene==='watch'?[[232,218],[-232,218],[338,113]]:[[-250,185],[243,194],[311,-191]])??
    ground(b,{x:t.x+(scene==='watch'?274:-274),y:t.y+179})
  let win:boolean,people:number,loss=0
  if(scene==='watch'){
    // Seven riders. An officer can turn a small watch into an ambush.
    const strength=guards.length+(fit?3:captain?1:0)+(works?1:0)+(pupil?2:0)
    win=guards.length>0&&strength>=7
    people=win?6:3
    if(win){
      if(captain)captain.defenses++
      for(const slot of guards)b.units(0)[slot].merit+=2
    }else{
      // Only loose stores can be lost. Never demote or capture a town.
      loss=Math.min(8,Math.max(0,t.prosperity-SETTLEMENTS[t.rank]))
      t.prosperity-=loss
    }
  }else{
    const arrivals=s.letters![0].people
    const beds=2+(fit||pupil?3:captain?1:0)+(works?1:0)
    people=Math.min(arrivals,beds)
    win=people===arrivals
  }
  settlement.passIncident(scene,sender.name,people,win)
  const letters=s.letters??=[]
  letters.push({...sender,scene,town,site,win,at:b.game.tick,people,guards:guards.length,loss})
  delete s.duty
  if(scene==='watch')begin(b,s,'refuge')
}

// One story per pass, stored on the campaign rather than the disposable
// battle. No ticking panels, repeated rewards on re-entry or reply timers.
export function advanceLetters(b:Basin,s:MountainPass){
  if(!s.expedition!.outpost||s.letters?.length===2)return
  if(!s.duty&&s.before?.some(r=>!b.frontier!.towns[r.town].danger)){
    refreshHome(b,s)
    begin(b,s,s.letters?.length?'refuge':'watch')
  }
  if(s.duty&&b.game.tick-s.duty.at>=(s.duty.scene==='watch'?8:24)*60)resolve(b,s)
}

export function finishLetters(b:Basin,s:MountainPass){
  // Catch up on the ride home. Leaving early cannot cancel a raid or
  // leave those already through the gate stranded between maps.
  if(s.duty?.scene==='watch')resolve(b,s)
  if(s.duty?.scene==='refuge')resolve(b,s)
}
