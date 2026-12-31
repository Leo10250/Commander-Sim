import type { Basin } from './basin'
import { placeWagon } from './kingsRoad'
import { dist2, facing } from './model'
import { SKILLS } from './skillRules'
import { TYPES } from './content'

// A local checkpoint on Miko's contract. Set the traffic and time the paired
// casts here. Combat, escort credit and the ambush run live.
export function startSkyguard(b: Basin) {
  const g = b.game, h = g.heroes[0], f = b.frontier!, j = b.journey!
  const princes = j.nations.princes, cart = princes.view.merchants.find(w => w.hiring)
  if (!cart || !f.view.rescue) return
  Object.assign(f.view.rescue, { phase: 'company', joined: g.tick })
  h.x = cart.x
  h.y = cart.y
  for (let i = 0; i < 6; i++) g.advance()
  if (!princes.sign(cart.id, cart.to, cart.good)) return
  // On this seed the opening siege and two traders normally converge on
  // the same bend. Start the column at home and let the return cart pass.
  const army = f.horde, siege = army?.packs.find(p => p.to === cart.to)
  const beast = b.creatures.find(m => m.id === army?.mountain)
  if (army && siege && beast) {
    const camp = f.towns[siege.from]
    const dx = camp.x - beast.x, dy = camp.y - beast.y
    for (const m of b.creatures) {
      if (m !== beast && m.id !== army.drum && army.destination(m) !== siege.to) continue
      m.x += dx
      m.y += dy
    }
  }
  for (const other of f.view.wagons) {
    if (other.from === cart.to && other.to === cart.from) placeWagon(other, 1690)
  }
  placeWagon(cart, 967)
  Object.assign(h, { x: cart.x - 222, y: cart.y + 140, dir: 0 })
  const signed = cart.contract
  const dragon = b.units(1)[0]
  b.train(dragon, 'dragon')
  Object.assign(dragon, { x: h.x - 179, y: h.y - 42, dir: .25 })
  b.teams[1].majorState.deployed = -1
  const serial = dragon.serial
  let next = g.tick, first = true
  const pass = () => {
    if (g.tick < next || cart.contract !== signed || !cart.good || !h.hp || h.back ||
        !dragon.hp || dragon.kind !== 'dragon' || dragon.serial !== serial || dragon.stun > 0) return
    // Don't drag the encounter across the world if the escort is abandoned.
    if (dist2(h, cart) > 480 ** 2 || dist2(dragon, h) > 620 ** 2) return
    next = g.tick + 12
    const wind = first ? 2.45 : 1.45
    if (!b.fight.warn('dive', 1, dragon, h, 92, wind, TYPES.dragon.damage, dragon)) return
    dragon.dir = facing(dragon, h)
    dragon.wait = TYPES.dragon.period
    b.teams[1].majorState.mode = 'windup'
    // The first ward is a single eastward roll away. The next ones lead
    // toward the moving coach or along the road if the player is beside it.
    const angle = first ? 0 : dist2(h, cart) < 95 ** 2 ? cart.dir : facing(h, cart)
    const to = { x: h.x + Math.cos(angle) * 135, y: h.y + Math.sin(angle) * 135 }
    b.fight.warn('ward', 0, cart, to, SKILLS.wardRadius, wind + 2.4, 0)
    first = false
    next = g.tick + Math.round(60 * TYPES.dragon.period)
  }
  pass()
  b.survey[0].refresh(b, 0)
  return pass
}
