import { canVisit, present, trails, type Trail } from '../game/passExplore'
import type { PassBattle } from '../game/passBattle'
import { say } from '../i18n'

export function trailName(k:Trail){
  switch(k){
    case 'refuge':return say('Lantern Camp','灯火营地')
    case 'ferry':case 'landing':return say('Rope ferry','绳渡口')
    case 'chapel':return say('Chapel of the Last Bell','余音礼拜堂')
    case 'lake':return say('Glasswater Lake','琉璃湖')
    case 'edda':return say('Edda · Miner','艾达 · 矿工')
    case 'sella':return say('Sella · Healer','塞拉 · 医师')
    case 'orrin':return say('Orrin · Hunter','奥林 · 猎人')
  }
}
export function person(k:Trail){
  if(k==='refuge'||k==='edda')return 'edda'
  if(k==='lake'||k==='orrin')return 'orrin'
  if(k==='sella')return k
}
export function verb(k:Trail,p:PassBattle){
  switch(k){
    case 'refuge':case 'edda':return say('Talk to Edda','与艾达交谈')
    case 'lake':case 'orrin':return say('Talk to Orrin','与奥林交谈')
    case 'sella':return say('Talk to Sella','与塞拉交谈')
    case 'chapel':return p.explore!.used.chapel?say('Read the inscription','阅读铭文'):say('Examine the bell','查看古钟')
    case 'ferry':case 'landing':return say('Inspect the ferry','查看渡船')
  }
}
export function description(p:PassBattle,k:Trail):[string,string,string]{
  const e=p.explore!,u=e.used
  if(p.peace){
    const r=p.peace
    switch(k){
      case 'edda':return [say('The last cart I pushed through those gates was full of chains. Yesterday we melted them down for hinges.','我最后一次推车穿过城门时，车里全是锁链。昨天我们把它们熔成了门铰。'),
        say('Edda marks the open gate and the chapel west of the river.','艾达标出敞开的城门和河西的礼拜堂。'),say('Mark the chapel','标记礼拜堂')]
      case 'lake':return [say('I saw the last riders leave from here. Tell Sella I’m coming down. I’ll walk with you.','我在这里目送最后一批狼骑兵远去。告诉塞拉我要下山了。我跟你走。'),
        say('Orrin and the hunters will return to Frosthaven.','奥林和猎人将回到霜港村。'),say('Show them the road home','指引归途')]
      case 'orrin':return [say('From Signal Ridge you can see every wagon on the way up. I light the beacon and the children race to meet it.','从烽火岭能看见每一辆上山的商车。我一点烽火，孩子们就争先恐后地去迎接。'),
        say('Orrin marks Signal Ridge and the east tower.','奥林标出烽火岭和东塔。'),say('Mark the lookout','标记瞭望点')]
      case 'sella':if(u.lake)return [say('That red ribbon on the door is my brother’s. He ties it there every time he comes home.','门上那条红丝带是我哥哥的。他每次回家都把它系在那里。'),
        say('Orrin watches the road south of the square.','奥林看守着广场南侧的道路。'),say('Remember the way','记下路线')]
        break
      case 'chapel':return [r.veteran?say('Someone has carved a new name into the bell. “'+r.leader+', who found our way home.”','钟身上多了一行字。“'+r.leader+'，为我们找到归途的人。”'):
        say('Below the names of the fallen, the last line reads “One toll for every traveler who comes home.”','阵亡者的名字下面刻着：“为每个回家的人鸣钟一次。”'),
        say('The sound carries all the way to the village.','钟声一直传到村里。'),say('Ring the bell','敲响古钟')]
    }
  }
  switch(k){
    case 'refuge':return [
      p.village?say('You freed the village? I can go home! Look for me by the western houses. I know every path above the mine.','村子解放了？我能回家了！来西边的屋子旁找我，矿场上方的小路我都熟。'):
      say('They marched our smiths off in chains. I slipped out on the rope ferry. Follow the lanterns east and you can reach the cages behind their guns.','他们锁走了我们的铁匠。我坐绳渡逃了出来。沿着灯笼一路向东，从炮台后方就能到囚营。'),
      say('Edda marks the ferry and prison camp. Once Frosthaven is free, she will return to the village.','艾达标出渡口和囚营。霜港村解放后，她会回村。'),
      say('Take Edda’s sketch','收下艾达的草图')]
    case 'ferry':case 'landing':return [
      say('A braided rope disappears into the mist. The basket is worn smooth by ore carts. A brass handle calls it to either bank.','一根粗绳没入雾中。矿车磨光了渡船的甲板，转动黄铜把手即可把船拉到岸边。'),
      say('Nearby troops cross with you. Units on Hold stay put. Supply wagons still need the bridge and beacon.','附近部队随你过河。坚守的部队原地待命。补给车仍需大桥和烽火。'),
      k==='ferry'?say('Cross to the east bank','渡往东岸'):say('Return to the west bank','返回西岸')]
    case 'chapel':return [
      say('Under the ice, hundreds of tiny names circle the bell. The last line is still legible. “One toll for those who will walk home.”','冰下的钟身上刻满密密麻麻的名字。最后一行依然清晰：“为能踏上归途的人，鸣钟一次。”'),
      u.chapel&&e.saved!==undefined?say('The bell saved your life. Its echo has faded.','钟声救了你一命。余音已经散去。'):
      say('Once this expedition, a lethal hit will restore half your health and protect you for two seconds.','本次远征中首次受到致命伤时，恢复一半生命并获得两秒保护。'),
      say('Ring the bell','敲响古钟')]
    case 'lake':return [
      say('Sella tied a red ribbon to my bow so she could spot me in the snow. You’re the first to follow it. I can still set a snare.','塞拉怕在雪地里找不到我，在我的弓上系了红丝带。你是第一个找到我的人。我还能布陷阱。'),
      say('Orrin returns to Frosthaven. His snares catch Skadi’s flanking riders for 5 seconds and take half their maximum health.','奥林将回到霜港村。他的陷阱能困住包抄的狼骑兵 5 秒，并扣除其一半最大生命。'),
      say('Free the hunters','救出猎人')]
    case 'sella':return u.lake?[
      say('You brought my brother back. He left the ribbon on our door, just like he promised. Look for him by the south path.','你把我哥哥带回来了。他果真把丝带挂在了家门上。去南边的小路找他吧。'),
      say('Orrin is preparing traps on the south road.','奥林正在南路准备陷阱。'),say('Remember the way','记下路线')]:[
      say('Orrin missed supper again. His dogs came running back from the lake without him. If you see a red ribbon in the snow, that’s my brother’s bow.','奥林又没回来吃晚饭。猎犬从湖边跑回来了，他却没回来。雪地里若有红丝带，那就是我哥哥的弓。'),
      say('Follow the tracks southeast of Frosthaven. Sella marks the lake in your field notes.','跟着霜港村东南的足迹走。塞拉在你的笔记上标出了湖泊。'),say('Mark the lake','标记湖泊')]
    case 'edda':return [
      say('I used to count the tower lights on my way down from the mine. There’s another light, west of the river, above the ruins. It burns even in a blizzard.','以前我下矿山时会数敌塔的灯火。河西的遗迹上方还有一盏灯，暴风雪里也不灭。'),
      say('Edda sketches the gate, both towers and a cliff path to an old chapel. The map shows Skadi’s ranks.','艾达标出城门、两座敌塔和通往古礼拜堂的崖路。地图上能看到斯卡蒂的阵型。'),
      say('Study the defenses','查看布防图')]
    case 'orrin':return [
      say('The riders swing wide on both sides. Watch for my signal when they turn. You’ll have time to bring the spears around.','狼骑兵会从两翼绕过来。它们转向时看我的信号，你有时间调动长枪兵。'),
      say('Orrin marks the eastern tower and Signal Ridge. His traps are ready.','奥林标出东塔和烽火岭。陷阱已布好。'),say('Learn the flanking route','记下包抄路线')]
  }
}

export function discovery(p:PassBattle){
  const e=p.explore,n=e?.notice
  if(!n||p.tick-n.at>265)return ''
  if(n.key==='snare')return say('Orrin’s snares · Wolf riders trapped for 5s','奥林的陷阱 · 狼骑兵受困 5 秒')
  if(n.key==='saved')return say('The Last Bell · Saved from death · 50% HP','余音护佑 · 免于一死 · 恢复50%生命')
  if(n.found)return say('Discovered · ','发现 · ')+trailName(n.key)
  if(p.peace)return n.key==='lake'?say('Hunters home · Find Orrin south of the square','猎人归家 · 去广场南边找奥林'):
    n.key==='chapel'?say('The valley answers','山谷回响'):trailName(n.key)+say(' · Field notes updated · M',' · 笔记已更新 · M')
  switch(n.key){
    case 'refuge':return say('Edda marked the ferry and prison camp · M','艾达标出了渡口和囚营 · M')
    case 'ferry':return say('East bank · The prison lies northeast','东岸 · 囚营在东北方')
    case 'landing':return say('West bank · Lantern Camp lies west','西岸 · 灯火营地在西方')
    case 'chapel':return say('The Last Bell · Survive one lethal blow','余音护佑 · 可抵挡一次致命伤')
    case 'lake':return say('Hunters rescued · Orrin will trap Skadi’s riders','救出猎人 · 奥林将设陷阱阻击狼骑兵')
    case 'edda':return say('Edda marked the chapel and citadel defenses · M','艾达标出了礼拜堂和要塞布防 · M')
    case 'sella':return e?.used.lake?say('Orrin is home · Look south of the square','奥林平安归来 · 在广场南边'):say('Sella marked a trail to the lake · M','塞拉标出了通往湖泊的小径 · M')
    case 'orrin':return say('Eastern defenses marked · M','已标记东侧防线 · M')
  }
}

function note(p:PassBattle,k:Trail){
  const e=p.explore!,u=e.used
  if(p.peace&&k==='lake')return u.lake?say('Orrin returned to his sister.','奥林已和妹妹团聚。'):say('Look for a red ribbon by the lake.','寻找湖畔的红丝带。')
  if(p.peace&&k==='chapel')return say('A bell for those who walked home.','为归乡者鸣响的古钟。')
  switch(k){
    case 'refuge':return u.refuge? p.village?say('Edda is home, west of the square.','艾达已回到村子，在广场西边。'):say('Edda escaped the prison on a ferry.','艾达乘渡船逃离了囚营。'):
      say('Someone is tending a fire off the road.','路边有人在照看篝火。')
    case 'ferry':case 'landing':return say('A crossing south of the bridge. Wagons cannot follow.','大桥南方的渡口，补给车无法通过。')
    case 'chapel':return !u.chapel?say('Follow the chimes above the glacier ruins.','沿冰川遗迹上方的风铃前行。'):
      e.saved!==undefined?say('The bell saved your life.','钟声救了你一命。'):say('The bell will save you from one lethal hit.','可免除一次致命伤。')
    case 'lake':return u.lake?e.snared?say('Orrin caught the flanking riders.','奥林困住了包抄的狼骑兵。'):say('Hunters safe. Snares set for Skadi’s riders.','猎人已安全，已为狼骑兵布下陷阱。'):
      say('Wolf tracks lead southeast of Frosthaven.','狼群的足迹通往霜港村东南方。')
    case 'edda':return say('The miner knows the western heights.','矿工熟悉西侧的山岭。')
    case 'sella':return u.lake?say('The healer’s brother is safe.','医师的哥哥已安全。'):say('Sella waits for news at the clinic.','塞拉在医馆等消息。')
    case 'orrin':return say('The hunter watches the eastern road.','猎人看守着东边的路。')
  }
}
export function fieldNotes(p:PassBattle){
  const e=p.explore!
  const entries=trails.filter(k=>e.seen[k]||e.hints[k]||e.used[k]).filter(k=>{
    if(k==='ferry')return p.hero.x<3300||!e.seen.landing
    if(k==='landing')return p.hero.x>=3300
    return !(k==='refuge'&&p.village&&e.used.refuge&&e.seen.edda)
  })
  let i=0
  return '<div class="trail-pages">'+entries.map(k=>{
    const pin=present(p,k)&&p.siege?.started===undefined&&(canVisit(p,k)||k==='lake')
    const key=pin?String(++i):''
    const tag=e.track===k?say('Stop tracking','取消追踪'):say('Track','追踪')
    const heading=k==='landing'||k==='ferry'?trailName(k):e.seen[k]?trailName(k):say('Rumor · ','传闻 · ')+trailName(k)
    const body='<span><b>'+heading+'</b><small>'+note(p,k)+'</small></span>'
    return pin?'<button data-pass="track/'+k+'" aria-pressed="'+(e.track===k)+'">'+body+'<span>'+tag+' <kbd>'+key+'</kbd></span></button>':'<article>'+body+'</article>'
  }).join('')+'</div>'+(entries.length?'':'<p>'+say('Blank pages. Leave the road, look for smoke or tracks, and speak to people you meet. You can mark a trail here once you find a lead.','还没有记录。离开大路，寻找炊烟或足迹，与当地人交谈。得到线索后，可以在这里追踪。')+'</p>')
}
