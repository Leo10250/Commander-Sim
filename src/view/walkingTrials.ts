import type { WalkingTrial } from '../game/warTrial'
import { canvas, oval, random, rect } from './art'
import { sprite, type Figure } from './basinArt'
import { say } from './insight'
import { walkingPortrait } from './walkingRealmArt'

const scenes=new Map<WalkingTrial,string>()
const palettes={
  citadel:['#363460','#eb6350','#ffe992','#bf5551','#5e3049','#201f39'],
  exodus:['#20559b','#74cfc4','#fff1a7','#5ca499','#206167','#0c3441'],
  haven:['#642547','#ff9670','#ffe996','#cf604e','#612440','#1f1731'],
  rampart:['#241b42','#c0364d','#ff984c','#9e3941','#521e3a','#1a1631'],
  parade:['#423571','#fa7993','#ffe494','#b85574','#6a3c6a','#231d43'],
  spire:['#10355c','#318fb7','#fff9ae','#66909b','#294966','#16213b'],
  ossuary:['#110f34','#624eaa','#94ffde','#664f91','#312e56','#191532']
}

// The same procession crosses six different horizons.
function scene(id:WalkingTrial){
  const cached=scenes.get(id)
  if(cached)return cached
  const g=canvas(384,100),roll=random(9871)
  const [zenith,sky,light,rock,ridge,ink]=palettes[id]
  const slope=g.createLinearGradient(0,0,0,73)
  slope.addColorStop(0,zenith);slope.addColorStop(.58,sky);slope.addColorStop(1,light)
  g.fillStyle=slope;g.fillRect(0,0,384,100)
  const x0={citadel:218,exodus:149,haven:102,rampart:176,parade:235,spire:146,ossuary:221}[id]
  const sun=x0<192?249:131
  for(let r=52;r>=22;r-=5)oval(g,light+'21',sun,42,r,r)
  oval(g,id==='ossuary'?'#cafff4':'#fff5c0',sun,42,23,23)
  for(let i=0;i<82;i++){
    const x=roll()*384,y=roll()*56
    if(y>18)rect(g,light+'69',x,y,roll()*52,roll()*2+.5)
    else rect(g,light+'ab',x,y,1,1)
  }
  for(let x=0;x<384;x++){
    const high=Math.max(0,67-Math.abs(x-67),61-Math.abs(x-318))
    const y=60+Math.cos(x/19)*8+Math.sin(x/4)*2-high*.45+roll()*2
    rect(g,rock,x,y,1,78)
    if(Math.sin(x/7)>.6)rect(g,light+'61',x,y,1,5+roll()*4)
  }
  const walls=id==='rampart'||id==='parade'||id==='haven',crypt=id==='ossuary'
  for(let i=0;i<43;i++){
    const x=i*10,h=roll()*16+Math.abs(192-x)*.15
    if(walls||crypt){
      rect(g,ridge,x,72-h,10,40+h)
      if(i%2)for(let a=0;a<8;a++){
        rect(g,ridge,x+5-a,64-h+a,1+2*a,1)
        rect(g,light,x+3,76-h,2,4)
      }
    }else for(let d=0;d<h;d++)rect(g,ridge,x-d*.31,78-h+d,1+d*.62,7)
  }
  rect(g,ridge,0,72,384,30)
  const y=(x:number)=>87+Math.cos(x/33)*2+Math.sin(x/17)
  for(let x=0;x<384;x++){
    const top=y(x)
    rect(g,rock,x,top-1,1,12)
    rect(g,light,x,top-1,1,1)
    rect(g,ink,x,top+2+roll()*3,1,15)
  }
  const file=(who:Figure,x:number,scale:number,left=false,alt=0)=>{
    g.save();g.translate(x,y(x)+alt);g.scale(left?-scale:scale,scale)
    sprite(g,who,0,'walk',who==='sword',false,2)
    g.restore()
  }
  if(id==='spire')file('dragon',248,1.24,true,-40)
  if(id==='haven'){
    for(let i=0;i<9;i++){
      const x=140+i*14,d=38+i*6
      rect(g,ink,x-8,d,16,6);rect(g,'#bf7544',x-7,d,14,2)
      file(i%3?'healer':'builder',x,.43,true,d-y(x))
    }
    for(let i=0;i<4;i++)file('orcHunter',286+i*27,.75,true)
  }
  if(id==='exodus'){
    for(const x of [223,292]){
      oval(g,ink,x,76,16,12);oval(g,'#f6c685',x,76,14,10)
      oval(g,ridge,x+8,77,6,9)
      rect(g,ink,x-17,76,35,8)
      rect(g,'#be6941',x-15,78,31,3)
      for(const d of [-10,10]){
        oval(g,ink,x+d,83,5,5);oval(g,'#ffcc66',x+d,83,2,2)
      }
    }
  }
  for(let i=0;i<14;i++){
    const x=i*27+14
    if(Math.abs(x-x0)<53||id==='exodus'&&x>190&&x<312||id==='haven'&&x>125)continue
    const enemy=x>x0
    const who=crypt?'graveKnight':enemy && id==='rampart'?'orcHunter':i%2?'archer':'shield'
    if(id==='citadel' && i!==3 && i!==4)continue
    file(who,x,.46+roll()*.21,enemy)
    if(i%3===0){
      const top=y(x)-31
      rect(g,ink,x-6,top,2,32)
      for(let k=0;k<17;k++)rect(g,k%6===0?light:sky,x-7-k,top+Math.sin(k*.4),1,9)
    }
  }
  oval(g,ink+'ba',x0,87,47,4)
  const culture=({citadel:'stone',exodus:'raider',haven:'stone',rampart:'forge',parade:'orc',spire:'dragon',ossuary:'spirit'} as const)[id]
  g.drawImage(walkingPortrait(24,culture,id==='citadel'),x0-54,0,108,95)
  if(id==='citadel')file('sword',136,1.03)
  for(let i=0;i<52;i++){
    const x=roll()*384
    if(Math.abs(x-x0)>64)rect(g,light,x,roll()*77+17,1,roll()*2+1)
  }
  const src=g.canvas.toDataURL()
  scenes.set(id,src)
  return src
}

export function walkingLobby(trial:WalkingTrial){
  const choices={
    citadel:say('Chains','锁链'),haven:say('Haven','举城撤离'),exodus:say('Exodus','迁徙'),rampart:say('Forge','熔炉'),
    parade:say('Legion','军团'),spire:say('Roost','龙巢'),ossuary:say('Bones','亡魂')
  }
  const [title,tip]={
    citadel:[say('A city in chains','身披枷锁的城池'),say('Dodge the giant’s fists. Break an ankle chain and press 4 beside the kneeling giant to climb aboard. Every wound you inflict comes with you.','躲开巨拳，击碎脚镣。趁巨人跪地时靠近，按 4 登城。你留下的每一道伤痕，都会伴随它继续前行。')],
    exodus:[say('Five seats on the last wagon','末班马车上的五个人'),say('Walk up to the wagon. Carry its families to safety and watch their town grow. Press 5 to step down and let the city run its own rescues.','靠近马车接上五位难民，护送他们安家，见证城镇成长。按 5 离开，让巨城自行救援。')],
    haven:[say('The village walks away','背起一座城'),say('Hold the gate while the smiths climb aboard. Press 5 to let the giant carry them to safety, or steer it yourself. Leave early and some stay behind.','守住城门，等铁匠们登城。按 5 让巨人自行护送，或亲自掌舵。过早离开会有人掉队。')],
    rampart:[say('The wounded rampart','断臂守城'),say('Both arms are gone. Stomp the attackers, then sound R to reforge your fists. Keep the smiths safe and they’ll take care of repairs.','双臂尽断，锻炉遭围攻。先践踏敌军，再按 R 重铸双拳。保护铁匠，他们会继续为你修复巨城。')],
    parade:[say('A captain with a kingdom','一名队长，一座王国'),say('Send your company across the bridge on the Tab map. Or press 4 to board and blast the bridge with a boulder before the dead can cross.','在 Tab 地图上命令军团过桥。也可以按 4 登城，趁亡军还没过河，投石砸断木桥。')],
    spire:[say('Fire from two skies','双重烈焰'),say('Ember has a moving roost. Hurl boulders into the enemy line and sound R to bring fire down from the battlements.','余烬拥有了一座会行走的龙巢。向敌阵掷出巨石，按 R 吹响号角，让烈焰从城头倾泻而下。')],
    ossuary:[say('The roofs of the dead','亡者之城'),say('A city sworn to the bell walks among the fallen. Cross the graves and see who follows in your footsteps.','一座向丧钟宣誓的城池走过战场。踏过墓地，回头看看谁正跟随你的脚步。')]
  }[trial]
  const tabs=Object.entries(choices).map(([id,name])=>
    `<button type="button" data-act="trial" data-trial="${id}" aria-pressed="${trial===id}">${name}</button>`).join('')
  return `<div class="segments" style="grid-template-columns:repeat(auto-fit,minmax(83px,1fr))">${tabs}</div>
    <img class="dragon-scene" src="${scene(trial)}" alt="">
    <div class="brief"><div><b>${title}</b><p>${tip}</p></div></div>
    <p>${trial==='citadel'?say('Click attack · Space dodge · Q bash · 4 board','点击攻击 · 空格闪避 · Q 盾击 · 4 登城'):
      say('WASD walk · Click throw · Q stomp · R horn · 4 board / leave','WASD 行走 · 点击投石 · Q 践踏 · R 号角 · 4 登城或离开')}</p>`
}
