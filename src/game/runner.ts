import { Battle } from './battle'
import type { Scenario } from './content'
import { STEP, type Army, type Input, type Side } from './model'
import { cleanInput, pack, packSeats } from './wire'

export type Control =
  | { type: 'start'; size: Army; solo: boolean; round: number; scenario: Scenario; paused?: boolean }
  | { type: 'input'; side: Side; cmd: Input }
  | { type: 'pause'; paused: boolean }
  | { type: 'sync' }

let battle: Battle | undefined,
  solo = false,
  paused = false,
  prev = 0,
  lag = 0
const last = [0, 0]
function send() {
  if(solo) {
    const data=pack(battle!)
    self.postMessage(data,{transfer:[data]})
    return
  }
  const seats=packSeats(battle!)
  self.postMessage(seats,{transfer:seats})
}

self.onmessage = ({ data: msg }: MessageEvent<Control>) => {
  switch (msg.type) {
    case 'start':
      battle = new Battle(msg.size, msg.round, msg.scenario)
      solo = msg.solo
      paused = msg.paused ?? false
      prev = performance.now()
      lag = 0
      send()
      break
    case 'input': {
      const cmd = cleanInput(msg.cmd)
      if (cmd && battle && !paused) {
        battle.input(msg.side, cmd)
        last[msg.side] = performance.now()
      }
      break
    }
    case 'pause':
      paused = msg.paused
      battle?.release(0)
      battle?.release(1)
      prev = performance.now()
      lag = 0
      break
    case 'sync':
      if (battle) send()
  }
}

// Never fast-forward through a long browser suspension. Expire stale movement
// if a player's tab stops sending input while an online round is in progress.
setInterval(() => {
  if (!battle || paused || battle.outcome !== null) return
  const now = performance.now()
  lag += Math.min(100, now - prev) / 1000
  prev = now
  for (const side of [0, 1] as const) {
    if (now - last[side] > 600) battle.release(side)
  }
  let due = false
  while (lag >= STEP && battle.outcome === null) {
    lag -= STEP
    battle.advance(solo)
    if (battle.tick % 2 === 0 || battle.outcome !== null) due = true
  }
  if (due) send()
}, 8)
