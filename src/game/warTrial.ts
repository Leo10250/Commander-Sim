import type { Battle } from './battle'
import { wildPlaces } from './wilderness'

export type DragonTrial = 'nest' | 'roost' | 'crater' | 'hatch' | 'rider'
export type Trial = 'den' | 'camp' | 'stockade' | 'company' | DragonTrial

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
