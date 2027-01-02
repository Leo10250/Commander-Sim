import type { Basin } from './basin'
import { waypoint } from './map'
import { Button, MID, STAMINA, clamp, dist2, facing, isWinding, neutral, type Input } from './model'
import { attackShape } from './weapons'

export const MARSHAL_CHARGE = 300

// Voss reads the line ten times a second. A feint or a flank can still
// catch him looking the wrong way. All his actions use ordinary inputs.
const plans = new WeakMap<Basin, { life: number; input: Input }>()

export function marshal(b: Basin): Input {
  const g = b.game, [player, h] = g.heroes
  if (!h.hp) return neutral()
  if (g.tick < MARSHAL_CHARGE) return { ...neutral(), auto: true, aim: Math.PI }
  const last = plans.get(b)
  if (g.tick % 6 && last?.life === h.life)
    return { ...last.input, press: 0, order: undefined }

  const cmd = neutral()
  plans.set(b, { life: h.life, input: cmd })
  if (h.order !== 'charge') cmd.order = 'charge'
  cmd.auto = true

  let company = 0, ahead = 0, close = 0
  g.army.nearby(h, 235, (u, d) => {
    if (u.side === 0) {
      if (d < 124 ** 2) close++
    } else {
      company++
      if (u.x < h.x - 46 && Math.abs(u.y - h.y) < 125) ahead++
    }
  })

  // Come in behind the first shield ranks, then fight within spear reach
  // of their opponents. A lone rider cannot lure him off the crossing.
  const duel = player.hp > 0 && dist2(h, player) < 155 ** 2
  const target = duel ? player : g.army.closest(0, h, 225, true)
  const distance = target ? Math.sqrt(dist2(h, target)) : Infinity
  const reach = attackShape(h, 'light').reach
  const exposed = !h.back && h.hp < 180 && close >= 3 && ahead < 3
  const objective = { x: MID.x + (exposed ? 165 : 38), y: MID.y }
  if (target && !exposed && dist2(target, MID) < 210 ** 2) {
    objective.x = Math.min(MID.x + 141, target.x + Math.min(100, reach * .74))
    objective.y += clamp(target.y - MID.y, -102, 102)
  }
  const route = waypoint(h, objective, b.freeze)
  const angle = facing(h, route)
  const pace = company > 6 && ahead < 4 && h.x > MID.x + 145 ? .21 : .75
  if (dist2(h, route) > 13 ** 2) {
    cmd.dx = Math.cos(angle) * pace
    cmd.dy = Math.sin(angle) * pace
  }
  cmd.aim = target ? facing(h, target) : Math.PI
  if (h.back || !target) return cmd

  // Rally at contact, giving an opponent a reason to isolate the marshal.
  if (!h.horn && b.teams[1].horn >= 100 && company >= 6 && distance < 190)
    cmd.press |= Button.horn
  const threatened = duel && isWinding(player) && player.time > .13 &&
    Math.cos(facing(player, h) - player.dir) > .45 && Math.cos(h.dir - cmd.aim) > 0
  if (h.act === 'windup') cmd.held = Button.attack
  else if ((threatened || exposed) && h.stamina >= STAMINA.guard) cmd.held = Button.block
  else if (!h.bash && distance < 52) cmd.press |= Button.bash
  else if (!h.rush && h.act === 'idle' && distance > 135 && distance < 196 &&
    ahead >= 5 && h.x > MID.x + 125 && Math.cos(cmd.aim) < -.85)
    cmd.press |= Button.rush
  else if (h.act === 'idle' && close >= 4 && h.stamina >= 40 && g.tick % 240 < 42) {
    cmd.press |= Button.attack
    cmd.held = Button.attack
  }
  return cmd
}
