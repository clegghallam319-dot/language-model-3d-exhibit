# 《探秘语言模型》Web 开发技术文档

**网络应用开发课程 · 第八组**　｜　白色展厅版　｜　2026 年 12 月 15 日

[打开离线网页](./探秘语言模型-3D交互展.html) · [查看模型总览](./preview/00-模型总览.png) · [观看交互录屏](./preview/演示.mp4) · [查看运行说明](./README.md)

这个网页围绕“家里有番茄、鸡蛋和面条，晚饭可以做什么？”展开。观众可以拆开五层模型，点选词元、观察数值变化，再逐步拼出回答。本文按实际页面说明每个功能用了哪些 Web 技术，以及一次操作如何同时改变文字、图表和三维画面。

**实现范围**　当前版本是浏览器端单页应用。Vue 负责页面与交互状态，Three.js 负责三维渲染，教学数据随前端一起发布。运行时无需业务后端、数据库或在线大模型服务。五个场景之间共享选择和进度，其中前馈网络执行数值运算，其余环节使用预设教学数据。第五节给出了具体的数据边界。

## 1. 功能与技术速查

### 1.1 常见技术和文件后缀

以点击“鸡蛋”卡片为例，**HTML** 提供按钮，**CSS** 决定按钮的外观，**JavaScript** 处理点击并记录选择，**Vue** 根据选择更新原文高亮和编号，**Three.js** 让对应的三维卡片抬起。

| 技术或后缀 | 简要说明 | 本项目中的例子 |
| --- | --- | --- |
| HTML（`.html`） | 超文本标记语言，描述网页的内容和结构 | `index.html` 提供页面入口和应用挂载点 |
| CSS（`.css`） | 层叠样式表，控制颜色、字体、布局和动画 | `viewport.css` 让页面适应电脑和手机屏幕 |
| JavaScript（JS，`.js`） | 编程语言，负责处理事件、计算数据和控制页面行为 | `interaction.js` 记录选中项和播放进度 |
| Vue（`.vue`） | 基于 JavaScript 的前端框架。一个 `.vue` 文件可以把界面模板、交互逻辑和样式写成一个可复用的组件 | `VectorBars.vue` 在嵌入和前馈两个场景中展示数值彩条 |
| JavaScript 模块（`.mjs`） | `.mjs` 是 JavaScript 文件的后缀，明确告诉 Node.js 按 ES 模块方式加载，可用 `import` 和 `export` 引入和导出代码 | `make-portable.mjs` 把网页和模型打包成离线 HTML |
| JSON（`.json`） | 用文本保存和交换结构化数据的格式 | `lesson.json` 保存词元、向量和候选概率 |
| Three.js 与 WebGL 2 | Three.js 是 JavaScript 三维图形库，WebGL 2 是浏览器提供的图形绘制接口 | `ModelViewer.vue` 用它们展示五层模型、控制镜头和高亮部件 |
| Node.js 与 Vite | Node.js 让 JavaScript 在浏览器外运行。Vite 是前端开发和构建工具 | 开发时启动本地网站，交付时生成 `dist/` 目录 |

**为什么项目里同时有 `.js` 和 `.mjs`？** 两者都写 JavaScript。本项目在 [package.json](./package.json) 中设置了 `"type": "module"`，所以 Node.js 也会把项目里的 `.js` 文件按 ES 模块加载。`.mjs` 通过后缀直接表明这一点，不依赖该配置。

### 1.2 各功能使用的技术与源码入口

| 网页功能 | 主要技术 | 实现入口 |
| --- | --- | --- |
| 首页、五步导航、帮助与全屏 | HTML 语义标签、Vue 条件渲染、原生 `<dialog>`、Fullscreen API | [App.vue](./src/App.vue) |
| 问句高亮、章节切换、选择与进度 | Vue 组合式 API、`reactive`、`computed`、统一事件处理 | [interaction.js](./src/state/interaction.js) |
| 词元卡片 | HTML 按钮、Three.js 模型克隆、射线拾取 | [TokenModel.vue](./src/scenes/TokenModel.vue) |
| 嵌入查表与数值图 | JSON 数据索引、Vue 列表渲染、CSS 动态高度 | [EmbeddingScene.vue](./src/scenes/EmbeddingScene.vue) · [VectorBars.vue](./src/scenes/VectorBars.vue) |
| 注意力连线和后文遮罩 | SVG 贝塞尔曲线、CSS 动画、三维曲线管道 | [AttentionGraph.vue](./src/scenes/AttentionGraph.vue) · [display.js](./src/exhibit/display.js) |
| 前馈计算与节点对比 | JavaScript 数组运算、ReLU、组件通信 | [lesson.js](./src/state/lesson.js) · [FeedForwardScene.vue](./src/scenes/FeedForwardScene.vue) |
| 候选概率、逐步生成与回看 | 计算属性、数组切片、定时器、时间轴按钮 | [OutputScene.vue](./src/scenes/OutputScene.vue) · [PlaybackBar.vue](./src/scenes/PlaybackBar.vue) |
| 五层拆合、镜头跟随、部件高亮 | Three.js、WebGL 2、坐标投影、逐帧动画 | [ModelViewer.vue](./src/exhibit/ModelViewer.vue) · [director.js](./src/exhibit/director.js) |
| 自动导览与分段讲解 | 场景配置、浏览器计时、Vue 侦听器 | [GuidedTour.vue](./src/exhibit/GuidedTour.vue) · [dissection.js](./src/exhibit/dissection.js) |
| 桌面一屏布局与触屏适配 | CSS Grid、Flexbox、媒体查询、容器查询、Pointer Events | [viewport.css](./src/viewport.css) · [scenes.css](./src/scenes/scenes.css) |
| 静态网站与离线单文件 | Vite、Node.js 文件处理、Base64、GLTFLoader | [vite.config.js](./vite.config.js) · [make-portable.mjs](./tools/make-portable.mjs) |

[package.json](./package.json) 中锁定的运行依赖为 Vue **3.5.45** 和 Three.js **0.180.0**。开发与构建使用 Vite **7.3.8** 和 `@vitejs/plugin-vue` **6.0.8**。Node.js 用于开发、构建、资产处理和测试。观众打开离线展项时只需要浏览器。

## 2. 页面怎样组织

### 2.1 从 HTML 入口到 Vue 组件

[前端入口 index.html](./index.html) 声明中文语言、UTF-8 编码和移动端视口，提供 `<div id="app">` 挂载点。浏览器通过 `<script type="module">` 加载 [main.js](./src/main.js)，执行 `createApp(App).mount('#app')`。Vite 的 Vue 插件负责把 `.vue` 单文件组件编译成浏览器可运行的模块。

页面按功能拆分组件。下图表示用户看到的布局关系，同一时刻只显示当前模式。

```text
App.vue
├─ 公共区        品牌、章节导航、运镜开关、操作指南、全屏
├─ 模型总览      晚饭问答、探索入口、五层模型和标注
├─ 自由探索      InteractionView
│  ├─ 原提问     可点选的文字片段与“重来”按钮
│  ├─ 模型区     ModelViewer、拆解滑杆、三段讲解
│  ├─ 教学面板   当前步骤的卡片、图表或生成结果
│  └─ 翻页区     上一步、进度点、下一步
└─ 自动导览      GuidedTour、导览用 ModelViewer、时间线
```

- **站内导航。** `App.vue` 根据 `stepId` 和 `touring` 切换总览、教学和导览区域。点击导航时，`navigate()` 先记录镜头状态，再派发 `set-step`。等 `nextTick()` 完成 DOM 更新后，页面把键盘焦点移到章节标题。章节由内存状态控制，当前版本没有为每一步设置独立 URL。
- **组件复用。** [InteractionView.vue](./src/scenes/InteractionView.vue) 通过属性接收交互对象，通过 `navigate`、`reset` 事件通知外层，并提供 `model` 和 `pager` 两个具名插槽。外层负责模型布局和翻页，教学组件集中处理卡片、数值及说明。[独立宿主页](./tests/host.html) 演示了怎样使用 [公共导出接口](./src/scenes/index.js) 替换模型并接入自定义控件。
- **保持镜头连续。** 自由探索中，Vue 的 `<Teleport defer>` 把同一个主查看器移动到总览或详情容器。切换布局时可以保留原来的 WebGL 画布、模型和相机。自动导览单独挂载查看器，沿用同一个教学交互对象。

### 2.2 为什么点一处，其他地方也会更新

`createInteraction(lesson, { interval: 2600 })` 在应用入口创建共享状态。内部用 `reactive` 保存当前值，向组件提供 `readonly` 视图。组件通过 `dispatch(type, payload)` 提交操作，`computed` 根据最新状态计算页面所需的数据。

| 状态字段 | 含义 | 用它更新的内容 |
| --- | --- | --- |
| `stepId` | 当前章节 | 顶部导航、场景组件、三维层级 |
| `selectedItemId` | 选中的词元或注意力片段 | 原文高亮、选中材质、查表结果或权重 |
| `vectorExpanded` | 嵌入向量是否展开 | 二维彩条和三维向量切片 |
| `stageIndex` | 前馈运算阶段，范围 0～3 | 输入、展开、激活、投影 |
| `generationIndex` | 已接入回答的词元数，当前范围 0～8 | 时间轴、已生成文字、下一轮候选 |
| `isPlaying` | 前馈或输出面板是否自动播放 | 播放按钮、下一步计时 |

**实例一　选中“鸡蛋”后进入嵌入层**

1. 点击原文或词元卡片，组件派发 `dispatch('select-item', 'token-04')`。点击三维键帽时，拾取程序也能找到相同的条目标识。
2. `splitQuestion()` 按 `start = 6`、`end = 8` 截取“鸡蛋”，Vue 用 `<mark>` 高亮原文。详情区同时显示词表编号 `109` 和序列位置 `4`。位置从 0 开始，所以它是第 5 个词元。
3. 切到嵌入层时，`lastTokenId` 保留这次选中的条目。`vector` 用编号 `109` 查询嵌入表，得到 `[0.72, -0.31, 0.47, -0.09]`。二维彩条和三维柱体使用同一行数据。

这里的三个字段各有用途。`itemId` 标识本次出现的条目，`tokenId` 用于查词表，`position` 记录先后顺序。这样即使同一个词出现两次，也可以分别定位。

## 3. 五个教学场景的实现

### 3.1 词元输入 · 让三维卡片与网页按钮对齐

`TokenModel.vue` 使用 `v-for` 生成 13 个原生按钮，按钮承载文字、编号和位置。[model.js](./src/scenes/model.js) 中的 `buildCards()` 克隆卡片模板，复用几何体和材质。`ResizeObserver` 监听容器尺寸，`getBoundingClientRect()` 读取每个按钮的实际位置，正交相机将卡片对齐到按钮下方。

选中时，程序只替换该卡片的表面材质，并用 `requestAnimationFrame` 做抬升动画。键盘操作可通过按钮的 `data-item-id` 选中条目。即使浏览器无法创建三维画布，文字按钮仍然可用。[查看词元拆分](./preview/01-词元拆分.png)

### 3.2 词元嵌入 · 同一组数值的两种表示

`EmbeddingScene.vue` 按词表编号查找向量。`VectorBars.vue` 将 `Math.abs(v) / scale` 映射为彩条高度，由 CSS 将正值画在零线上方、负值画在下方，零值显示为点。三维场景中的 `showEmbedding()` 把对应一列抬起并旋转，使四个分量的阅读顺序与面板一致。点击彩条可以将镜头对准那根柱子的端面。[查看向量读数](./preview/02-特写-向量读数.png)

### 3.3 注意力机制 · 用一份数据绘制两套连线

教学页将原问句归成 4 个片段。`attentionSources` 查出当前位置的预设权重，用 `index > target` 标记后文。选中“番茄、鸡蛋和面条”时，权重依次为 **40%、60%、0%、0%**，后两个片段显示遮罩。

- **二维面板**用 SVG `<path>` 绘制三次贝塞尔曲线，线宽随权重改变。程序从 `attention.glb` 读取横向锚点，并通过 CSS 虚线动画表现信息流。遮罩项和零权重项不生成连线。
- **三维场景**用 `CubicBezierCurve3` 和 `TubeGeometry` 建立弧形管道，按权重控制粗细和圆弧长度，让光点沿曲线移动。自动讲解强调最大权重，手动选段时可查看该片段自身的权重。

[查看完整连线](./preview/03-信息汇集.png) · [查看因果遮罩](./preview/03-因果遮罩.png)

### 3.4 前馈网络 · 在浏览器中计算并追踪数值

[前馈函数](./src/state/lesson.js) 用 `map` 遍历权重矩阵的行，用 `reduce` 做乘加并计入偏置。下面是工程中的计算代码。

```js
export function feedForward(ffn, position) {
  const input = ffn.contextByPosition[position]
  const expanded = linear(input, ffn.expand)
  const activated = expanded.map(x => Math.max(0, x))
  return [input, expanded, activated, linear(activated, ffn.project)]
}
```

**实例二　查看“番茄”的第 2 个数**　输入向量有 4 个分量，第一次线性变换得到 6 个分量。点击“激活”阶段第 2 根彩条，模型同时圈出对应的两个节点并画出箭头，显示 `−1.01 → 0.00`。改点第 3 根，可以看到 `0.84 → 0.84`。最后一次线性变换将 6 个分量投影回 4 个分量。面板按两位小数显示计算结果。

![前馈网络中同一分量的图表选中、箭头和数值标注](./preview/04-特写-ReLU.png)

### 3.5 输出预测 · 区分比较候选和推进回答

`OutputScene.vue` 读取 `output.frames`。第一轮的三个候选是“可以”64%、“建议”24%、“不妨”12%。候选列表用 CSS 百分比显示概率，`showOutput()` 同步改变三维柱高，柱面上的长刻度间隔为 10 个百分点。

点击候选列表只移动观察焦点。点深蓝柱或“接一块”才会派发 `step-forward`，使 `generationIndex` 加一。计算属性用 `slice` 取出已经走过的帧，再用 `map` 和 `join` 拼出文字。点击时间轴通过 `seek` 回到指定进度。8 个词元接完后，场景切换到可以拆开的碗面模型。[查看候选概率](./preview/05-特写-候选概率.png) · [查看回答回放](./preview/05-回答与碗面拆解.png)

## 4. 三维解构与网页交互

### 4.1 模型、光照和文字怎样合成

| 画面元素 | 实现方法 | 源码或资源 |
| --- | --- | --- |
| 五层主体与碗面 | Node.js 脚本用 Three.js 构造几何体，合并部分静态网格，通过 `GLTFExporter` 导出二进制 glTF 文件。网页按节点名控制各部分 | [主体生成脚本](./tools/make-exhibit.mjs) · [碗面生成脚本](./tools/noodle.mjs) · [部件清单](./engineering/部件清单.json) |
| 卡片与注意力锚点 | `token-card.glb` 提供卡片模板，`attention.glb` 提供二维连线的参考位置。主展项使用 `language-model.glb` | [卡片资源配置](./src/data/demo/assets.json) · [展项资源配置](./src/exhibit/assets.json) |
| 近景内部结构 | 运行时在对应节点上挂载弹簧触点、向量插座、汇集环、神经元底座和概率刻度。重复零件用 `InstancedMesh` 批量绘制 | [internals.js](./src/exhibit/internals.js) · [exploded.js](./src/exhibit/exploded.js) |
| 白色背景与材质 | CSS 渐变和点阵构成展厅背景。透明 WebGL 画布叠在上方，程序生成的环境贴图、方向光、半球光和接触阴影表现材质与深度 | [gallery.css](./src/gallery.css) · [studio.js](./src/exhibit/studio.js) |
| 数值与文字标注 | Canvas 2D 绘制文字并生成 `CanvasTexture`，贴到平面或始终面向相机的 `Sprite` 上。画布外的说明框用 HTML 和 SVG 绘制 | [display.js](./src/exhibit/display.js) · [ModelViewer.vue](./src/exhibit/ModelViewer.vue) |

[Blender 工程](./engineering/探秘语言模型.blend) 供建模和检查使用。浏览器加载的是 GLB，讲解动画、交互标记及部分细节由 JavaScript 实时生成。单独在模型查看器里打开 GLB 只能看到基础资产。

### 4.2 从点击层级到镜头聚焦

1. **识别点击。** 查看器监听 `pointerdown`、`pointermove` 和 `pointerup`。`pick()` 将指针坐标换算到画布内的 −1～1 范围，再用 `Raycaster` 计算与可见模型的交点。沿命中对象的父节点查找 `userData.action` 或 `inspectIndex`，确定用户点中了哪一层、哪个部件。
2. **保留起点。** `prepare()` 记录当前画布边界、相机朝向、观察中心和拆解程度。切换布局后，`frameFlight()` 将画布平移和缩放到新位置，同时改变正交相机的可见范围。可见范围越小，部件在画面中越大。
3. **分离其他层。** `isolate()` 为要淡出的网格临时克隆材质，避免共享材质的目标层也变透明。`depart()` 逐帧改变其他层的位置、旋转和透明度，`restore()` 在过渡结束后恢复原材质。跨层切换经过五层全景，途中再次点选会沿用当时的画面位置。[查看分离过程](./preview/00-推近与分离.png)
4. **跟随讲解。** 每帧先由 `display.pose()` 更新零件位置，再由 `director.subject()` 取得目标的世界坐标。`interpolate()` 以缓入缓出的方式改变观察中心、视角和视野。三维轮廓跟着部件移动，`projectCue()` 将标记点投影到屏幕，SVG 引线随之更新。

### 4.3 二维图表怎样控制三维模型

`App.vue` 通过 `provide('exhibitInspector', viewer)` 提供查看器引用。`VectorBars.vue` 和 `OutputScene.vue` 用 `inject` 取得引用，调用查看器通过 `defineExpose` 公开的 `inspect(index)`。模型也可以通过射线拾取取得同一个索引。

以点击第 2 个数为例，程序使用从 0 开始的索引 `1`。`focusIndex()` 将选中索引传给讲解、镜头和高亮逻辑，图表根据 `activeIndex` 更新选中边框。独立宿主没有提供查看器时，组件保留数值展示，不显示依赖三维查看器的选点按钮。

### 4.4 播放、拆解和导览各用什么计时方式

| 功能 | 计时方式 | 作用 |
| --- | --- | --- |
| 前馈与输出面板的自动播放 | `setTimeout`，主页面配置间隔 2.6 秒 | 逐步推进阶段或词元，暂停和切换章节时清除定时器 |
| 单层拆解与镜头 | `requestAnimationFrame` 和帧时间差 | 每层三段讲解，每段 3.1 秒，拆解停靠点为 28%、63%、100%。讲解、滑杆和目标部件共用进度 |
| 自动导览 | `setInterval` 每 80 毫秒检查一次，用 `performance.now()` 计算实际经过时间 | 10 幕共约 64 秒。按配置切换章节、选中词元与计算阶段，输出段每 1.5 秒推进一次。页面切到后台时暂停 |

视角和拆解进度保存在查看器内部，课程步骤和生成进度由共享状态维护。拖动模型会接管镜头，点击“重来”则同时复位教学状态与查看器。[查看自动导览](./preview/07-自动导览.png)

## 5. 教学数据和实际计算的边界

[lesson.json](./src/data/demo/lesson.json) 随前端模块一起打包。`validateLesson()` 在创建交互对象时检查文字区间、编号、向量和矩阵尺寸、权重之和、后文遮罩以及预设回答能否由各帧拼出。

| 环节 | 本地数据提供 | 浏览器实际完成 |
| --- | --- | --- |
| 词元输入 | 13 个词元及其原文区间、编号、位置 | 原文切片、选中和定位 |
| 词元嵌入 | 每个示例编号对应的四维向量 | 按编号查表和绘图 |
| 注意力 | 4 个片段及各观察位置的权重 | 判断遮罩、筛选连线、计算图形尺寸 |
| 前馈网络 | 每个位置的输入向量、两组权重和偏置 | 执行两次线性变换及中间的 ReLU |
| 输出预测 | 8 轮候选、示例概率和每轮选定的词元 | 拼接上下文、切换候选、回看与重播 |

**课程展示时要说明**，前馈输入来自 `ffn.contextByPosition`，输出候选来自 `output.frames`。当前网页演示各环节的原理与交互，没有把前一层的计算结果逐层传入完整 Transformer，也没有现场执行真实分词器、模型训练或大模型推理。

## 6. 响应式布局、无障碍与性能

- **一屏布局。** [styles.css](./src/styles.css) 定义基础版式，[gallery.css](./src/gallery.css) 使用 `100vh` 和 `100dvh` 适应浏览器可用高度，[viewport.css](./src/viewport.css) 根据宽度、高度和屏幕方向调整布局。Grid 分配模型与面板区域，Flexbox 排列工具栏。教学面板还用 `@container` 根据自身宽度调整内部控件。小屏优先保留操作区并精简重复说明。[查看窄屏总览](./preview/06-窄屏总览.png)
- **鼠标、触屏与键盘。** 主画布用指针捕获保持拖动连续。移动距离达到 5 个 CSS 像素后进入旋转操作，双指距离比控制缩放。画布取得焦点后可按方向键旋转。按钮通过 `aria-pressed` 表示选中状态，导航用 `aria-current` 标出当前步骤，部分动态文字通过 `aria-live` 通知读屏软件。
- **浏览器能力与降级。** 页面读取 `prefers-reduced-motion` 设置初始运镜状态。全屏请求失败时改用精简页面布局。WebGL 2 不可用或主模型载入失败时，保留静态总览、层级按钮和二维教学面板。卡片资源出错时使用简易几何体，注意力锚点失败时使用等距连线。
- **渲染与资源回收。** 主画布像素比上限为 2，阴影贴图按需更新。静止后停止连续申请动画帧。组件卸载时取消动画帧、断开尺寸观察器、移除事件监听，并通过 `disposeObject()` 释放几何体、材质和纹理。异步载入卡片或锚点时用请求序号忽略过期结果。

## 7. 构建、部署与验证

### 7.1 两种交付方式

| 交付物 | 生成命令 | 浏览器如何取得资源 |
| --- | --- | --- |
| 静态网站 `dist/` | `npm.cmd run build` | Vite 输出 HTML、JS、CSS 与模型资源。`base: './'` 使用相对路径，可将整个目录放到静态服务器上 |
| 离线展项 HTML | `npm.cmd run portable` | 先构建，再由 Node.js 内联 JS、CSS 和 3 份 Base64 编码的 GLB。可以只复制这一份 HTML 到展机上打开 |

[加载函数 loadRoot()](./src/scenes/model.js) 会查找与资源 ID 和 URL 匹配的内嵌数据。如果找到，就用 `atob` 和 `Uint8Array` 还原字节，交给 `GLTFLoader.parseAsync()` 解析。普通网站则通过 `loadAsync()` 按 URL 读取模型。两条路径都按资源 ID 检查根节点，后续共用同一套交互代码。

### 7.2 复现和测试

在安装 Node.js 24 的开发机上，从工程根目录运行以下 PowerShell 命令。已有可用依赖时可直接启动开发服务器。

```powershell
npm.cmd ci
npm.cmd run dev
```

| 命令 | 验证范围 | 对应脚本 |
| --- | --- | --- |
| `npm.cmd test` | 检查 GLB 节点与文件摘要，运行数据校验、状态切换、矩阵计算和播放测试 | [资产校验](./tools/check-models.mjs) · [Node.js 单元测试](./tests/interaction.test.mjs) |
| `npm.cmd run test:browser` | 重新构建离线页和独立宿主，用 Python Playwright 操作 Chrome，检查组件联动、资源回退、射线拾取、触摸与导览 | [页面测试](./tests/browser_check.py) · [三维测试](./tests/viewer_check.py) · [导览测试](./tests/tour_check.py) |
| `npm.cmd run test:exhibit` | 读取已构建的离线页，检查五层运镜、15 个讲解目标、连续切层和 15 种窗口尺寸下的滚动与遮挡 | [拆解测试](./tests/dissection_check.py) · [布局测试](./tests/layout_check.py) |

浏览器测试需要 Python、Playwright 和 Chrome。源码改变后，应先更新离线页再做展项测试。拆解测试还会读取引线端点附近的 WebGL 像素，核对三维高亮是否实际出现。布局测试使用模拟视口，范围从 320 × 568 到 1920 × 1080。展馆设备上的实际帧率和触摸手感仍需现场确认。
