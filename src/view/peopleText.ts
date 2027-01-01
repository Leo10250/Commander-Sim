import { isRoyal, specialists, treaties, type Adult, type PeopleNews, type Request, type Role } from '../game/peopleRules'
import type { Calling, ProjectHelp } from '../game/settlementTypes'
import { say, t } from '../i18n'
import { roleName, workName } from './settlementText'
import { goodName } from './wealthNames'
import type { Notice } from './roadReports'

export function title(r:{role:Role; craft:Calling}){
  switch(r.role){
    case 'local':return roleName(r.craft)
    case 'princess':return say('Princess of Aurel','金穗国公主')
    case 'prince':return say('Prince of Oris','海崖国王子')
    case 'queen':return say('Queen of Lune','月湖国女王')
    case 'king':return say('King of Cairn','山石国国王')
    case 'guild':return say('Guild master','商会会长')
    case 'engineer':return say('Siege engineer','攻城匠师')
    case 'surgeon':return say('Battle surgeon','战地外科医师')
    case 'minter':return say('Master minter','铸币师')
    case 'grafter':return say('Wild botanist','荒野育种师')
  }
}
export function occupation(craft:Calling){
  switch(craft){
    case 'forge':return say('1 Sunsteel every 30s','每 30 秒入库 1 日钢')
    case 'refuge':return say('Every 6s, heal nearby rulers 32 HP and troops 14 HP','每 6 秒为附近领主恢复 32 生命，士兵恢复 14')
    case 'market':return say('2 coins every 30s','每 30 秒收入 2 金币')
    case 'watch':return say('3 civilization every 30s','每 30 秒获得 3 文明点')
    case 'harvest':return say('1 Moonfruit every 30s','每 30 秒入库 1 月果')
  }
}
export function service(craft:Calling,n:number){
  const unit=craft==='refuge'?say(' HP restored',' 生命'):craft==='market'?say(' coins',' 金币'):
    craft==='watch'?say(' civilization',' 文明点'):' '+goodName(craft==='forge'?'steel':'fruit')
  return '+'+n+unit
}
export function royalHouse(role?:Role){
  switch(role){
    case 'princess':return say('House Aurel','金穗王室')
    case 'prince':return say('House Oris','海崖王室')
    case 'queen':return say('House Lune','月湖王室')
    case 'king':return say('House Cairn','山石王室')
    default:return say('Royal court','王室')
  }
}
export function proposal(role?:Role){
  if(role&&isRoyal(role))return say('“I left the royal seal at home. This is just me asking. Will you marry me?”',
    '“我没带王印。今天只是我自己来问你，愿意和我结婚吗？”')
  if(role==='guild')return say('“At every stop, I find myself looking for you. Will you marry me?”','“每到一处驿站，我都在人群里找你。你愿意和我结婚吗？”')
  return say('“I’d like us to share a home. Will you marry me?”','“我想和你有个家。你愿意和我结婚吗？”')
}
function marriageBenefit(role?:Role){
  switch(role){
    case 'princess':return say('Aurel helps defend your towns and sends horse archers to join your army.','金穗国帮你守城，还会派弓骑兵加入你的军队。')
    case 'prince':return say('Oris helps defend your towns and sends knights to join your army.','海崖国帮你守城，还会派骑士加入你的军队。')
    case 'queen':return say('Lune heals your defenders and sends healers to join your army.','月湖国会救治守军，还会派治疗师加入你的军队。')
    case 'king':return say('Cairn helps defend your towns and sends armored infantry to join your army.','山石国帮你守城，还会派装甲步兵加入你的军队。')
    case 'guild':return say('The guild pays you coins regularly.','商会定期给你金币。')
  }
}
export function marriage(r:Adult){
  return marriageBenefit(r.role)??say('In the capital · ','在首城工作 · ')+occupation(r.craft)
}
export function marriageDetails(r:Adult){
  if(r.role==='guild')return [
    say('While you hold a town, the guild pays 5 coins every 30 seconds.','只要你还有城镇，商会每 30 秒给你 5 金币。'),
    say('You miss a payment if your capital is under attack when it is due. If the capital falls, payments come through another town you hold.',
      '发钱时首城正遇袭，这次就没有分红。首城失守后，改在你控制的另一座城镇发钱。'),
  ]
  if(!r.troop||!isRoyal(r.role))return []
  const {period,targets,power}=treaties[r.role]
  const strike=targets===1?say('hits one enemy for '+power+' damage','攻击 1 个敌人，造成 '+power+' 点伤害'):
    say('hits up to '+targets+' enemies for '+power+' damage each','最多攻击 '+targets+' 个敌人，每人受到 '+power+' 点伤害')
  const heal=r.role==='queen'?say(' Each attack also heals you and your soldiers near the town, up to 32 HP for you and 14 HP per soldier.',
    '每次攻击还会治疗城镇附近的你和你的士兵。你最多恢复 32 点生命，士兵每人最多恢复 14 点。'):''
  const soldier=r.troop==='armored'?'armored soldier':t(r.troop).toLowerCase()
  return [
    say('The guard defends your towns against orc raiders and ordinary undead. It stays behind when you march and takes no army slot.',
      '兽人或普通亡灵攻城时，卫队会来帮忙。卫队只守城，不随军，也不占军队名额。'),
    say('Every '+period+' seconds the guard '+strike+'.','卫队每 '+period+' 秒'+strike+'。')+heal,
    say('One '+soldier+' joins your army every 45 seconds at your capital, or at another town you hold if it falls.',
      '每 45 秒有 1 名'+t(r.troop)+'在首城入队。首城失守后，改在你控制的其他城镇入队。'),
    say('The recruit waits if the town is under attack, the guard is in battle or your army is full.',
      '当地遇袭、卫队正在守城或军队满员时，新兵会等。'),
  ]
}
export function introduction(r:Adult){
  switch(r.role){
    case 'princess':return say('Our messengers outride storms. I came to find out why they stopped here.','金穗国的信使跑得比风暴还快。可他们都在这里耽搁了，我来查个明白。')
    case 'prince':return say('Three ships, three shattered masts. I’m here to get my sailors home.','三艘船，三根断桅。我得把水手们都带回海崖国。')
    case 'queen':return say('I brought our best healers. Now we need a safe way to move the wounded.','我带来了月湖国最好的医师。现在还缺一条转运伤员的安全道路。')
    case 'king':return say('My border forts can spare a company, if I can trust the roads.','只要道路安全，山石国的边军就能抽调人手来这里。')
    case 'guild':return say('Every cart that goes missing leaves a family waiting at the gate.','商车晚归一天，就有一家人在城门口多等一天。')
    case 'surgeon':return say('The splint is off. I can hold a needle again.','夹板拆掉了，我又能拿起缝合针了。')
    case 'engineer':return say('You lifted that axle. I’ll forge you a stronger one.','你帮我抬走了那根车轴，我替你打一根更结实的。')
    case 'minter':return say('The bandits took my purse, but missed the dies.','劫匪拿走了钱袋，没发现我身上的铸模。')
    default:return say('My cuttings survived the crash. Come see what’s growing.','枝条都还活着，过来看看刚冒的芽。')
  }
}
export function rescueLine(role:Role){
  switch(role){
    case 'surgeon':return say('I treated the driver, but can’t set my own arm.','我救了车夫，自己的手臂却接不上。')
    case 'engineer':return say('The axle pinned my leg. Help me lift it.','车轴压住了我的腿，帮我撬开它。')
    case 'minter':return say('Robbers left me bound here. Can you free my hands?','劫匪把我绑在这里，能帮我松绑吗？')
    default:return say('The mule bolted. Please help me out of this wreck.','骡子受惊跑了，帮我从车底爬出来吧。')
  }
}
export function requestLine(q:Request,r:Adult){
  const name=goodName(q.good)
  if(q.stage===1){
    if(r.role==='guild')return say('The convoy took the wrong fork again. Mark the work site for the drivers.','商队又走岔了，能帮车夫标出采集点吗？')
    if(r.craft==='refuge')return say('My stretcher bearers need the shortest route to the work site. Mark it for them.','担架队得抄近路去采集点，帮他们标个位置吧。')
    if(r.craft==='forge')return say('We found a broken trail post. Mark the work site and I’ll forge a new one.','捡到一截断路标。你去采集点标个位置，我来重新做一块。')
    return say('Someone took down the trail signs. Can you mark a safe path out to the work site?','有人拔走了路标。能替我去采集点认认路吗？')
  }
  if(q.stage===2)return say('The crew is ready. Drive off three enemies before I send anyone out.',
    '人手齐了。你先击退三个敌人，我再让大家出发。')
  if(q.need==='refugees')return say('We had no fruit for the families who fled here. Bring a crate for them.','逃难的人家刚落脚，粮仓就空了。能带一份月果来吗？')
  if(q.need==='repairs')return say('We used the last timber fixing the gate. Can you replace it?','上次守城用完了修门的木材，能帮忙补上一份吗？')
  if(q.good==='fruit')return say('We’re short of food. Can you bring some Moonfruit?','城里口粮不够了，能送一份月果来吗？')
  if(q.good==='steel'&&r.craft!=='forge')return say('Our tools need fixing, and the smiths are low on Sunsteel.','工具该修了，铁匠手里还缺一份日钢。')
  switch(r.craft){
    case 'watch':return say('The lookout needs '+name+' before the next watch.','哨所等着换岗，能帮我送一份'+name+'吗？')
    case 'refuge':return say('For the wounded, I still need '+name+'.','伤员还等着救治。我还缺一份'+name+'。')
    case 'forge':return say('Bring me '+name+' and I can finish the repairs.','再有一份'+name+'，我就能把这些工具修好。')
    case 'harvest':return say('Could you bring '+name+' to the orchard before we start work?','果园要开工了，能捎一份'+name+'来吗？')
    case 'market':return say('I’m one crate of '+name+' short of a full load.','这趟货还差一份'+name+'就能装车。')
  }
}
export function projectOutcome(help?:ProjectHelp){
  if(!help)return ''
  if(help.seconds)return ' · '+workName(help.kind)+say(' advances ',' 工期缩短 ')+help.seconds+say('s',' 秒')
  return say(' · Prioritize ',' · 优先建设')+workName(help.kind)
}
export function task(stage:number){
  return [say('Supply run','送物资'),say('Missing signposts','找回路标'),say('Clear the road','清理道路')][stage]
}
export const payout=(coins:number,points:number)=>'+'+coins+say(' coins · +',' 金币 · +')+points+say(' civilization',' 文明点')

export function peopleNews(e:PeopleNews,town:string):Notice {
  const tone='gold',home=say('B → Family','B → 家庭')
  if(e.kind==='request'){
    const title=e.name+' · '+task(e.stage)
    const next=e.good?goodName(e.good)+' ×'+e.count:e.stage===1?say('F at the marked work site','在标记的采集点按 F'):say('Defeat three enemies','亲手击败 3 名敌人')
    switch(e.state){
      case 'accepted':return {title,detail:next+say(' · P to track',' · 按 P 追踪'),extra:say('Return to ','返回')+town+say(' to collect your reward.','找委托人交付。')}
      case 'ready':return {title,detail:town+say(' · F to turn in to ',' · 按 F 交给 ')+e.name,tone}
      case 'abandoned':return {title,detail:say('Set aside · You can ask again in ','已放下 · 可以回去重新接取 · ')+town}
      case 'paid':{
        const stock=e.good&&e.stock!==undefined?goodName(e.good)+' '+e.stock+'/9':''
        const growth=e.prosperity?say('Prosperity +','繁荣 +')+e.prosperity:''
        const extra=[town,stock,growth].filter(Boolean).join(' · ')+projectOutcome(e.help)
        return {title:say('Completed · ','已交付 · ')+e.name,detail:payout(e.coins,e.points)+
          (e.favor?say(' · Affection +',' · 好感 +')+e.favor:''),tone,extra}
      }
    }
  }
  if(e.kind==='rescueTalent'){
    const who=specialists[e.specialist],name=title(who)+' · '+who.name
    if(e.state==='freed')return {title:name,detail:say('On your team · Take me to a safe town of yours.','已同行 · 带我去你的城镇。'),extra:say('F in the square to settle','在安全的广场按 F 安置'),tone}
    return {title:who.name+say(' settled in ','定居于')+town,detail:payout(e.coins,e.points),extra:occupation(who.craft),tone}
  }
  const {name,state}=e,affection=say('Affection ','好感 ')+e.favor
  switch(state){
    case 'visit':case 'gift':return {title:name+' · '+affection,detail:e.good?say('Gift · ','赠送 · ')+goodName(e.good):
      (e.favor??0)>=40?say('“I’m always glad to see you.”','“见到你总是很开心。”'):say('“Come tell me about your travels again.”','“有空再来，跟我聊聊外面的事。”')}
    case 'dating':return {title:name,detail:say('“I’d like that. Let’s see where this takes us.”','“我愿意。我们试着交往吧。”'),extra:say('Propose at 75 affection · ','好感 75 可求婚 · ')+town,tone}
    case 'proposal':return {title:name+say(' proposed','向你求婚'),detail:proposal(e.role),extra:town+say(' · F to reply',' · 按 F 答复'),tone}
    case 'declined':return {title:name,detail:say('You parted as friends.','彼此约定，做回朋友。')}
    case 'married':return {title:say('Married · ','结为伴侣 · ')+name,detail:marriageBenefit(e.role)??say('Your partner will help in your capital.','伴侣开始协助首城。'),extra:home,tone}
    case 'retinue':return {title:town,detail:royalHouse(e.role)+say(' sent a ',' 派来 1 名')+t(e.troop!),tone}
    case 'relief':return {title:royalHouse(e.role)+say(' defends ',' 驰援')+town,
      detail:say('Damage ','造成伤害 ')+e.damage+(e.healed?say(' · Healed ',' · 治疗 ')+e.healed:''),
      extra:say('Allied guard · No army slot used','盟军守城 · 不占编制'),tone}
    case 'expecting':return {title:e.adopted?say('Adoption agreed','决定收养'):say('Expecting a child','期待新生儿'),detail:name+say(' will arrive in 20s.','将在 20 秒后到家。'),extra:home}
    case 'born':return {title:name+(e.adopted?say(' came home','到家了'):say(' was born','出生了')),detail:e.adopted?say('“We saved you a seat at our table.”','“家里给你留了个位子。”'):say('“Look, the little one’s holding your finger.”','“看，孩子握住你的手指了。”'),extra:home,tone}
    case 'adult':return {title:name+say(' came of age','成年了'),detail:say('“I’m ready to look after a town.”','“我学会了你们的手艺，想去管一座城。”'),extra:home+say(' · Appoint a governor',' · 任命城主'),tone}
    case 'govern':return {title:name+say(' now governs ','接管')+town,detail:home+say(' · Check the town’s earnings',' · 查看治理收益'),tone}
    case 'recall':return {title:name+say(' recalled','已召回'),detail:town}
  }
}
