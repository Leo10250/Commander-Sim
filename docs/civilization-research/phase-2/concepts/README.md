# 概念图来源与生成说明

[看图与评审要点](../atlas.zh-CN.md) · [第二阶段总览](../README.md)

本页记录的十五张图版均用 Codex 内置 **imagegen** 生成，未用 CLI。只收录设计文档中的 PNG。源截图为本仓库[第一阶段的灰木村画面](../../images/aldric.png)。地形、建筑、旗帜和角色细节都可能随生成改变。五张个人参考图只作美术方向分析，未作为本组图片的直接编辑对象。

| 文档文件 | 输入与用途 | 应当特别留意的偏差 |
| --- | --- | --- |
| [district.png](district.png) | 当前六代街景。以 six 为参考，重新设计前景民居、路面、滨水与交通。 | 河岸、路口和桥位有漂移，末格有暮色。传送广场的箱子只表明货已到达，不代表需要排队。 |
| [six.png](six.png) | 以 field 为参考，比较六代装置的轮廓。 | 旧木屋与街沿固定，已被整街方案取代。 |
| [technology.png](technology.png) | 早期四代对照。以 field 为底稿，按技术时代比较同一条街。 | 车辆与装置表示已投入应用，士兵装备和塔冠裁剪仍待校正。 |
| [home.png](home.png) | 新作，四次回访 | 后排地标、桥的方向与门位不可用于定位。 |
| [field.png](field.png) | 编辑上面的灰木村截图，推演王都 | 改动了城门、旗和路的相对位置，移除了 UI。不可直接做遮挡测试。 |
| [realms.png](realms.png) | 编辑 field，比较两种地方分工与两种文明变体 | 水源、院墙和异形建筑占地是推演，落地要有真实位置。 |
| [river.png](river.png) | 新作，四条路线的结构对比 | 实际生成偏正面舞台视角。只取装置、轮廓与受力关系。 |
| [wall.png](wall.png) | 首稿呈现写实立面，重新以首稿与 field 为参照转为像素图。只收录重绘稿。 | 塔与墙要分开，破口的碎木还需让出实际通行宽度。 |
| [last.png](last.png) | 编辑 field，推演第五章互斥的两项行动 | 仅比较效果意图，画面中的两种选择不会同时发动。 |

原始提示词如下，最新的六组人物与环境立绘列在最前。文字中的图像目标与实际生成有差异，以[图册批注](../atlas.zh-CN.md)和[美术规范](../art-guide.zh-CN.md)为评审依据。首轮墙塔草图未作为项目交付物。

## 六种文化路线的立绘 · 内置 imagegen

[交互图册](../cultures.html) · [图版说明与偏差](../culture-art.zh-CN.md)

本轮每条路线独立生成一张六格 PNG，均为全新生成，未上传底图。下列共同提示词后接对应分支段，之间一个换行，即为完整输入。图册用浏览器显示原图不同区域，没有拆改源图。

```text
Use case: original game key art, not a screenshot. Create ONE beautifully polished, very legible SIX-panel PIXEL ART portrait series for Commander Sim. SQUARE image, EXACTLY TWO COLUMNS and THREE ROWS. Each panel is a wide horizontal 3:2 miniature illustration. All six panels occupy equal space. Edges at exactly half width, one third height, two thirds height. Hairline dark separators, no white margins. NO text, labels, numerals, logos or UI anywhere.
Every single panel includes BOTH a heroic CHARACTER PORTRAIT in the left foreground (roughly 35-40 percent of panel width, three-quarter view facing right, head to mid-torso, eyes clearly visible, expressive handsome sprite portrait, natural form, completely within that panel) AND a richly detailed lived-in town landscape taking up the other 60-65 percent with tiny townspeople doing things, a street and a working landmark. Think gorgeous collectible illustrated pixel portraits from a handcrafted high-end 2D strategy RPG. Rich, carefully controlled palette. Crisp square pixels, intentional pixel clusters, dithered shadows, stepped edges, bright rim light, expressive faces. Absolutely NO vector, no photographic paint, no 3D render. Each cell tells another chapter of the SAME civilization and the same person, keep an unmistakable facial identity. Contrasting costume silhouettes, equipment, headwear, shoulder shape and COMPLETELY NEW neighborhood and road each time. Enforce precise reading order: 1 top left 2 top right 3 middle left 4 middle right 5 bottom left 6 bottom right. No splash effects covering other cells.
```

### [工业 · 机械化](forge.png)

```text
The line of IRON AND STEAM. The protagonist in all six is the same adult woman engineer-queen, cinnamon complexion, determined brown eyes, dark auburn thick braid swept over one shoulder, a white gap in the right eyebrow, distinctive copper cog pendant. Her people love cobalt enamel and burnished copper. Strong, warm natural daylight.
1. EARLY CRAFT. Leather apron, rolled linen shirt, twine circlet, small hammer. Behind, clay charcoal forge, thatch hamlet, rough dirt lane and horses at a reed bank.
2. WATER MACHINES. Riveted kettle helmet with cobalt cloth, quilted jerkin, hand crank. Dense red tile and plaster homes, cobbled marketplace, huge wooden water wheel, stone sluice gate at river.
3. STEAM. Dark blue high-collar engineer coat, brass goggles on forehead, scarlet scarf. Giant flywheel amid red brick foundry and row houses, rail tracks, small puffing steam train hauling crates.
4. MODERN. Open hair braid, compact radio headset with mic and white-blue modern rescue jacket. Concrete flats, asphalt junction with zebra crossing, yellow rescue truck, electric station and antenna. No Victorian motifs.
5. NEAR FUTURE. Teal transparent heads-up visor and white ceramic exosuit, familiar copper pendant. Solar green apartments and elevated railway above a public promenade, tool drones deploying a field clinic.
6. SPACE AGE. A queen encased in magnificent midnight cobalt angular command armor and floating gold segmented diadem. Massive blue-lit angular gateway open to another city above a gleaming transport plaza, people and crates arrive on ground, high towers. Entire city evolved.
```

### [工业 · 外星科技](alien.png)

```text
The line of COSMIC ENGINEERING, a rational research society that studies mysterious fallen technology. The SAME original adult human male scientist commander with tawny skin, silver-white tousled short hair, dark eyes, one copper ear cuff, thoughtful look, white and turquoise. Start with found meteoric glass and reach an incredibly advanced science-fiction alien civilization. Futuristic industrial design based on hovering teal dodecahedrons, navy glass and white porcelain. No magical wizards, runes or castles, no steam smokestacks.
1. STAR FINDER. Sleeveless linen tunic, blue scarf, a lens held to one eye. Earthen road of a humble adobe settlement, part buried broken alien hull with a few sea-green hexagonal panels being excavated in a rocky hillside, old wooden tripods.
2. LENS MAKER. Quilted navy tabard, hinged bronze magnifying spectacles on forehead, jointed calipers. Tile workshops, large tilted hexagonal solar reflectors on a water pump, paved blue-gray street.
3. PRECISION ASSEMBLY. Teal work coat, leather harness, circular optical eyepiece. Low white vaulted repetition factories assembling rows of glass energy cells, blue brick industrial boulevards with pod carts and colonnades.
4. SIGNAL SCIENCE. Modern white high-collar flight suit, earpiece radio and orange-tinted visor, white laboratory flats, radio telescope array and compact magnetic trolley bus at a black asphalt junction.
5. GRAVITY SCIENCE. Sleek midnight carbon cuirass with glowing white panels, separated floating hex shoulder guards. Miraculous hovering research buildings with deep shadows beneath, saucer drones assemble mobile clinic, suspended streets.
6. FOLD SPACE. Translucent faceted crystalline exosuit, neural headband of floating pale shards. A giant floating teal triangular spatial rift revealing a far desert world; cargo cubes levitating through it. Monumental jagged floating obelisks and upside-down skyline reflected in blue glass plaza. Sleek, no decorative magic.
```

### [奥术 · 魔法](star.png)

```text
The line of STAR MAGIC. The protagonist, depicted six times, is the same adult woman archmage, warm deep brown skin, almond gold eyes, ivory-white curly afro hair in a large braided updo, three little golden astral freckles on cheek and one star earring. Sapphire, plum, amethyst, antique gold, radiant ivory. Everything must be genuine MAGIC, never industrial, no guns, never modern technology, no engines, no normal steel outfit. Advance from humble village wisdom to miraculous cosmic splendor. Arcane towns are full of life and nature.
1. HERBAL SIGILS. Simple indigo wool hood thrown back, holding a little glowing leaf talisman, earthen path and herb drying racks, thatch huts, shallow brook.
2. TIDE BINDING. Branched silver hairpin, sky-blue robe, crystal rod. A ribbed turquoise glass sluice arch raising a stream into terraces, paved pearl stone lanes, clustered tiled houses.
3. RUNE PRODUCTION. High purple pointed wizard hat with gold moons, embroidered mantle. Tall grooved carved-stone print tower stamping a series of radiant rune tiles, terracotta mosaic roads, arcaded book dealers.
4. SYMPATHETIC MIRRORS. Architectural rectangular gold headdress and fitted indigo coat, floating hand mirror. Rows of oval standing enchanted communication mirrors on ivory rooftops, violet tram gliding on a lit mosaic street, broad sapphire city.
5. LIVING SPELLS. Translucent cyan petal mantle, circlet adorned with blue fireflies. Luminous autonomous spirit foxes tending wounded under a traveling garden canopy, slender hovering islands above white terraces.
6. STELLAR TRANSIT. Regal dark nebula cloak with stars, huge crescent halo tiara. Enormous violet pointed archway through a starry sky showing a DIFFERENT snow palace through it, travelers and golden crates stepping through, floating Gothic palace skyline, pearly violet plaza. Breathtaking and legible.
```

### [奥术 · 神话](myth.png)

```text
The line of DRAGON MYTH. SAME adult male fantasy dragon steward, dark bronze skin, dark wavy shoulder-length hair, fine black moustache and beard, one amber draconic eye, small golden flame brooch. Glorious deep crimson, honey gold and volcanic slate. Everything is draconic, from the life of an egg keeper to an enthroned dragon emperor. No industrial factories or science-fiction machines. Wildlife develops as the town grows.
1. EGG KEEPER. Simple umber linen cape with rough straw headband, holds one glowing red dragon egg. Volcanic valley of round earth houses, hearths with clay incubators, dirt trail and a tiny red hatchling.
2. WING WARDEN. Scaled leather vest, crested bone half helmet, falconers glove. Cliffside sandstone rookeries, pulley lift with sail wings, adolescent red dragon helping raise a bundle above a stepped market.
3. FLAME KILNS. Strong red scale lamellar breastplate with heavy brass bracers. Fire drake breathing into an amber-lit row of sculpted ceramic kilns making standardized glazed roof shields, red glazed rowhouses, tile streets.
4. SKY COURIERS. Fitted crimson aerodynamic riding armor and winged gold ear guards, long signal trumpet. Cascading palace terraces with open-air landing towers, organized small dragon couriers carrying messages and people across an aqueduct.
5. LIVING SANCTUARY. Wide golden dragon-head pauldrons, halo of sweeping red feathers, princely cloak. Magnificent golden nurse dragon sheltering a moving camp in its outspread wings, crimson rooftop gardens and spiral temples in clouds.
6. SUN GATE. Radiant emperor with two enormous curved gold horns on his crown and starry red scales. Two immense dragons arch their necks together framing a LITERAL sunlit fiery portal showing a different snowy city, people and cargo crossing a bronze plaza, soaring golden pagodas. Convincing fantasy, no lasers.
```

### [蛮荒 · 部落](clan.png)

```text
The line of WILD CLANS, an entirely fictional high fantasy society of tusked forest folk renowned for inventiveness, learning to build a spectacular LIVING civilization. Portrait is the SAME adult emerald-green orc queen each time with dark red braided hair, two little white tusks, amber eyes, one pale diagonal cheek scar. Her people love vermilion woven patterns, jade, carven horn and lacquered wood. Forest-green and vermilion. NO factories, steel cities, electricity, rockets, modern cars, guns, or screens ever. They progress along a different path. At higher stages their own architecture and coordinated technology become genuinely vast and sophisticated, roads and homes completely change.
1. TRACKER. Simple russet cloak, red band, short spear, muddy footpath, hide shelters and hunting dogs beside river.
2. ROPE AND LEVER. Antler headband and robust braided hide armor, rope hook. Enormous counterweight log gate hoisted by a horned pack ox, plank causeway, round timber homes and woven canopies.
3. HARNESS GUILD. Protective carved hardwood pauldrons, short swept horn helmet. Organized red-awning saddle workshops assembling rows of modular harnesses, packed flagstone streets, organized caravan of armored bison with standardized crates.
4. BEACON CLANS. Red feather crest, elegant red cloak, signal horn. Tall terraced red-clay apartment compounds, a line of colossal resonating horn towers and beacon smoke, mounted couriers on broad ocher paved road.
5. ROAMING SETTLEMENT. Bright green leaf-scale shoulder cape, long red hair flowing, elaborate living bark crown. A colossal gentle four-legged moss-backed beast carrying a whole red-roof traveling infirmary, hanging vine bridges linking treetop apartments, flowers and terraces.
6. THE ROOT THRONE. Magnificent white and gold horn crown grown around ruby gems, luminous emerald living armor. Incredible city grown into mountains of living trees, sweeping gold-inlaid promenade. Giant arch of interwoven living roots and green nectar opens a window to a distant red canyon city, pack animals and people emerging instantly. No tech portal rims.
```

### [蛮荒 · 巨兽](beast.png)

```text
The line of GREAT BEASTS, a spectacular nonhuman civilization of mammoth giants who partner with ever more magnificent fauna. Every panel shows the SAME strong adult male fantastical big-cat chieftain, ANTHROPOMORPHIC snow leopard with light silver spotted fur, distinct dark mane ruff, blue eyes, chipped ear and round feline muzzle. Clear emotional face. Turquoise turquoise blue, honey amber, ivory, indigo textile. Completely organic animal-powered technology, NO cities of metal, NO tech or fantasy lasers. The animals must have accurate weight, anatomy and scale, built infrastructure grows from tiny to vast. High cool mountainous fjord setting.
1. BEAST BOND. Simple fur mantle and a blue sash, bone flute. Muddy camp of hide tents near river, young shaggy mammoth and calf, stone fire circle and tether post.
2. HEAVY LABOUR. Plaited blue headwrap, wicker shoulder guard, stout coil of rope. Mammoth turning massive timber capstan on the riverbank to power a lift, stone paths winding through stilt log houses.
3. GREAT CARAVANS. Copper-studded lamellar and a short mammoth ivory helm. Distinct workshops producing blue howdahs and standardized cargo mounts, armored mammoth caravan crossing a wide packed amber road between storehouses.
4. SONG RIDERS. Bold round blue ear guards, raised ivory resonating trumpet, turquoise braided cord suit. Mountain pass of tall shell-shaped acoustic towers, a fleet of enormous shaggy blue elk answering calls across arched bridges, tall carved sky lodge homes, busy market on wide stone promenade.
5. WALKING DISTRICTS. Dramatic swept-back amber antler headdress, indigo scaled coat and emerald beads. A gigantic tusked long-necked furry titan carries a fully inhabited terrace of blue apartment yurts and healing tents on its broad back, cliffside walkways and hanging gardens.
6. THE WORLD WHALE. Massive crescent ivory coronet and regal turquoise feather collar. Huge luminous blue spirit whale floats serenely over monumental terraced mountain city. A colossal pair of tusks forms a real rippling oval gateway across a stone plaza to a sunlit grassland city, animal pack caravans emerge directly from the opening. Distinct character, no humans in portrait.
```

## 六代的完整街区 · 当前稿

```text
Use case: stylized-concept. Redesign the attached earlier six-frame concept into a much more impressive, beautifully polished six-age comparison of an ENTIRE DISTRICT of an original 2D pixel art civilization sandbox. Keep only its 2-column by 3-row grid, colorful sophisticated pixel art and elevated top-down RPG camera. ZOOM OUT considerably so we can see a whole neighborhood of many different buildings and the entire street, with structures on BOTH sides. This is a new world painting. Remove repeating cottages, pink trees, foreground flags, lawns and staging. Nothing other than GEOGRAPHY stays the same. The entire environment transforms, including every home, sidewalk, lane, waterfront, bridge, flowerbed and background, materials, lighting and landscape! 
CRITICAL: Exactly SIX separate wide landscape scenes, two columns and three rows, on ONE square canvas, hairline dividers. Read left to right, top to bottom. No writing, no labels, no signs, no interface, no sky. In all six images the same bend of a river on the RIGHT crossed by an east-west road across the LOWER THIRD and a smaller side street arriving from bottom left. Fixed geography. A tiny dark rocky outcrop at bend. Atmospheric tactile pixel clusters, gorgeous shadows, non-isometric, overhead north up. Every image colorful and quite different. The street, its paving, waterside, public space, traffic and housing must be as important as the central landmark.
TOP LEFT 1 ANCIENT hamlet. Mostly wild golden-green meadow and scruffy weeds, muddy BROKEN narrow dirt track with separated irregular bare patches, wheel ruts and puddles, small primitive log plank footbridge, natural reeds along stream, small clusters of scattered low primitive round thatch homes, wood fences, herb garden, a simple wagon. Widespread foliage and forest. NO paving.
TOP RIGHT 2 MEDIEVAL town. Continuous broad UNEVEN LIGHT GRAY COBBLESTONE STREET through dense market spilling across both sides, brightly striped awnings and stalls, hand carts and lanterns, rows of two storey white plaster half timber townhouses with steep red and slate tile roofs and chimney stacks. Castellated gate tower, waterwheel on stone lined millrace, raised chain footbridge between stone piers. No thatch shacks.
MIDDLE LEFT 3 STEAM Industrial. Gray straight paved carriageway inset with parallel shiny rail tracks of a small red steam tram on brown brick paving, coal and iron, soot, yellow streetlamps and telegraph lines, iron truss bridge, industrial brick QUAYS, sawtooth factory and smokestacks, RED BRICK WORKERS' ROW HOUSES on BOTH sides. No wood houses, no medieval structures. Smoky amber light.
MIDDLE RIGHT 4 MODERN present-day dense city. Clearly BLACK ASPHALT two-lane streets with yellow center line, bright white zebra crossings, traffic lights, a yellow bus and cars, broad concrete sidewalks, trimmed trees in square planters, articulated concrete road bridge and orderly waterfront railing. Midrise concrete residential apartment blocks with balconies, rooftop air conditioners, glass emergency center, shops. ABSOLUTELY NO cottages, NO historical houses, NO dirt paths, NO pink trees.
BOTTOM LEFT 5 NEAR FUTURE clean solar metropolis at golden afternoon. Car-free tiled pedestrian promenade and bike lane, long curving futuristic ELEVATED white monorail viaduct crossing river above gardens, a prominent sleek white rail train. Tall rounded glass towers with sky gardens and rooftop solar panels, tiered flood terraces and lush plantings. Cyan-lit public drone ports, cargo drones. No road traffic. No old houses.
BOTTOM RIGHT 6 FAR FUTURE at blue twilight. Ultra advanced violet and gold city, towering faceted spires, luminous waterfront terraces. The central street has become a large walkable ivory TRANSPORT PLAZA with a bright purple circular standing PORTAL showing a different snowy city inside its open ring. Group of tiny people stepping through and bright GOLDEN CARGO CRATES half-way through the glowing threshold, receiving crates on the plaza. A second smaller gate. Broad footbridge over the river, no trucks, rails, highway, no medieval houses or cottages. Light reflected on the water. 
HIGHEST PRIORITY the SIX distinctly different street surfaces and adjacent residential environments, in gameplay scale, crisp and readable. Foreground fully redesigned every panel, no repetition of flags or buildings. No typography, watermarks or UI.
```

## 六代主建筑 · 前一稿

```text
Use case: stylized-concept. A professional SIX-frame pixel-art timeline contact sheet for original civilization sandbox game Commander Sim. Reimagine the reference hamlet on the bank of a narrow river across six distinct ages. CRITICAL: portrait 1:1 square sheet consisting of exactly TWO COLUMNS and THREE ROWS of wide images separated by very thin dark ink dividers. Six clearly separate same sized landscape thumbnails in reading order from top left to bottom right. No letters, numerals, captions, frames, symbols or HUD. 
The reference is for authentic colorful chunky 2D pixel art style and elevated three-quarter overhead RPG camera. No sky, no horizon, no angled isometric diamond. In every cell anchor the scene with the SAME SINGLE royal blue pennant with a small gold star planted in the foreground, old pink blossom tree and a humble timber cottage on the far left, main road left-right and a narrow river running vertically on right edge with one crossing. Keep one or two tiny pixel people in every cell for scale. Clear limited pixel clusters and strong light from upper left. Architecture in center and vehicle on the street are the stars, beautiful tactile details of materials, clear negative space. Dramatic changes of silhouette at every step and distinct shapes and functions.
TOP LEFT 1. ANCIENT. Low straw and timber hall and hand-workshop, herbalist. One horse and simple wagon on the earthen road. Small low wooden crossing.
TOP RIGHT 2. MEDIEVAL MECHANICAL. Prominent battlemented stone gatehouse with timber winches, chains and unmistakable huge tan waterwheel next to stream, a wooden drawbridge tilted UP. Two armored guards. No chimneys or steam.
MIDDLE LEFT 3. STEAM INDUSTRIAL. Enormous orange flywheel on a jagged sawtooth-roofed red-bricked factory, tall smokestacks, little steam tractor pulling identical stacked golden crates on stone cobbles. Iron truss bridge.
MIDDLE RIGHT 4. MODERN. White concrete and blue-windowed emergency dispatch center, big rooftop satellite dish, electricity lines with poles, yellow and white cargo truck on grey asphalt road.
BOTTOM LEFT 5. NEAR FUTURE. Angular white and teal autonomous robotics hub with open landing bays and robotic unloading arm. Distinct winged quadcopter drones in the air bearing gold cargo above the street. Their small shadows below. No portal.
BOTTOM RIGHT 6. FAR FUTURE. Huge midnight violet segmented standing circular portal in old stone plaza showing a DIFFERENT snow-covered walled city inside its open ring. Powerful luminous violet rim with white core, side pylons. Tiny squad of blue soldiers marching into the gateway. No cars. The old tree, banner and bridge remain intact.
All panels are the SAME game. SAME daylight. No decorative margins, no lettering.
```

## 加冕后的四个技术时代 · 初稿

```text
Use case: style-transfer. Produce one gorgeous highly readable pixel-art GAME MAP comparison sheet for an original fantasy civilization RPG. Reference 1: the same town square to reimagine across four TECHNOLOGICAL ages. Exactly four equal full-bleed landscape scenes, a precise 2 by 2 grid separated by a narrow dark line on a landscape canvas. No words, letters, numbers, symbols, health bars, interface, captions or frames. Every cell matches the input overhead 3/4 top-down north-up RPG view, fixed camera, crisp clustered pixel art, sunlight upper left, no sky, no vanishing point. Identical framing of the same east-west road with its Y fork on right, snowy pine woods top right, little pink blossom tree left of center by one modest preserved timber cottage, a freestanding royal blue banner on its own old stone base at center foreground, and tiny golden field on lower left. The SAME blue royal flag is ALREADY flying in the earliest era. Same people scale, golden cargo boxes, clear open street in every scene. Visual focus is the north side production complex and a conspicuous vehicle on the road. Architecture and transportation CHANGE COMPLETELY each step. Rich vibrant color, handcrafted square pixels. 
UPPER LEFT: ANCIENT era, newly crowned. Modest low thatched gables, timber and clay village craft workshop, hand milling stone, two workers packing herbs by hand. ONE horse with a simple golden covered wooden cart on the earthen street.
UPPER RIGHT: STEAM INDUSTRIAL era. Red brick factory with sawtooth roofs, enormous brass flywheel with iron spokes, external copper boiler and tall brick chimneys emitting gentle white puffs, neat identical yellow crates on a loading bay. A small black steam traction engine towing gold cargo on a paved cobbled street. No rail tracks.
LOWER LEFT: PRESENT MODERN era. Crisp rectangular glass and white concrete blue-window hospital block, visible blue rooftop solar panels, electrical transmission poles with wires, prominent satellite dish. Small modern delivery truck painted yellow and white on a dark gray asphalt road with white lane markings, yellow packing bins near a charging point. 
LOWER RIGHT: FAR FUTURE sci-fi era. Stunning levitating silver and indigo ring tower with a separated hovering crown, suspended gardens and glowing turquoise vertical transit beam. Autonomous winged delivery drone carrying a gold cargo crate above the street, with its detached shadow below. Same ancient little cottage and pink tree under the futuristic canopy, same old royal banner. Keep all four clearly separate. Avoid red cross logos.
```

## 旧街四次演进

```text
Use case: stylized-concept
Asset type: internal art direction plate for original fantasy simulation RPG Commander Sim. Large landscape 3:2 sheet, exactly four equal rectangular game views in a strict 2 columns x 2 rows grid with thin deep ink gutters edge to edge. NO titles, typography, lettering, numbers, game UI, icons, frames or watermarks.
Style: gorgeous finely crafted authentic pixel art for an overhead adventure game. Camera fixed at elevated three-quarter looking straight north at FRONT facades, roofs visible. Horizontal street edges parallel to the bottom edge, nothing isometric or diagonal, no horizon. Crisp stepped pixels and restrained purposeful texture clusters. Late morning sunlight from upper left, cool plum shadows to lower right, muted sage grass, cream limestone, russet timber, deep blue swallowtail banners. Tiny expressive working people ~one door high. Distinct clear silhouettes, enticing intimate lived-in details, restrained palettes. No fog, painterly strokes, depth blur or soft 3D render. Keep the main road passable and calm in every view.
Primary request: FOUR STAGES OF THE SAME TOWN SQUARE OVER GENERATIONS. A time lapse, same locations, exact same camera zoom and framing. Lock the three landmarks in EACH tile: on the left a distinctive gnarled pink blossom tree with exposed roots, in the middle an open gold dirt cart road from west to east leading to a little horizontal plank bridge over a narrow stream on the far RIGHT, and a humble wheat thatch cottage beside the tree. On the north side of the road directly centered is the civic building, expanding on the same foundations. Keep the old cottage in every panel. The same tiny blue-caped traveler stands on the south verge looking home.
Upper left: earliest settlement, very simple turf, modest straw lean-to as civic building, stacked timber, a few unpaved stepping stones, two inhabitants, tufts and a field.
Upper right: young kingdom, a half-timbered russet-roofed apothecary court has grown around the original lean-to with blue pennant, diagonal roof braces, herb trays, open cart shed and one little yellow canvas medicine wagon on the road, vegetable patch.
Lower left: formidable walled town. The recognizable central apothecary now has an added upper storey, stone arcade, paved street, two sentries, cart pulling out, matching open gatehouse at the bridge, crenellated stone ramparts with a solid lookout tower, tiled houses and courtyards behind. Retain the humble thatch and tree.
Lower right: spectacular prosperous High Kingdom. Same civic hall and gateway have become a towering intricate royal citadel of receding roofs, tiered teal slate copper spires, flying blue pennants and arcaded wings around a magnificent flowering tree. Lower old russet roofs still visible in the foundations. Busy river crossing with guards and a convoy, patterned paving, kitchen gardens. Make the progression undeniably dramatic and emotional while retaining the very same square.
```

## 王都实景推演

```text
Use case: style-transfer
Asset type: concept paint-over of a real screenshot, single landscape frame. Image 1 is the edit target, the current game at the early hamlet. Re-imagine it as the SAME PLACE after 3 hours of dedicated civic play, a gloriously evolved royal capital with a life-saving orchard and a military gate, in gorgeous disciplined high-detail pixel art.
Absolute priorities: match the input's overhead 2D RPG view. EXACT original camera, scale, straight horizonless map, aspect, north up, no vanishing point. Preserve the X Y of the existing Y-road junction, the wide horizontal lane, upper-right snowy pine forest, lower-right pink canopy, squashy pink tree by the original cottage, ripe wheat at bottom left, the huge central blue banner and its foot, blue guards and hero scale. Retain a little of the old home. For a clean design plate REMOVE ALL HUD, all lettering and bars, minimap, text labels, keycaps, button strips, black vignette and markers. Reconstruct terrain underneath them. Do not add any UI or text.
Using the same open footprints, visibly expand the little buildings north of the road into a spectacular, dense, genuinely architectural cluster of staggered timber and ivory stone civic halls and a stepped high citadel with blue-slate and oxidised teal tile roofs, golden finials, crenellations, dark violet shadow sides, bright lit southwest-facing doorways. Old timber gables still visible at base. People and a real shaded little yellow canvas-covered two-wheel medicine wagon leaving a working stable door on the existing main horizontal street heading east; a rich herb garden, medicine racks and vertical timber hoist at its loading bay. A quiet productive farm with fruit espaliers and rows of crops to the SW. Give the town a compact defensive stone curtain with one stout three-turret watchtower and a clear walkable gap on the existing road immediately east of the royal court but west of the fork. No change to the fork or street, no buildings directly on the road. Tiny blue armored soldiers on foot leaving the gate. Give each building a footprint, stair, foundation contact shade and believable side rooms. The fields and the lane need quiet open negative space for combat. No giant hero statues. No bright effects. Sun from upper left, warm bright daylight, sharp native-looking square pixel clusters as if authored on an approximately 680x400 grid and doubled. Limited vibrant palette, pleasing chunky foreground pixels, moss and edge transitions. No perspective view and absolutely NO sky.
```

## 地方分工与文明

```text
Use case: precise-object-edit
This is a design comparison of the same late-campaign town. Use input 1 as the source overhead map and EXACT pixel art style. Make a wide landscape 2 x 2 grid of 4 alternate futures of the same hamlet, thin dark borders only. In every pane lock the same map camera as input 1, width, giant single central blue banner, horizontal dirt road, distinctive PINK flowering tree and blue cottage just left of center, pine woods, Y-shaped fork on the right, golden wheat strip at bottom left and a pair of tiny pixel hero units. Keep these landmarks in precisely the same place, keep the horizontal road open, a 3/4 top-down 2D GAMEPLAY MAP view, NO SKY ever. Edit the main city's silhouette and work activity dramatically in each view. Beautiful punchy clustered pixels and a strongly readable macro silhouette. NO 3D or illustration styling, NO text, no captions, no symbols or medical crosses, NO UI.
1 Upper left — agricultural settlement. Remove palace and wall completely. Low warm gables, old water mill and timber farmstead among bountiful neat stripes of wheat, fruit trees in espalier rows, herb garden, hay cart and an open two-wheeled loading shed. A village that has mastered feeding the valley.
2 Upper right — fortified military frontier. Replace palace with a compact stone fortress keep with squat blue tiers and crimson wooden catapult, heavy continuous slate stone ramparts with a clear gate on the road, spear racks and formations of guards, training yard. 
3 Lower left — advanced Arcane civilization. Replace palace with one enchanting crescent-roofed teal and amethyst star observatory on cream limestone tiers flanked by a pair of lit, crescent-crowned arches. A delicate planted herb courtyard and two gold-cloaked healers. Indigo shadow, pale gold accents.
4 Lower right — late symbiotic Alien civilization. A gravity-defying tall black-violet crescent monolith completely replacing palace, with striking chartreuse slits and a floating separated crown fragment casting a shadow. Green light from under a small levitating cargo sled on the road, shell-like articulated curved wings shelter the tiny ancient houses. Keep the little blue banner, timber cottages and fields in daylight.
Image reads as a game designer comparing 4 actual play states side by side, no ornate frame.
```

## 渡口结构

```text
undefined
Primary request: FOUR ALTERNATE ADVANCED CIVILIZATIONS, SAME RIVER CROSSING. A concept comparison sheet, lavishly imaginative, sharply differentiated building silhouettes and palettes, in exactly matching views. Pin the composition in all four panels: an old ochre thatch hut on the left by a small coral pink fruit tree, a stream of blue water running vertically just RIGHT OF CENTER with a wide horizontal straight east-west crossing in the lower middle. The same small yellow-covered medicine cart and its little blue-cloaked handler on the left approach, an injured traveler on the right bank, and a unique towering public works structure on the north bank next to the crossing. Each civilization genuinely moves the wagon across differently. Hard square pixel clusters, no white margins.
Top left — INDUSTRIAL engineering. A red bricked steam crane with tall iconic triangular ochre truss arm, rivets, pulley chain and twin stubby red chimneys lowers a metal bridge span onto massive stone piers. Deck plates and clouds of white steam.
Top right — ARCANE. Exquisite alabaster and indigo stepped observatory spires crowned by a slender golden crescent hold twin archways on opposite banks. Segmented luminous blue paving stones floating across the water between them like a magical causeway, fine gold detailing. Calm air, sharp masonry.
Bottom left — BEAST CLANS. A living giant moss-backed horned turtle ferries the wagon, rope-lashed broad wooden deck on its back. Behind is an enormous round rust hide and timber hall with two sweeping curving antler braces. Amber hides, moss and red-orange banners.
Bottom right — ALIEN. Hero structure is a floating tiered black-violet segmented crescent dock over the same ancient stone footings. Bright chartreuse seams; a small open levitating cargo sled has lifted the cart above the river, with its detached shadow visible below. A few alien attendants. Distinctively organic alien geometry and prongs, no modern skyscrapers.
```

## 墙塔初稿，仅记录提示词

```text
undefined
Primary request: 4 detailed CLOSE-UP studies of the exact same east-facing fort gate and archery tower, fixed crop and scale so differences are immediately legible. Show the same short north-south run of fieldstone wall, interrupted by a square timber gatehouse with a clear open horizontal path through it in the lower third. On the left above the road is the featured defensive watchtower whose footing stays in exactly the same place. A pink cherry tree at far left, ochre dirt path, green grass margins, sparse wildflowers. Single subject and its gate read boldly even at thumbnail, no city skyline or extra towers. The crenellated wall to the right of the tower above the road is materially separate from the tower. No panels within panels.
Top left: inexpensive thin square timber lookout on four thick wooden posts, diagonal braces, red pitched shingle lookout roof, minimal palisade, archer.
Top right: permanant upgrade IN PLACE to a formidable volley tower with cut limestone base, central red peaked turret and two smaller flanking octagonal red-roofed bolt platforms on stout timber corbels, two visible giant crossbows facing the viewer, blue small banners. Sturdy complete crenellated wall running north above the normal gate.
Bottom left: same upgraded red triple-roof tower fully intact. On the RIGHT immediately next to it a single wall segment above the road is completely knocked down opening a SECOND REAL passable gap with a path through it. Broken timbers, blackened stone stubs, scattered chunks, a raider approaching the gap. No fire, no gore, gate still intact.
Bottom right: the same upgraded triple-roof volley tower fully intact. The formerly collapsed section has been repaired in pale new masonry with a visible old-to-new seam, wood tie beams and blue pennant. Normal open gate remains as before. A stoneworker with a handcart is departing on the path.
```

## 墙塔重绘

```text
Use case: style-transfer
Input 1 is the composition and structural reference of the 2x2 sequence to re-create. Input 2 is the REQUIRED art style reference and gameplay camera. REDRAW every panel of image 1 in the same authentic chunky pixel-art game art style, map scale and 3/4 overhead camera as image 2. Remove all sky and horizon completely. Solid pixel art 2D map. Visible overhead grass field fills every edge around it, like the grass in input 2. NO photorealism. NO naturalistic painting. NO 3D. Clearly visible sharp square chunky pixels. Classic limited color pixel art with dark purple outlines, warm stone highlights, cool slate shadow tones, blue tile roofs.
Preserve the useful sequence: a simple one-roof wooden lookout left of a wide stone gate in the top left panel. A much more imposing three-blue-roofed tower with double timber side shooting decks in its place in top right panel. A breach in the wall BETWEEN that three-roof tower and the intact gate in bottom left. A restored, lighter stone wall with old wooden ties in bottom right next to the same tower and gate. All four panes have identical gates at the right of center, on an uninterrupted vertical road, in a perfectly horizontal stretch of stone wall. In all 4 the tower stands slightly behind and apart from that wall. The camera in each shows a small group of tiny guards for scale on the map waving blue pennants. No elaborate city background, no UI, text, drafts, guide lines, or labels. Precisely two columns of two, all 4 wide panels the exact same size. Landscape aspect.
```

## 终局选择

```text
Use case: stylized-concept
Make an unforgettable late-game PLAYABLE overhead pixel-art RPG strategy battle design plate, wide landscape diptych split into EXACTLY two equal side-by-side panels separated by just a very narrow ink-blue vertical divider. No UI, no text, no health bars, no numbers, no lettering. Image 1 is the exact combat camera, scale, town layout and pixel style reference for the LEFT and a style reference for the RIGHT. Match its bright strongly clustered PIXEL ART ground and tiny blue soldiers. NO horizon, sky or perspective. Both views look down onto the game terrain.
Two ALTERNATIVE consequences of a single magical decision during a war, shown in sync at a violet late afternoon, readable shadows, luminous warm window lights.
LEFT image: at the same royal town, central blue banner, little timber homes, diagonal road fork, pink blossom tree by the blue and ivory citadel as in reference. The ancient pink tree has awakened, its trunk forming enormous golden living ROOTS tipped with pink blossoms braided into a protective arch and shield-like lattice over a short stretch of road. A real convoy of three golden canvas wagons with tiny villagers and soldiers evacuates through the arch heading right on the road. Luminous embers bounce off outer edge of roots. Retain an open path in the middle and clear human silhouettes. 
RIGHT image: far from the town, another battlefield on a charred pine forest road near a river. The same glowing golden roots erupt out of the ground binding the legs and arms of ONE gigantic advancing hulking dark basalt stone golem with glowing orange cracks and a broken crown, a sharp readable pose struggling against the roots, shower of the same distinct pink flower petals everywhere around its bound ankles. Tiny recognizable blue shield infantry and a little blue caped hero, roughly one tenth of the golem size, are charging past it toward a sinister dark purple alien gate beyond. No casualties, no gore. Clear silhouettes. Root motifs and palette link the two choices. Keep the characters at pixel game scale, give the giant and tree huge scale in comparison, sharp stepped edges, 2x pixels, no painterly blur.
```
