import { canvas, rect, stamp, type Brush } from './art'

const ink='#211830', gold='#ffb530', light='#fff2a5', bronze='#ae512b', ivory='#fffce1'

// Trading houses keep their device on the tent when an escort or
// a battle signal takes the place of their trading pennant.
const devices=[
  ['..www..','..w.w..','..www..','...w...','ww.w.ww','.wwwww.','..www..'],
  ['w.....w','ww...ww','www.www','.wwwww.','..www..','...w...','.......'],
  ['...w...','..www..','.w.w.w.','wwwwwww','.w.w.w.','..www..','...w...'],
  ['..www..','.ww.ww.','ww...ww','ww.w.ww','ww...ww','.ww.ww.','..www..'],
  ['w..w..w','wwwwwww','.wwwww.','..www..','...w...','...w...','.wwwww.'],
  ['...w...','..ww.w.','..ww.ww','.www.ww','wwwwwww','.......','.wwwww.'],
  ['w..w..w','wwwwwww','wwwwwww','ww...ww','w.....w','w.....w','ww...ww'],
]

const roofs=new Map<string,HTMLCanvasElement>()
export function guildCanopy(g:Brush,house:number,color:string,endOn:boolean,rich:boolean){
  const key=color+'/'+(house*4+Number(endOn)*2+Number(rich))
  let roof=roofs.get(key)
  if(!roof){
    const tile=canvas(43,40),span=endOn?13:18,peak=rich?-46:-40
    tile.translate(21,52)
    for(const s of [-1,1]){
      const x=s*(span-2)
      rect(tile,ink,x-1,-31,3,19)
      rect(tile,gold,x,-31,1,18)
      rect(tile,ink,s*span-1,-29,3,8)
      rect(tile,gold,s*span,-28,1,6)
      rect(tile,light,s*span-1,-24,3,2)
    }
    // The lit and shaded folds meet along the gold seams of the roof.
    for(let y=peak;y<=-30;y++){
      const r=Math.round((y-peak)/(-30-peak)*(span-1))+1
      const fold=Math.round(.57*r)
      rect(tile,ink,-r-2,y,2*r+5,2)
      rect(tile,gold,-r-1,y,2*r+3,1)
      rect(tile,color,-r,y,2*r+1,1)
      rect(tile,'#2a154a8c',-r,y,r-fold,1)
      rect(tile,'#ffeda760',fold,y,r-fold+1,1)
      rect(tile,gold,-fold,y,1,1)
      rect(tile,light,fold,y,1,1)
    }
    rect(tile,ink,-span-2,-30,span*2+5,4)
    rect(tile,gold,-span-1,-30,span*2+3,3)
    rect(tile,light,-span,-30,span*2+1,1)
    rect(tile,bronze,-span,-28,span*2+1,1)
    stamp(tile,['..k..','.kgk.','kgwgk','.kgk.','..k..'],-2,peak-4,{k:ink,g:gold,w:light})
    const y=rich?-35:-33
    for(let i=-5;i<=5;i++){
      const r=5-Math.max(0,Math.abs(i)-2)
      rect(tile,ink,-r-1,y+i,2*r+3,1)
      rect(tile,Math.abs(i)===5?gold:ink,-r,y+i,2*r+1,1)
      rect(tile,gold,-r,y+i,1,1)
      rect(tile,gold,r,y+i,1,1)
    }
    stamp(tile,devices[house],-3,y-3,{w:ivory})
    roof=tile.canvas
    roofs.set(key,roof)
  }
  g.drawImage(roof,-21,-52)
}

const pennants=new Map<string,HTMLCanvasElement>()

// Only the forked tails wave. The house's seal stays readable in motion.
export function guildFlag(g:Brush,y:number,t:number,house:number,color:string){
  const wave=Math.round(Math.sin(t*.12)),key=color+'/'+(house*3+wave)
  let flag=pennants.get(key)
  if(!flag){
    const length=23,height=15,tile=canvas(length,height+2)
    for(let x=0;x<length;x++){
      const tip=Math.max(0,x-length+7),top=1+(tip?wave:0)
      for(let d=0;d<3;d++){
        const h=Math.ceil(height/2)-tip-d
        if(h<=0)continue
        const dye=!d?ink:d===1?light:color
        rect(tile,dye,x,top+d,1,h)
        rect(tile,dye,x,top+height-d-h,1,h)
      }
    }
    rect(tile,bronze,0,3,2,11)
    rect(tile,gold,2,3,1,11)
    stamp(tile,devices[house],6,6,{w:ink})
    stamp(tile,devices[house],6,5,{w:ivory})
    flag=tile.canvas
    pennants.set(key,flag)
  }
  rect(g,ink,-1,y-2,3,-y-10)
  rect(g,gold,0,y-1,1,-y-11)
  rect(g,ivory,-1,y-2,3,2)
  g.drawImage(flag,1,y-2)
}

const clasp=['.kkkkkkk.','kwwwwwwgk','kwggggggk','kwgkkkggk','kggkkkggk',
  'kgggkgggk','kgggkggbk','.kggggbk.','..kkkkk..']
const chests=new Map<number,HTMLCanvasElement>()

// Brass straps, a dark keyhole and an arched lid distinguish the strongbox
// even without colour. Leave the trade goods peeking over the lid.
export function strongbox(g:Brush,endOn:boolean){
  const width=endOn?13:17
  let box=chests.get(width)
  if(!box){
    const tile=canvas(width,13)
    rect(tile,ink,0,2,width,11)
    rect(tile,ink,1,0,width-2,3)
    rect(tile,'#ba4c21',1,2,width-2,10)
    rect(tile,'#65243a',1,6,width-2,6)
    rect(tile,gold,2,1,width-4,2)
    for(const x of [1,width-3]){
      rect(tile,gold,x,2,2,10)
      rect(tile,light,x,2,1,4)
    }
    rect(tile,ink,1,5,width-2,2)
    rect(tile,light,1,5,width-2,1)
    rect(tile,gold,1,11,width-2,1)
    stamp(tile,clasp,(width-9)/2,3,{w:ivory,g:gold,k:ink,b:bronze})
    box=tile.canvas
    chests.set(width,box)
  }
  g.drawImage(box,endOn?-10:-15,-22)
}
