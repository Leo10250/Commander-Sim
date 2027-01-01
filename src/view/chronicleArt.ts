import { healingField } from './supportArt'
import { chroniclePrompt, GROVE_RADIUS, type Scar } from '../game/chronicle'
import { dist2, TILT, type Frame } from '../game/model'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { oval, rect, stamp, type Brush } from './art'
import { townName } from './frontierText'

const ink='#201733',dark='#422341',dirt='#57282c91',rust='#a14f2f',stone='#716281',gray='#ad9a9a'
const sun='#ffcb4b',milk='#fff7cb',steel='#a3d9ec',red='#eb4248',blue='#357ddb',ghost='#7bffdd'
const {sin,cos,round}=Math
const palette={k:ink,d:dark,r:rust,a:stone,b:gray,w:milk,y:sun,s:steel,e:red,c:blue,g:ghost}

export function chronicleHint(f:Frame){
  const v=f.basin?.journey?.history,h=f.heroes[0]
  if(!v||!h.hp||h.back)return
  const q=v.result
  if(q&&f.tick-q.at<216&&dist2(h,q)<316**2)return [
    q.kind==='rally'?say('The last muster · ','最后的集结 · ')+q.count:q.kind==='cache'?
      say('The thief’s trail','劫匪的足迹'):say('A fallen company','覆灭的军团'),
    q.kind==='cache'?say('Follow the glowing tracks','沿着发光的足迹前进'):say('Horn ready','号角已就绪')]
  const action=chroniclePrompt(v,h,!!f.basin?.journey?.opening,f.basin!.teams[0].horn)
  if(action==='cache')return [say('Burned cart','焚毁的马车'),say('F   Search the wreck','F   搜寻遗物')]
  if(action==='rally')return [say('The last muster','最后的集结'),say('F   Raise the banner · Rally the dead','F   举起残旗，召回阵亡者')]
  if(action==='salvage')return [say('Remains of war','战场遗迹'),say('F   Refill the horn','F   补满号角')]
  const story=v.heard[0]
  if(story&&!story.chapter&&f.tick-story.heard<305&&story.source!=='field'){
    const title=story.source==='refugees'?say('Refugees','难民'):story.source==='trade'?say('Merchant','商人'):
      story.source==='rider'?say('Rider','骑手'):story.source==='town'?say('Town rumor','市井传闻'):story.source==='settlers'?say('Settlers','移民'):story.source
    const ago=Math.floor((f.tick-story.at)/60)
    return [title+' · '+townName(f.basin!.frontier!.towns[story.town])+(ago>=15?' · '+ago+say('s ago',' 秒前'):''),say(story.en,story.zh)]
  }
  const a=v.sites.find(k=>k.claimed!==undefined&&dist2(h,k)<115**2)
  if(a?.stage==='grove')return [say('Memorial garden','追思园'),say('Rest here to heal','在此停留，恢复生命')]
  if(a?.stage==='crypt')return [say('Black shrine','黑色祭坛'),say('The bell claimed this field','丧钟已占据这片战场')]
}

function speck(g:Brush,x:number,y:number,c:string){
  rect(g,c,x-3,y-1,7,3)
  rect(g,c,x-1,y-4,3,9)
  rect(g,milk,x-1,y-1,3,3)
}
function wheel(g:Brush,x:number,y:number){
  oval(g,ink,x,y,14,14)
  oval(g,rust,x,y,12,12)
  oval(g,dark,x,y,9,9)
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    for(let d=0;d<9;d+=2)rect(g,gray,x+cos(a)*d-1,y+sin(a)*d-1,3,3)
  }
  rect(g,ink,x-4,y-4,9,9)
  rect(g,sun,x-2,y-2,5,4)
}
function wreck(g:Brush,a:Scar,t:number){
  oval(g,dirt,0,0,59,19)
  g.save()
  g.rotate(-.27)
  rect(g,ink,-61,-8,51,7)
  rect(g,rust,-61,-7,51,3)
  rect(g,ink,-30,-23,69,22)
  for(let i=0;i<3;i++){
    rect(g,i%2?dark:rust,-27,-22+i*6,64,5)
    rect(g,gray,-18,-22+i*6,3,3)
    rect(g,gray,26,-22+i*6,3,3)
  }
  g.scale(3,3)
  stamp(g,[
    '....kkkkkk.....kk......',
    '...kwwwkkdk...kwyk.....',
    '..kwewewkkk..kwwwwkk...',
    '.kweeeewwk.kkywywwwkk..',
    'kweeeeeewkkdkewywywwwk.',
    'kwwkkkwwwekwweewyeewyk.',
    'kwkdddkwwwwkkewyykeewk.',
    'kwkdddkwwwkdkewykkwwkk.',
    'kkkdddkwwkkdkwwykdkkdk.',
    'kkkkkkkkkkdkkkkkkkkkkk.'
  ],-10,-17,a.frozen?{...palette,e:blue,y:steel}:palette)
  g.restore()
  wheel(g,28,-10)
  oval(g,dirt,-45,16,17,5)
  wheel(g,-46,7)
  if(a.searched===undefined){
    g.save()
    g.translate(-22,-12+round(sin(t*.12)*2))
    g.scale(2,2)
    stamp(g,['.k..kkk...','..kkckwk..','..ksskkkyk','..kwkkk...','.kkwwsk...','kckwwkk...','kskkky....','kk.k.k....','k.........'],-4,-8,palette)
    g.restore()
  }
}
function ruins(g:Brush){
  oval(g,dirt,0,4,62,23)
  for(const s of [-1,1])for(let j=0;j<(s===1?3:6);j++){
    const x=32*s-(j%2?17:13),y=-11*(j+1)
    rect(g,ink,x,y,31,14)
    rect(g,stone,x+1,y+1,28,10)
    rect(g,gray,x+2,y+1,24,3)
    rect(g,dark,x+16,y+4,2,7)
    rect(g,dark,x+24,y+5,4,6)
  }
  for(let i=0;i<14;i++){
    const x=cos(3.7*i)*43,y=sin(3.7*i)*11-7
    rect(g,ink,x,y,12,9);rect(g,i%2?stone:gray,x+1,y+1,10,5)
  }
}
function torn(g:Brush,a:Scar,t:number){
  const herald=a.red>a.blue?red:a.blue?blue:'#8140a2'
  const broken=a.searched!==undefined||a.claimed!==undefined
  g.save()
  g.translate(-8,1)
  if(broken)g.rotate(-.77)
  else g.rotate(-.14)
  rect(g,ink,-3,-89,7,92)
  rect(g,rust,-1,-88,3,88)
  rect(g,sun,-2,-85,2,41)
  for(let i=-6;i<=6;i++)rect(g,ink,round(i*.7),-92+Math.abs(i),2,12-Math.abs(i))
  for(let i=-3;i<=3;i++)rect(g,i<0?milk:sun,i,-90+Math.abs(i),1,8-Math.abs(i))
  for(let i=0;i<43;i++){
    const flap=sin(t*.095-i*.12)*(1+i/8),y=-79+flap,x=i+2
    const h=35-(i<23?0:i%7*2+(i-23)*.27)
    rect(g,ink,x,y,2,h+1)
    rect(g,sun,x,y+2,1,h-4)
    rect(g,herald,x,y+4,1,h-9)
    if(i>8&&i<24){
      const d=Math.abs(i-16),cy=y+16-d*.6
      rect(g,d<2?milk:sun,x,cy,1,3)
      if(d<3)rect(g,milk,x,y+9+d,1,19-d*2)
    }
  }
  g.restore()
}
function battle(g:Brush,a:Scar,t:number){
  oval(g,dirt,0,5,69,24)
  if(a.dragon){
    for(let i=0;i<9;i++){
      const x=-104+i*21,y=-37+7*sin(i*.8)
      oval(g,dark,x,y,18,31-i)
      oval(g,gray,x,y,16,28-i)
      oval(g,ink,x+2,y+4,13,25-i)
      rect(g,milk,x-5,y-29+i,10,7)
    }
    g.save();g.translate(75,-40);g.scale(4,4)
    stamp(g,['k..........k...','kwk.......kwk..','kwwkkkkkkkwwk..','.kbwwwwwwwbk...','..kwwwwwwwk....','..kwkkwwkkwk...','..kbkkwwkkbkk..','..kbwwwwwbbwwk.','...kkwwwwkwkwk.','.....kwkwkwkwk.','.....k.k.k.k.k.'], -7,-8,palette)
    g.restore()
  }
  for(let i=0;i<Math.min(14,a.fallen);i++){
    const x=cos(i*2.4)*(.6+i/24)*116,y=sin(i*2.4)*47
    oval(g,dirt,x,y,23,7)
    g.save();g.translate(round(x),round(y))
    g.rotate((i%3-1)*.7)
    rect(g,ink,-3,-28,6,31);rect(g,gray,-1,-28,2,28)
    rect(g,ink,-8,-18,16,5);rect(g,sun,-6,-17,12,2)
    if(i%3)for(let j=0;j<7;j++){
      const h=15-j
      rect(g,ink,j-5,-h,13-j*2,h+2)
      rect(g,i%2?red:blue,j-4,-h+2,11-j*2,h-2)
    }
    g.restore()
  }
  if(!a.dragon){wheel(g,-47,-12);rect(g,ink,-68,-10,12,9)}
  torn(g,a,t)
}
function claim(g:Brush,a:Scar,t:number){
  if(a.stage==='grove'){
    for(let i=0;i<3;i++){
      const x=-38+i*38,y=-26-16*(i%2)
      rect(g,ink,x-6,y,12,-y);rect(g,rust,x-3,y,5,-y)
      for(let j=0;j<6;j++){
        const px=x+sin(j)*14,py=y+cos(j)*10
        oval(g,dark,px,py,15,14);oval(g,'#f17a92',px,py-3,14,13);oval(g,'#ffddc0',px-3,py-8,9,7)
        rect(g,milk,px-4,py-12,5,3)
      }
    }
    for(let i=0;i<16;i++)rect(g,'#ffb8cd',sin(i*4+t*.03)*61,-66+(i*23+t*.52)%87,5,3)
  }else if(a.stage==='crypt'){
    g.save();g.translate(0,-12);g.scale(4,4)
    stamp(g,['.......g.......','......kgk......','......kgk......','....kkkgkkk....','...kaggaagak...','..kagwwwwwgak..','.kakwwwwwwwkak.','kakkwkkwkkwkkak','.kakgkkwkkgkak.','..kakwwkwwkak..','..kkkwkwkwkkk..','..kggkkkkkggk..','..kakdddddkak..','..kakdddddkak..','.kkkkkkkkkkkkk.'],-7,-14,palette)
    g.restore()
    for(let i=0;i<5;i++)speck(g,cos(i*1.8+t*.025)*36,-(i*13+t*.6)%62,ghost)
  }else if(a.stage==='stones'||a.stage==='forge'){
    for(let i=0;i<5;i++){
      const x=cos(i*2.4)*36,y=sin(i*2.4)*15
      rect(g,stone,x-5,y-18,11,18)
      rect(g,gray,x-4,y-17,9,13)
      rect(g,dark,x-2,y-13,6,2)
    }
  }
}

export function chronicleGround(g:Brush,f:Frame,time:number,quiet:boolean){
  const v=f.basin?.journey?.history
  if(!v)return
  const t=quiet?0:time
  for(const a of v.sites){
    const tracked=a.searched!==undefined||a.frozen
    if(a.tracks.length)for(const [i,p] of a.tracks.entries()){
      if(visibility(f,0,p)!==2||!tracked&&i>3)continue
      const last=a.tracks[i-1]??a
      const bearing=Math.atan2((p.y-last.y)*TILT,p.x-last.x)
      g.save();g.translate(round(p.x),round(p.y*TILT));g.rotate(bearing)
      for(let j=0;j<2;j++){
        const x=j*21-9,y=j?3:-4
        rect(g,dark,x-1,y-1,14,9)
        const bright=tracked&&(i+24-Math.floor(t*.11)%8)%8===0
        const c=bright?milk:a.frozen?'#64eafa':tracked?sun:rust
        if(a.frozen)rect(g,blue,x-1,y-1,14,8)
        rect(g,c,x,y,4,6);rect(g,c,x+6,y,6,6)
      }
      g.restore()
    }
    if(visibility(f,0,a)!==2)continue
    if(a.stage==='grove')healingField(g,a,GROVE_RADIUS,f.tick,quiet)
    g.save()
    g.translate(round(a.x),round(a.y*TILT))
    if(a.kind==='wreck')wreck(g,a,t)
    else if(a.kind==='ruin')ruins(g)
    else if(a.stage!=='grove'||!f.basin?.gauntlet)battle(g,a,t)
    claim(g,a,t)
    g.restore()
  }
}

export function chronicleArt(g:Brush,f:Frame,time:number,quiet:boolean){
  const v=f.basin?.journey?.history
  if(!v)return
  const t=quiet?0:time
  for(const a of v.sites){
    if(visibility(f,0,a)!==2||a.searched!==undefined||a.claimed!==undefined)continue
    const h=a.kind==='battle'?88:a.kind==='ruin'?40:48
    for(let i=0;i<7;i++){
      const k=(t*.58+i*19)%72,x=a.x+sin(i*2.41+k*.033)*34,y=a.y*TILT-k-h*.33
      rect(g,a.resting?ghost:sun,x,y,3,5)
    }
    speck(g,a.x+5,a.y*TILT-h-11+sin(t*.1)*3,a.resting?ghost:sun)
  }
  for(const p of v.voices)if(visibility(f,0,p)===2){
    const lift=round(sin(t*.09)*4)
    g.save();g.translate(round(p.x),round(p.y*TILT)-58+lift);g.scale(2,2)
    stamp(g,['.kkkkkkkkkk.','kyyyyyyyyyyk','kykkkkkkkyyk','kyyyyyyyyyyk','kykkkkkyyyyk','kyyyyyyyyyyk','.kkkkkyykkk.','.....kyk....','.....kk.....'],-5,-8,palette)
    g.restore()
  }
  const q=v.result
  if(!q||f.tick-q.at>105||quiet||visibility(f,0,q)!==2)return
  for(let i=0;i<21;i++){
    const u=(f.tick-q.at-i%5*5)/84
    if(u<0||u>1)continue
    const a=i*2.4,r=42+u*104
    speck(g,q.x+cos(a)*r,q.y*TILT+sin(a)*r*.6-Math.sin(u*Math.PI)*56,q.count?ghost:sun)
  }
}
