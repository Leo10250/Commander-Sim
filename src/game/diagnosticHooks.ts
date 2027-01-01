import type { Battle } from './battle'
import type { CampaignDiagnostics } from './campaignDiagnostics'
import type { PassHero } from './passBattle'
import type { Side } from './model'

// Opt-in observers are not simulation fields. Never traverse these when
// networking, matching replay identities, or constructing the save graph.
export const diagnostics=new WeakMap<Battle,CampaignDiagnostics>()
export const passObservers=new WeakMap<PassHero,{log:CampaignDiagnostics;seat:Side}>()
