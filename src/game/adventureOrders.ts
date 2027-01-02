import { validGoals } from './recruitmentPlan'
import { validCityOrder } from './cityStates'
import { validQueueOrder } from './buildQueue'
import type { Battle } from './battle'
import type { Control } from './runner'
import { KINDS, MISSIONS } from './content'
import { trails } from './passExplore'
import { FIELD, ORDERS, type Vec } from './model'
import { GROWTH_SLOTS } from './muster'
import { goods } from './wealth'
import { farmTasks, harvestKind, materials, MAX_HARVEST_SOURCES, specs, wares, type HarvestOrder } from './estateRules'
import { validLoad } from './supplyCrews'
import { original } from './landscape'
import { projectKinds } from './townWorks'
import { slots } from './treasures'
import { acceptsChoice } from './weaponChoice'
import { validPeopleOrder } from './peopleRules'
import { canLearn } from './talents'
import { pieces, transferable } from './relics'
import { panel } from './harvesters'
import { guestReplacement } from './recruitExchange'
import { validFlag } from './flagDesign'

const index = (id: number, length: number) => Number.isInteger(id) && id >= 0 && id < length
function validHarvestSource(source:HarvestOrder,fields:number){
  if(!source||typeof source!=='object'||Array.isArray(source))return false
  if(source.action==='gather')return index(source.field,fields)&&wares.includes(source.good)
  return source.action==='extract'&&Number.isSafeInteger(source.id)&&
    (source.kind==='tree'||source.kind==='rock')&&original(source.id)?.kind===source.kind
}
const protection = (p:import('./convoy').Protection) =>
  p==='ride'||p==='none'||!!p&&typeof p==='object'&&!Array.isArray(p)&&
  index(p.slot,GROWTH_SLOTS)&&Number.isSafeInteger(p.serial)&&p.serial>0&&
  Object.keys(p).every(k=>k==='slot'||k==='serial')
const point = (p: Vec) => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) &&
  p.x >= 0 && p.x <= FIELD.width && p.y >= 0 && p.y <= FIELD.height

function fieldOrder(order: Extract<Control, {type:'field'}>['order'], game: Battle) {
  const b = game.basin!
  if (!order || typeof order !== 'object') return false
  if ('tactic' in order || 'slots' in order) {
    if (!Array.isArray(order.slots) || order.slots.length > GROWTH_SLOTS ||
        !order.slots.every(i => index(i, GROWTH_SLOTS))) return false
    if(order.summons!==undefined&&(!Array.isArray(order.summons)||
       order.summons.length>Math.max(GROWTH_SLOTS,b.journey!.unliving.view.allies.length)||
       !order.summons.every(id=>Number.isSafeInteger(id)&&id>0)))return false
    if ('tactic' in order) return ORDERS.includes(order.tactic) && typeof order.whole === 'boolean'
    if ('leap' in order || 'banners' in order) return false
    // A dispatch copies its destination into the live squad. Only admit map fields.
    const g = order.goal
    const town=(id:number)=>index(id,b.frontier!.towns.length)
    const home=(id:number)=>town(id)||id===-1&&!b.realms
    return point(g) && MISSIONS.includes(g.mission) &&
      Object.keys(g).every(k => ['x','y','site','post','mission','searching','defendTown','reliefTown','reclaimTown'].includes(k)) &&
      (g.searching === undefined || g.searching === true) &&
      (g.defendTown === undefined || home(g.defendTown)&&(!g.searching&&g.mission==='guard')) &&
      (g.reliefTown === undefined || home(g.reliefTown)&&!g.searching&&g.mission==='guard'&&
        (g.defendTown===undefined||g.defendTown===g.reliefTown)) &&
      (g.reclaimTown === undefined || town(g.reclaimTown)&&!g.searching&&g.defendTown===undefined&&g.reliefTown===undefined) &&
      (g.site === -1 || index(g.site, b.sites.length)) && (g.post === -1 || index(g.post, b.buildings.length))
  }
  if ('banners' in order) {
    const o = order.banners
    if (!o || typeof o !== 'object') return false
    if ('town' in o && o.town !== undefined && o.town !== -1 && !index(o.town,b.frontier!.towns.length)) return false
    const validTown=(t:number)=>index(t,b.frontier!.towns.length)
    switch (o.action) {
      case 'recruitment':return Object.keys(o).length===2&&validGoals(o.goals)
      case 'call': case 'home': case 'all': return true
      case 'reinforce':return validTown(o.town)&&typeof o.enabled==='boolean'
      case 'patrol': case 'recallRelief':return validTown(o.town)
      case 'tide':return (validTown(o.town)||o.town===-1&&!o.regroup)&&(o.regroup===undefined||typeof o.regroup==='boolean')
      case 'callCompany':return (o.town===-1||validTown(o.town))&&Number.isSafeInteger(o.serial)&&o.serial>0&&
        Number.isInteger(o.count)&&o.count>0&&o.count<=GROWTH_SLOTS
      case 'stance':return validTown(o.town)&&['hold','protect','initiative'].includes(o.order)
      case 'raid':return Number.isSafeInteger(o.wagon)&&o.wagon>=0&&typeof o.standing==='boolean'&&
        (o.bend===undefined||o.bend==='crossing'||o.bend==='downstream')
      case 'recallRaid': case 'recallSiege':return true
      case 'recallGuard':return Number.isSafeInteger(o.at)&&o.at>=0&&o.at<=game.tick
      case 'siege':return validTown(o.town)&&typeof o.wait==='boolean'
      case 'offensive':return validTown(o.main)&&validTown(o.flank)&&o.main!==o.flank&&
        ['screen','reinforce','cancel'].includes(o.plan)
      case 'rally': return point(o.point)
      case 'garrison': return index(o.town,b.frontier!.towns.length) &&
        (o.count==='auto'||o.count==='more'||o.count==='less'||index(o.count,GROWTH_SLOTS+1))
      case 'captain': return Number.isInteger(o.town) && (o.slot === -1 || index(o.slot,GROWTH_SLOTS))
      default: return false
    }
  }
  return 'leap' in order && Number.isInteger(order.leap) && index(order.leap - 1, 3)
}

// Network guests can ask for an in-world action. The ordinary game rules
// recheck the acting hero, inventory, distance and price at execution time.
export function guestOrder(raw: unknown, game: Battle): raw is Control {
  if (!raw || typeof raw !== 'object' || !game.partner || !game.basin?.journey) return false
  const m = raw as Control
  if (!('round' in m) || m.round !== game.round) return false
  if ('intent' in m && m.intent!==undefined && (typeof m.intent!=='string'||m.intent.length>100))return false
  const b = game.basin, j = b.journey!
  const town = (id:number) => index(id, b.frontier!.towns.length)
  switch (m.type) {
    case 'diplomacy': return validCityOrder(m.order,b.frontier!.towns.length)
    case 'people': return validPeopleOrder(m.order,b.frontier!.towns.length)
    case 'pass': {
      const o=m.order
      if(typeof o==='string')return [
        'prepare','visit','market','runa','ivar','trade','cancel','field','friends','all','ram','mortar','assault',
        'withdraw','news','route','resume','return','finish','command','descent','ascend','meet','accept','notes',
        'guide','supplyRoad','medicine','request','north','road','tova','sally','council','delegate','lead','stay',
      ].includes(o)
      if(!o||typeof o!=='object'||Array.isArray(o))return false
      if('forge' in o)return Object.keys(o).length===1&&town(o.forge)
      if('captain' in o)return Object.keys(o).length===1&&Number.isInteger(o.captain)&&
        (o.captain>=-1&&o.captain<GROWTH_SLOTS||index(o.captain-1000,24))
      if('watch' in o)return Object.keys(o).length===1&&['intercept','defend'].includes(o.watch)
      if('letter' in o)return Object.keys(o).length===1&&Number.isSafeInteger(o.letter)&&o.letter>=0
      if('track' in o)return Object.keys(o).length===1&&trails.includes(o.track)
      if('order' in o)return Object.keys(o).every(k=>k==='order'||k==='kind')&&
        ORDERS.includes(o.order)&&(o.kind===undefined||KINDS.includes(o.kind))
      return 'shipment' in o&&Object.keys(o).length===2&&
        ['trade','runa','ivar'].includes(o.shipment)&&protection(o.protection)
    }
    case 'mountainInput': {
      const c=m.cmd
      return !!c&&typeof c==='object'&&!Array.isArray(c)&&[c.dx,c.dy].every(n=>Number.isFinite(n)&&Math.abs(n)<=1)&&
        (c.aim===null||Number.isFinite(c.aim))&&index(c.held,64)&&index(c.press,64)&&typeof c.auto==='boolean'&&
        (c.order===undefined||ORDERS.includes(c.order))&&(c.interact===undefined||typeof c.interact==='boolean')
    }
    case 'highway': {
      const o=m.order
      if(!j.opening||!o||typeof o!=='object'||Array.isArray(o))return false
      if(o.action==='raid')return (o.city===undefined?Object.keys(o).length===6&&o.revision===undefined:
        Object.keys(o).length===8&&town(o.city)&&Number.isSafeInteger(o.revision)&&(o.revision??-1)>=0)&&
        index(o.merchant,j.nations.princes.view.merchants.length)&&
        Number.isSafeInteger(o.voyage)&&o.voyage>=0&&town(o.from)&&town(o.town)&&o.from!==o.town&&
        goods.includes(o.cargo)&&o.cargo!=='quiver'
      return (o.action==='pay'||o.action==='refuse')&&Object.keys(o).length===3&&
        Number.isSafeInteger(o.id)&&o.id>0&&Number.isSafeInteger(o.price)&&o.price>0
    }
    case 'townQueue': return validQueueOrder(m.order,b.frontier!.towns.length)
    case 'estate': {
      const o=m.order
      if(!o || !Number.isSafeInteger(o.serial) || o.serial<0)return false
      const fields=j.nations.riches.view.fields.length
      if(o.action==='extract'||o.action==='gather')return validHarvestSource(o,fields)
      if(o.action==='harvestNearby')return Array.isArray(o.sources)&&o.sources.length>=2&&
        o.sources.length<=MAX_HARVEST_SOURCES&&o.sources.every(s=>validHarvestSource(s,fields))&&
        new Set(o.sources.map(harvestKind)).size===o.sources.length
      if(!town(o.town))return false
      if(o.action==='caravanBuy'||o.action==='caravanSell'){
        if(!j.opening||Array.isArray(o)||Object.keys(o).length!==9||
          !index(o.merchant,j.nations.princes.view.merchants.length)||!Number.isSafeInteger(o.voyage)||o.voyage<=0||
          !town(o.from)||o.from===o.town||!wares.includes(o.cargo)||!Number.isSafeInteger(o.price))return false
        return o.action==='caravanBuy'?o.good===o.cargo&&o.price>=2&&o.price<=4:
          o.good!==o.cargo&&materials.some(g=>g===o.good)&&o.price===1
      }
      if(o.action==='dispatch'){
        if(Object.keys(o).length!==(o.load===undefined?7:8)||!wares.includes(o.good)||!Number.isSafeInteger(o.price)||
          o.load!==undefined&&(!materials.some(g=>g===o.good)||!validLoad(o.load)))return false
        if(o.source==='market')return town(o.id)&&o.id!==o.town&&o.price>0&&o.price<=3
        if(o.price!==0)return false
        if(o.source==='field')return index(o.id,j.nations.riches.view.fields.length)
        return (o.source==='tree'&&o.good==='timber'||o.source==='rock'&&o.good==='steel')&&
          Number.isSafeInteger(o.id)&&original(o.id)?.kind===o.source
      }
      if(o.action==='buy')return wares.includes(o.good)&&Number.isSafeInteger(o.price)
      if(o.action==='work')return farmTasks.includes(o.task)
      if(o.action==='upgrade')return typeof o.target==='string'&&Object.hasOwn(specs,o.target)
      return o.action==='place'||o.action==='deposit'
    }
    case 'field': return fieldOrder(m.order,game)
    case 'vote':return !b.realms&&Number.isSafeInteger(m.id)&&m.id>0&&typeof m.accept==='boolean'
    case 'pledge': return town(m.town) && Number.isInteger(m.banner) &&
      (m.flag===undefined||m.banner>=0&&validFlag(m.flag))
    case 'commission':
      return town(m.town) && projectKinds.includes(m.kind) && point(m.site) &&
        (m.cost === undefined || goods.includes(m.cost))
    case 'shipment': {
      const p=m.protection
      return town(m.town) && town(m.from) && goods.includes(m.cargo) &&
        (p===undefined||protection(p))
    }
    case 'escort': return town(m.town) && Number.isInteger(m.merchant) && goods.includes(m.cargo)
    case 'invite': return Number.isInteger(m.actor)
    case 'talent': return Object.keys(m).length === 4 && !!b.deeds && canLearn(game.partner,m)
    case 'weaponChoice': return Object.keys(m).length===5 && acceptsChoice(j.treasures.forSeat(1),m,game.tick)
    case 'equip': return slots.includes(m.slot) && (m.item === null || j.treasures.forSeat(1).found.includes(m.item))
    case 'bestow': {
      if(!transferable(m.id)||!Number.isSafeInteger(m.serial)||m.serial<=0||
        !j.relics.accessible(m.id,1)||!j.treasures.forSeat(1).found.includes(m.id))return false
      if(m.action==='recover')return pieces(j.relics.view).some(r=>r.id===m.id&&r.serial===m.serial&&
        (r.holder==='captain'||r.holder==='ally'))
      return m.action==='lend'&&!j.relics.away(m.id)&&b.units(0).some(u=>u.hp&&u.captain===1&&u.serial===m.serial)
    }
    case 'encounter': return ['travelers','history','relic'].includes(m.action)
    case 'decree': return town(m.town) && ['guard','charter','embargo','sponsor','wonder'].includes(m.decree)
    case 'guilds': return m.lead===false && typeof m.target==='string' && m.target.length<=100 &&
      /^guilds:(?:train|recruit):[0-9]+:/.test(m.target) && town(Number(m.target.split(':',3)[2]))
    case 'rite': return typeof m.mercy === 'boolean' && (m.convert===undefined||typeof m.convert==='boolean') &&
      (m.expect === undefined || m.expect === 'crown' || m.expect==='throne'|| Number.isSafeInteger(m.expect)) &&
      (m.graves===undefined || Array.isArray(m.graves)&&m.graves.length<=16&&m.graves.every(Number.isSafeInteger))
    case 'citadel': return m.alt === true ? m.expect === 'patrol' || m.expect === 'recall' :
      m.alt === false && (m.expect === 'board' || m.expect === 'leave')
    case 'ride': return !!game.kingdoms && j.roost.owner===1
    case 'harvest':
      return m.order === true || (m.order === false && (!!game.kingdoms || panel(j.harvest,game.partner)?.role !== 'harvester'))
    case 'barter': return m.target===undefined || typeof m.target==='string' &&
      (m.intent===undefined||m.target===m.intent) &&
      (/^barter:(hire|claim):[0-9]{1,16}$/.test(m.target)||guestReplacement(b,m.target))
    case 'greet': case 'watch': case 'crossing': case 'gods': case 'challenge': return true
    default: return false
  }
}
