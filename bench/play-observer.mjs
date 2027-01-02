// Install exactly the same combat observer as the headless pace suite in a
// local test bundle. It reads the running battle. Only the terminal totals
// leave the worker, so this cannot guide either player or alter a packet.
export const marker = 'Observed engagements '
export function playObserver() {
  return {
    name: 'local-encounter-observer',
    enforce: 'pre',
    transform(source, id) {
      if (!id.replaceAll('\\', '/').endsWith('/src/game/runner.ts')) return
      const start = 'battle = new Battle(msg.size, msg.round, msg.scenario)'
      const step = 'battle.advance(solo)'
      if (!source.includes(start) || !source.includes(step)) throw Error('Unexpected runner')
      const imports = `
import { observe as observeFights } from '../../bench/engagements'
import { journey as observeJourney } from '../../bench/journey'
let observed, journey
`
      const read = `
    journey.update()
    if (battle.tick % 30 === 0 || battle.outcome !== null) observed.sample()
    if (battle.outcome !== null) {
      console.info('${marker}' + JSON.stringify([0, 1].map(s => ({
        ...observed.result(s), journey: journey.result(s)
      }))))
    }`
      return (
        imports +
        source
          .replace(
            start,
            start + '\n      observed = observeFights(battle)\n      journey = observeJourney(battle)',
          )
          .replace(step, step + read)
      )
    },
  }
}
