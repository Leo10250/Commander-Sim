import { Battle } from './battle'
import { CampaignGraph, type Graph } from './campaignGraph'
import { campaignGlobals, restoreCampaignGlobals } from './campaignGlobals'
import { readPlan, type Scenario } from './content'
import { startsTown, type TownStart } from './worldTrial'
import { migratePass } from './passBattle'

// Bump when the seeded service layout or the late class registry changes.
const version=1
export type ClientMemory={intel:object;feed:object;journal?:ReturnType<import('../view/paths').Paths['bookmark']>}
type Root={battle:Battle;globals:ReturnType<typeof campaignGlobals>;client?:ClientMemory}
type File={version:number;scenario:Scenario;round:number;trial?:TownStart;tick:number;graph:Graph}

export function canSave(s:Scenario,trial?:string){
  return s.opening===true&&s.growth===true&&s.adventure===true&&!s.staged&&(!trial||startsTown(trial))
}

// Make the identity table before applying any checkpoint, even when
// loading a late kingdom. No trial script or player input is replayed.
export class CampaignSave {
  private graph:CampaignGraph
  private root:Root
  constructor(readonly battle:Battle,readonly scenario:Scenario,readonly trial?:TownStart,loading?:Graph){
    this.root={battle,globals:campaignGlobals()}
    this.graph=new CampaignGraph(this.root)
    if(loading){
      CampaignGraph.restore(this.root,loading)
      restoreCampaignGlobals(this.root.globals)
      battle.basin!.navigation.resetAfterLoad()
      const pass=battle.basin!.journey?.pass?.expedition
      if(pass&&!pass.ballista)migratePass(pass)
    }
  }

  async write(client:ClientMemory){
    const g=this.battle
    if(!g.soloGrowth||!g.basin?.journey?.opening||g.outcome!==null)throw new Error('Campaign ended')
    Object.assign(this.root.globals,campaignGlobals())
    this.root.client=client
    // Freeze one complete tick before yielding to the next worker turn.
    const data:File={version,scenario:this.scenario,round:g.round,trial:this.trial,tick:g.tick,
      graph:this.graph.capture(this.root)}
    delete this.root.client
    const bytes=new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream('gzip'))
    return new Response(bytes).arrayBuffer()
  }

  static async read(data:ArrayBuffer){
    const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
    const file:File=await new Response(stream).json()
    const {scenario:s,trial,round,tick,graph}=file
    if(file.version!==version||!Number.isSafeInteger(tick)||tick<0||!Number.isSafeInteger(round)||round<1||
      !canSave(s,trial)||!Number.isInteger(s.seed)||!s.plans.every(readPlan)||s.plans.length!==2)
      throw new Error('Unknown campaign format')
    const battle=new Battle(40,round,s,true)
    const save=new CampaignSave(battle,s,trial,graph)
    const client=save.root.client
    delete save.root.client
    if(battle.tick!==tick||battle.round!==round||battle.outcome!==null||!battle.soloGrowth||
      battle.basin?.worldSeed!==s.seed||!battle.basin.journey?.opening||!client?.intel||!client.feed)
      throw new Error('Incomplete campaign')
    return {save,client}
  }
}
