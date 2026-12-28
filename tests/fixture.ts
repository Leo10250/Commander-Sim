import { Battle } from '../src/game/battle'
import { defaultPlan, type EventName, type Loadout } from '../src/game/content'
import { neutral, type Army, type Input, type Side } from '../src/game/model'

export function field(n: Army = 40, options: Partial<Loadout> = {}, drill?: EventName, seed = 351, growth?: true) {
  const game = new Battle(n, 1, { plans: [{ ...defaultPlan(), ...options }, defaultPlan()], seed, drill, growth })
  const b = game.basin!
  const [hero, rival] = game.heroes
  const [left, right] = game.army.troops
  const [blue, red] = b.teams
  const input = (cmd: Partial<Input>, s: Side = 0) => game.input(s, { ...neutral(), ...cmd })
  const tick = (frames = 1, bot = false) => {
    for (let j = 0; j < frames; j++) {
      game.advance(bot)
      game.fx.length = 0
    }
  }
  return { game, b, hero, rival, left, right, blue, red, input, tick }
}
