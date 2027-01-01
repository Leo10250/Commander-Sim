import type { Basin } from './basin'
import type { MountainPass } from './mountainPass'

// Keep each campaign life and its roster slot. The home simulation excludes
// absent people from its movement and target lists until they cross back.
export function departHome(b:Basin,s:MountainPass){
  if(!b.game.partner)return
  const hero=b.game.heroes[0]
  hero.away=true
  hero.hp=0
  for(const r of [...(s.lineup??[]),...(s.expedition?.support?.crew??[])]){
    const u=b.units(0)[r.slot]
    if(u?.hp&&u.serial===r.serial&&u.captain===b.game.seatId){
      u.away=true
      u.captive=true
    }
  }
  b.game.army.refreshRoster(b)
}

export function returnHome(b:Basin,s:MountainPass){
  if(!b.game.partner)return
  delete b.game.heroes[0].away
  for(const r of [...(s.lineup??[]),...(s.expedition?.support?.crew??[])]){
    const u=b.units(0)[r.slot]
    if(u?.away&&u.serial===r.serial&&u.captain===b.game.seatId){
      delete u.away
      delete u.captive
    }
  }
}
