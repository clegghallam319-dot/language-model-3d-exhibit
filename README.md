# 探秘语言模型 · 3D 交互展

**网络应用开发课程 · 第八组**　[离线展项](./探秘语言模型-3D交互展.html) · [观看演示](./preview/演示.mp4) · [Web 开发技术文档](./Web开发技术文档.md) · [模型交接说明](./engineering/3D资产交接.md)

“家里有番茄、鸡蛋和面条，晚饭可以做什么？” 从这个问题出发，观众可以拆开五层模型，观察一组数怎样改变，最后亲手接出不同的回答。

![五层模型展开，右侧可进入对应章节](./preview/00-模型总览.png)

## 如何体验

从仓库下载 [探秘语言模型-3D交互展.html](./探秘语言模型-3D交互展.html) 到电脑，用 Chrome 或 Edge 打开。GitHub 文件页可用 **Download raw file** 保存文件。程序、数据和主模型均已内嵌，离线展示只需这一个文件。

- **自由探索**　点“展开模型”，再点任意一层或“开始探索”。顶栏可以跳转。拉动总览下方的滑杆可观察五层拆合。
- **拆解特写**　每层有三个讲解停靠点。可以暂停、重播、拖动进度，或点图表直接定位部件。按 Esc 返回整层。“深入了解”提供类比、公式和数据说明。
- **自动导览**　约 64 秒，共十幕。可用左右键或时间条切换，点“自己试试”接管当前步骤。导览配有文字讲解。
- **操作模型**　拖动或用方向键旋转，双指缩放。右上角可切换全屏或关闭镜头跟随。没有 WebGL 2 时仍可用按钮和图表完成五步。

## 值得试的五个操作

| 步骤 | 动手做 | 观察结果 |
| --- | --- | --- |
| [词元输入](./preview/01-特写-词元位置.png) | 点「鸡蛋」，再点顿号 | 编号用来查表，位置从 0 开始计数，标点也有自己的编号 |
| [词元嵌入](./preview/02-向量对比.png) | 展开「鸡蛋」的向量，点“固定对比”，再选「番茄」 | 灰色柱保留上一组数，蓝橙柱随当前词元变化 |
| [注意力机制](./preview/03-权重定位.png) | 点“提问”行的“食材 45%”，再退回食材一行 | 镜头指向对应来源。退回时，未读部分被遮住，连线从四条变为两条 |
| [前馈网络](./preview/04-特写-ReLU.png) | 选「番茄」，点展开行的第二个数 | 观察 ReLU 将负数置零。点“深入了解”可复算乘加过程 |
| [输出预测](./preview/05-分支与回看.png) | 先选「可以 → 做 → 一」，调温度或按概率抽取。完成后点生成路径中的词元重新选择 | 「碗」能接出番茄鸡蛋面，「道」能接出番茄炒蛋。回看会保留你选出的句子和菜品示意 |

![向量值与三维部件联动](./preview/02-特写-向量读数.png)

## 数据与模型

分词、编号、向量、注意力权重和候选词是离线教学示例。网页实际计算前馈网络的两次线性变换和 ReLU，并根据温度重算候选分布、执行抽样。每个步骤展示一种原理，当前未接入在线大模型。真实 Transformer 会重复堆叠注意力与前馈模块。晶片、弹簧、触点和餐盘是为讲解设计的视觉比喻。

| 需要修改的内容 | 工程入口 |
| --- | --- |
| 主页面、分步教学与布局 | [App.vue](./src/App.vue) · [LessonPanel.vue](./src/exhibit/LessonPanel.vue) · [learning.css](./src/learning.css) |
| 共享状态、教学数据 | [interaction.js](./src/state/interaction.js) · [lesson.json](./src/data/demo/lesson.json) · [lesson.js](./src/state/lesson.js) |
| 回答分支、温度、抽样 | [continuations.js](./src/state/continuations.js) · [probability.js](./src/state/probability.js) |
| 三维模型与可编辑源文件 | [三份 GLB](./public/models/) · [Blender 工程](./engineering/探秘语言模型.blend) · [部件清单](./engineering/部件清单.json) |
| 相机、拾取、部件动画 | [ModelViewer.vue](./src/exhibit/ModelViewer.vue) · [director.js](./src/exhibit/director.js) · [display.js](./src/exhibit/display.js) · [internals.js](./src/exhibit/internals.js) |
| 讲解与自动导览 | [dissection.js](./src/exhibit/dissection.js) · [GuidedTour.vue](./src/exhibit/GuidedTour.vue) |
| 独立组件接入 | [公开接口](./src/scenes/index.js) · [宿主示例](./tests/host.html) |

## 开发和验收

使用 Node.js 24。以下命令适用于 Windows PowerShell。

```powershell
npm.cmd ci
npm.cmd run dev
```

| 命令 | 用途 |
| --- | --- |
| `npm.cmd run build` | 生成用于静态服务器的 `dist/`，部署时保留 `models/` 目录 |
| `npm.cmd run portable` | 重新构建并生成根目录的单文件 HTML |
| `npm.cmd test` | 校验 3 份 GLB、教学数据、生成分支、温度与选词历史 |
| `npm.cmd run test:browser` | 先生成离线版，再检查真实点击、触屏、断网、资源失败、十幕导览和独立宿主 |
| `npm.cmd run test:exhibit` | 使用现有离线版检查连续运镜、15 个三维高亮、图表联动及 16 种视口的布局 |
| `python -X utf8 tools/preview.py` | 生成当前网页的[实机截图](./preview/) |
| `python -X utf8 tools/record-demo.py` | 用浏览器画面生成无声 H.264 演示，需要 FFmpeg 或 `imageio-ffmpeg` |

浏览器测试和截图使用 Python 3、Playwright 与 Chrome，可用 `DEMO_CHROME` 指定 Chrome 路径。`npm.cmd run make:model` 会按参数化源码重新生成 GLB 与部件清单，手工编辑的模型请先另存。模型重建后按[交接说明](./engineering/3D资产交接.md)更新预览图和离线文件。

## 协作说明

本项目在尧思杰的 Vue 交互初版和段凯元的三维资产与视觉表达工作包上迭代，已整合 [SummerHu666](https://github.com/SummerHu666) 的 [五步引导与自主选词](https://github.com/clegghallam319-dot/language-model-3d-exhibit/commit/76c34a1b02b1f19a3190ec9f55903543d708da9e) 等三次更新。页面、模型和相关代码使用 AI 辅助设计与制作。第三方依赖说明见 [THIRD_PARTY_NOTICES.txt](./THIRD_PARTY_NOTICES.txt)。
