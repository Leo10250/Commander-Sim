import type { Battle } from './battle'

// The original solo format assigned IDs by walking a fresh, seeded game.
// Reproduce its traversal only while reading an old file. New saves always
// use the current graph, including the extra co-op controllers and caches.
export function soloLayout(game:Battle){
  const b=game.basin!, j=b.journey!
  const additions=new Map<object,string[]>([
    [game,['fighters','partnerInput','partnerMemory','guestActive']],
    [game.army,['companies']],
    [b.land,['claims','advancing']],
    [b.wild,['attackers','giantCaptains']],
    [b.wild.frontier,['claimants']],
    [b.frontier!,['interceptors']],
    [j,['receipts']],
    [j.citadel,['chainDamage']],
    [j.relics,['owners']],
    [b.cohesion,['formations']],
  ])
  const names=new Map<object,Record<string,string>>([
    [b,{survey:'surveys'}],
    [b.land,{queue:'hostQueue'}],
    [j.unliving,{crown:'firstCrown'}],
    [j.nations,{crown:'hostCrown'}],
  ])
  const local=()=>Array.from({length:4},()=>({}))
  const posts=[[],[]],dead=[[],[]],rallies=[local(),local()]
  const keep=(o:object,k:string)=>!!additions.get(o)?.includes(k)
  return {
    keep,
    key(o:object,k:string){
      const aliases=names.get(o)
      return aliases&&Object.hasOwn(aliases,k)?aliases[k]:k
    },
    visit(o:object,k:string,add:(value:unknown)=>void){
      if(o===b.cohesion&&k==='formations'){add(dead);add(rallies)}
      else if(o===b.arms&&k==='posts')add(posts)
      else if(!keep(o,k))add(Reflect.get(o,k))
    },
    finish(){
      // These two services used to index each array by side. Preserve
      // identity, including late rally/withdrawal and barricade references.
      const teams=b.teams
      Reflect.set(b.arms,'posts',new Map(teams.map((team,i)=>[team,posts[i]])))
      Reflect.set(b.cohesion,'formations',new WeakMap(teams.map((team,i)=>
        [team,{dead:dead[i],local:rallies[i]}])))
      Reflect.deleteProperty(b.cohesion,'dead')
      Reflect.deleteProperty(b.cohesion,'local')
    },
  }
}

export type LegacyLayout=ReturnType<typeof soloLayout>
