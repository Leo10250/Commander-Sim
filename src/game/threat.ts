import type { WorldEvent } from './content'

// Calendar.open freezes the public stage at warning. Stages 0 and 1 share
// the opening band, then 2 and 3 start at 240s and 480s. The live clock,
// either army's era and the number of troops left never rescale a warning.
export function threatSize(rules: { size: number; growth?: boolean }, event: Pick<WorldEvent, 'stage'> | null) {
  if (!rules.growth || !event) return rules.size
  return event.stage < 2 ? 40 : event.stage === 2 ? 100 : 250
}
