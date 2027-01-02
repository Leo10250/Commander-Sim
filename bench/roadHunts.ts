// node --import tsx bench/roadHunts.ts
// Geographic coverage only. No teleports, simulated inputs or promises
// that a traveller sees an enemy at the sampled location.
import { atlas } from '../src/game/atlas'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { dist2, type Vec } from '../src/game/model'
import { huntingFrom, wildPlaces, WILD_AGGRO } from '../src/game/wilderness'

const seconds=120
const rows=[]
for(const seed of [4248142895,19,351,1701,9109]){
  const g=new Battle(40,1,{seed,growth:true,adventure:true,opening:true,
    plans:[defaultPlan(),defaultPlan()],borderlands:true,expedition:true},true)
  const b=g.basin!,places=wildPlaces(b)
  const sites=places.filter((_,i)=>b.wilderness[i].guards>0)
  const open:(Vec&{length:number})[]=[]
  let total=0,fixed=0,extra=0
  for(const {points} of atlas.trails)for(let k=1;k<points.length;k++){
    const a=points[k-1],c=points[k],length=Math.sqrt(dist2(a,c))
    const n=Math.ceil(length/60)
    total+=length
    for(let j=0;j<n;j++){
      const t=(j+.5)/n
      const p={x:a.x+(c.x-a.x)*t,y:a.y+(c.y-a.y)*t,length:length/n}
      if(sites.some(s=>dist2(p,s)<=WILD_AGGRO**2))fixed+=p.length
      else open.push(p)
    }
  }
  for(let i=0;i<seconds*60;i++){
    g.advance(true)
    g.fx.length=0
    if(g.tick%60)continue
    const hunters=b.creatures.filter(m=>huntingFrom(m,places)!==undefined)
    for(const p of open){
      if(hunters.some(m=>dist2(p,m)<(m.kind==='drake'?330:305)**2))extra+=p.length/seconds
    }
  }
  const percent=(v:number)=>Number((v*100/total).toFixed(2))
  rows.push({seed,fixed:percent(fixed),withHunters:percent(fixed+extra)})
}
console.table(rows)
