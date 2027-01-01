import type { Infantry } from './army'
import type { Traveller } from './frontier'
import type { Basin } from './basin'
import { TYPES, type Mob } from './content'
import { facing, type Contact, type Fighter, type Vec } from './model'

// Alien machines also have a role. Their damage must pass through the
// creature combat rules for shields, reflected arrows and destruction.
export const isTraveller=(body:Vec):body is Traveller=>'role' in body && 'home' in body && !('kind' in body)

// Preserve the struck body and point before corpse cleanup or knockback.
// Only direct player hits get this treatment, never the army's volleys.
export function impact(b:Basin, hero:Fighter, victim:Mob|Infantry|Fighter,
  before:number, force:Contact['force'], point:Vec=victim) {
  const game=b.game
  if(!game.soloGrowth || hero.side!==0 || before<=victim.hp || game.contacts.length>=16)return
  const c:Contact={x:point.x,y:point.y,dir:facing(hero,point),force,killed:!victim.hp}
  if('id' in victim){
    const world=b.frontier?.view
    const special=victim.id===world?.horde?.mountain || victim.id===b.journey?.regalia.mob ||
      victim.id===b.journey?.dragon.mother || victim.kind==='colossus' || victim.kind==='overlord'
    if(!special){
      c.mob=victim.kind
      c.id=victim.id
    }
    if(special || ['guard','chief','saucer'].includes(victim.kind))c.hard=true
  } else if('formation' in victim){
    if(!TYPES[victim.kind].major){
      c.troop=victim.kind
      c.id=victim.slot
    }
    if(victim.kind==='shield' || victim.kind==='knight' || TYPES[victim.kind].major)c.hard=true
  }
  game.contacts.push(c)
}
