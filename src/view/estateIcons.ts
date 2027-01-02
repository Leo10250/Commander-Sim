import type { Ware } from '../game/estateRules'
import { canvas, stamp } from './art'

// The small inventory pictures are legible at a 2× integer scale.
const pictures={
  timber:['.......kkk..','.....kkwwgk.','...kkgaagwk.','.kkgaabbbgk.','kggabbbbak..','kgwwgaabk...','kgagwgbkkk..','kgagwgkwwgk.','.kwwgkgagwk.','..kkkgabgwk.','.....kgggk..','......kkk...'],
  steel:['.....kkkk...','...kkwwwwk..','.kkwggggggk.','kwgggggagagk','kgggggabbggk','.kaaaabbgak.','..kbbbgakk..','...kkakk....','.....k......'],
  fruit:['.......l..l.','.....kllkl..','....kklllk..','..kkrrkrrkk.','.krpprrrrqrk','krrwprrrrqqk','krwprrrrrqqk','krrrrrrrqqqk','krrrrrrqqxk.','.krrrqqqxk..','..kqqxxkk...','...kkkk.....'],
  glass:['.....kkk....','....kwwck...','....kwcck...','.kkkwctckk..','kwckwctkkck.','kctkwctkcck.','.ktkwctkctk.','.kckcttctk..','..ktcttttk..','...kkkkkk...'],
  storm:['......kkk...','.....kkgk...','....kpwk....','...kpwgk....','..kpwggkkk..','.kpwwwwwgk..','.kkkkpwgk...','....kpwk....','...kpwk.....','..kpgk......','..kkk.......'],
  spores:['.....kkkk...','...kklljlk..','..klwllwllk.','..kljllljlk.','..kwwwwwwwk.','...kkwjwkk..','.kk..kwk....','klwlkwwk....','kjllkwwk....','.kwk.kk.....','..k.........'],
  scale:['.....kk.....','....krrk....','..kkroorkk..','.krrooorrrk.','krrorggorrqk','kroggggoorqk','.kqorroorqk.','..kqqorrqk..','...kqqqqk...','....kxxk....','.....kk.....'],
  scrap:['.....kkkk...','...kksswwk..','.kksssddwwk.','ksssddttswwk','ksddtttswwdk','kttttswwdddk','.ktswwdddkk.','..kwwddkk...','...kdkk.....','....k.......'],
  greens:['..kk...kkk..','.kllk.kljlk.','.kljlkjjllk.','..kljlkljk..','....klk.k...','..kkkgkk....','..kgggok....','..kowoak....','...kogk.....','...kak......','....k.......'],
  hen:['.......rr...','......rrrk..','.....kwwwk..','k....kwkwgk.','kwk..kwwwgk.','kwwkkwwwwk..','.kwwppwwrk..','.kwwppwwwk..','..kpppppk...','...kkkkk....','....a.a.....','...gg.gg....'],
  egg:['.....kk.....','....kwwk....','...kwwwwk...','..kwwwwwpk..','..kwwwwwpk..','.kwwwwwwppk.','.kwwwwwwppk.','.kwwwwwppak.','..kpppppak..','...kaaaak...','....kkkk....'],
  meal:['....kkkk....','..kkwwwwkk..','.kwwgggwwwk.','kwwgwwggwwpk','kwwgggggwwpk','kwwwgggwwppk','kdppwwwwppdk','.kddppppddk.','..kddddddk..','...kkkkkk...'],
  coins:['....kkkkkk..','...kwwwgggk.','...kgaaaagk.','...kggggggk.','.kkkkkkkaak.','kwwggggkggk.','kggaaaakakk.','kggggggkk...','kbaaaagk....','kggggggk....','.kkkkkk.....'],
} satisfies Record<Ware|'greens'|'hen'|'egg'|'meal'|'coins',string[]>
const palette={k:'#0e1324',w:'#fffaf0',s:'#b4c9ff',d:'#6881bf',c:'#68e3fa',t:'#4971a5',
  g:'#ffc452',a:'#b36739',b:'#703c3c',r:'#f75357',q:'#c62b51',x:'#832152',o:'#ff852a',
  l:'#96e96a',j:'#38a362',p:'#ffe1a0'}
const tags=new Map<string,string>()
export function estateIcon(id:keyof typeof pictures){
  let tag=tags.get(id)
  if(!tag){
    const g=canvas(14,14),rows=pictures[id]
    stamp(g,rows,1,Math.floor((14-rows.length)/2),palette)
    tag='<img class="estate-icon" alt="" src="'+g.canvas.toDataURL()+'">'
    tags.set(id,tag)
  }
  return tag
}
