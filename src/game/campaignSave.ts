import { soloLayout } from './campaignV1'
import { migrateTraining, trainingLayout } from './campaignTraining'
import { Battle } from './battle'
import { validProgress } from './heroGrowth'
import { CampaignGraph, type Graph } from './campaignGraph'
import { campaignGlobals, restoreCampaignGlobals } from './campaignGlobals'
import { validFlag } from './flagDesign'
import { readPlan, type Scenario } from './content'
import { startsTown, type TownStart } from './worldTrial'
import { migratePass } from './passBattle'
import { migrateTownLots } from './townLots'
import { checkBackupClient, checkBackupGraph, MAX_BACKUP_BYTES, readBackup } from './campaignImport'

// Bump when the seeded service layout or the late class registry changes.
const version=3
export type ClientMemory={intel:object;feed:object;journal?:ReturnType<import('../view/paths').Paths['bookmark']>}
type Root={battle:Battle;globals:ReturnType<typeof campaignGlobals>;client?:ClientMemory}
type File={version:number;scenario:Scenario;round:number;trial?:TownStart;tick:number;graph:Graph;expandedTowns?:true}

// Only damaged bytes warrant rolling back a kingdom automatically. A valid
// file from another build, or a bug during migration, must stay in its slot.
export class DamagedCampaign extends Error {}

export function canSave(s:Scenario,trial?:string){
  return !s.expedition&&!s.kingdoms&&s.opening===true&&s.growth===true&&s.adventure===true&&!s.staged&&(!trial||startsTown(trial))
}

// Make the identity table before applying any checkpoint, even when
// loading a late kingdom. No trial script or player input is replayed.
export class CampaignSave {
  private graph:CampaignGraph
  private root:Root
  constructor(readonly battle:Battle,readonly scenario:Scenario,readonly trial?:TownStart,loading?:File){
    this.root={battle,globals:campaignGlobals()}
    this.graph=new CampaignGraph(this.root,undefined,trainingLayout(battle))
    if(loading){
      const legacy=loading.version===1?soloLayout(battle):undefined
      const beforeRoyalCamp=loading.version<3
      CampaignGraph.restore(this.root,loading.graph,trainingLayout(battle,legacy,beforeRoyalCamp))
      migrateTraining(battle)
      const founding=battle.basin!.journey!.founding
      if(founding?.flag!==undefined&&!validFlag(founding.flag))delete founding.flag
      restoreCampaignGlobals(this.root.globals)
      if(!loading.expandedTowns)migrateTownLots(battle.basin!)
      const b=battle.basin!, at=b.journey!.peaceAt
      // A completed solo war from an older save has already paid out and
      // announced its result. Restore only the missing playable settlement.
      if(beforeRoyalCamp&&at!==undefined)b.frontier!.occupyRoyalCamp(b,at)
      b.navigation.resetAfterLoad()
      const princes=b.journey!.nations.princes
      for(const w of princes.view.merchants)if(w.good&&w.origin===undefined)w.origin=princes.origin(w)
      const pass=b.journey?.pass?.expedition
      if(pass&&!pass.ballista)migratePass(pass)
    }
  }

  async write(client:ClientMemory){
    const g=this.battle
    if(g.partner||!g.soloGrowth||!g.basin?.journey?.opening||g.outcome!==null)throw new Error('Campaign ended')
    Object.assign(this.root.globals,campaignGlobals())
    this.root.client=client
    // Freeze one complete tick before yielding to the next worker turn.
    const data:File={version,scenario:this.scenario,round:g.round,trial:this.trial,tick:g.tick,expandedTowns:true,
      graph:this.graph.capture(this.root)}
    delete this.root.client
    const bytes=new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream('gzip'))
    return new Response(bytes).arrayBuffer()
  }

  static async read(data:ArrayBuffer,importing=false){
    if(importing&&data.byteLength>MAX_BACKUP_BYTES)throw new Error('Campaign backup too large')
    const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
    let file:File
    try{
      file=importing?await readBackup(stream):await new Response(stream).json()
    }catch(error){
      if(error instanceof SyntaxError||error instanceof TypeError)
        throw new DamagedCampaign('Unreadable compressed campaign',{cause:error})
      throw error
    }
    const {scenario:s,trial,round,tick,graph}=file
    if(![1,2,version].includes(file.version)||!Number.isSafeInteger(tick)||tick<0||!Number.isSafeInteger(round)||round<1||
      !canSave(s,trial)||!Number.isInteger(s.seed)||!s.plans.every(readPlan)||s.plans.length!==2)
      throw new Error('Unknown campaign format')
    if(importing){
      if(s.seed<0||s.seed>0xffffffff||s.drill||s.intro||s.crisis||trial!==undefined&&!startsTown(trial))
        throw new Error('Unknown campaign mode')
      checkBackupGraph(graph)
    }
    const battle=new Battle(40,round,s,true)
    const save=new CampaignSave(battle,s,trial,file)
    const client=save.root.client
    delete save.root.client
    if(battle.tick!==tick||battle.round!==round||battle.outcome!==null||!battle.soloGrowth||
      battle.basin?.worldSeed!==s.seed||!battle.basin.journey?.opening||!client?.intel||!client.feed||
      !validProgress(battle.heroes[0],battle.basin.teams[0]))
      throw new Error('Incomplete campaign')
    if(importing)checkBackupClient(client)
    return {save,client}
  }
}
