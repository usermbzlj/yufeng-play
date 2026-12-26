# P0 预览素材来源与修改说明

本目录下的 A320 驾驶舱模型来自 [radebit/flight-simulator](https://github.com/radebit/flight-simulator) 的 `public/models/a320/cockpit.glb`，该模型由 [FlightGear A320-family](https://github.com/legoboyvdlp/A320-family)（固定在提交 `fec1ecba767c8fffd145337b27012e89c01e3ade`）的 AC3D 几何和贴图转换而来。

- 版权与许可见 `NOTICE.txt`、`LICENSE.txt`：模型资产采用 GNU GPL version 2。
- 为保留驾驶舱可交互性，模型被拆成两份：
  - `cockpit-static-hd.glb` / `cockpit-static-mobile.glb`：去掉 39 个独立屏幕与操纵件后，其余静态几何用 glTF Transform 4.5.1 合批（25 个网格，约 437k 三角形）。`hd` 档恢复 4K `fd_glare.png`（刻字材质改连续透明 BLEND）并把 `fd_main/fd_buttons/fd_other/Pedestal_low/fd_leather` 恢复到 2K PNG；`mobile` 档用 2K 标字（遮光板刻字仍为连续透明）。
  - 2026-12-26：两档的大贴图由 PNG 改存 WebP（按键灯字用无损，其余质量 93），几何不变，体积减到 11 MB / 9.6 MB；顶板指示灯和扳钮由 `src/view/three/a320Overhead.ts` 在运行时驱动。
  - `cockpit-interactive.glb`：保留 42 个命名节点（9 块主屏幕、主仪表面、侧杆、起落架/襟翼手柄、推力手柄、脚蹬、警告按钮等）；只保留这些节点所需几何与材质，贴图压到 1024 WebP，约 1.3 MB。运行时屏幕材质被替换为独立 CanvasTexture。
- 2026-12-26：上游转换时把带孔的面板切成了扇形，三角面盖住按钮和扳钮座；三份模型都用 `scripts/assets/fix_fans.mjs` 按真实轮廓重新切过（259 + 6 片），平板的法线拉平。
- 与旧版 `cockpit-opt.glb`（29 网格）相比，修订版没有让可交互部件混入合批：原来的总三角形数仍是 **438,982**；两份模型合计 25+42=67 个网格。
- 原始 `cockpit.glb` 的 1K 标字在白字边缘出现 MASK 硬裁切粘连（见 `REVISION.md`），因此不能简单用单档 1K WebP 上线；两档贴图是当前样机的取舍，KTX2/Basis 和更细的 LOD 留待 P1。
- 上游模型与转换脚本可从上述仓库获取，完整 GPL-2.0 许可证文本随本目录提供。脚本见 `proto/scripts/build_interactive_split.mjs` 与 `proto/scripts/build_cockpit_variants.mjs`。
- 环境 HDRI：`（不再分发未使用的程序化环境 HDRI）`，来自 [Poly Haven](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)，CC0。
- 页面与渲染代码：御风 P0 实验代码（Three.js r188，PlayCanvas 2.24.3），不是正式御风游戏代码。


## 修改材料与随附源码（GPL-2.0）
- `source/build_interactive_split.mjs`、`source/build_cockpit_variants.mjs`：把 FlightGear 静态 GLB 拆成 25 个静态网格 + 42 个交互节点、生成 3 档贴图变体的脚本。
- `source/model-layout.json`：交互件轴心/轴与屏幕定义参考。
- `LICENSE.txt`、`NOTICE.txt`：GPL-2.0 全文与上游修改说明。
- 运行期修改见 `src/view/three/a320Cockpit.ts`（动态屏幕、点击命中、灯光、Meshopt 解码）与 `src/view/three/aircraftScene.ts`。
- `scripts/assets/fix_labels.mjs`：在 `fix_fans.mjs` 之后运行，改正写错的标牌（L TK PUMPS、货舱灭火 AFT）、挪开被按钮挡住的字、去掉护盖中间压字的细条、灭火手柄改白字。
