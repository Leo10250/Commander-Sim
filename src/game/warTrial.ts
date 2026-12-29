import type { Battle } from './battle'
import { wildPlaces } from './wilderness'

export type Trial = 'den' | 'camp' | 'stockade' | 'company'

// Only the local playtest build has these starts. The seed, party and
// starting position change. Combat, recruitment and conquest run normally.
export function deployTrial(g:Battle,trial:Trial) {
  const b=g.basin, j=b?.journey
  if(!b || !j || !g.soloGrowth)return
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
