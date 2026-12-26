# 探秘语言模型 · 3D 交互展

**网络应用开发课程 · 第八组**　[离线展项](./探秘语言模型-3D交互展.html) · [早期演示录像](./preview/演示.mp4) · [Web 开发技术文档](./Web开发技术文档.md) · [模型交接说明](./engineering/3D资产交接.md)

“家里有番茄、鸡蛋和面条，晚饭可以做什么？” 从这个问题出发，观众可以拆开五层模型，观察一组数怎样改变，最后亲手接出不同的回答。

![五层模型展开，右侧可进入对应章节](./preview/00-模型总览.png)

## 如何体验

从仓库下载 [探秘语言模型-3D交互展.html](./探秘语言模型-3D交互展.html) 到电脑，用 Chrome 或 Edge 打开。GitHub 文件页可用 **Download raw file** 保存文件。程序、数据和主模型均已内嵌，离线展示只需这一个文件。

- **展开模型**　点首页“展开模型”后，选一层或点“从第一步开始”。也可以直接点顶部的章节。所有入口和自动导览都使用腾讯混元 Hunyuan-0.5B-Instruct 的离线实测数据。
- **查看来源**　点右侧“混元实测”能查看实验方法。编号、向量和概率在主页面直接显示。
- **拆解特写**　每层有三个讲解停靠点。可以暂停、重播、拖动进度，或点图表直接定位部件。按 Esc 返回整层。右侧“混元实测”提供数据说明。
- **自动导览**　约 64 秒，共十幕。可用左右键或时间条切换，点“自己试试”接管当前步骤。导览配有文字讲解。
- **操作模型**　拖动或用方向键旋转，双指缩放。右上角可切换全屏或关闭镜头跟随。没有 WebGL 2 时仍可用按钮和图表完成五步。

在“词元嵌入”里，先打开一张数字卡，再换两次词，就能自由探索。重复点同一个词不会计数。三维模型上的提示点会在两次比较后消失，箭头会指向“拆解特写”。看过特写回到本页，箭头就会收起。

## 五步操作

| 步骤 | 动手做 | 观察结果 |
| --- | --- | --- |
| 词元输入 | 点一个标点符号，再换成“番茄” | 顿号、逗号、问号都能触发“找到了”，对应编号为 332、270、1443。番茄的编号为 37508 |
| 词元嵌入 | 查找编号，点“固定对比”，再换词 | 灰条保留原向量，蓝橙条显示新向量的前四维 |
| 注意力机制 | 按箭头依次读开头、食材、时间和提问，再退到食材 | 未读的段落不会亮起。红色标出整体最高占比，橙色标出句中最高占比。开场提示另计 |
| 前馈网络 | 跟着箭头点展开、门控和投影 | 数字卡恢复到 1024 维，点“进入输出预测”继续 |
| 输出预测 | 在“一碗番茄”和“一道番茄”之间切换 | 接“鸡蛋”的概率分别为 85.98% 和 72.11%。可以选词、撤回或换个开头 |

## 数据与模型

**混元实测** 回放 [Hunyuan-0.5B-Instruct 的本地计算记录](./src/hunyuan/sample.json)。问句正文分为 12 个词元，模型将“做什么”编码为一个词元。对话模板另加的两个前置标记单列注意力份额。页面取第 1 个 Transformer 块的 16 个头的平均注意力，再按片段求和。前馈网络按 SiLU 门控计算，页面显示向量开头的 4 或 6 个数。

实验给原问句追加“请用一句话回答，只推荐一种，不要解释。”作为回答要求，另有 11 个词元。采集脚本将它们连同问句一起送入模型，单独记录其编号。前四步只展示问句正文，因果掩码使这些位置看不到后面的要求。输出预测页展示本轮的回答要求。

输出取经过全部 24 个块后，最后一个输入位置对下一个词元的预测。自由回答从模型生成回答格式标记后的首个正文词元开始。另外两条路径给定“可以做一碗番茄”和“可以做一道番茄”作为回答开头，用来比较下一个词元的概率。每一轮在全部 120818 个词元上做 Softmax，列出前三项与剩余概率。每条路径最多选三次，离线回放无需 API 或模型权重。

首页和自动导览使用“一碗番茄”这条路径，每轮都取实测概率最高的词元，依次为“鸡蛋”（85.98%）、“面”（53.52%）、“。”（36.44%）。换成“一道番茄”时，依次为“鸡蛋”（72.11%）、“面”（33.02%）、“。”（24.31%）。单独的句号与带换行的句号是两个词元，分开显示。手动选词保留其他分支，选到逗号仍能撤回或改选句号。早期录像和历史预览保留了开发阶段的界面。仓库内独立组件的兼容性测试仍使用原始样例，展页不会载入这套样例。

| 需要修改的内容 | 工程入口 |
| --- | --- |
| 主页面、分步教学与布局 | [App.vue](./src/App.vue) · [LessonPanel.vue](./src/exhibit/LessonPanel.vue) · [learning.css](./src/learning.css) |
| 分词、实测数据与五步联动 | [input.js](./src/hunyuan/input.js) · [sample.json](./src/hunyuan/sample.json) · [session.js](./src/hunyuan/session.js) |
| 数据采集与重放 | [capture-hunyuan.py](./tools/capture-hunyuan.py) · [数据校验](./tests/hunyuan-data.test.mjs) |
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
| `npm.cmd test` | 校验 3 份 GLB、教学数据、混元词表编号、向量、注意力、门控、生成分支及撤回 |
| `python -X utf8 tests/embedding_guide_check.py` | 检查两次换词、提示点消失、特写开关与重新进入，也覆盖无 WebGL 的界面 |
| `python -X utf8 tests/children_check.py` | 检查两种入口的提示位置、找标点与注意力反馈、减少动态效果和五种屏幕尺寸 |
| `npm.cmd run test:hunyuan` | 用现有离线版核对 12 枚键帽文字、编号、点选、五步切换与无 WebGL 模式 |
| `npm.cmd run test:browser` | 先生成离线版，再检查真实点击、触屏、断网、资源失败、十幕导览和独立宿主 |
| `npm.cmd run test:exhibit` | 使用现有离线版检查连续运镜、15 个三维高亮、图表联动及 16 种视口的布局 |
| `python -X utf8 tools/preview.py` | 生成当前网页的[实机截图](./preview/) |
| `python -X utf8 tools/record-demo.py` | 用浏览器画面生成无声 H.264 演示，需要 FFmpeg 或 `imageio-ffmpeg` |

浏览器测试和截图使用 Python 3、Playwright 与 Chrome，可用 `DEMO_CHROME` 指定 Chrome 路径。`npm.cmd run make:model` 会按参数化源码重新生成 GLB 与部件清单，手工编辑的模型请先另存。模型重建后按[交接说明](./engineering/3D资产交接.md)更新预览图和离线文件。

只复核输入模块可运行 `node --test --test-isolation=none tests/hunyuan-input.test.mjs`。要重新采集，使用本地已下载的对应模型目录，在装有 CPU 版 PyTorch 2.12.1 和 Transformers 4.57.6 的环境中运行下列命令。脚本校验权重和词表的 SHA-256，禁用网络并用 float32 执行推理。用 `--out` 指定新文件，便于与仓库中的记录对照。

```powershell
python tools/capture-hunyuan.py "D:\models\Hunyuan-0.5B-Instruct" --out "$env:TEMP\hunyuan-replay.json"
```

## 协作说明

本项目在尧思杰的 Vue 交互初版和段凯元的三维资产与视觉表达工作包上迭代，已整合 [SummerHu666](https://github.com/SummerHu666) 的 [五步引导与自主选词](https://github.com/clegghallam319-dot/language-model-3d-exhibit/commit/76c34a1b02b1f19a3190ec9f55903543d708da9e) 等三次更新。页面、模型和相关代码使用 AI 辅助设计与制作。第三方依赖说明见 [THIRD_PARTY_NOTICES.txt](./THIRD_PARTY_NOTICES.txt)。
