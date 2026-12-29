import type { Battle } from './battle'
import { wildPlaces } from './wilderness'
import { TYPES, type Kind } from './content'
import { ground } from './raids'
import { dist2, facing } from './model'

export type DragonTrial = 'nest' | 'roost' | 'crater' | 'hatch' | 'rider'
export type FormationTrial = 'line'|'forge'|'orchard'|'tusks'|'wings'|'heir'
export type Trial = 'den' | 'camp' | 'stockade' | 'company' | DragonTrial | FormationTrial
export const formationTrial=(s:string|null):s is FormationTrial=>
  s==='line'||s==='forge'||s==='orchard'||s==='tusks'||s==='wings'||s==='heir'

function formations(g:Battle,trial:FormationTrial){
  const b=g.basin!, f=b.frontier!, j=b.journey!, h=g.heroes[0]
  const move=(x:number,y:number)=>Object.assign(h,ground(b,{x,y}))
  const enlist=(kind:Kind,x:number,y:number,wounded=false)=>{
    const i=b.teams[0].muster!.entered
    if(!j.join({x:h.x+x,y:h.y+y},kind))return
    const u=b.units(0)[i]
    if(wounded)u.hp=Math.floor(TYPES[kind].hp*.32)
    return u
  }
  h.dir=0
  if(trial==='heir'){
    // Enter a routed company's story a moment after the standard fell.
    const t=wildPlaces().findLast(p=>p.kind==='stockade')!
    move(t.x-365,t.y)
    const captain=enlist('knight',133,0)!
    for(const s of [-1,1]){
      enlist('armored',48,18*s)
      enlist('shield',43,46*s)
      enlist('pike',24,26*s)
      enlist('rifle',-31,19*s)
      enlist('fireBow',-34,57*s)
      enlist('wolfRider',20,107*s)
    }
    enlist('healer',-68,21)
    enlist('giant',-39,-92)
    j.legion.feat(captain,'impale')
    j.legion.feat(captain,'giant')
    j.legion.view!.sparks.length=0
    captain.hp=0
    g.fallen(captain)
  }else if(trial==='forge'){
    const t=f.towns.find(t=>t.site===5)!
    move(t.x-300,t.y)
    for(const s of [-1,1])enlist('wolfRider',-28,88*s)
    j.stand.challengeForge()
  }else if(trial==='orchard'){
    // Start just after the first wagon made it through. Divert a
    // real stockade expedition up the orchard road as it unloads.
    const t=f.towns[1],escort=f.view.escape!
    for(const m of b.creatures)if(escort.foes.includes(m.id))m.hp=0
    escort.wagon.x=t.x;escort.wagon.y=t.y
    move(t.x+75,t.y+52)
    const from=f.towns.filter(q=>q.culture==='orc').sort((a,c)=>dist2(a,t)-dist2(c,t))[0]
    const group=f.horde!.send(b,from,t)
    group.forEach((m,i)=>{
      m.x=t.x+260+(i%2)*44
      m.y=t.y-100+i*39
      m.dir=facing(m,t)
    })
    const hurt=enlist('knight',75,-80,true)!
    enlist('healer',-25,-80)
    enlist('archer',-51,-36)
    b.fight.warn('fire',-1,hurt,hurt,48,1.75,3)
  }else if(trial==='tusks'){
    const d=f.horde!.packs[0],t=f.towns[d.to]
    const a=facing(t,d)
    for(const m of b.creatures)if(f.horde!.destination(m)===t.id){
      m.x-=Math.cos(a)*565
      m.y-=Math.sin(a)*565
      ground(b,m)
    }
    move(t.x+205*Math.cos(a),t.y+205*Math.sin(a)+145)
    h.dir=a
    enlist('archer',-30,35)
    enlist('archer',-46,10)
    enlist('healer',-20,50)
  }else{
    const t=trial==='line'?wildPlaces().findLast(q=>q.kind==='stockade')!:wildPlaces().find(q=>q.kind==='roost')!
    move(t.x-294,t.y)
    for(let i=0;i<6;i++)enlist(i%3?'shield':'knight',71,(i-2.5)*25)
    for(let i=0;i<5;i++)enlist('pike',43,(i-2)*25)
    for(let i=0;i<5;i++)enlist('archer',-32,(i-2)*33)
    for(const s of [-1,1])enlist('healer',-63,52*s)
    if(trial==='wings')for(const s of [-1,1])enlist('wolfRider',12,108*s)
  }
  b.survey[0].refresh(b,0)
}

function dragons(g:Battle,trial:DragonTrial) {
  const b=g.basin!, j=b.journey!, v=j.dragon, h=g.heroes[0], sites=wildPlaces()
  const p=trial==='nest' ? v.nest :
    trial==='rider' ? sites.findLast(q=>q.kind==='stockade') :
    sites.find(q=>q.kind===(trial==='hatch'?'camp':trial==='crater'?'caldera':'roost'))
  if(!p)return
  h.x=p.x-(trial==='nest'?115:trial==='rider'?360:trial==='hatch'?480:225)
  h.y=p.y
  if(trial==='nest')v.hunting=true
  if(trial==='roost'||trial==='crater'){
    for(let n=0;n<4;n++)j.join({x:h.x+10+(n%2)*27,y:h.y-74+n*36},n===0?'shield':'archer')
  }
  if(trial==='hatch'){
    v.stage='carried'
    v.egg={x:h.x,y:h.y}
    v.heat=.94
  }
  if(trial==='rider'){
    v.stage='grown'
    v.heat=v.growth=1
    v.temper='tempest'
    const dam=b.creatures.find(m=>m.id===v.mother)
    if(dam)Object.assign(dam,{x:h.x-785,y:h.y-284})
    v.ally={x:h.x-66,y:h.y-42,dir:h.dir}
    for(let n=0;n<4;n++)j.join({x:h.x+28,y:h.y-78+n*52},n%2?'archer':'shield')
    j.roost.rider.toggle()
  }
  b.survey[0].refresh(b,0)
}

// Only the local playtest build has these starts. The seed, party and
// starting position change. Combat, recruitment and conquest run normally.
export function deployTrial(g:Battle,trial:Trial) {
  const b=g.basin, j=b?.journey
  if(!b || !j || !g.soloGrowth)return
  if(formationTrial(trial))return formations(g,trial)
  if(trial==='nest'||trial==='roost'||trial==='crater'||trial==='hatch'||trial==='rider')
    return dragons(g,trial)
  const h=g.heroes[0],sites=wildPlaces()
  const p=trial==='den' ? sites.find(q=>q.kind==='lair') :
    trial==='camp' ? sites.find(q=>q.kind==='camp') : sites.findLast(q=>q.kind==='stockade')
  if(!p)return
  h.x=p.x-(trial==='den'?181:trial==='camp'?265:trial==='company'?345:200)
  h.y=p.y+(trial==='den'?120:0)
  if(trial==='stockade'){
    for(let n=1;n<=4;n++)j.join({x:h.x+35+(n%2)*43,y:h.y-95+n*42},'knight')
  }
  if(trial==='company'){
    for(const flank of [-1,1]){
      j.join({x:h.x+18,y:h.y+flank*52},'giant')
      j.join({x:h.x+85,y:h.y+flank*30},'outrider')
      j.join({x:h.x-34,y:h.y+flank*102},'wolfRider')
    }
    j.join({x:h.x+26,y:h.y},'outrider')
  }
  b.survey[0].refresh(b,0)
}
