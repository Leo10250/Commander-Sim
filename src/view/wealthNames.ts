import type { Good } from '../game/wealth'
import {say} from '../i18n'
const goods:Record<Good,[string,string,string]>={
  fruit:['Moonfruit','月果','#ff7971'],steel:['Sunsteel','日钢','#ffc953'],
  glass:['Frostglass','霜晶','#70edff'],spores:['Glowspores','荧光孢子','#8bf3a1'],
  storm:['Thunderstone','雷石','#d9a1ff'],timber:['Heartwood','心木','#e3a168'],
  scale:['Drake scales','龙鳞','#ff864f'],scrap:['Star metal','星铁','#a1bcfc'],
  quiver:['Winterglass arrows','冰川箭袋','#76faff']
}
export const goodName=(id:Good)=>say(goods[id][0],goods[id][1])
export const goodColor=(id:Good)=>goods[id][2]
