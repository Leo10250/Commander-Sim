import { BLADE_REACH, bladeFan } from '../game/crown'
import { PARRY, STEP, TILT, dist2, facing, type Frame, type Vec } from '../game/model'
import { bladeWidth, fanWind, hunterHP, orbit, reflection, type RegaliaView } from '../game/regalia'
import { visibility } from '../game/vision'
import { canvas, stamp, type Brush, type Pose } from './art'
import { fallenBlades } from './crown'
import { enemyHealth } from './enemyHealth'
import { strideHeading } from './frontierMotion'
import { say } from './insight'
import { npc } from './npcArt'

const ink = '#15122d', shine = '#ffffda', gold = '#ffcd50'
const palette = {
  k: ink, b: '#302045', a: '#592d75', v: '#9456ba', l: '#e98cfb',
  s: '#53628e', d: '#899cbe', c: '#c6ddf3', w: shine, y: gold, o: '#db652f',
  r: '#b02a40', p: '#ff4975', t: '#32dadc', h: '#5bfff0', f: '#16749a',
}
function sprite(rows: string[]) {
  let image: HTMLCanvasElement
  return () => {
    if (!image) {
      const sheet = canvas(Math.max(...rows.map(row => row.length)), rows.length)
      stamp(sheet, rows, 0, 0, palette)
      image = sheet.canvas
    }
    return image
  }
}

const diadem = sprite([
  '........k........',
  '.......kwk.......',
  '..k....kyk....k..',
  '.kwk..kywyk..kwk.',
  '.kyk..kypyk..kyk.',
  '.kyykkoyryokkyyk.',
  '..kyyyoyyyoyyyk..',
  '..kwwwwkykwwyyk..',
  '..kyyykphpkyyok..',
  '..koooykykyooak..',
  '...kkkkkkkkkkk...',
])
export const deadKing = sprite([
  '......kkkkkkkkkkk......',
  '.....kddwwwwwwwddk.....',
  '.....kdckkccckkcdk.....',
  '..k..kskkhkkkhkksk..k..',
  '.kwk.kdkthhkhhtkdk.kwk.',
  '.kykkkcdkkckckkdckkkyk.',
  '.koyakkccckkkccckkayok.',
  'kdcwykkkbckckcbkkkywcdk',
  'kcsdoykkkbbdbbkkkyodcck',
  'ksbbskoykkkkkkkyoksbbsk',
  'kbbdkkatykwcwkytakkdbbk',
  '.kkkbakkywthtwykkabkkk.',
  '..kbvvkayktwtkyakvvbk..',
  '..kavbkakooyookakbvak..',
  '.kbvbkcykbbbbbkyckbvbk.',
  '.kavkkddksckcskddkkvak.',
  'kbvbkdckkbkykbkkcdkbvbk',
  'kavbkwwkaykpkyakwwkbvak',
  'kvbkbkkkbykykybkkkbkbvk',
  'kabkakbkdbyyybdkbkakbak',
  'kbkvkbsdcbbkbbcdsbkvkbk',
  '.kavkkbbdkkkkkdbbkkvak.',
  '.kvbktskkbtttbkkstkbvk.',
  'kavbkfkbtfhthftbkfkbvak',
  'kvbkk.khfthhhtfhk.kkbvk',
  'kbk...ktfkhhhkftk...kbk',
  '.k....kf.khttk.fk....k.',
  '......k...kfk...k......',
  '...........k...........',
])
const hood = sprite([
  '....kkkkkk....',
  '..kkpppprrkk..',
  '.kppppppprrrk.',
  'kppyyyyyyyoork',
  'kpokkkkkkkkkkk',
  'krkk..........',
  'krkk..........',
  'krkkkwhkkkhhw.',
  '.kk...........',
])

// The gold hood trim and stolen crown follow the archer's head through
// each footfall and the bow's draw, release and recoil.
export function ranger(g: Brush, o: {
  dir: number; moving: boolean; time: number; quiet?: boolean; pose?: Pose; crowned?: boolean
}) {
  const { frame, pose } = npc(g,'archer',{ ...o, x:0, y:0, seed:29, palette:o.crowned?'red':'gold' })
  const step = pose==='walk' || pose==='stride'
  const bob = step ? (frame%4===2 ? -1 : 0) : pose==='lift' ? -1 : pose==='recoil'||frame===6 ? 1 : 0
  g.save()
  g.scale(Math.cos(o.dir)<0 ? -1 : 1,1)
  g.translate(pose==='cut'?2:pose==='recoil'?-2:0,bob)
  g.drawImage(hood(),-7,-22)
  if(o.crowned)g.drawImage(diadem(),-9,-30)
  g.restore()
}
const blade = sprite([
  '.....k.....',
  '....kwk....',
  '....kwk....',
  '...kwhdk...',
  '...kwtfk...',
  '...kwtfk...',
  '...kwtfk...',
  '...kwtfk...',
  '...kwtfk...',
  '...kwtfk...',
  'k..kwtfk..k',
  'kwkkwhdkkwk',
  'kyykkwkkyyk',
  '.kyyyoyyyk.',
  '..kkypykk..',
  '....kyk....',
  '....kok....',
  '...kyyyk...',
  '....kkk....',
])

function title(g: Brush, label: string, color: string, y: number, life: number, hostile: boolean) {
  if (hostile) enemyHealth(g, 0, y + 2, 60, life)
  else if (life < 1) {
    g.fillStyle = ink
    g.fillRect(-32,y,64,7)
    g.fillStyle = color
    g.fillRect(-30,y+2,Math.ceil(60*life),3)
  }
  g.fillStyle = color
  g.font = '800 15px Barlow, "Microsoft YaHei", sans-serif'
  g.lineWidth = 4
  g.lineJoin = 'round'
  g.strokeStyle = ink
  g.textAlign = 'center'
  g.strokeText(label,0,y-5)
  g.fillText(label,0,y-5)
}
function sword(g: Brush, x: number, y: number, angle: number) {
  g.save()
  g.translate(x,y)
  g.rotate(angle)
  g.drawImage(blade(),-11,-19,22,38)
  g.restore()
}

// Draw all seven lanes in world space so their edges match the hit test.
// They strike instantly. Only the trailing light moves after impact.
function fan(g: Brush, v: RegaliaView, tick: number, reduced: boolean) {
  const q = v.volley
  if (!q) return
  const elapsed = tick - q.at
  if (elapsed > 24) return
  const length = BLADE_REACH
  g.save()
  g.translate(q.x-v.x,(q.y-v.y)*TILT)
  g.scale(1,TILT)
  for (const end of bladeFan(q)) {
    g.save()
    g.rotate(facing(q,end))
    if (elapsed < 0) {
      g.fillStyle = q.returnFire ? '#ff6b163f' : '#ed0f4d22'
      g.fillRect(0,-bladeWidth,length,bladeWidth*2)
      g.fillStyle = '#5c1d41b0'
      g.fillRect(0,-2,length,4)
      g.fillStyle = q.returnFire ? '#ffaf44' : '#ff9a97'
      g.fillRect(0,-1,length,2)
      g.fillStyle = -elapsed*STEP < PARRY ? gold : '#ffeff0'
      g.fillRect(0,-1.5,length*(1 + elapsed/fanWind(q)),3)
    } else {
      g.globalAlpha = Math.min(1, (24-elapsed)/12)
      const tail = reduced ? 0 : elapsed/24*length
      for (const [width,color] of [[19,'#e41c6077'],[7,'#ff5d9c'],[2,shine]] as const) {
        g.fillStyle = color
        g.fillRect(tail,-width,length-tail,width*2)
      }
      sword(g,length,0,Math.PI*.5)
    }
    g.restore()
  }
  g.restore()
}

function streak(g: Brush, a: Vec, b: Vec, color: string, z: number, age: number) {
  if (age >= 18) return
  g.save()
  g.globalAlpha = 1 - age/18
  g.beginPath()
  g.moveTo(a.x,a.y-18*z)
  g.lineTo(b.x,b.y-18*z)
  g.strokeStyle = color
  g.lineWidth = z*8
  g.stroke()
  g.strokeStyle = shine
  g.lineWidth = z*2
  g.stroke()
  g.restore()
}

function veyr(g: Brush, dir: number, tick: number) {
  g.fillStyle = '#190f3559'
  g.beginPath()
  g.ellipse(0,0,24,6,0,0,2*Math.PI)
  g.fill()
  g.save()
  g.translate(0,-6+3*Math.sin(tick/15))
  g.scale(Math.cos(dir)<0 ? -2.46 : 2.46,2.46)
  for (let i=0;i<13;i++) {
    const k = (tick/72+i*.618)%1
    g.fillStyle = i%2 ? palette.h : palette.l
    g.fillRect(Math.round((7+5*Math.sin(i*37+k*6))*(i%2?1:-1)),-Math.round(k*32),1,1)
  }
  g.drawImage(deadKing(),-11.5,-29)
  g.drawImage(diadem(),-8.5,-38)
  g.restore()
}

export function regaliaArt(g: Brush, f: Frame, screen: (p: Vec) => Vec, z: number, reduced: boolean) {
  const v = f.basin?.journey?.regalia
  if (!v) return
  const n = v.rivalPosition, now = f.tick, tick = reduced ? 0 : now
  if (n && v.holder !== 'rival' && visibility(f,0,n) === 2) {
    const p = screen(n), heading = strideHeading(n)
    const shot = v.bolt && now-v.bolt.at<18 && visibility(f,0,v.bolt.to)===2 ? v.bolt : undefined
    const dir = shot ? facing(shot,shot.to) : heading ?? n.dir
    if (shot) {
      const from = screen(shot)
      streak(g,{x:from.x+(Math.cos(dir)<0?-17:17)*z,y:from.y+7*z},screen(shot.to),gold,z,now-shot.at)
    }
    g.save()
    g.translate(p.x,p.y)
    g.imageSmoothingEnabled = false
    title(g,v.rival + say(' · Hunter',' · 猎手'),gold,-32*z-6,n.hp/hunterHP,false)
    g.scale(z,z)
    ranger(g,{dir,moving:heading!==undefined,time:tick,quiet:reduced,
      pose:shot&&!reduced ? (now-shot.at<6?'cut':'follow') : undefined})
    g.restore()
  }
  if (v.holder === 'you' || visibility(f,0,v) !== 2) return
  const p = screen(v), mob = f.basin!.creatures.find(m=>m.id === v.mob)
  const king = v.holder === 'king'
  if (v.reflected) streak(g,screen(v.reflected),p,palette.h,z,now-v.reflected.at)
  g.save()
  g.imageSmoothingEnabled = false
  g.translate(p.x,p.y)
  if (v.holder === 'ground') {
    g.scale(z,z)
    fallenBlades(g,v.at,now,reduced)
    const age = now-v.at
    const lift = reduced ? 0 : age < 19 ? 67*(1-(age/19)**2) :
      age < 31 ? Math.sin(Math.PI*(age-19)/12)*13 : 3*Math.sin((age-31)/12)
    const glow = g.createRadialGradient(0,-18-lift,1,0,-18-lift,51)
    glow.addColorStop(0,'#fff5aeed');glow.addColorStop(.55,'#ffc64469');glow.addColorStop(1,'#ff993300')
    g.fillStyle=glow;g.fillRect(-52,-70-lift,104,104)
    g.drawImage(diadem(),-24,-33-lift,48,31)
    if(z>.52){
      g.scale(1/z,1/z)
      g.font='800 15px Barlow, "Microsoft YaHei", sans-serif'
      g.textAlign='center';g.strokeStyle=ink;g.fillStyle=gold;g.lineJoin='round';g.lineWidth=4
      const caption=say('Crown of Blades · Walk in','万剑王冠 · 走近拾取')
      g.strokeText(caption,0,23*z+14);g.fillText(caption,0,23*z+14)
    }
  } else if (mob?.hp) {
    const name = v.name + (king ? say(' · Death King',' · 死王') : say(' · Crown thief',' · 盗冠者'))
    const parry = v.reflected && now-v.reflected.at < 45
    g.save()
    g.scale(z,z)
    fan(g,v,now,reduced)
    const strike = v.volley ? now-v.volley.at : Infinity
    const blades = [0,1,2].map(i => orbit(v,now,i))
    for (const back of [true,false]) {
      if (!back) {
        g.save()
        if (dist2(f.heroes[0],v) < 29**2) g.globalAlpha = .54
        else if (mob.hit > .1 && !reduced) g.globalAlpha = .73
        if(king)veyr(g,mob.dir,tick)
        else {
          const heading = strideHeading(mob)
          const pose = reduced ? undefined : strike<0 ? 'lift' : strike<6 ? 'cut' : strike<18 ? 'follow' : undefined
          ranger(g,{dir:heading??mob.dir,moving:heading!==undefined,time:tick,quiet:reduced,crowned:true,pose})
        }
        g.restore()
      }
      if (strike >= 0 && strike < 24) continue
      for (const t of blades) {
        if (back !== (t.y < v.y)) continue
        const x = t.x-v.x, y = (t.y-v.y)*TILT-16
        sword(g,x,y,strike < 0 ? mob.dir+Math.PI/2 : x/130)
      }
    }
    g.restore()
    const crossfire=v.volley?.returnFire && v.volley.at>=now
    const top=-(king ? 113 : 77)*z-5
    title(g,parry ? say('Reflected!  −','反弹！ −')+reflection : name,parry ? palette.h : '#ffb6ea',top,mob.hp/mob.max,true)
    if(z>.5 && f.basin?.journey?.opening && !parry){
      const line=crossfire?say('Second volley!','第二轮齐射！'):say('Drops Crown of Blades','掉落万剑王冠')
      g.font='800 13px Barlow, "Microsoft YaHei", sans-serif'
      g.strokeText(line,0,top-23)
      g.fillStyle=crossfire?'#ffb970':gold
      g.fillText(line,0,top-23)
    }
  }
  g.restore()
}
