import { stream } from './atlas'
import type { Basin } from './basin'
import type { Estate, Ware } from './estateRules'
import { isRoyal, type Grant, type Royal, type RoyalGift, type Spouse } from './peopleRules'

export const GIFT_SECONDS = 60
type Gift = { coins:number } | { points:number } | { goods:readonly (readonly [Ware,number])[] }
export const royalGifts:Record<RoyalGift,Gift> = {
  gold: { coins:8 },
  building: { goods:[['timber',2],['steel',2]] },
  rare: { goods:[['scale',1],['scrap',1]] },
  learning: { points:6 },
}

// Shuffle the four offers independently of the battle's random streams.
// Both players can compare all four rewards before committing to a marriage.
export function royalGift(seed:number,role:Royal):RoyalGift {
  const random = stream(seed ^ 0x61db573a)
  const deck:RoyalGift[] = ['gold','building','rare','learning']
  for (let i=deck.length-1;i>0;i--) {
    const j = Math.floor(random()*(i+1))
    const temp = deck[i]
    deck[i] = deck[j]
    deck[j] = temp
  }
  return deck[(['princess','prince','queen','king'] as const).indexOf(role)]
}

// The wedding payment is immediate. Subsequent payments wait for a safe seat.
// Old married saves retain their service record and get no retroactive windfall.
export function deliverRoyalGift(b:Basin,spouse:Spouse,wedding=false) {
  const role = spouse.person.role
  if (!isRoyal(role)) return
  const now = b.game.tick
  const grant:Grant = spouse.grant ??= {
    kind:royalGift(b.worldSeed,role),deliveries:0,next:wedding?now:now+GIFT_SECONDS*60,
  }
  if (now < grant.next) return
  const gift = royalGifts[grant.kind], j=b.journey!
  if ('coins' in gift) j.nations.crown.view.coins += gift.coins
  else if ('points' in gift) b.teams[0].points += gift.points
  else {
    const estate:Estate = j.opening!.estate ??= { pack:{}, farms:[], rocks:{}, serial:0 }
    for (const [good,n] of gift.goods) estate.pack[good] = (estate.pack[good]??0) + n
    estate.serial++
  }
  grant.deliveries++
  grant.next = now + GIFT_SECONDS*60
}
