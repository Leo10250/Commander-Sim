import type { DeedSource, Kind, RenownSource } from './content'
import type { Craft, Hybrid } from './diaspora'
import type { ProjectKind } from './opening'
import type { Find } from './treasures'
import type { Good } from './wealth'

// Store outcomes when they happen, before the next action can overwrite a
// merchant's news or an ally changes assignment. Localize only at display time.
export type HireIssue='camp'|'company'|'roster'|'reserves'|'recover'|'space'|'supplies'|'town'|'changed'|'cooldown'|'training'|'unseen'
export type RoadEvent =
  | import('./cityStates').CityReport
  | import('./stormRules').StormReport
  | {kind:'victory';freed:number;town?:number;captain?:import('./model').Side}
  | import('./peopleRules').PeopleNews
  | import('./estateRules').EstateNews
  | import('./tide').TideReport
  | import('./offensive').OffensiveReport
  | import('./memorial').MemorialReport
  | import('./occupation').OccupationReport
  | import('./companies').CompanyReport
  | import('./rivalEconomy').RivalReport
  | import('./roadVigil').VigilReport
  | import('./mountainRoad').MountainReport
  | import('./convoy').ConvoyReport
  | import('./highwayRules').RaidRecord
  | import('./highwayRules').DisputeRecord
  | {kind:'passSighted'}
  | {kind:'pass';result:'won'|'lost'|'retreat'|'forge'|'post'|'trade';town?:number;count:number;losses:number}
  | {kind:'townGrowth';town:number;rank:number}
  | import('./townMemory').MemoryReport
  | import('./settlementTypes').SettlementReport
  | import('./stewards').CaptainReport
  | import('./walkingRealm').CitadelEvent
  | import('./bloodMoon').MoonReport
  | import('./conquest').WarReport
  | {kind:'guards'; names:string[]; gain:number}
  | {kind:'duel'; relic:'blades'}
  | {kind:'duel'; relic:import('./forgotten').God; healed:number}
  | {kind:'ally'; name:string}
  | {kind:'missed'}
  | {kind:'crown';origin?:'king'|'bound'|'free'}
  | {kind:'immortal';converted:boolean;troops:number}
  | {kind:'firstRite';mercy:boolean;assisted:boolean;count:number}
  | {kind:'changed';hireIssue?:HireIssue;issue?:import('./actionFeedback').ActionIssue;good?:Good}
  | {kind:'specialist';role:import('./goldrush').Specialist;replaced?:Kind}
  | {kind:'horn'; crown:boolean}
  | {kind:'promotion'; rank:number; source:RenownSource; gain:number; deeds?:number}
  | {kind:'milestone'; source:DeedSource; total:number}
  | {kind:'contract'; name:string; town:number; cargo:Good}
  | {kind:'ambush'; town:number; count:number; name:string}
  | {kind:'escort'; name:string; town:number; price:number; renown:number; closed:boolean; gift?:Find; equipped:boolean; banked:boolean}
  | {kind:'failed'; name:string; town:number; reason:'lost'|'distance'|'blocked'|'fallen'}
  | {kind:'pledge'; town:number; first:boolean; count:number; school?:Kind}
  | {kind:'volunteer'; town:number; role:Kind; squad:number}
  | {kind:'levy'; town:number; role:Kind; squad:number}
  | {kind:'muster'; town:number; state:'ready'|'trained'|'arrived'|'army'; count:number; captain?:string; flag:boolean}
  | {kind:'reinforce';state:'march'|'joined'|'blocked'|'patrol'|'clear'|'lost';town:number;count:number;
      units:Partial<Record<Kind,number>>;flag?:boolean;healed?:number;teacher?:string;medicine?:boolean;patrol?:boolean;losses?:number}
  | {kind:'build'; town:number; project:ProjectKind}
  | {kind:'works'; town:number; project:ProjectKind; cost:Good; state:'started'|'ready'|'supplied'|'paused'|'resumed'; from?:number}
  | {kind:'shipment'; town:number; from:number; cargo:Good; state:'sent'|'returned'|'lost'|'delivered'; role?:Hybrid}
  | {kind:'defense'; town:number; result:'lost'|'saved'|'reclaimed'|'safe'|'intercepted'; reward?:Kind; project:ProjectKind; contribution:number}
  | {kind:'hire'; town:number; role:Hybrid; squad:number; cost?:Good; name?:string; craft?:Craft; auto?:boolean; posted?:boolean}
  | {kind:'lesson'; step:'switched'; town:number; role:Hybrid; craft:Craft; previous:Hybrid}
  | {kind:'sighting';role:Hybrid}
  | {kind:'piercing'; town:number; hits:number; name?:string}
  | {kind:'gear'; items:Find[]; stored:boolean; offered?:boolean; entrustedTo?:string}
  | {kind:'deed'; oath:Kind; town?:number}
  | {kind:'councilChanged'}
  | {kind:'envoy'; town:number; from:number; state:'sent'|'recalled'|'arrived'}
  | {kind:'founded'; town:number; oath:Kind; recruit?:Kind}
  | {kind:'pursuit'; hunters:number; state:'waiting'|'marked'|'slain'|'expired'}
  | {kind:'recovery'; medics:number; patients:number; healed:number; shields:number}

export type RoadRecord = RoadEvent & {id:number; at:number; credit?:number}
