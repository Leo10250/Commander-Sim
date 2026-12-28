# Chrome field layout check / 浏览器缩放与战场界面检查

[Interface targets](../archive/docs/CIVILIZATION-UI.md) · [U and P1 scenarios](../archive/docs/CIVILIZATION-TESTS.md) · [Driver](viewport.mjs) · [Measurements](viewport-probe.mjs)

Run from the repository root with Node 22.23, installed dependencies and Chrome. Give each run a fresh label. Use an unused loopback port via `VIEW_PORT` if 4430 is occupied. The driver's production build and evidence remain in `.local/ce/viewport-<label>/`. Set `BENCH_ROOT` to another checked-out game directory to compare against a frozen build. This test uses practice, no peer broker, with one disposable Chrome profile at a time. The native page-zoom setting changes only inside that profile. The script never opens a player's profile.

```sh
node bench/viewport.mjs first-look --pilot --inputs
node bench/viewport.mjs full-check --inputs --menus --strict
node bench/viewport.mjs laptop-stress --fixed-window --widths=1152,1280 --scales=125,150
node bench/viewport.mjs extended --gray --inputs --panels=works,skills,supply,mission,landmark,book
```

## What to inspect

- `--pilot` defaults to English, 1152 × 720 and 125% zoom. Without it the driver checks 1152 × 720, 1280 × 800, 1440 × 900, 1512 × 982 and 1920 × 1080 CSS px at Chrome 90%, 100%, 125% and 150%. Use `--locales=zh-CN`, `--widths=1152,1512` or `--scales=90,125` for a subset. The 100% profile uses a base scale of 1. At each native zoom, the driver sets the outer rendering surface to the nearest whole pixel for the specified CSS viewport. Check `surface`, `css` and `ratio` in each view. Device pixel ratio must match the zoom and pinch scale must stay at 1. A one-pixel CSS rounding tolerance accommodates fractional scaling.
- `--fixed-window` holds the physical rendering surface constant instead. For a 1152 × 720 surface at 150% the effective viewport is only 768 × 480 CSS px. Report this as extra small-screen stress separately.
- A fresh practice game uses 250 per side, bow, the Blood Moon drill and Hold in each zoom profile. English uses manual basic attacks and Chinese uses Auto. The game chooses its ordinary random seed. The test mutes sound via the actual toolbar and requests reduced motion. Use `--normal-motion` for a control. The initial far view uses color and the close view uses Chrome's achromatopsia emulation. `--gray` applies achromatopsia throughout. The CSS contrast check uses source colors in both cases.
- The driver sends eleven − and eleven = keys. A read-only listener on the effects canvas observes the local ring transform and waits for camera zoom to settle near 0.58 and 1.88. This relies on the opening battle having a living local character, the local silhouette being drawn last, the 10 × 13 ellipse in `effects.ts` and the zoom scale in `world.ts`. Recheck those assumptions if the renderer changes. The driver never modifies combat state. Time continues while screens are measured.
- Check the home menu, practice setup, both game zoom limits and B, its Tab group, I, Z and T. `--inputs` also presses K and W + Space while B stays open and checks guard and dash status. T is held and canceled with Esc before release. `--menus` adds the help screen. `--scale-only` limits measurements to camera extremes. `--panels` accepts a comma list of `works,skills,supply,mission,landmark,book,finds,map`. The optional V check records when there is no offer. Once M is available, `--map` adds it to the default panels. Override its expected selector with `VIEW_MAP` if needed.
- Open `summary.json` first. Each locale and scale has a JSON file with keys sent, panel-close times, visible focus, selected controls, HUD and target rectangles, text samples and links by screenshot filename. Coordinates and dimensions are CSS px. Summary counts repeat the same control in different views. A clip behind an intentional scroll container is recorded under `scroll`. A clipped primary, selected row or focused control still counts as an issue. Nine pointer samples distinguish a blocked center from a completely covered target. Measurements include the distance from the middle of the viewport and the observed fighter to nearby panel rectangles. Verify the image before classifying unusual shapes or layered panels. `--all-shots` captures each view. By default only representative views and novel geometry problems are saved. `--no-shots` skips routine captures.
- Check `issues` and `errors` first, then `review`, `textWarnings`, `smallPrimary`, `smallTarget`, `textBelow14` and `lowContrast`. Every run exits nonzero on browser or interaction errors. `--strict` also exits nonzero on geometry issues. Inspect small targets and ordinary text against 40 px, primary 44 px and body text 14 px at 720 CSS px high. The numeric contrast test covers direct text with an identifiable solid background only. Check unresolved gradients, transparency, image labels, boundaries, focus indicators and canvas traces visually. Layout measurements alone cannot establish learnability, real trackpad behavior, fairness or readability in a late battle.

## Initial M0 pilot, 27 December 2026

Windows 10.0.26300, Chrome 159.0.8154.113, Node 22.23.3, local in-progress protocol 18, prior field UI. These are scripted short practice observations. The required five-size matrix and independent player reviews are separate runs.

| Local output suffix | Procedure | Observations |
| --- | --- | --- |
| `pilot-b` | `--pilot` | 9 views at 125%, no obstructed controls. Existing B primary 33.8 px high, I button 27.3 px wide and Auto/T 31 px high. This run used a looser zoom-settling tolerance. |
| `pilot-c` | `--pilot --scales=90,150 --widths=1152,1512 --locales=zh-CN --menus` | 40 views, measured camera extremes 0.58 and 1.88, no geometry or interaction errors. Closest panel to fighter 165.2 CSS px. |
| `pilot-d` | `--pilot --fixed-window --scales=125,150` | At 922 × 576 CSS px, B overlaps the commander line and order buttons. At 768 × 480, B covers four orders and J, K and Space. I and Z are hidden. Compare `en-US-125-1152-works.png` and `en-US-150-1152-works.png`. The prior `office.css` grants B 94% height below 595 px and `field.css` hides the whole development area at ≤510 px. |
| `pilot-e` | `--pilot --scales=100 --locales=en-US,zh-CN --inputs --panels=works,skills,supply,mission,landmark,book --gray` | 22 views, both defenses observed while building, no unintended dispatch, no interaction or geometry errors. 186 of 470 repeated target samples below the size recommendations, including a 34.2 px B primary. 472 solid-background contrast samples checked, 947 unresolved. |

## 简体中文

在项目根目录执行上方命令，每次换一个输出名。默认检查五种 CSS 视口和四档 Chrome 原生网页缩放，按语言分别新建临时浏览器配置。只在本机实测 AI 练习，不读取或更改玩家的浏览器配置。额外的 `--fixed-window` 测试固定窗口物理尺寸，放大网页后可用的 CSS 视口会更小，两组结果应分开记录。

先查 `summary.json` 里的交互错误、遮挡和裁切，再结合各语言文件与截图复核。重点看主操作尺寸、键盘焦点、滚动列表中选中项、人物标记、兵力和事件提示能否同时看清。纯色背景文字可计算对比度，渐变、透明层、画布和焦点边框仍需目视检查。该工具不会替代中文盲测、真实触控板、跨网联机或后期混战验证。
