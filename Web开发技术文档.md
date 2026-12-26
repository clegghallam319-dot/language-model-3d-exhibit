# 《探秘语言模型》Web 开发技术文档

**网络应用开发课程 · 第八组**　｜　白色展厅版　｜　2026 年 12 月 26 日

[打开离线网页](./探秘语言模型-3D交互展.html) · [查看模型总览](./preview/00-模型总览.png) · [观看交互录屏](./preview/演示.mp4) · [查看运行说明](./README.md)

这个网页围绕“家里有番茄、鸡蛋和面条，晚饭可以做什么？”展开。观众可以拆开五层模型，点选词元、观察数值变化，再逐步拼出回答。本文按实际页面说明每个功能用了哪些 Web 技术，以及一次操作如何同时改变文字、图表和三维画面。

**实现范围**　当前版本是浏览器端单页应用。Vue 负责页面与交互状态，Three.js 负责三维渲染，教学数据随前端一起发布。运行时无需业务后端、数据库或在线大模型服务。五个场景之间共享选择和进度，其中前馈网络、温度调整和按概率抽取在浏览器中计算。第五节给出了具体的数据边界。

## 1. 功能与技术速查

### 1.1 常见技术和文件后缀

以点击“鸡蛋”卡片为例，**HTML** 提供按钮，**CSS** 决定按钮的外观，**JavaScript** 处理点击并记录选择，**Vue** 根据选择更新原文高亮和编号，**Three.js** 让对应的三维卡片抬起。

| 技术或后缀 | 简要说明 | 本项目中的例子 |
| --- | --- | --- |
| HTML（`.html`） | 超文本标记语言，描述网页的内容和结构 | `index.html` 提供页面入口和应用挂载点 |
| CSS（`.css`） | 层叠样式表，控制颜色、字体、布局和动画 | `viewport.css` 让页面适应电脑和手机屏幕 |
| JavaScript（JS，`.js`） | 编程语言，负责处理事件、计算数据和控制页面行为 | `interaction.js` 记录选中项和播放进度 |
| Vue（`.vue`） | 基于 JavaScript 的前端框架。一个 `.vue` 文件可以把界面模板、交互逻辑和样式写成一个可复用的组件 | `LessonPanel.vue` 根据当前章节显示交互图表和讲解 |
| JavaScript 模块（`.mjs`） | `.mjs` 是 JavaScript 文件的后缀，明确告诉 Node.js 按 ES 模块方式加载，可用 `import` 和 `export` 引入和导出代码 | `make-portable.mjs` 把网页和模型打包成离线 HTML |
| JSON（`.json`） | 用文本保存和交换结构化数据的格式 | `lesson.json` 保存词元、向量和候选概率 |
| Three.js 与 WebGL 2 | Three.js 是 JavaScript 三维图形库，WebGL 2 是浏览器提供的图形绘制接口 | `ModelViewer.vue` 用它们展示五层模型、控制镜头和高亮部件 |
| Node.js 与 Vite | Node.js 让 JavaScript 在浏览器外运行。Vite 是前端开发和构建工具 | 开发时启动本地网站，交付时生成 `dist/` 目录 |

**为什么项目里同时有 `.js` 和 `.mjs`？** 两者都写 JavaScript。本项目在 [package.json](./package.json) 中设置了 `"type": "module"`，所以 Node.js 也会把项目里的 `.js` 文件按 ES 模块加载。`.mjs` 通过后缀直接表明这一点，不依赖该配置。

### 1.2 各功能使用的技术与源码入口

| 网页功能 | 如何实现 | 实现入口 |
| --- | --- | --- |
| 总览、五步导航、帮助、全屏 | Vue 条件渲染、HTML 语义标签、原生 `<dialog>`、Fullscreen API | [App.vue](./src/App.vue) |
| 原句选词与高亮 | Vue 组合式 API、`reactive`、`computed`、统一事件分发 | [interaction.js](./src/state/interaction.js) |
| 词元按键与位置 | HTML 按钮、Three.js 射线拾取、Canvas 文字纹理 | [LessonPanel.vue](./src/exhibit/LessonPanel.vue) · [display.js](./src/exhibit/display.js) |
| 嵌入表与向量对比 | JSON 索引、Vue 列表渲染、CSS 自定义属性、正负双向柱 | [LessonPanel.vue](./src/exhibit/LessonPanel.vue) · [learning.css](./src/learning.css) |
| 因果遮罩与权重定位 | CSS Grid 热力矩阵、按权重混色、三维曲线管道、圆弧刻度 | [LessonPanel.vue](./src/exhibit/LessonPanel.vue) · [exploded.js](./src/exhibit/exploded.js) |
| 前馈计算与逐节点对照 | 数组乘加、ReLU、`Intl.NumberFormat`、组件事件 | [lesson.js](./src/state/lesson.js) · [director.js](./src/exhibit/director.js) |
| 候选概率、选词、撤回 | 分支函数、温度缩放、累积概率抽样、不可变历史快照 | [continuations.js](./src/state/continuations.js) · [probability.js](./src/state/probability.js) |
| 五层拆合与镜头跟随 | Three.js、WebGL 2、正交相机、逐帧插值、SVG 引线 | [ModelViewer.vue](./src/exhibit/ModelViewer.vue) · [director.js](./src/exhibit/director.js) |
| 三段特写与自动导览 | 场景配置、同一时间轴驱动讲解和动画、页面可见性事件 | [dissection.js](./src/exhibit/dissection.js) · [GuidedTour.vue](./src/exhibit/GuidedTour.vue) |
| 桌面一屏与触屏交互 | Grid、Flexbox、容器查询、媒体查询、Pointer Events | [learning.css](./src/learning.css) · [viewport.css](./src/viewport.css) |
| 静态网站与离线单文件 | Vite 打包、Node.js 文件读写、Base64、GLTFLoader | [vite.config.js](./vite.config.js) · [make-portable.mjs](./tools/make-portable.mjs) |

[package.json](./package.json) 中的运行依赖为 Vue 3.5.45 和 Three.js 0.180.0。开发与构建使用 Vite 7.3.8 和 `@vitejs/plugin-vue` 6.0.8。观众打开离线展项只需要浏览器。

## 2. 页面怎样组织

### 2.1 从 HTML 到五层展项

[首页入口](./index.html) 中的 `#app` 是挂载点。[main.js](./src/main.js) 用 `createApp(App).mount('#app')` 启动 Vue，依次载入基础样式、展厅配色、视口适配和自由探索样式。`App.vue` 按 `stepId` 和 `touring` 切换三种界面。

```text
App.vue
├─ 顶部导航、运镜开关、帮助与全屏
├─ 模型总览       开场问答、折叠与展开、完成后的回答回看
├─ 自由探索
│  ├─ ModelViewer.vue    WebGL 模型、旋转、拆解特写与标注
│  ├─ LessonPanel.vue    讲解、交互图表、深入了解对话框
│  └─ 选词、操作提示、阶段按钮与上一步／下一步
└─ GuidedTour.vue        十幕自动导览与手动接管
```

**保留三维画布。** 自由探索时，Vue 的 `Teleport` 在总览的 `#assembly-slot` 与单层的 `#detail-slot` 之间移动同一个查看器。拆解中的讲解区单独投放到 `#story-slot`。这样模型切层时可以沿用 WebGL 上下文和上一帧的相机位置，避免重新加载模型。自动导览有单独的查看器，接管时用共享状态恢复当前教学步骤。

**保持键盘操作连续。** 切换章节后，`nextTick()` 等待 DOM 更新，再将焦点移到标题。原句、行名、图表数字和下一步均为浏览器原生按钮。“深入了解”调用原生对话框的 `showModal()`，关闭后焦点回到触发按钮。

### 2.2 一次选择如何同时更新模型和图表

[交互状态](./src/state/interaction.js) 由 `createInteraction(lesson)` 创建。`reactive` 跟踪可变状态，`readonly` 限定组件读数据的方式，`dispatch` 统一处理动作。`computed` 从状态派生原句分段、向量、当前注意力权重、前馈结果和输出历史。

| 状态 | 含义 | 联动范围 |
| --- | --- | --- |
| `stepId` | 总览或当前教学步骤 | 导航、说明、三维分层 |
| `selectedItemId` | 选中的词元或片段 | 原句高亮、词表查询、三维目标 |
| `vectorExpanded` | 是否展开向量 | 查表按钮、柱图、进入下一步的条件 |
| `stageIndex` | 前馈网络的 0 至 3 号阶段 | 当前节点组、讲解、数值表 |
| `generationIndex` | 当前已接入的词元数 | 已生成文字和下一轮候选，长度随分支变化 |
| `temperature` | 自由选词时的温度，0.5 至 2.0 | 概率条、三维高度、抽样分布 |
| `reviewAnswer` | 完成时保存的整句 | 回看页的回答与餐具造型 |

例如点击「鸡蛋」时，页面发出 `dispatch('select-item', 'token-04')`。词元的 `position` 是 4，`tokenId` 是 109。模型抬起对应的按键，原句和表格同步高亮。进入嵌入层后沿用该编号查表。注意力层使用单独的片段 ID，返回按词元计算的步骤时仍保留上一次选词。

## 3. 五步教学怎样实现

### 3.1 词元输入

[词元特写](./preview/01-特写-词元位置.png)中的 13 个输入按键来自教学数据。每项含原文区间 `[start, end)`、词表编号和位置。`splitQuestion()` 依据区间切分文字，避免用字符串替换误选重复出现的词。点三维按键或平面按钮都会选中同一项。高亮位置板、弹簧和编号卡片让观众能区分“它是什么”和“它排第几”。

### 3.2 词元嵌入

按 `embedding.rows[tokenId]` 查出四个数。图表用零轴把正负值分开，柱长按绝对值计算。点“固定对比”保存参考词元，再选别的词元，灰柱保持参考值。两个向量共用尺度，可以直接比较同一维度。

| 词元 | 编号 | 第 1 维 | 第 2 维 | 第 3 维 | 第 4 维 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 鸡蛋 | 109 | 0.72 | −0.31 | 0.47 | −0.09 |
| 番茄 | 164 | 0.20 | −0.50 | 0.80 | 0.10 |

点[图表](./preview/02-向量对比.png)中的某个数，`inspect(i)` 会把立柱组旋转到与横向读数一致的方向，标出相应维度。单个数值不对应预先指定的语义标签。

### 3.3 注意力与因果遮罩

当前示例把问题归成 4 个片段。矩阵的行表示读到哪里，列表示参考哪里。尚未读到的列用斜纹表示，权重为零。每行可见数值之和是 100%。

| 读到的位置 | 家里有 | 食材 | 晚饭 | 提问 |
| --- | ---: | ---: | ---: | ---: |
| 家里有 | 100% | — | — | — |
| 食材 | 40% | 60% | — | — |
| 晚饭 | 20% | 50% | 30% | — |
| 提问 | 15% | 45% | 20% | 20% |

[点击百分比](./preview/03-权重定位.png)时先切换阅读行，等待 Vue 更新遮罩和端口，再把列序号交给镜头。以“晚饭”行和“食材”列为例，50% 表示当前示例将食材片段的值向量乘以 0.50 参与汇集。三维曲线的粗细、刻度盘上亮起的圆弧和文字来自同一个权重。这里展示预设的注意力分布，未运行真实模型的 Q、K、V 投影。

### 3.4 前馈网络

[前馈函数](./src/state/lesson.js) 取 `ffn.contextByPosition[position]` 作为输入。第一次线性变换将 4 个输入映射为 6 个数，ReLU 将每个负数置零，第二次线性变换再投影到 4 维。

```js
const expanded = linear(input, ffn.expand)
const activated = expanded.map(x => Math.max(0, x))
const projected = linear(activated, ffn.project)
```

以「番茄」的第二个展开节点为例，计算式如下。

```text
0.28 × (−1) + (−0.33) × 1 + 0.61 × (−0.5) + 0.18 × 0 − 0.10 = −1.015
ReLU(−1.015) = 0
```

表格和[三维特写](./preview/04-特写-ReLU.png)统一显示 −1.02 → 0。展开“深入了解”可看到该例的乘加过程与原始结果。`formatValue()` 用 `Intl.NumberFormat` 统一小数舍入，下一步计算仍使用原始数组。

### 3.5 输出、温度与回看

[回答分支](./src/state/continuations.js) 依据已选文字决定下一轮的三个教学候选。点右侧概率条只查看候选，点三维柱子或“接「…」”才加入回答。温度滑块与[抽样函数](./src/state/probability.js)使观众能亲手比较确定性和多样性。

给定三个基础概率 `pᵢ` 和正温度 `T`，网页按 `qᵢ = pᵢ^(1/T) / Σⱼ pⱼ^(1/T)` 重新分配概率。以开头的三个词为例，T 越高，分布越平缓。

| 温度 | 可以 | 建议 | 不妨 |
| ---: | ---: | ---: | ---: |
| 0.5 | 85% | 12% | 3% |
| 1.0 | 64% | 24% | 12% |
| 2.0 | 49% | 30% | 21% |

抽取时使用原始精度的累积概率。显示时先向下取整，再按小数余量从大到小分配剩余百分点，极小的正概率可显示为“<1%”。拖动滑块会更新三维柱高、刻度和标签，复用现有几何体及纹理。

`shallowRef` 保存每一步的候选和所选词元。已选概率随历史保存，后续调温不会改写它们。点击生成路径中的某个词元会回到选它之前，例如把「碗」改成「道」。到达结束标点后，`review` 将整句保存在 `reviewAnswer` 中，总览同步展示对应的菜品示意。

## 4. 三维解构与运镜

### 4.1 模型、光照和实时部件

[总模型](./public/models/language-model.glb) 由 [make-exhibit.mjs](./tools/make-exhibit.mjs) 与 [noodle.mjs](./tools/noodle.mjs) 生成，包含 436 个节点和 136,398 个三角面。各层都有底座、表面和符号组，程序通过稳定的节点名查找按键、向量行、注意力端口、前馈节点和候选柱。[Blender 工程](./engineering/探秘语言模型.blend) 可编辑模型并查看六秒拆合动画。

- [studio.js](./src/exhibit/studio.js) 为白色展厅创建环境光、主光、补光与接触阴影。材质的金属度和粗糙度用于区分瓷面、透明层和金属包边。
- [internals.js](./src/exhibit/internals.js) 在相应层生成弹簧、向量插座、汇集环、节点底座和概率刻度。重复部件使用 `InstancedMesh` 合并绘制。
- [display.js](./src/exhibit/display.js) 将动态文字绘制到 Canvas 纹理，并使标注、立柱和可点选目标跟随部件移动。完成回答后，程序在瓷碗与浅盘之间切换。面、汤、蛋羹可复用瓷碗并调整配料，番茄炒蛋使用独立餐盘。每类菜品是概括示意。

### 4.2 从点击层级到镜头聚焦

1. 用户点击导航、层名或模型时，`prepare()` 保存当前画布边界、相机朝向、视野中心和拆解程度。模型点选由 Three.js 的 `Raycaster` 根据鼠标或触点发射射线。
2. `frameFlight()` 在同一画布上插值移动、旋转和缩放。正交相机通过减小可见范围放大目标。跨层切换会先拉回五层关系，再推向新层。`separation()` 让其他层逐步分离、淡出。
3. 点击“拆解特写”后，[dissection.js](./src/exhibit/dissection.js) 给出三段讲解、目标和进度。在 28%、63%、100% 三个停靠点，镜头指向部件，橙色轮廓随其移动。每层完整讲解约 9.3 秒。
4. [director.js](./src/exhibit/director.js) 把节点的局部坐标变换到世界坐标，计算取景范围，再投影为屏幕坐标，供 SVG 引线定位。拖动模型会交还相机控制权，重新选择讲解段即可继续跟随。

| 层 | 第一个特写 | 第二个特写 | 第三个特写 |
| --- | --- | --- | --- |
| 词元输入 | 拆出的词元 | 词表编号 | 位置底座 |
| 词元嵌入 | 查表位置 | 取出向量 | 单个分量 |
| 注意力 | 可见范围 | 来源权重 | 信息汇集 |
| 前馈网络 | 展开节点 | ReLU 前后 | 投影输出 |
| 输出预测 | 候选组 | 选中概率 | 接入上下文 |

### 4.3 三种时间控制

| 操作 | 计时机制 | 用途 |
| --- | --- | --- |
| 拆解与运镜 | `requestAnimationFrame` 与时间差 | 每次按已过时间计算进度，支持暂停、重播和滑杆定位 |
| 自动导览 | `setInterval` 每 80 毫秒检查一次，按 `performance.now()` 推进 | 十幕约 64 秒，输出段每 1.5 秒前进一格。页面进入后台时暂停 |
| 独立交互组件 | `setTimeout` | 宿主可通过 `play`、`seek`、`pause` 控制前馈与固定回答的播放 |

## 5. 教学数据和实际计算的边界

| 内容 | 来源和计算方式 |
| --- | --- |
| 提问、13 个词元、编号、嵌入表 | [lesson.json](./src/data/demo/lesson.json) 提供预设数据，浏览器切片、查表和比较 |
| 4 个片段的注意力 | 读取示例权重，按位置遮住未来片段。该矩阵用于展示因果关系 |
| 4 → 6 → 6 → 4 前馈层 | 从预设上下文向量出发，浏览器实际执行两次线性变换和一次 ReLU |
| 默认回答和自由选词 | 自动导览沿 8 个预设词元播放。手动分支按上下文查找候选，浏览器按温度计算并抽样 |
| 餐具、晶片与灯效 | 视觉示意，帮助观众辨认操作位置、信息流动与回答结果 |

**答辩时可说明**，真实 Transformer 通常会重复堆叠注意力与前馈模块。本项目将五个教学过程拆开展示，前馈层直接读取预设的上下文向量，输出候选也有独立的示例来源。项目没有训练或调用在线大模型，也没有把五层串成完整的推理管线。

## 6. 响应式布局、无障碍与性能

- **面向展厅屏幕**　桌面用 CSS Grid 安排模型、数据和导航，结合 `100dvh` 与 `minmax(0, 1fr)` 把剩余高度分配给画布。竖屏改为上下布局，容器查询根据讲解区的实际高度调整图例和文字，推导与类比可从“深入了解”打开。
- **多种输入方式**　画布用 Pointer Events 和指针捕获处理鼠标、触摸与双指缩放。移动约 5 个 CSS 像素后才转入旋转操作。原句、数据和步骤均有可聚焦按钮，支持键盘激活，选中状态通过 `aria-pressed`、`aria-current` 传达。
- **减少动态效果**　初次打开读取 `prefers-reduced-motion`。用户也能在顶部关闭运镜，再按三个步骤查看静态标注。图表同时提供数值、颜色和遮罩纹理。
- **资源复用**　[model.js](./src/scenes/model.js) 用 `GLTFLoader` 加载资源，切换场景时释放动态几何体、材质和纹理。温度调节只修改当前图表。`ResizeObserver` 通知画布在视口变化后重新取景。
- **降级路径**　检测不到 WebGL 2 或总模型加载失败时，总览提供静态图和层级入口。平面控件仍能选词、查表、切换阅读位置、计算前馈和完成回答。

## 7. 构建、部署与验证

### 7.1 两种交付方式

`npm.cmd run build` 由 Vite 生成 `dist/`，可部署到静态服务器。`base: './'` 支持站点子路径。`npm.cmd run portable` 还会运行 Node.js 脚本，将 JS、CSS 和主 GLB 合并到同一份 HTML。通过 `file://` 打开时直接解码内嵌内容，不需要本机服务。

单文件只内嵌总模型。独立的卡片和注意力 GLB 保留在 `public/models/`。小组项目若只需要交互模块，可从 [scenes/index.js](./src/scenes/index.js) 引入 `InteractionView`，参照 [tests/host.html](./tests/host.html) 提供自定义资产和共享交互状态。主展项用 `LessonPanel` 绘制图表，独立宿主仍可使用 `VectorBars` 和 `AttentionGraph`。

### 7.2 本地复现

在项目目录打开 PowerShell，安装 Node.js 24、Python 3、Playwright 和 Chrome，再执行以下命令。

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run test:browser
npm.cmd run test:exhibit
```

- [单元测试](./tests/interaction.test.mjs) 核对数据、选择、ReLU、温度、概率总和、撤回与全部回答路径的终止条件。[模型测试](./tools/check-models.mjs) 对照 GLB 名称、父子结构、三角面和文件摘要。
- [网页测试](./tests/browser_check.py) 检查离线教学、鼠标键盘、对话框、独立宿主和资源加载失败。[三维拾取](./tests/viewer_check.py) 与[导览测试](./tests/tour_check.py) 验证真实点击、触屏缩放、暂停与接管。
- [拆解测试](./tests/dissection_check.py) 用受控时钟推进动画，在投影标注附近读取 WebGL 像素，检查橙色高亮、镜头和讲解是否一致。
- [布局测试](./tests/layout_check.py) 覆盖 16 种视口，检查页面尺寸、画布、图表、讲解区与按钮中心的命中结果。浏览器自动化可模拟触摸与软件 WebGL，实体展厅设备的帧率和触控手感仍需现场确认。

[查看截图](./preview/) · [课程演示视频](./preview/演示.mp4) · [3D 资产交接](./engineering/3D资产交接.md)
