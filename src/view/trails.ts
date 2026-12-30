import { waypoint } from '../game/map'
import { PLEDGE_RADIUS, type Discovery } from '../game/journey'
import { chosen } from '../game/heart'
import { dist2, type Frame, type Vec } from '../game/model'
import { CLAIM_RADIUS, wildPlaces } from '../game/wilderness'
import { councilTown, realmName, townName } from './frontierText'
import { say } from './insight'
import { unliving } from './unlivingSigns'
import { walkingTrail } from './walkingBook'
import { harvestTrail } from './harvestBook'
import { godTrail } from './godBook'
import { kinTrail } from './kinBook'

type Entry = {
  title: string
  story: string
  mark: string
  hint: string
  place?: Vec
  status?: string
  target?: string
  radius?: number
}
export type Tale = Entry & { kind: 'kingdom' | 'rumor' | Discovery }

// Use the same river crossing on the map and on foot. A destination on
// another bridge can require leaving the river, then approaching it again.
export function road(from: Vec, to: Vec, frozen: boolean, breaches?:readonly {y:number}[]) {
  const points = [from]
  for (let i=0; i<4; i++) {
    const step = waypoint(points[i],to,frozen,breaches)
    if (step===to || dist2(points[i],step)<1) break
    points.push(step)
  }
  points.push(to)
  return points
}

export const distance = (points: Vec[]) => Math.ceil(points.slice(1)
  .reduce((sum,p,i)=>sum + Math.sqrt(dist2(p,points[i])),0) / 10)

export function councilHint(f: Frame) {
  const j=f.basin?.journey, seat=councilTown(f.basin)
  if (!seat || !j?.envoy) return
  if (!j.envoy.arrived) return say('Meet the envoy','与信使会合')
  if (j.ready && j.town===seat.id) return say('F · Swear at this banner','按 F 向这面旗帜宣誓')
  if (f.heroes[0].hp && j.heart && chosen(j.heart.delegates,f.heroes[0]))
    return say('Clear enemies from the square','先清除广场附近的敌军')
  return say('Walk to a banner · F to swear','走到旗帜旁 · 按 F 宣誓')
}

function kingdom(f: Frame, pinned?: string): Entry {
  const v=f.basin!, j=v.journey!, {towns}=v.frontier!
  const h=f.heroes[0], seat=towns[j.seat], home=seat?townName(seat):''
  const council=j.envoy
  if (j.founded) {
    const oath=j.heart?.coronation?.kind
    const story=oath==='wolfRider'?say('Your lodges send packs to guard wagons and hunt giants. Sound R to draw nearby packs into the hunt.',
      '各地猎屋派出狼群护送商队、猎杀巨人。按 R 召集附近狼群围猎。'):
      oath==='healer'?say('Your gardens grow medicine along the roads. Sound R and each ready medic spends a dose to heal and shield nearby allies.',
        '医圃在沿途种植药树。按 R 令备有药剂的医师消耗一剂药，为身边战友治疗并加护。'):
      oath==='fireDrake'?say('Your dragons carry stranded wagons over broken crossings. Sound R to call free wings into a three-strike dive.',
        '飞龙运送困在断桥旁的马车。按 R 召来空闲的飞龙，俯冲三连击。'):
      home+say(' raised your banner. Use Tab to send companies to other fronts.','升起你的旗帜。按 Tab 派部队开辟新战线。')
    return {title:realmName(j), mark:home, hint:'', status:say('Crowned','已加冕'),story}
  }
  if (council) return {
    title:say('The gathering','领主集会'), mark:home, place:seat,
    story:council.arrived ? say('The council awaits in ','议会在')+home+say('. Choose a founder in the square and press F at their banner.','等你。返回广场，走到心仪的代表身旁，按 F 加冕。') :
      townName(towns[council.from])+say(' sent a rider to ','派遣信使前往')+home+say('. Hold both towns until the council meets.','。守住两座城镇。'),
    hint:councilHint(f) ?? ''
  }
  if (j.pledged.length>=2) {
    const sites=wildPlaces()
    const den=j.dens.find(i=>'den'+i===pinned) ??
      [...j.dens].sort((a,b)=>dist2(h,sites[a])-dist2(h,sites[b]))[0]
    const state=v.wilderness?.[den], progress=state?.claim===0?Math.floor(state.progress*100):0
    return {
      title:say('A banner of our own','我们的战旗'), mark:say('Wolf den','狼穴'),
      place:sites[den], target:'den'+den, radius:CLAIM_RADIUS,
      story:den===undefined ? say('Free a town held by orcs or bring home a new way to fight from your travels.','解放兽人占领的城镇，或从旅途中带回新的战术。') :
        say('Claim a wolf den to teach both towns to train riders, or bring home a different tradition from your travels.','占领狼穴教两城训练狼骑兵，或从旅途中带回别的军事传统。'),
      hint:progress ? say('Hold the den · ','守住狼穴 · ')+progress+'%' : say('Clear the den · Hold it for 2s','清理狼穴 · 驻留两秒'),
      status:say('Choose a deed','选择壮举')
    }
  }
  const options=j.prospects.map(i=>towns[i])
  // Walking past a closer settlement should never steal a selected route.
  const score=(p:typeof towns[number])=>dist2(h,p)*(j.offers.includes(p.id) ? .025 : 1)
  const target=options.find(p=>'town'+p.id===pinned) ??
    (j.escort && !seat && options.includes(towns[0]) ? towns[0] : options.sort((a,b)=>score(a)-score(b))[0])
  const title=seat?say('A second banner','第二面旗帜'):say('A place to call home','安身之所')
  if (!target) return {
    title, mark:'', hint:'', status:say('No offers','暂无邀请'),
    story:say('Come to the aid of a besieged town. Its people may pledge to you when the last raider falls.','救援被围困的城镇。击退最后一名侵略者，居民或许就会向你效忠。')
  }
  const mark=townName(target), offer=j.offers.includes(target.id)
  const guards=v.wilderness?.[target.wild]?.guards
  const fighting=!!guards || !offer
  const hint=guards ? say('Defenders left · ','剩余守军 · ')+guards :
    offer?say('Clear the square · F to accept','清理广场 · F 接受效忠'):say('Break the defenders · F in town','击退守军 · 城内按 F')
  return {
    title, mark, hint, place:target, target:'town'+target.id, radius:PLEDGE_RADIUS,
    story:!fighting ? mark+say(' will follow you. Clear the square of enemies and press F.','愿意追随你。清理敌军后在广场按 F。') :
      j.escort && target.id===0 && !seat ? say('Win back Redwake for the refugees. Claim it with F, then return to Ashwick.','为难民夺回赤帆营，按 F 接管，再返回灰木村。') :
      say('Win the battle at ','打赢战斗，前往')+mark+ (seat ? say('. Press F in the square to earn a second pledge.','，在广场按 F 让第二座城镇效忠。') :
        say('. Press F in the square to become its lord.','，在广场按 F 成为领主。'))
  }
}

function dragon(f:Frame):Entry {
  const d=f.basin!.journey!.dragon
  const carried=d.stage==='carried', lost=d.stage==='lost', grown=d.stage==='grown'
  const exposed=d.hunting || d.mother===undefined
  const call=d.warden?say(' R calls Vesper with a full horn.',' 号角蓄满按 R 召唤维斯帕。'):''
  return {
    title:d.ally?say('Ember','烬翼'):say('The stolen sun','偷来的太阳'), mark:say('Dragon egg','龙蛋'),
    place:carried||d.ally?undefined:d.egg, radius:68,
    status:grown?say('Grown','成年'):carried?say('Heat ','温度 ')+Math.floor(d.heat*100)+'%':say('Growth ','成长 ')+Math.floor(d.growth*100)+'%',
    story:grown?say('Y to ride or land. Hold attack for fire. Towns can train drakes.','Y 骑乘或落地。长按攻击喷火，城镇可训练火翼龙。')+call:
      d.ally?(d.temper==='guardian'?say('Guardian · Ember rescues you with a blast of wind.','守护者 · 烬翼振翅击退敌人，救你脱险。'):
        d.temper==='hunter'?say('Hunter · Ember plucks stragglers from the ranks.','猎手 · 烬翼会抓走落单的敌人。'):
        d.temper==='tempest'?say('Tempest · Ember cuts through crowds with burning passes.','风暴 · 烬翼俯冲喷火，撕裂敌阵。'):
        say('Travel and fight together to shape Ember’s instincts.','并肩旅行与战斗，塑造烬翼的性情。'))+call:
      carried?say('Run to warm the egg. Vesper’s fire hatches it faster, if you can take the heat.','奔跑使龙蛋升温。龙焰能加速孵化。'):
      lost?say('Recover the egg where you fell. It’s still warm.','到倒下的地方拾回龙蛋。它还很温暖。'):
      exposed?say('The nest is exposed. Run over the egg to steal it, then keep moving.','巢穴无人看守。穿过龙蛋偷走它，然后继续奔跑。'):
      say('Vesper guards her nest. Wait for her to hunt or slip past her and run over the egg.','维斯帕正在守巢。等待她去狩猎，或潜入巢穴，带走龙蛋。'),
    hint:d.warden?say('Full horn · R calls Vesper','号角蓄满 · R 召唤维斯帕'):grown?say('Y · Ride or land','Y · 骑乘或落地'):d.ally?say('Travel and fight together','并肩作战和旅行'):
      carried?say('Movement and fire warm the egg','奔跑与龙焰使龙蛋升温'):lost?say('Run over the egg to recover it','走近拾回龙蛋'):
      exposed?say('Nest exposed · Run over the egg','龙巢无人看守 · 穿过龙蛋'):say('Slip past Vesper · Take the egg','避开维斯帕 · 偷走龙蛋')
  }
}

function blades(f:Frame):Entry {
  const r=f.basin!.journey!.regalia, lost=r.holder==='ground', crown=r.holder==='you'
  return {
    title:say('Crown of Blades','万剑王冠'), mark:lost?say('Crown','王冠'):r.name,
    place:crown?undefined:r, radius:lost?66:undefined, status:say('Equipped','已装备'),
    story:crown?say('Tap J to fire the blades. Hold for a wide fan. Fall in battle and the Crown drops.','轻按 J 射出飞剑，长按扇形齐射。战败后王冠会掉落。'):
      lost?say('The Crown has fallen. Run over it before another hunter does.','王冠落地了，抢先拾取。'):
      (r.holder==='rival'?say('Nyx wears the Crown. ','妮克丝戴上了王冠。'):r.rivalPosition?say('Nyx hunts Veyr. ','妮克丝正在追猎维尔。'):say('Veyr holds the Crown. ','维尔持有王冠。'))+
      say('Face the bearer and press K as the marks meet in gold. Hold through the hit to reflect it.','面向持有者，标记合拢变金时按 K 并保持到被击中，弹回飞剑。'),
    hint:lost?say('Walk over the fallen Crown','走近拾起王冠'):say('Face the blades · Press K on gold','面向飞剑 · 变金时按 K')
  }
}

function drum(f:Frame):Entry {
  const q=f.basin!.frontier!.horde, h=f.heroes[0]
  const fallen=q?.mountain===undefined
  return {
    title:say('Drums of the Mountain','巨山战鼓'), mark:q?.spoils?say('War drum','战鼓'):say('Drummer','鼓手'),
    place:fallen||q?.stolen?undefined:q?.spoils??q?.drumsAt, radius:q?.spoils?86:undefined,
    status:fallen?say('Fallen','阵亡'):q?.charge?say('Charging','冲锋中'):h.horn?'R · '+Math.ceil(h.horn)+'s':say('R ready','R 已就绪'),
    story:fallen?say('Old Mountain has fallen. The roads are quiet again.','古山巨象已倒下，道路恢复了平静。'):
      q.stolen?say('R calls a stampede to your feet. Stand in an enemy camp, beat the drum, then dodge.','在敌营中按 R 召唤巨象冲锋，然后闪避。'):
      q.spoils?say('The drummer fell. Pick up the drum to call Old Mountain to your position.','鼓手已倒下。捡起战鼓即可召唤巨象。'):
      say('Kill the drummer marching beside Old Mountain. Take his drum and turn the beast on the orcs.','击败鼓手。夺取战鼓，让巨象践踏兽人。'),
    hint:q?.spoils?say('Pick up the war drum','走近拾取战鼓'):say('Take him down · Steal his drum','击败鼓手 · 夺取战鼓')
  }
}

const stories = { dragon, blades, drum, unliving, walking:walkingTrail, harvest:harvestTrail, gods:godTrail, army:kinTrail }
// Testimony describes the spot at the time it was seen. Following a tale
// never follows an unseen soldier through the fog.
export function account(f:Frame,id?:string):Tale|undefined {
  const b=f.basin!,all=b.journey?.history?.heard
  if(!all?.length)return
  const story=all.find(q=>'rumor'+q.id===id)??all[0]
  const ago=Math.max(0,Math.round((f.tick-story.at)/60))
  const time=ago<60?ago+say('s ago',' 秒前'):Math.floor(ago/60)+say('m ago',' 分钟前')
  const name=townName(b.frontier!.towns[story.town])
  const source=story.source==='field'?say('Witnessed','亲历'):story.source==='town'?say('Town gossip','城镇传闻'):
    story.source==='courier'?say('Town courier','城镇信使'):
    story.source==='refugees'?say('Refugees','难民'):story.source==='trade'?say('Merchant','商人'):
    story.source==='settlers'?say('Settlers','移民'):story.source==='rider'?say('Rider','骑手'):story.source
  return {kind:'rumor',target:'rumor'+story.id,title:source+' · '+time,mark:say('Sighting','见闻'),
    place:{x:story.x,y:story.y},story:say(story.en,story.zh),hint:say('Last seen near ','曾出现在 ')+name,radius:92}
}
export function tales(f:Frame, pinned?:string):Tale[] {
  const story=account(f,pinned)
  return [
    { kind:'kingdom', ...kingdom(f,pinned) },
    ...f.basin!.journey!.discoveries.map(kind=>({kind,...stories[kind](f,pinned)})),
    ...(story?[story]:[]),
  ]
}
