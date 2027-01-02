import type { ActionIssue } from '../game/actionFeedback'
import type { Frame, Side } from '../game/model'
import type { Good } from '../game/wealth'
import { canBuild } from '../game/map'
import { say } from '../i18n'
import { preview } from './insight'
import { goodName } from './wealthNames'
import { captureInteraction } from './capture'

export function actionHint(issue:ActionIssue,good?:Good):string{
  switch(issue){
    case 'kingdom':return say('Found a kingdom first. Check your council progress.','请先建立王国，查看议会进度。')
    case 'scout':return say('Explore the town before imposing an embargo.','请先探索这座城镇，再实施禁运。')
    case 'gate':return say('A Sun Gate already exists. Check its progress.','太阳门已立项，请查看建设进度。')
    case 'courier':return say('An expedition is underway. Wait for its return.','商队已出发，请等待返程。')
    case 'fare':return say('Need 3 coins. Receive deliveries in your towns.','需要 3 枚金币，让我方城镇接收商队货物。')
    case 'embargo':return say('Lift the embargo before sending a caravan.','请先解除禁运，再派出商队。')
    case 'tradeRoute':return say('No cargo on open routes. Check stocks and embargoes.','可通行的商路暂无货源，请查看库存和禁运。')
    case 'wounded':return say('Wounded. Try again after recovery.','受伤中，恢复后再试。')
    case 'foot':return say('Return on foot to interact.','请先返回地面，步行靠近目标。')
    case 'held':return say('Wait until you can move freely.','暂时无法行动，恢复自由后再试。')
    case 'changed':return say('Choices changed. Check the latest offer.','选项已变，请重新查看。')
    case 'pass':return say('Pass conditions changed. Check the gate or forge again.','山隘情况已变，请重新查看山门或锻炉。')
    case 'guards':return say('No guards ready here. Return to the rescued wagon.','这里暂无可加入的护卫，请回到获救的马车旁。')
    case 'invite':return say('Invitation unavailable. Approach the traveler after fighting together.','邀请已失效，并肩作战后尽快靠近旅人。')
    case 'pledge':return say('Pledge unavailable. Check the flag and remaining guards.','暂时无法效忠，请靠近旗帜查看剩余守军。')
    case 'contract':return say('An escort is underway. Finish it first.','已有护送任务，请先完成。')
    case 'escort':return say('Offer expired. Approach the loaded wagon and check its route.','护送条件已变，请靠近载货商车查看路线。')
    case 'shipment':return say('Shipment unavailable. Check cargo, route and escort in Towns.','暂时无法发车，按 B 查看货物、路线和护卫。')
    case 'control':return say('Town unavailable. Regain control of its square.','城镇已不受控制，请先夺回广场。')
    case 'danger':return say('Town under attack. Clear the square first.','城镇遇袭，请先清理广场。')
    case 'built':return say('Already built or underway. Check progress with B.','已开工或已建成，按 B 查看进度。')
    case 'busy':return say('Crew busy. Press B to check construction.','工匠忙碌中，按 B 查看施工进度。')
    case 'site':return say('No clear plot. Choose another town with B.','没有可用地块，按 B 选择其他城镇。')
    case 'first':return say('Press B to build a defense in your first town.','按 B 在首城修建第一座防御工事。')
    case 'reserved':return say('Reserved for the Sun Gate. Bring supplies in your pack.','物资已预留给太阳门，带上材料回城施工。')
    case 'stock':return (good?goodName(good)+' ×1 · ':'')+say('Missing. Check supplies with B.','不足，按 B 查看补给来源。')
    case 'quote':return say('Plot or cost changed. Press B to review.','地块或费用已变，按 B 重新查看。')
    case 'source':return say('Source out of reach or depleted. Approach a fresh source.','资源已耗尽或超出范围，请靠近可采集的资源。')
    case 'coins':return say('Not enough coins. Check prices in Towns.','金币不足，按 B 查看价格。')
    case 'market':return say('Market offer expired. Check the price and stock again.','交易条件已变，请重新查看价格和库存。')
    case 'deposit':return say('Nothing fits. Check your pack and the town’s storage.','暂无可存物资，请查看行囊和城镇库存。')
    case 'farm':return say('Farm task unavailable. Press B to check the farm.','农庄操作暂不可用，按 B 查看农庄进度。')
    case 'people':return say('Request unavailable. Return to the resident and check their needs.','请求条件已变，回到居民身边查看需求。')
    case 'square':return say('Approach the town square or its farm.','距离太远，请靠近广场或农庄。')
    case 'plan':return say('Plan unavailable. Press B to check space and materials.','暂时无法施工，按 B 查看地块和用料。')
    case 'challenge':return say('Challenge unavailable. Check the forge town and its guards.','挑战已失效，请查看锻炉城及其守军。')
    case 'watch':return say('Patrol unavailable. Bring Mara and free troops to a bridge.','守桥队伍已变，带玛拉和空闲士兵靠近桥梁。')
    case 'shrine':return say('Shrine unavailable. Approach an unawakened guardian.','神殿已不可用，请靠近尚未唤醒的守护者。')
    case 'guide':return say('Guidance cooling down. Try in a second.','感应冷却中，1 秒后再试。')
    case 'bridge':return say('Bridge changed. Approach the winch and check again.','桥梁情况已变，请靠近绞盘重新查看。')
    case 'fuse':return say('Fuse lit. Wait for the bridge to fall.','引线已点燃，请等待桥梁断开。')
    case 'mending':return say('Repairs almost done. Wait for the bridge.','桥梁即将修好，稍等即可通行。')
    case 'timber':return say('Chop a tree or bring a builder to the bridge.','修桥缺木材，砍一棵树或带工匠到桥边。')
    case 'relic':return say('Relic no longer here. Check its bearer.','神器已不在身边，请查看持有者。')
    case 'travelers':return say('Pact unavailable. Approach an unallied traveler.','结盟条件已变，请靠近尚未结盟的旅人。')
    case 'history':return say('Site out of reach or searched. Look for another unsearched site.','遗迹已搜寻或超出范围，请靠近未搜寻的遗迹。')
    case 'machine':return say('Machine unavailable. Approach it and check its status.','装置状态已变，请靠近后重新查看。')
    case 'relay':return say('Destroy the relays before claiming the forge.','先摧毁中继器，再接管熔炉。')
    case 'citadel':return say('Citadel order expired. Check its position and pilot.','巨城指令已失效，请查看位置与驾驶者。')
    case 'ride':return say('Ride unavailable. Check Ember’s status before trying again.','骑乘状态已变，请查看烬翼后再试。')
    case 'bell':return say('Bell choice expired. Check the bell again.','丧钟选项已变，请靠近丧钟重新查看。')
    case 'cooldown':return say('Crown cooling down. Wait for the next rite.','王冠冷却中，稍后再举行仪式。')
    case 'graves':return say('Graves changed. Approach eligible remains and press F again.','遗骸已变，请靠近可用遗骸再按 F。')
    case 'crown':return say('Requires the Eternal Crown. Retake a Black Bell.','需要永恒王冠，先收复丧钟。')
    case 'crownChoice':return say('Crown choice changed. Press F to see your current rites.','王冠的归属已变，按 F 重新查看当前可用仪式。')
    case 'mercy':return say('You renounced summoning. Press F by a grave to release souls and heal.','你已放弃召唤。在遗骸旁按 F 让亡者安息并治疗。')
    case 'armyFull':return say('Army full. Summons use army slots. Increase your limit or wait for a vacancy.','兵额已满，召唤也占兵额。请提升兵力上限或等到有空位再召唤。')
    case 'trade':return say('No trade available. Approach a merchant or market.','暂无可用交易，请靠近商人或市场。')
    case 'port':return say('Port offer changed. Return to the harbor and check for guards.','商港条件已变，请靠近港口查看守军。')
    case 'ice':return say('Ice crossing unavailable. Check the river and quiver wagon.','暂时无法冻结河道，请查看河面和冰箭车。')
    case 'teach':return say('Lesson unavailable. Bring Winterglass to an untrained orchard.','暂时无法传授，请带冰川长弓前往尚未学会技艺的果园城镇。')
  }
}

export function interactionHint(f:Frame,side:Side){
  const b=f.basin!,h=f.heroes[side]
  if(!h.hp||h.back)return actionHint('wounded')
  if(h.slot!==-1)return actionHint('foot')
  const capture=!side&&captureInteraction(f)
  if(capture)return capture
  const plot=b.teams[side].focus
  if(plot&&canBuild(b,side)){
    const hint=preview(f,side,plot)
    if(hint.blocked)return hint.blocked+(hint.note&&hint.note!==hint.blocked?' · '+hint.note:'')
  }
  return say('Nothing in reach. Move closer and press F.','附近暂无可用操作，靠近目标后再按 F。')
}

// Compare monotonically increasing report IDs, including orders processed on
// a paused tick. Never replay an old rejection on reconnect or after loading.
export function freshFailure(previous:Frame|undefined,current:Frame) {
  if(!previous||previous.round!==current.round||previous.tick>current.tick)return
  const before=previous.basin?.journey?.reports,after=current.basin?.journey?.reports
  if(!before||!after?.length)return
  const last=before.at(-1)?.id??0
  for(let i=after.length-1;i>=0&&after[i].id>last;i--){
    const r=after[i]
    if(r.kind==='changed'&&r.issue){
      if(r.issue==='pledge'||r.issue==='guards'){
        const status=captureInteraction(current)
        if(status)return status
      }
      return actionHint(r.issue,r.good)
    }
  }
}
