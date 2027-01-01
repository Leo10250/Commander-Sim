import { migrateIronConvoys, soloLayout } from './campaignV1'
import { migrateTraining, trainingLayout } from './campaignTraining'
import { Battle } from './battle'
import { validProgress } from './heroGrowth'
import { CampaignGraph, type Graph } from './campaignGraph'
import { campaignGlobals, restoreCampaignGlobals } from './campaignGlobals'
import { validFlag } from './flagDesign'
import { validLook } from './appearance'
import { validArmy } from './model'
import { readPlan, type Scenario } from './content'
import { startsTown, type TownStart } from './worldTrial'
import { migratePass } from './passBattle'
import { migrateTownLots } from './townLots'
import { checkBackupClient, checkBackupGraph, MAX_BACKUP_BYTES, readBackup } from './campaignImport'

// Bump when the seeded service layout or the late class registry changes.
const version=2
export type SaveScope='solo'|'expedition'
export type ClientMemory={intel:object;feed:object;journal?:ReturnType<import('../view/paths').Paths['bookmark']>}
type Root={battle:Battle;globals:ReturnType<typeof campaignGlobals>;client?:ClientMemory}
type File={version:number;scenario:Scenario;round:number;trial?:TownStart;tick:number;graph:Graph;expandedTowns?:true;expedition?:true}

// Only damaged bytes warrant rolling back a kingdom automatically. A valid
// file from another build, or a bug during migration, must stay in its slot.
export class DamagedCampaign extends Error {}

export function canSave(s:Scenario,trial?:string,scope:SaveScope='solo'){
  if(s.opening!==true||s.growth!==true||s.adventure!==true||s.staged)return false
  if(scope==='solo')return !s.expedition&&!s.kingdoms&&(!trial||startsTown(trial))
  return s.expedition===true&&trial===undefined&&!s.drill&&!s.intro&&!s.crisis&&
    validArmy(40,s.growth,undefined,s.expedition,s.kingdoms)&&validLook(s.look)&&validLook(s.otherLook)
}

// A save always belongs to the canonical host view, never to a temporary
// guest command context. The red AI is not the second adventurer.
function expeditionMatches(g:Battle,s:Scenario){
  const b=g.basin!
  return !!g.partner&&!!g.partnerSeat&&!g.visitingPartner&&g.actingCaptain===undefined&&
    g.captain(0)===g.heroes[0]&&g.captain(1)===g.partner&&g.partner!==g.heroes[0]&&
    g.heroes[0].look===s.look&&g.partner.look===s.otherLook&&g.kingdoms===s.kingdoms&&
    !!b.realms===!!s.kingdoms&&(!b.realms||b.realms.team(0)===b.teams[0])&&
    g.withPartner(()=>validProgress(g.heroes[0],b.teams[0]))
}

// Make the identity table before applying any checkpoint, even when
// loading a late kingdom. No trial script or player input is replayed.
export class CampaignSave {
  private graph:CampaignGraph
  private root:Root
  constructor(readonly battle:Battle,readonly scenario:Scenario,readonly trial?:TownStart,loading?:Graph,legacy=false,expand=false){
    this.root={battle,globals:campaignGlobals()}
    this.graph=new CampaignGraph(this.root,undefined,trainingLayout(battle))
    if(loading){
      CampaignGraph.restore(this.root,loading,trainingLayout(battle,legacy?soloLayout(battle):undefined),!!battle.partner)
      if(legacy)migrateIronConvoys(battle)
      migrateTraining(battle)
      const founding=battle.basin!.journey!.founding
      if(founding?.flag!==undefined&&!validFlag(founding.flag))delete founding.flag
      restoreCampaignGlobals(this.root.globals)
      if(expand)migrateTownLots(battle.basin!)
      battle.basin!.navigation.resetAfterLoad()
      const princes=battle.basin!.journey!.nations.princes
      for(const w of princes.view.merchants)if(w.good&&w.origin===undefined)w.origin=princes.origin(w)
      const pass=battle.basin!.journey?.pass?.expedition
      if(pass&&!pass.ballista)migratePass(pass)
    }
  }

  async write(client:ClientMemory,scope:SaveScope='solo'){
    const g=this.battle
    if(!g.soloGrowth||!g.basin?.journey?.opening||g.outcome!==null)throw new Error('Campaign ended')
    if(!canSave(this.scenario,this.trial,scope)||(scope==='expedition'?!expeditionMatches(g,this.scenario):!!g.partner))
      throw new Error('Wrong campaign mode')
    Object.assign(this.root.globals,campaignGlobals())
    this.root.client=client
    // Freeze one complete tick before yielding to the next worker turn.
    let graph:Graph
    try{graph=this.graph.capture(this.root)}finally{delete this.root.client}
    const data:File={version,scenario:this.scenario,round:g.round,trial:this.trial,tick:g.tick,expandedTowns:true,
      expedition:this.scenario.expedition,graph}
    const bytes=new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream('gzip'))
    return new Response(bytes).arrayBuffer()
  }

  static async read(data:ArrayBuffer,importing=false,scope:SaveScope='solo'){
    if(importing&&scope!=='solo')throw new Error('Only solo backups can be imported')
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
    if((file.version!==version&&(file.version!==1||scope!=='solo'))||!Number.isSafeInteger(tick)||tick<0||!Number.isSafeInteger(round)||round<1||
      file.expedition!==s.expedition||!canSave(s,trial,scope)||!Number.isInteger(s.seed)||!s.plans.every(readPlan)||s.plans.length!==2)
      throw new Error('Unknown campaign format')
    if(importing){
      if(s.seed<0||s.seed>0xffffffff||s.drill||s.intro||s.crisis||trial!==undefined&&!startsTown(trial))
        throw new Error('Unknown campaign mode')
      checkBackupGraph(graph)
    }
    // The seeded world retains its scenario by reference. Keep a separate
    // descriptor for validation if the graph contains a different rule set.
    const battle=new Battle(40,round,structuredClone(s),true)
    const save=new CampaignSave(battle,s,trial,graph,file.version===1,!file.expandedTowns)
    const client=save.root.client
    delete save.root.client
    if(battle.tick!==tick||battle.round!==round||battle.outcome!==null||!battle.soloGrowth||
      battle.basin?.worldSeed!==s.seed||!battle.basin.journey?.opening||!client?.intel||!client.feed||
      !validProgress(battle.heroes[0],battle.basin.teams[0])||
      (scope==='expedition'?!expeditionMatches(battle,s):!!battle.partner))
      throw new Error('Incomplete campaign')
    if(importing)checkBackupClient(client)
    return {save,client}
  }
}
