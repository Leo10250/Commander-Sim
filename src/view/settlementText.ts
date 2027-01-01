import type { Frame } from '../game/model'
import type { Calling, LocalWork, Reason } from '../game/settlementTypes'
import { MOUNTAIN_SOURCE } from '../game/wealth'
import { say } from '../i18n'
import { townName } from './frontierText'
import { duration } from './memoryText'
import { goodName } from './wealthNames'

export function workName(kind:Calling){
  switch(kind){
    case 'watch':return say('Gate Watch','城门哨所')
    case 'refuge':return say('Refuge House','救护所')
    case 'market':return say('Covered Market','有顶集市')
    case 'forge':return say('Armory','军械坊')
    case 'harvest':return say('Grain Mill','磨坊')
  }
}

export function roleName(kind:Calling){
  switch(kind){
    case 'watch':return say('Scout','斥候')
    case 'refuge':return say('Healer','医师')
    case 'market':return say('Trader','商人')
    case 'forge':return say('Smith','铁匠')
    case 'harvest':return say('Farmer','农民')
  }
}

export function identityName(kind:Calling){
  switch(kind){
    case 'watch':return say('Guarded stronghold','守备重镇')
    case 'refuge':return say('Safe haven','避难之地')
    case 'market':return say('Trading hub','商贸重镇')
    case 'forge':return say('Smithing center','锻造之乡')
    case 'harvest':return say('Farming community','鱼米之乡')
  }
}

export function benefitText(kind:Calling){
  switch(kind){
    case 'watch':return say('Archers fire at nearby enemies every 6s.','弓手每隔 6 秒向附近的敌人齐射。')
    case 'refuge':return say('Heals the town’s defenders every 6s.','每隔 6 秒为守城的友军恢复生命。')
    case 'market':return say('Every 3 deliveries add 1 local good if space allows.','仓库有空位时，每收 3 批货物增加 1 份本地特产。')
    case 'forge':return say('Adds 1 '+goodName('steel')+' every 2m 30s if safe and space allows.','安全且仓库有空位时，每隔 2 分 30 秒供应 1 份日钢。')
    case 'harvest':return say('Welcomes 1 resident every 2m in peace if there’s room.','太平且有空房时，每隔 2 分钟迎来 1 位新居民。')
  }
}

const count=(n:number,one:string,many=one+'s')=>n+' '+(n===1?one:many)

export function residentOrigin(f:Frame,from?:number){
  if(from===MOUNTAIN_SOURCE)return say('Frosthaven','霜港村')
  const source=from===undefined?undefined:f.basin?.frontier?.towns[from]
  return source?townName(source):''
}

// A route identifies the last arrival. The total may cover several roads.
export function reasonText(f:Frame,r:Reason){
  const n=r.count, source=residentOrigin(f,r.from)
  const last=source?say(' · Latest from ',' · 最近来自')+source:''
  switch(r.why){
    case 'defenses':return say(count(n,'attack')+' survived','挺过了 '+n+' 次袭击')
    case 'refugees':return say(count(n,'refugee')+' sheltered','收留了 '+n+' 名难民')+last
    case 'settlers':return say(count(n,'new resident')+' arrived','迁入了 '+n+' 名新居民')+last
    case 'trade':return say(count(n,'delivery','deliveries')+' received','收到了 '+n+' 批货物')+last
    case 'arms':return say(count(n,'shipment')+' of metal','收到了 '+n+' 批金属')+last
    case 'peace':return say(duration(n)+' without an attack','平安度过了 '+duration(n))
    case 'wounded':return say(count(n,'defender')+' wounded at once','同时有 '+n+' 名守军受伤')
    case 'captain':return say('Captain appointed','任命了队长')
    case 'supplies':return say('Backed by a delivery from a commander','领主交付物资，居民优先建设')
    case 'service':return say('Worked here together','在这里一起当值')
  }
}

// Quote the evidence the resident saw when they chose the project, even
// after another caravan, a new ruler or a long absence changes the town.
export function localQuote(f:Frame,p:Pick<LocalWork,'kind'|'reason'|'done'>){
  const r=p.reason,n=r.count,source=residentOrigin(f,r.from)
  const cause=()=>{
    if(r.helped&&r.why==='refugees')return say('The families you saved needed shelter.','你救下的那些人需要落脚的地方。')
    if(r.helped&&r.why==='defenses')return say('You helped us stop the raid.','你帮我们挡住了袭击。')
    switch(r.why){
      case 'defenses':return n===1?say('We held off that attack.','上回敌人来袭，我们守住了。'):
        say('We survived '+count(n,'attack')+'.','我们挺过了 '+n+' 次袭击。')
      case 'refugees':return source?say('People fled '+source+' to get here.','有人从'+source+'逃来这里避难。'):
        say('We took in '+count(n,'refugee')+'.','我们收留了 '+n+' 名难民。')
      case 'settlers':return say('We have '+count(n,'new neighbor')+'.','我们多了 '+n+' 位新邻居。')
      case 'trade':return source&&n>1?say('The last of '+n+' carts came from '+source+'.','来了 '+n+' 辆货车，最后一辆来自'+source+'。'):
        say('We unloaded '+count(n,'shipment')+'.','我们卸下了 '+n+' 批货物。')
      case 'arms':return source?say('Our last load of metal came from '+source+'.','上一批金属来自'+source+'。'):
        say('We received '+count(n,'load')+' of metal.','我们收到了 '+n+' 批金属。')
      case 'peace':return p.kind==='forge'?say('At last, time to tend the forge.','总算能安心打铁了。'):
        say('The fields have been quiet.','田里好一阵子没打仗了。')
      case 'wounded':return say('I saw '+count(n,'defender')+' hurt at once.','我见过 '+n+' 名守军同时受伤。')
      case 'captain':return say('The captain came to teach us.','队长来教我们了。')
      case 'supplies':return say('We could start once the supplies arrived.','上次送来的物资让我们顺利开了工。')
      case 'service':return say('We worked here together.','我们在这里一起当值。')
    }
  }
  const ready=p.done!==undefined
  const response=()=>{
    switch(p.kind){
      case 'watch':return ready?say('Now I watch the road with the gate archers.','现在我和弓手一起在城门上放哨。'):
        say('I’m making room for archers above the gate.','我正给弓手在城门上腾个位置。')
      case 'refuge':return ready?say('Now I have beds for the wounded.','现在我有床位安置伤员了。'):
        say('I’m setting out beds for the wounded.','我正在给伤员铺床。')
      case 'market':return ready?say('Now we can trade even in the rain.','如今下雨也能做生意了。'):
        say('I’m roofing the stalls before it rains.','我得趁下雨前给摊位搭好棚子。')
      case 'forge':return ready?say('I can make our own steel here.','现在我能在这里炼钢了。'):
        say('I’m building a furnace to make steel.','我正在砌炉子，准备自己炼钢。')
      case 'harvest':return ready?say('I can grind flour for more families now.','现在我能给更多人家磨面了。'):
        say('I’m building a mill to feed more families.','我在盖磨坊，好让更多人吃上饭。')
    }
  }
  return cause()+say(' ','')+response()
}

export function useText(p:Pick<LocalWork,'kind'|'uses'>){
  const n=p.uses
  switch(p.kind){
    case 'watch':return say(count(n,'volley')+' fired','已齐射 '+n+' 次')
    case 'refuge':return say(n+' HP restored','已恢复 '+n+' 生命')
    case 'market':return say(count(n,'extra local good'),'额外入库 '+n+' 份特产')
    case 'forge':return say(n+' '+goodName('steel')+' supplied','已供应 '+n+' 份日钢')
    case 'harvest':return say(count(n,'new resident'),'新增 '+n+' 名居民')
  }
}
