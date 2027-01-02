import { Container, Sprite, type Texture } from 'pixi.js'
import { wagonPosition, type FrontierTown, type FrontierWagon, type Traveller } from '../game/frontier'
import type { homeCart, MountainRoad } from '../game/mountainRoad'
import { convoyPosition, onRoad, type IronConvoy } from '../game/ironConvoy'
import { TILT, clamp, dist2, type Frame, type Side } from '../game/model'
import { visibility } from '../game/vision'
import { peopleAtlas, teamPose, wagonScale, type Job } from './frontierPeople'
import { journeyAtlas } from './journeyArt'
import { townLivery } from './npcArt'
import { hasRuinedFort } from './frontierText'
import { gait } from './fieldPose'
import { drawSteward } from './stewardArt'
import { drawDistrict, drawRelief } from './memoryArt'
import { drawPeople } from './peopleArt'
import { drawLocalWork } from './settlementArt'
import { townTrim } from './townFlags'
import { drawLetterSite } from './homecomingArt'
import { drawTradeStall, mountainWagon } from './mountainTradeArt'
import { mountainSeat, wagonBanner, wagonFlag } from './playerColors'
import { wagonClothTexture } from './playerWagon'
import { vigilSite } from './roadVigilArt'
import { rivalPost } from './rivalArt'
import { convoyTravel, ironWagon } from './convoyArt'
import { starResidents } from './starTownLife'
import { streetFootman, streetFootScale } from './moonwell'
import { districtProp } from './starDistrict'

type Sheet = ReturnType<typeof peopleAtlas>
type Adventure = ReturnType<typeof journeyAtlas>
type Pose = Parameters<Sheet['actor']>[1]
export type Draw = (tex: Texture, x: number, y: number, scale: number, opacity?: number,
  flip?: boolean, angle?: number, stretch?: number, road?: boolean) => void
const unit = (x: number) => clamp(x, 0, 1)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Projected offsets run along the lanes between the inns, the stalls and
// the houses in front. New streets open as more homes are occupied.
const errands: [Job, number, number, number, number][] = [
  ['porter', -72, 4, 67, 7],
  ['farmer', 8, 30, 10, 75],
  ['baker', -47, 69, -9, 84],
  ['grocer', -13, 46, -8, 12],
  ['porter', 103, 40, 90, 78],
  ['farmer', -103, 40, -90, 78],
  ['baker', -66, 111, -6, 119],
  ['farmer', 66, 114, 12, 109],
  ['grocer', 86, -20, 115, -48],
  ['porter', -86, -20, -115, -48],
  ['farmer', 133, 94, 92, 89],
  ['baker', -133, 94, -92, 89],
  ['porter', -4, 131, -9, 66],
]

// The same residents work the surrounding yards. Keep their return paths
// clear of the arriving carts, even when the square is crowded.
const yardJobs: Partial<Record<FrontierTown['culture'], typeof errands>> = {
  orchard: [
    ['farmer', -162, 94, -97, 70], ['grocer', -164, -55, -91, -53],
    ['baker', 70, 104, 86, 59], ['farmer', -99, 74, -93, 14],
  ],
  forge: [
    ['porter', -164, 103, -106, 69], ['smith', 99, 61, 167, 58],
    ['porter', -103, 64, -93, 18], ['smith', 55, 92, 98, 55],
  ],
}

function residents(t: FrontierTown, tick: number, px: number, py: number, z: number, quiet: boolean,
  a: Sheet, draw: Draw) {
  const age = tick - t.alarm
  const size = z
  for (const side of [-1, 1])
    draw(side < 0 ? a.stump : a.forge, px + side * 58 * z, py - 6 * z, size)
  if (!t.population || (t.danger && age > 108)) return
  const orcs = t.culture === 'orc'
  const count = Math.min(t.population, 8 + t.rank * 3, 5 + Math.floor(t.population / 4), errands.length + 4)
  if (t.culture==='orchard' && !t.danger && z>.49) {
    for(let i=0;i<3;i++){
      const time=quiet?i:(tick+71*i+t.id*43)/62
      const pace=Math.cos(time)
      const frame=Math.abs(pace)<.48 && Math.sin(time*8)<0?2:Math.floor(time*9)%2
      draw(a.hen[frame],px+(-115-i*15+Math.sin(time)*28)*z,py+(109+i*11+Math.cos(time*2)*6)*z,
        z*1.32,1,pace<0)
    }
  }
  // While taking shelter remember where each person was when the alarm
  // sounded, even if the camera first arrives partway through a retreat.
  const now = t.danger ? t.alarm : tick
  const opening = t.alarm > 0 && !t.danger && age < 142
  const market = (now + t.id * 131 + 48) % 456
  for (let i = 0; i < count; i++) {
    let x: number, y: number, job: Job, flip: boolean, pose: Pose
    const beat = now + t.id * 39 + i * 101
    let step = Math.floor(beat / 4) % 8
    if (i < 2) {
      const left = i === 0, pulse = beat % (left ? 82 : 61)
      x = left ? -73 : 73
      y = -9
      flip = !left
      job = left ? orcs ? 'orc' : 'logger' : 'smith'
      pose = 'work'
      // Pull back, pause at the apex and land on the same tick as the chips.
      step = pulse<12?0:pulse<20?1:pulse<28?2:pulse<32?3:pulse<39?4:pulse<45?5:pulse<51?6:7
      if (!quiet && !t.danger && !opening && pulse >= 32 && pulse < 52) {
        const u = (pulse - 32) / 20
        for (const d of [-1, 0, 1])
          draw(left ? a.chip : a.spark, px + ((left ? -58 : 58) + u * d * 15) * z,
            py - (13 + (1 - Math.abs(d) * .42) * 19 * Math.sin(Math.PI * u)) * z, z, 1 - u)
      }
    } else if (i < 4) {
      // The pair meet in front of the stalls. The baker carries the same
      // basket home that the grocer delivered, with payment going back.
      const left = i === 2
      const distance = unit(Math.min(market, 356 - market) / 128)
      const waiting = distance === 1, home = market > 356
      x = (left ? -1 : 1) * mix(50, 10, distance)
      y = mix(64, 56, distance)
      flip = market <= 228 || home ? !left : left
      job = orcs && !left ? 'orc' : left ? 'grocer' : 'baker'
      const carrying = left ? market < 152 : market >= 188 && !home
      pose = carrying ? 'loaded' : waiting ? 'greet' : home ? 'idle' : 'walk'
      step = waiting ? (carrying ? 0 : Math.floor(beat/8)%8) : Math.floor(beat/9)%8
      if (left && !t.danger && !opening && market >= 152 && market < 188) {
        const u = (market - 152) / 36
        draw(a.fruit, px + mix(-6, 6, u) * z, py + (53 - Math.sin(u * Math.PI) * 6) * z, size)
        draw(a.coin, px + mix(7, -7, u) * z, py + (46 - Math.sin(u * Math.PI) * 19) * z, size)
      }
    } else {
      const [role, x1, y1, x2, y2] = yardJobs[t.culture]?.[i - 4] ?? errands[i - 4]
      job = orcs && i % 3 !== 0 ? 'orc' : role
      const span = Math.hypot(x2 - x1, y2 - y1)
      const time = beat % (2 * span + 86), outgoing = time < span + 43
      const travel = outgoing ? time : 2 * span + 43 - time
      const u = unit(travel / span)
      x = mix(x1, x2, u)
      y = mix(y1, y2, u)
      flip = outgoing === (x1 > x2)
      pose = outgoing ? 'loaded' : 'walk'
      if (u === 0 || u === 1) {
        if (!outgoing) pose = 'idle'
        step = outgoing ? 0 : Math.floor(beat / 12) % 8
      }
    }

    let opacity = 1
    if (t.danger || opening) {
      const side = x < 0 ? -1 : 1
      const front = t.rank >= 2 && y > 64
      const doorX = side * (!front && t.rank >= 1 && Math.abs(x) >= 88 ? 108 : 65)
      const doorY = front ? 95 : Math.abs(doorX) > 80 ? 24 : -28
      const start = i * 2
      const travel = unit((age - start) / (t.danger ? 66 : 108))
      const sheltered = t.danger ? travel : 1 - travel
      if (sheltered >= 1) continue
      if (sheltered > 0) {
        opacity = unit((1 - sheltered) * 4)
        flip = t.danger ? x > doorX : x < doorX
        x = mix(x, doorX, sheltered)
        y = mix(y, doorY, sheltered)
        pose = t.danger ? 'flee' : 'walk'
        step = Math.floor((tick + i * 4) / (t.danger ? 3 : 5)) % 8
      }
    }
    draw(a.actor(t.orcs ? 'orc' : job, pose, quiet ? 0 : step), px + x * z, py + y * z, size, opacity, flip)
  }
}

function caravan(f: Frame, w: FrontierWagon | MountainRoad | IronConvoy, dir: number, travel: number, alpha: number, tick: number,
  x: number, y: number, z: number, quiet: boolean, a: Sheet, draw: Draw, art?: Adventure) {
  const dx = Math.cos(dir), dy = Math.sin(dir)
  const size = wagonScale
  const moving = !quiet && ('state' in w ? w.state === 'moving' : !w.stopped&&!w.storm)
  const { view, flip, stride, angle, hx: tx, hy: ty } = teamPose(dir, travel / size, moving)
  const team = a.teams[view + 1]
  const scale = z * size
  if(f.basin?.starAge&&districtProp(1)){
    draw(districtProp(1),x,y,112*z/districtProp(1).width,alpha,dx<0)
    return
  }
  const hx = tx * scale, hy = ty * scale
  if (moving && z > .48) for (let i = 0; i < 4; i++) {
    const u = ((tick + i * 9) % 36) / 36
    const spread = (i % 2 ? -1 : 1) * z * 8
    draw(a.dust, x - hx * u - spread * dy, y - hy * u + spread * dx - u * z * 7,
      z * (.8 + u), alpha * (1 - u) * .82)
  }
  draw(a.shaft, x + hx * .5, y + hy * .5 - 10 * scale, scale, alpha, false, angle, Math.hypot(hx, hy) / 48)
  const roadSeat='phase' in w?mountainSeat(f,w):undefined
  const seat='kind' in w?wagonBanner(f,w):roadSeat
  const flag=wagonFlag(f,seat)
  const bed = 'state' in w ? ironWagon(view, stride) : 'phase' in w ? mountainWagon(w, view, stride, roadSeat, flag, flip) : team[w.kind==='trade' && !w.load ? 'empty' : w.kind][stride]
  const top = y - (stride % 4 === 2 ? scale : 0)
  const cart = () => {
    draw(bed, x, y, scale, alpha, flip)
    if(seat!==undefined && 'kind' in w)
      draw(wagonClothTexture(seat,view,'ordinary',flag,flip),x,top,scale,alpha,flip)
  }
  if (hy >= 0) cart()
  draw(team.horse[stride], x + hx, y + hy, scale, alpha, flip)
  if (hy < 0) cart()
  if ('kind' in w && (w.flight || w.escort) && art) {
    // Reserve the rear mast for the owner's colours.
    const signal=seat===undefined?flip:!flip
    draw(art.pennant, x, top, scale, alpha, signal)
    if (!quiet && w.stopped) {
      const pulse = (tick % 72) / 72
      draw(a.spark, x + (signal ? 14 : -14) * scale, y - 45 * scale, scale * 1.44, Math.sin(Math.PI * pulse))
    }
  }
}

function traveller(f: Frame, u: Traveller, clock: number, x: number, y: number, z: number,
  quiet: boolean, art: Adventure, sheet: Sheet, draw: Draw, actor: Draw) {
  const age = clock * .06 - u.hit
  const striking = !quiet && u.target && age >= 0 && age < 17
  const dx = u.target ? u.target.x - u.x : 0, dy = u.target ? (u.target.y - u.y) * TILT : 0
  const angle = striking ? Math.atan2(dy, dx) : u.dir
  const frames = u.name === 'Mara' ? art.mara : u.role === 'guard' ? art.aldric :
    u.role === 'wanderer' ? art.wanderers[u.id % art.wanderers.length] : art.teams[townLivery(f,u.home,u.side)][u.role]
  const moving = u.moving && !quiet
  const step = gait(frames.kind, u.id, clock, moving, quiet)
  const pose = striking ? (age < 10 ? frames.cut : frames.follow) : moving ? frames.walk[step] : frames.idle[step / 2]
  const size=f.basin?.starAge?.street&&streetFootman(frames.kind)?streetFootScale:1
  actor(pose, x, y, z*size, 1, Math.cos(angle) < 0)
  if (striking && age < 12) {
    const v = age / 12
    if (frames.kind === 'mage' || frames.kind === 'horseBow') {
      const aim = {x:dx, y:dy-14}
      const sx = (Math.cos(angle)<0?-1:1)*(frames.kind==='mage'?12:17)*size
      const sy = frames.kind==='mage'?-19*size:-24
      const distance = Math.hypot(aim.x-sx, aim.y-sy)
      const trail = frames.kind === 'mage' ? art.bolt : sheet.shaft
      draw(trail, x+(sx+aim.x)*z*.5, y+(sy+aim.y)*z*.5,
        z, 1-v, false, Math.atan2(aim.y-sy, aim.x-sx), z*Math.max(distance,1)/trail.width)
    } else {
      const range = z * Math.min(34, Math.hypot(dx, dy)) * (.7 + .3 * v)
      draw(art.arc, x + Math.cos(angle) * range, y + Math.sin(angle) * range - 13 * z,
        z, 1 - v, false, angle + (v - .25) * .85, z)
    }
    for (let i = -1; i <= 1; i++) {
      const a = angle + i * 1.24
      draw(sheet.spark, x + (dx + Math.cos(a) * 19 * v) * z,
        y + (dy - 14 + Math.sin(a) * 19 * v) * z, z, 1 - v)
    }
  }
  if (u.hp < u.max && z >= .54) {
    const w = 22 * z * u.hp / u.max
    draw(art.track, x, y + 6 * z, 4 * z, 1, false, 0, 24 * z)
    draw(art.health, x - 11 * z + w / 2, y + 6 * z, 2 * z, 1, false, 0, w)
  }
}

// A street can lend us its depth-sorted sprite pool for moving characters.
// Roads and static town art always stay on the underlying landscape.
export function lifeDraw(take: (road: boolean) => Sprite): Draw {
  return (tex, x, y, scale, opacity = 1, flip = false, angle = 0, stretch = 0, road = false) => {
    const sprite = take(road)
    sprite.visible = true
    sprite.texture = tex
    sprite.tint = 0xffffff
    sprite.anchor.set(.5, stretch ? .5 : .75)
    sprite.position.set(Math.round(x), Math.round(y))
    sprite.rotation = angle
    sprite.alpha = opacity
    sprite.scale.set(stretch || (flip ? -scale : scale), scale)
  }
}

export class FrontierLife extends Container {
  readonly roads = new Container()
  private sheet?: Sheet
  private journey?: Adventure
  private used = 0
  private laid = 0
  private draw = lifeDraw(road => {
    const pool = road ? this.roads : this
    const i = road ? this.laid++ : this.used++
    let sprite = pool.children[i] as Sprite | undefined
    if (!sprite) {
      sprite = new Sprite()
      pool.addChild(sprite)
    }
    return sprite
  })

  update(f: Frame, me: Side, ox: number, oy: number, z: number, width: number, height: number, quiet: boolean,
    clock = f.tick * 1000 / 60, wagon?: ReturnType<typeof homeCart>,
    actor: Draw = this.draw, detail: Draw = this.draw) {
    const world = f.basin?.frontier
    this.visible = this.roads.visible = !!world
    if (!world) return
    const a = this.sheet ??= peopleAtlas()
    const journey = f.basin?.journey
    const art = journey ? (this.journey ??= journeyAtlas()) : undefined
    this.used = this.laid = 0
    const visible = (x: number, y: number, pad: number) =>
      x >= -pad && x <= width + pad && y >= -pad && y <= height + pad
    // Adventure tracks are stamped once into the terrain along the same
    // road as the wagon. Earlier scenarios still have straight local links.
    if (!journey) for (const [from, to] of world.roads) {
      const start = world.towns[from], end = world.towns[to]
      const dx = end.x - start.x, dy = (end.y - start.y) * TILT
      const angle = Math.atan2(dy, dx)
      const distance = Math.hypot(dx, dy)
      const count = Math.ceil(distance / 47)
      for (let i = 0; i < count; i++) {
        const u = (i + .5) / count
        const x = ox + (start.x + u * dx) * z, y = oy + (start.y * TILT + u * dy) * z
        if (visible(x, y, 36 * z))
          this.draw(a.roads[(from + i) % 3], x, y, z, .91, false, angle, (distance / count + 2) * z / 48, true)
      }
    }
    const star=f.basin?.starAge
    const inDistrict=(id:number)=>star?.network?.towns.some(t=>t.id===id&&t.role!=='seat')
    for(const town of world.towns)if(town.life&&!(star&&town.id===0)&&!inDistrict(town.id))for(const work of town.life.projects){
      const x=ox+work.x*z,y=oy+work.y*TILT*z
      if(!visible(x,y,142*z)||visibility(f,me,work)!==2)continue
      const active=work.done===undefined?!town.life.pause:
        town.life.pause!=='occupied'&&(!town.danger||work.kind==='watch'||work.kind==='refuge')
      const line=work.line
      const mentor=line && line.inherited===undefined && town.life.residents.find(r=>r.name===line.mentor)
      drawLocalWork(work,clock*.06,x,y,z,active,quiet,a,this.draw,mentor?mentor.craft:undefined,
        town.danger||town.population<5,townTrim(town,journey))
    }
    const pass=journey?.pass
    const road=pass?.road
    const vigil=pass?.vigil
    if(vigil&&vigil.phase!=='offer'&&vigil.cleared===undefined){
      const memorial=vigil.phase==='held'
      const site=memorial?road?.stall:vigil
      if(site){
        const x=ox+(site.x+(memorial?75:0))*z,y=oy+(site.y*TILT-(memorial?0:28))*z
        if(visible(x,y,115*z)&&visibility(f,me,site)===2)
          this.draw(vigilSite(vigil,clock*.06,quiet),x,y,z*2)
      }
    }
    if(road?.deliveries){
      const x=ox+road.stall.x*z,y=oy+road.stall.y*TILT*z
      if(visible(x,y,100*z)&&visibility(f,me,road.stall)===2)
        drawTradeStall(road,clock*.06,x,y,z,quiet,a,this.draw,townTrim(world.towns[road.town],journey))
    }
    if(pass?.letters&&!pass.expedition)for(const letter of pass.letters){
      const {site}=letter,town=world.towns[letter.town]
      const x=ox+site.x*z,y=oy+site.y*TILT*z
      if(visible(x,y,100*z)&&visibility(f,me,site)===2)
          drawLetterSite(letter,pass.letters[0].win,clock*.06,x,y,z,town.owner===0&&!town.danger,quiet,a,this.draw)
    }
    const memory=journey?.memory
    if(memory&&!(star&&memory.town===0)){
      const town=world.towns[memory.town]
      for(const d of memory.districts){
        const x=ox+d.x*z,y=oy+d.y*TILT*z
        if(visible(x,y,138*z)&&visibility(f,me,d)===2)
          drawDistrict(d,clock*.06,x,y,z,!town.danger&&town.owner===0,quiet,a,this.draw)
      }
    }
    for (const hall of journey?.stewards ?? []) {
      if(star&&hall.town===0)continue
      const x = ox + hall.x*z, y = oy + hall.y*TILT*z
      if (visible(x, y, 142*z) && visibility(f, me, hall) === 2)
        drawSteward(hall, clock*.06, x, y, z, quiet, a, this.draw,
          memory?.town===hall.town && hall.gift==='oath'?memory:undefined)
    }
    for (const t of world.towns) {
      const x = ox + t.x * z, y = oy + t.y * TILT * z
      if (!visible(x, y, 310 * z) || visibility(f, me, t) !== 2)continue
      if(star?.street&&t.id===0||inDistrict(t.id))continue
      if(star&&t.id===0)starResidents(t,star.era,clock*.06,x,y,z,quiet,this.draw)
      else residents(t, clock * .06, x, y, z, quiet, a, this.draw)
    }
    // The storehouse sits beside the east gate, clear of the capture ring.
    // A report can mark a town on the chart but cannot light it in the field.
    if(!me)for(const source of journey?.conquest?.rival?.sources??[]){
      const town=world.towns[source.town]
      if(!town||!source.known||!source.held||visibility(f,me,town)!==2)continue
      const x=ox+(town.x+222)*z,y=oy+(town.y*TILT+8)*z
      if(!visible(x,y,118*z))continue
      this.draw(rivalPost(source),x,y,z*2)
      if(!source.secure||!source.sent||source.at===undefined||quiet)continue
      for(let i=0;i<8;i++){
        const u=(clock*.06-source.at-i*5)/54
        if(u<0||u>=1)continue
        this.draw(a.spark,x+Math.sin(i*3.7)*(22+u*34)*z,y-(20+u*108)*z,z*1.5,1-u)
      }
    }
    const fort = journey && hasRuinedFort(journey)
    if (journey && art && (fort || (journey.founded && !quiet && f.tick - journey.foundedAt < 104))) {
      const age = f.tick - journey.foundedAt
      const sites = [journey.home]
      const capital = world.towns[journey.seat]
      if (journey.founded && capital && dist2(capital, journey.home) > 1) sites.push(capital)
      for (const site of sites) {
        const x = ox + site.x * z, y = oy + site.y * TILT * z, light = visibility(f, me, site)
        if (!light || !visible(x, y, 200 * z)) continue
        if (fort) this.draw(art.gate(journey.realms?.captain ?? (journey.company ? 'shared' : 0)), x, y, z * 1.58)
        if (quiet || light !== 2) continue
        if (fort) {
          for (let i = 0; i < 6; i++) {
            const phase = (f.tick / 154 + i * .37) % 1
            this.draw(art.glint, x + Math.sin(i * 5 + phase) * 53 * z,
              y + (13 - 104 * phase) * z, z, Math.sin(phase * Math.PI))
          }
        } else {
          for (let i = 0; i < 42; i++) {
            const phase = unit((age - i % 7 * 4) / 76)
            const side = Math.sin(i * 2.4)
            this.draw(i % 2 ? art.glint : a.spark, x + 150 * z * phase * side,
              y - (25 + Math.sin(phase * 3.1) * (66 + i % 5 * 24)) * z,
              z * 1.7, Math.sin(phase * Math.PI))
          }
        }
      }
    }
    for (const w of world.wagons) {
      if (!visible(ox + w.x * z, oy + w.y * TILT * z, z * 94) || visibility(f, me, w) !== 2) continue
      const p = wagonPosition(w, world.towns[w.to], f.tick)
      const travel = Math.sqrt(dist2(w, world.towns[w.from])) + p.ahead
      const alpha = w.escort || w.requested ? unit(p.near/45) : unit(Math.min(p.near - p.ahead, travel) / 45)
      caravan(f, w, w.dir, travel, alpha, f.tick, ox + p.x * z, oy + p.y * TILT * z, z, quiet, a, actor, art)
      if(w.escort && w.stopped)for(let i=0;i<w.load;i++){
        const time=f.tick-w.escort.at-i*7
        const left=1-unit(time/55)
        if(left<=0)continue
        const j=i%3===0?'porter':i%3===1?'baker':'farmer'
        const x=(i%2?-1:1)*(65+i*10)*left,y=(i%3-1)*49*left
        actor(a.actor(j,'flee',quiet?0:Math.floor(Math.max(time,0)/3)%8),
          ox+(w.x+x)*z,oy+(w.y*TILT+y)*z,z*(i%2?1:.8),unit(left*6),x>0)
      }
    }
    if(road&&wagon){
      const x=ox+wagon.x*z,y=oy+wagon.y*TILT*z
      if(visible(x,y,94*z)&&visibility(f,me,wagon)===2)
        caravan(f,road,wagon.dir,road.progress,1,clock*.06,x,y,z,quiet,a,actor)
    }
    if (!me) for (const cart of journey?.conquest?.rival?.convoys ?? []) {
      const c = convoyPosition(cart, f.tick)
      const x = ox + c.x * z, y = oy + c.y * TILT * z
      if (!visible(x, y, 98 * z) || visibility(f, me, c) !== 2) continue
      if (onRoad(c)) {
        caravan(f, c, c.dir, convoyTravel(c), 1, clock * .06, x, y, z, quiet || f.tick < c.depart, a, actor)
      } else if (!quiet && c.state === 'captured' && f.tick - c.at < 84) {
        for (let i = 0; i < 12; i++) {
          const u = (clock * .06 - c.at - i * 2) / 60
          if (u < 0 || u >= 1) continue
          this.draw(a.spark, x + (i % 2 ? 1 : -1) * (24 + i * 7) * u * z,
            y - (25 + Math.sin(Math.PI * u) * (44 + i % 4 * 12)) * z, z * 1.6, 1 - u)
        }
      }
    }
    const cart=memory?.cart
    if(cart&&visibility(f,me,cart)===2){
      const x=ox+cart.x*z,y=oy+cart.y*TILT*z
      const seat=wagonBanner(f,cart)
      if(visible(x,y,95*z))drawRelief(cart,x,y,z,quiet,a,this.draw,seat,wagonFlag(f,seat))
    }
    if(journey?.people)drawPeople(f,ox,oy,z,width,height,quiet,detail,actor)
    if (art && world.folk) for (const u of world.folk) {
      const x = ox + u.x * z, y = oy + u.y * TILT * z
      if (u.hp <= 0 || !visible(x, y, 86 * z) || visibility(f, me, u) !== 2) continue
      traveller(f, u, clock, x, y, z, quiet || !!u.target && f.tick-u.hit<17 && visibility(f, me, u.target) !== 2,
        art, a, detail, actor)
    }
    for (let i = this.used; i < this.children.length; i++) this.children[i].visible = false
    for (let i = this.laid; i < this.roads.children.length; i++) this.roads.children[i].visible = false
  }
}
