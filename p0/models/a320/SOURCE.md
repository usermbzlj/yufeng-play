# P0 预览素材来源与修改说明

本目录下的 A320 驾驶舱模型来自 [radebit/flight-simulator](https://github.com/radebit/flight-simulator) 的 `public/models/a320/cockpit.glb`，该模型由 [FlightGear A320-family](https://github.com/legoboyvdlp/A320-family)（固定在提交 `fec1ecba767c8fffd145337b27012e89c01e3ade`）的 AC3D 几何和贴图转换而来。

- 版权与许可见 `NOTICE.txt`、`LICENSE.txt`：模型资产采用 GNU GPL version 2。
- 本页使用的 `cockpit-opt.glb` 是 `cockpit.glb` 的优化版本，修改方式：使用 glTF Transform 4.5.1 执行 `optimize`（`--join true --palette true --prune true --texture-compress webp --texture-size 1024 --simplify false --compress false`），把 1223 个独立网格合为 29 个网格，并把贴图转成 1024 的 WebP；没有改变几何形状和材质外观的意图。它只用于 P0 架构与素材对比样机，不是正式游戏模型。
- 上游模型与转换脚本可从上述仓库获取，完整 GPL-2.0 许可证文本随本目录提供。
- 环境 HDRI：`kloofendal_48d_partly_cloudy_puresky_1k.hdr`，来自 [Poly Haven](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)，CC0。
- 页面与渲染代码：御风 P0 实验代码（Three.js r188，PlayCanvas 2.24.3），不是正式御风游戏代码。
