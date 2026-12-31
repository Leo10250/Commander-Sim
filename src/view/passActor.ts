import type { Fighter, Frame } from '../game/model'
import type { PassBattle } from '../game/passBattle'

// The combat strip and in-world emblems follow the same fighter. Only their
// presentation changes clocks. Keep home orders, equipment and time intact.
export function expeditionView(f:Frame,p:PassBattle):Frame {
  const b=f.basin!,u=p.hero,s=u.skills
  const now=s?.now??p.tick
  const deadline=(at?:number)=>at&&at>now ? f.tick+at-now : undefined
  const hero:Fighter={
    ...(s??f.heroes[0]),x:u.x,y:u.y,dir:u.dir,moving:u.moving,
    hp:u.hp,stamina:u.stamina,weapon:u.weapon,
    dash:s?.dash??u.dashWait/60,echoUntil:deadline(s?.echoUntil),
  }
  const team={...b.teams[0],...s?.team,horn:s?.charge??0,bashStyle:s?.style,
    asset:null,rageUntil:deadline(s?.team.rageUntil)??0,
    riposte:deadline(s?.riposte),rallyStrike:deadline(s?.rallyStrike)}
  return {...f,heroes:[hero,f.heroes[1]],basin:{...b,teams:[team,b.teams[1]]},releases:[]}
}
