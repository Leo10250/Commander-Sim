import type { Frame } from '../game/model'
import type { Calling, Motive, Succession } from '../game/settlementTypes'
import type { StewardView } from '../game/stewards'
import { say } from '../i18n'
import { residentOrigin, useText } from './settlementText'
import { goodName } from './wealthNames'

// A pupil brings their own craft. A grower at an armory supplies fruit,
// while the original smith's work still supplies steel.
export function legacyBenefit(kind:Calling){
  switch(kind){
    case 'watch':return say('Fires an extra volley every 12s under attack','敌军来袭时，每 12 秒追加一次齐射')
    case 'refuge':return say('Heals wounded defenders every 12s','每 12 秒为受伤守军治疗')
    case 'market':return say('+1 local good per 5 deliveries if safe and space allows','安全且仓库有空位时，每收 5 批货物增加 1 份特产')
    case 'harvest':return say('+1 '+goodName('fruit')+' every 3m if safe and space allows','安全且仓库有空位时，每 3 分钟增加 1 份月果')
    case 'forge':return say('+1 '+goodName('steel')+' every 4m if safe and space allows','安全且仓库有空位时，每 4 分钟增加 1 份日钢')
  }
}

export function legacyUse(kind:Calling,count:number){
  return kind==='harvest'?say(count+' '+goodName('fruit')+' supplied','已供应 '+count+' 份月果'):
    useText({kind,uses:count})
}

// The apprentice's former home and the last wagon's departure point are
// different facts. Only use the former when someone names their own home.
function meeting(f:Frame,line:Succession){
  const r=line.reason,source=residentOrigin(f,r.from)
  switch(r.why){
    case 'defenses':return r.helped?say('We met after you helped stop the raid.','你帮忙击退敌人之后，我们认识了。'):
      say('We met after the attack.','那场袭击之后，我们认识了。')
    case 'refugees':return r.helped?say('We met when the families you saved arrived.','你救下的人家抵达时，我们认识了。'):
      source?say('We met when families fled '+source+'.','有人从'+source+'逃难过来时，我们认识了。'):
        say('We met taking in refugees.','我们在安置难民时认识了。')
    case 'settlers':return source?say('We met as families arrived from '+source+'.','有人从'+source+'搬来时，我们认识了。'):
      say('We met welcoming new neighbors.','我们在迎接新邻居时认识了。')
    case 'wounded':return say('We met caring for the wounded.','我们在照料伤员时认识了。')
    case 'arms':return source?say('We met unloading metal from '+source+'.','我们在卸'+source+'运来的金属时认识了。'):
      say('We met unloading a cart of metal.','我们在卸一车金属时认识了。')
    case 'trade':return source?say('We met unloading a cart from '+source+'.','我们在卸'+source+'运来的货时认识了。'):
      say('We met unloading the wagons.','我们在卸货时认识了。')
    case 'peace':return say('Peace gave us time to work together.','安稳下来后，我们有机会一起干活了。')
    case 'captain':return say('We met when you named a captain.','你任命队长那天，我们认识了。')
    case 'supplies':return say('We met unloading the supplies.','我们在搬运物资时认识了。')
    case 'service':return say('We met on duty here.','我们是在这里当值时认识的。')
  }
}

type Site=Calling|StewardView['gift']
function lesson(site:Site|undefined,title:string){
  switch(site){
    case 'watch':return say('read tracks on the road','辨认路上的足迹')
    case 'volley':return say('post archers','布置弓手')
    case 'storm':return say('read the storm clouds','看懂雷云')
    case 'refuge':return say('dress wounds','包扎伤口')
    case 'oath':return say('mix salves','调制药膏')
    case 'market':return say('keep the books','记账')
    case 'forge':return say('temper a blade','给刀刃淬火')
    case 'harvest':return say('set the millstones','调好磨盘')
    default:return say('run the '+title,'管理'+title)
  }
}

function ownTouch(craft:Calling){
  switch(craft){
    case 'watch':return say('I keep a bow by the door, too.','我还在门边挂了把弓。')
    case 'refuge':return say('I keep bandages close, too.','我还随身带着绷带。')
    case 'harvest':return say('I still tend my fruit trees.','我也没落下果树的活儿。')
    case 'market':return say('I bargain for a little extra.','我还会多讨一点添头。')
    case 'forge':return say('I still make steel for the town.','我也照旧给镇上炼钢。')
  }
}

export function teachingQuote(f:Frame,line:Succession,title:string,asHeir:boolean,site?:Site){
  const {mentor,heir,previous,reason:r}=line,name=heir.name,home=residentOrigin(f,heir.from)
  const ready=line.inherited!==undefined
  const skill=lesson(site,title)
  if(previous){
    if(asHeir)return say(previous+' taught '+mentor+' to '+skill+'. '+(ready?'Now it’s my turn.':'I’m learning the same way.'),
      previous+'教'+mentor+skill+'。'+(ready?'如今轮到我了。':'我也在跟着学。'))
    return say(previous+' taught me to '+skill+'. '+(ready?'Now I trust '+name+' with it.':'Now I teach '+name+'.'),
      previous+'教过我'+skill+'。'+(ready?'现在我放心交给'+name+'了。':'现在我来教'+name+'。'))
  }

  if(heir.highland&&r.why==='settlers'){
    if(asHeir)return say('I brought my tools down from Frosthaven. '+mentor+
      (ready?' taught me to ':' is teaching me to ')+skill+'.','我从霜港村带来了工具。'+mentor+(ready?'教会我':'正在教我')+skill+'。')
    return say('I met '+name+' at the wagon from Frosthaven. '+(ready?'Now we share the work.':'I’m teaching '+name+' to '+skill+'.'),
      '霜港村的货车进镇那天，我认识了'+name+'。'+(ready?'如今我们一起干活。':'我正在教'+name+skill+'。'))
  }
  if(r.why==='refugees'&&home&&heir.from===r.from&&(site==='refuge'||site==='oath')){
    if(asHeir){
      const beds=say('I fled '+home+'. '+mentor+' found us beds. ','我从'+home+'逃来，'+mentor+'给我们找了床位。')
      if(heir.craft==='watch')return beds+(ready?say('Now I watch the road for us all.','现在我替大家守着这条路。'):
        say('I want to keep this door safe.','我想守好这扇门。'))
      return beds+(ready?ownTouch(heir.craft):say('I’m learning to '+skill+'.','我正在学'+skill+'。'))
    }
    if(ready&&heir.craft==='watch')return say('I made '+name+' a bed that night. Now I sleep soundly with '+name+' on watch.',
      '那晚我给'+name+'铺了床。现在有'+name+'放哨，我睡得可踏实了。')
    return say(name+' came from '+home+' needing a bed. '+(ready?'Now I trust those hands.':'We make the rounds together now.'),
      name+'刚从'+home+'逃来时连张床都没有。'+(ready?'如今把这里交给这双手，我放心。':'现在我们一起查房。'))
  }
  if(r.why==='defenses'&&(site==='volley'||site==='watch')&&heir.craft==='refuge'){
    if(asHeir)return ready?say(mentor+' taught me where to post archers. I keep bandages up there, too.',
      mentor+'教我在哪儿布置弓手。我还在那儿放了绷带。'):
      say('After the raid, '+mentor+' showed me the posts. I’m packing bandages for each one.',
        '袭击过后，'+mentor+'带我看了岗哨。我打算每处都放些绷带。')
    if(ready)return say(name+' knows where I’d post each bow. There’s linen beside every one.',
      name+'知道我会把弓放在哪儿。如今每把弓旁都有卷纱布。')
    return say((r.helped?'After you helped stop the raid, ':'After the raid, ')+name+' asked who’d patch up the archers.',
      (r.helped?'你帮忙击退敌人后，':'击退敌人后，')+name+'问我，谁来包扎弓手的伤？')
  }
  if(heir.craft==='forge'&&r.why==='arms'){
    if(!asHeir)return say(name+' tapped a bar on the cart and knew the metal by its ring.',
      name+'敲了一下车上的铁条，听声音就知道是什么料。')
    if(ready)return say(mentor+' helped me unload that first cart. Now my steel goes back on it.',
      mentor+'帮我卸了第一车货。现在那车上装的是我炼的钢。')
  }
  if(heir.craft==='market'&&r.why==='trade'){
    if(!asHeir)return say('I counted the crates. '+name+' was already haggling for one more.',
      '我还在数箱子，'+name+'已经在讲价，想多要一箱了。')
    if(ready)return say(mentor+' showed me where the wagons stop. I know every driver by name now.',
      mentor+'带我看了货车停靠的地方。如今每个车夫我都叫得出名字。')
  }
  if(heir.craft==='harvest'&&(r.why==='settlers'||r.why==='refugees')){
    if(!asHeir)return say('We had new mouths to feed. '+name+' turned up with a sack of fruit.',
      '镇上添了好些张嘴。'+name+'背着一袋果子来了。')
    if(ready)return say(mentor+' helped me share out that first sack. I’ll bring fruit every harvest.',
      mentor+'帮我分完了第一袋果子。往后每次收成我都会送些果子来。')
  }
  if(asHeir){
    if(ready)return say(mentor+' taught me to '+skill+'. ',mentor+'教会我'+skill+'。')+ownTouch(heir.craft)
    return (home?say('I came here from '+home+'.','我从'+home+'搬到了这里。'):meeting(f,line))+
      say(' '+mentor+' is teaching me to '+skill+'.',mentor+'正在教我'+skill+'。')
  }
  if(ready)return say('I taught '+name+' to '+skill+'. Now I can take a day off.',
    '我教会了'+name+skill+'。现在我能歇一天啦。')
  return meeting(f,line)+say(' I’m teaching '+name+' to '+skill+'.','我正在教'+name+skill+'。')
}

export function firstService(kind:Calling,why?:Motive,site?:Site){
  if(kind==='watch'&&why==='refugees'&&(site==='refuge'||site==='oath'))
    return say('We made room for families here. Today my bow helped keep them safe.','这里收留了逃难的人。今天我也用弓护住了大家。')
  if(kind==='refuge'&&why==='defenses'&&(site==='volley'||site==='watch'))
    return say('I keep linen beside the arrows. Today someone needed it.','我把纱布放在箭旁。今天就有人用上了。')
  switch(kind){
    case 'watch':return say('That was my first volley in charge.','这是我接班后指挥的第一次齐射。')
    case 'refuge':return say('I’ve started treating the wounded here.','我开始在这里救治伤员了。')
    case 'market':return say('That last delivery earned us a little extra for the town stores.','上一批货给镇上的仓库多赚了一份特产。')
    case 'forge':return say('My first batch of '+goodName('steel')+' is in the town stores.','我炼的第一批日钢送到镇上的仓库了。')
    case 'harvest':return say('My first crop of '+goodName('fruit')+' is in the town stores.','我种的第一批果子送到镇上的仓库了。')
  }
}
