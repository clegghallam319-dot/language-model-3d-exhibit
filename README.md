# 探秘语言模型 · 3D 交互展（白色展厅版）

第八组 · 段凯元的 3D 资产与视觉表达工作包。基于尧思杰的 Vue 3 交互初版制作，保留原有教学数据、共享状态和独立接入方式。页面、模型及相关代码使用 AI 辅助设计和制作。

## 现场怎么演示

1. 用 Chrome 或 Edge 直接打开同目录的 [探秘语言模型-3D交互展.html](探秘语言模型-3D交互展.html)。模型和程序已内嵌，演示不需要联网或启动服务。右上角可开关运镜和切换全屏。
2. 选“自动导览”，用约 64 秒走完十幕。暂停后可以点时间条或用左右键切换。点“自己试试”保留当前选择和生成位置，进入手动模式。Esc 返回总览。导览配有文字说明，无需声音。
3. 手动体验先点“展开模型”，再点“开始探索”。左侧操作模型，右侧看讲解。第一步可随时进入下一页，其余步骤在完成操作后点右下角继续。顶部导航可以直接跳到任意一层。
4. 拖动模型可旋转。词元输入页可自由点选按键，也可点“试一试”依次查看编号。其余步骤可点“重来”重新体验。

### 五步体验

| 层级 | 试一试 | 观察结果 |
| --- | --- | --- |
| 词元输入 | 点键盘上的“和” | 原句高亮，查到编号 28 |
| 词元嵌入 | 用上一页的编号查表 | 看一行数字怎样组成向量 |
| 注意力机制 | 将阅读位置移到“面条” | 后两段占比变成零 |
| 前馈网络 | 依次展开、激活、变回四个数 | 比较激活前后的负数 |
| 输出预测 | 接一个词元，再手动继续或自动接完 | 每一轮的候选词都会更新，完成后可回看全程 |

手动任务在 `src/App.vue` 中，模型提示和拾取在 `src/exhibit/ModelViewer.vue` 中。右侧讲解在 `src/exhibit/LessonPanel.vue` 中，布局见 `src/learning.css`。原版录屏、截图及三段拆解测试对应改版前的界面。
## 准确讲解的边界

五层分别表示五个教学步骤。真实语言模型中注意力和前馈网络可以反复出现。13 个示例词元与注意力的 4 个教学片段分开编号。这里的分词、编号、向量、权重与候选均为示例，注意力权重只展示一次信息汇集。前馈以预设的逐位置向量为起点，实际计算两次线性变换和中间的 ReLU。输出按固定样例追加词元。整站没有调用在线模型。晶片、插针、触点和灯效用于定位与分层，不能据此推断真实计算机的硬件构造。弹簧触点、向量插座、汇集环、神经元底座、概率刻度、跟随标注与拆解动作由网页实时生成，Blender 和 GLB 提供基础模型。碗面用于展示回答所描述的内容。

## 工程入口

| 需要做的事 | 位置 |
| --- | --- |
| 编辑模型、查看分层时间线 | [Blender 5 工程](engineering/探秘语言模型.blend) |
| 接入模型、查尺度与节点 | [3D 资产交接](engineering/3D资产交接.md) · [完整节点清单](engineering/部件清单.json) |
| 网页使用的三份 GLB | [public/models](public/models/) |
| 修改模型尺寸、材质或碗面 | `tools/make-exhibit.mjs`、`tools/make-reference-model.mjs`、`tools/noodle.mjs` |
| 调整镜头、射线拾取、拆解、标注 | `src/exhibit/ModelViewer.vue`、`director.js`、`display.js`、`exploded.js`、`internals.js`、`studio.js` |
| 修改三段讲解、每段时长与滑杆停靠点 | `src/exhibit/dissection.js` |
| 展厅配色、横竖屏一屏布局 | `src/gallery.css`、`src/viewport.css` |
| 修改导览文案和时长 | `src/exhibit/GuidedTour.vue` |
| 修改教学数据、计算与事件 | `src/data/demo/lesson.json`、`src/state/lesson.js`、`src/state/interaction.js` |
| 接入组员平台 | `src/scenes/index.js`、`src/App.vue` 和 `tests/host.html` |

## 本地开发和验证

开发环境为 Node.js 24、Vue 3、Three.js、Vite。解压到可写目录后，在项目目录中执行下列命令。

```powershell
npm.cmd ci
npm.cmd run dev
```

- `npm.cmd run build` 生成可由静态服务器托管的 `dist/`。直接双击时请用根目录的离线文件。
- `npm.cmd run portable` 重新生成单文件 HTML。改动教学数据、界面或模型后都要重打包。为兼容本地文件打开，入口包含 Three.js 和预览图，构建时会有体积提示。
- `npm.cmd test` 校验 GLB 节点及文件摘要，再运行数据和状态测试。
- `npm.cmd run test:browser` 重新打包后运行页面、独立宿主、画布拾取、双指缩放与自动导览测试。需安装 Python、Playwright 与 Chrome，可用环境变量 `DEMO_CHROME` 指定其他 Chrome 路径。
- `npm.cmd run test:exhibit` 对已生成的单文件检查同一画布推镜、五层拆解、15 处高亮与引线端点、连续切层、暂停与接管、图表选点与前馈数据同步及 15 种视口下的滚动和按钮遮挡。
- `python -X utf8 tools/preview.py` 生成逐步截图。`python -X utf8 tools/record-demo.py` 生成无声 H.264 演示，额外需要 FFmpeg 或 `imageio-ffmpeg`。
- 使用 `npm.cmd run make:model` 会从参数化源码重新写入 GLB 和部件清单。手工改过的模型请先另存。Blender 工程和网页资产的关系见交接文档。

## 验证范围

本次改版在 Edge 无头浏览器中以 1366 × 768 走查离线版，从展开模型、完成五步到回看总览。原有浏览器测试涉及旧控件，尚未全部适配。
