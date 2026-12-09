# dsh-showplugin · Cordis 组成可视化

> 把「这台 DSH 由哪些 Cordis 插件组装而成、每个部件现在是什么状态、彼此怎么依赖、总线在传什么」画出来、列出来、导出来。

[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![DSH plugin](https://img.shields.io/badge/DSH-plugin-1f6feb)](https://github.com/deepseek-ai/deepseek-harness)
[![dependencies](https://img.shields.io/badge/dependencies-0-2f9e44)](package.json)
[![topic](https://img.shields.io/badge/topic-dsh--plugin-8b5cf6)](https://github.com/topics/dsh-plugin)

![结构示意](docs/preview.svg)

DSH 是「万物皆插件」：一次启动后，几百个 Cordis 插件彼此提供与消费服务，组成一个活的依赖网。这个插件把它变成一个**只读**的可视化面板，并同时提供一个给 Agent 调用的诊断工具。

- 仓库：`Xingcheng-wang/dsh-showplugin`
- 包名：`@local/dsh-cordis-composition`（本地 bundle，装进 profile 即可，无需发布 npm）
- 形态：Host 半（采集 + 路由 + Agent 工具）+ Client 半（插件页「运行状态」标签）
- 写入：**零**。不改 fiber、不改配置、不改 profile

---

## 它解决什么问题

排障时你手上通常只有日志。而「插件为什么没起来」「谁在依赖我」「这个事件是谁在监听」这些问题的答案，其实都在运行时里，只是没有出口。

| 你会问 | 它怎么回答 |
| --- | --- |
| 我的插件为什么卡在 pending？ | 直接列出**缺的那个服务名**，以及它现在有没有提供者 |
| 我停掉这个插件会影响谁？ | 「唯一提供」标记 + 消费者数量与名单 |
| 我到底注册了什么？ | effect 按 listener / service / tool / command / slot / route / prompt 分组列出原文 |
| 刚才发生了什么变化？ | 帧间 diff：状态变化的条目在条带与图上描环，工具栏给出「N 变化」 |
| 总线忙不忙？ | 每个事件的监听者、派发总数与**每秒速率** |
| 我依赖的东西是不是专属我的？ | 「唯一消费者」标记 |
| 装的东西里哪些是第三方？ | 官方 / 社区来源判定，可筛选、可按来源着色 |

---

## 功能

### 三个视图，同一份数据

| 视图 | 回答 | 关键能力 |
| --- | --- | --- |
| **图** | 整体长什么样 | Canvas 力导向全平面（实测 350+ 节点 / 600+ 边），拖拽节点、滚轮缩放、空白处平移、悬停邻域高亮 |
| **导图** | 这一个插件牵扯到什么 | 以选中插件为圆心的径向导图：依赖 / 提供 / 监听 / 子 fiber / 子条目 / 兄弟条目，分支可折叠、叶子可跳转 |
| **表** | 谁最可疑 | 条目 / 状态 / 依赖满足 / 消费者 / 监听 / 告警 / 重启 / 来源，七列可排序，行可键盘操作 |

### 状态可视化

- 节点填充 = 生命周期（`active` / `pending` / `failed` / `disabled` / `unloading` / `not started`）
- **形状同时编码状态**：pending 空心虚线 + 中心实心点、failed 外加红环、disabled 半透明——不只靠颜色
- 节点半径 ∝ 被依赖度；告警数用角标点
- 一次状态变更会在图上留下短暂虚线光环（9 秒后自淡出）

### 着色维度

`着色: 状态`（默认）与 `着色: 来源` 可切换。切到来源后，官方插件用中性色铺底、社区插件用强调色突出——208 个官方 + 15 个社区一眼可分。状态仍由形状表达，两个维度互不吞并。

### 筛选

- 顶部胶囊：`官方` / `社区`、`待就绪` / `失败`（计数为 0 时自动禁用）
- 画布左下角图例同样是按钮：点状态点或来源点即筛选
- 搜索框：不匹配项淡出，回车跳到第一个命中
- 筛选是**叠加**的，例如「社区 + 待就绪」

### 详情面板

选中节点后按排障阅读顺序分六组：**概况 → 接口 → 注册项 → 结构 → 诊断 → 配置**。

包含：条目元信息（模块、来源、分组、禁用、**影响面**）、Fiber（uid、父级、effect 标签原文）、运行时间（启动至今 / 本次状态持续 / 载入次数 / 重启次数 / **上次卸载耗时**）、依赖与提供（含提供者状态与消费者）、监听事件与速率、注册项分组（含**清理敏感资源**单列）、子 fiber / 子条目 / 兄弟条目、错误堆栈、依赖环、日志、配置（**自动脱敏**）、可粘贴的 patch 行。每段长文本都有复制按钮。

两个约束会明确写在界面上：

- **影响面**是传递值：停掉该插件，下游有几层会失去服务
- **保证范围**：只统计 Cordis 托管、已登记的注册项；没登记过的外部资源无法证明已释放

### Agent 工具

插件同时注册 `describe_composition` 工具，让 Agent 直接读同一份数据：

| 视图 | 回答 |
| --- | --- |
| `overview` | 计数、失败、pending 原因、最被依赖的服务、最忙的事件、抖动插件 |
| `plugins` | 条目表：状态、依赖、提供、监听、来源（可按 `state` / `origin` 过滤） |
| `plugin` | 单个条目或 fiber 全量：注册项、配置、patch 行、堆栈 |
| `services` | 谁提供、谁消费、哪些服务没人用 |
| `events` | 监听表 + 派发次数与速率 |
| `errors` | 归因到插件的 warn / error |
| （节点投影） | 导图与面板用的结构化 JSON |

直接问它就行：「哪些社区插件卡住了」「哪个服务只有我一个人在用」「最近哪些插件重启过」。

### 导出

- 工具栏 **导出** → 一份 JSON：统计、问题、依赖环、全部条目、当前选中节点（含脱敏配置与堆栈）
- 表格内 **复制表格** → TSV，可直接贴进电子表格

### 可达性与动效

尊重 `prefers-reduced-motion`：开启减弱动效时不跑力导向沉降，重新布局改为同步求解后直接呈现。所有颜色取自 `--dsw-alias-*` 主题 token，深浅色自动跟随。

---

## 安装部署

### 前置

- DeepSeek Harness **Desktop / Web 0.2.x**（在 `0.2.2-rc.5` + Cordis `4.1.0` 上验证）
- Node.js `^22.19.0 || >=24.0.0`（DSH 自身要求）
- 无需构建：纯 ESM，零运行时依赖，无 postinstall

### 步骤

```sh
git clone https://github.com/Xingcheng-wang/dsh-showplugin.git
```

1. 打开 DSH → 左侧 **插件**
2. **添加插件（Add plugin）** → 选择克隆下来的目录
3. 刷新页面
4. 回到 **插件** 页，标签栏出现 **「运行状态」**；插件列表里能看到 `@local/dsh-cordis-composition` 且状态为 active

> 这是**本地 bundle**，不通过 npm 分发。DSH 会以 link 方式把该目录挂进 profile，改代码后重启或重新加载该插件即可生效。

### 卸载

插件页 → 找到该 bundle → 移除（或禁用）。它不写任何持久化数据，移除后不留残余。

### 确认安装成功

| 检查项 | 期望 |
| --- | --- |
| 插件列表 | 出现 `@local/dsh-cordis-composition`，状态 active |
| 插件页标签 | 多出「运行状态」 |
| Agent 工具 | 工具列表里出现 `describe_composition` |

---

## 使用

### 手势速查

| 操作 | 效果 |
| --- | --- |
| 拖节点 | 钉住并移动，松手后参与受力 |
| 拖空白 | 平移画布 |
| 滚轮 | 以光标为锚点缩放 |
| 双击空白 | 重新布局 |
| 悬停节点 | 高亮该节点及其邻域，其余变淡 |
| 单击节点 | 打开详情（不移动视图） |
| 点条带格子 | 选中并居中该插件 |
| `Esc` | 退出全屏（若已进入） |

### 典型流程

1. **看健康**：先看顶部 `待就绪` / `失败` 计数，非 0 就点它筛出来
2. **看病因**：点中节点，右栏「接口 → 依赖」里找 `缺失` 的那一行
3. **看影响面**：切导图，看「提供的服务」下有多少消费者，是否「唯一提供」
4. **看变化**：盯「N 变化」，谁在抖动一目了然
5. **写报告**：导出 JSON 或复制表格，贴进 issue

---

## 工作原理

```mermaid
flowchart LR
  subgraph Host["Host 半 · 只读采集"]
    L["ctx.loader.entries()"] --> C[Collector]
    R["ctx.registry / fiber.state"] --> C
    S["ctx.reflect.store"] --> C
    E["ctx.events._hooks"] --> C
    G["ctx.logger"] --> C
    C --> API["/cordis/api/overview · graph · node"]
    C --> TOOL["describe_composition"]
    C --> SVC["ctx.cordisComposition 服务"]
  end
  subgraph Client["Client 半 · 插件页「运行状态」"]
    API --> UI["图 / 导图 / 表 + 详情面板"]
    TOOL --> AGENT["Agent 对话"]
  end
```

| 数据 | 来源 |
| --- | --- |
| 条目、模块名、配置、禁用态 | `ctx.loader.entries()` / `entry.options` |
| fiber 生命周期状态与迁移 | `ctx.registry` + `fiber.state` + `internal/status` 事件 |
| 依赖与提供关系 | `ctx.reflect.store`（提供者 → 消费者）+ `fiber.inject` / `committed` / `provisions` |
| 事件监听表与派发计数 | `ctx.events._hooks` + `internal/dispatch` 计数 |
| 日志归因 | `ctx.logger.exporter()`（按 fiber 归因） |
| 来源判定 | 模块说明符解析到安装目录还是 profile 目录（文件系统事实，不是猜包名） |

采集全部包在 `safe()` 里：Cordis 升级导致某个字段改名时，**降级一列而不是整个面板崩掉**。

### 浏览器侧的数据通道

Host 注册 `/cordis/api/{overview,graph,node}` 三个只读 GET，外加一个 SSE `/cordis/api/stream`（只推 `{rev}`，客户端据此合并刷新）。

**安全边界**：这些路由注册在页面连接 token 网关之前，因此自带守卫——只接受**回环与私有网段**对端，并要求同源（拒绝 `sec-fetch-site: cross-site`）。公网地址拿不到任何数据。

---

## 兼容性与已知限制

- 读取若干 Cordis 内部结构（`ctx.events._hooks`、`ctx.reflect.store`、`fiber.inject/committed/provisions`、`fiber._error`）。这些不是稳定 API，已做单点适配与降级，但**升级 DSH 后请回归一次**。
- 计数（派发次数、速率、日志、重启）从插件加载时刻开始，早期启动流量不计入。
- 图里的边是**合并投影**：同一对插件之间的多个服务折叠成一条边（标注数量），逐服务明细在详情面板里。
- 无 loader 条目的 fiber（preset 合成、插件内部 spawn）只在非 active 时进入平面与条带，避免 150+ 匿名节点淹没画面。
- 标签页空间受宿主页面容器约束；需要更大画布时用右上角**全屏**按钮（原生 Fullscreen API，失败时退化为覆盖层）。
- 未在 SSH / 远程桌面 / 移动端场景验证。

---

## 项目结构

```
dsh-showplugin/
├── index.js            # Host 半：采集器、HTTP 路由、Agent 工具、cordisComposition 服务
├── client.js           # Client 半：插件页标签，图 / 导图 / 表 / 详情面板（Canvas + React.createElement）
├── package.json        # bundle 清单（dsh.bundle.patch + dsh.client）
├── cordis.patch.yml    # 插入 include:cordis-composition 行
├── locale/{zh,en}.json # 插件列表里的标题与说明
├── icon.svg            # 插件图标
├── test/selftest.mjs   # 离线自测（合成夹具，不含任何个人数据）
└── docs/preview.svg    # README 用的结构示意图
```

Host 与 Client 都是**单文件、无构建**：不用打包器、不引第三方运行时依赖。Client 用 `window.__ModuleLoader__.load` 注册，组件用 `React.createElement` 手写。

---

## 开发与自测

```sh
node test/selftest.mjs     # 22 项：模块契约、力导向数值、导图几何、环检测、来源判定
```

自测使用**合成夹具**（120 个假插件 / 119 条边），不依赖运行中的 DSH，也不包含任何人的真实插件清单。

本地迭代：Host 模块改动后，在 DSH 里禁用再启用该插件即可重新加载；Client 模块改动后刷新页面。

---

## 同类插件

> 调研时间 2026-12-09，方法：GitHub API 关键词与 topic 检索，条目描述取自各仓库 README/description。**未逐个安装验证**，能力请以各自仓库为准。

### 与它最接近的（同域，存在功能重叠）

| 项目 | 它看什么 | 与本插件的关系 |
| --- | --- | --- |
| [qidiai/dsh-contrib-topology](https://github.com/qidiai/dsh-contrib-topology) ★1 | 运行中 agent 的依赖拓扑图：plugin/service 节点，`depends-on` / `provides` / `contains` / `disabled` 边，fiber 生命周期阶段；SVG，渲染在设置页 Topology 标签 | **重叠最高**。它更偏「拓扑结构」，本插件多了导图、可排序表格、事件速率、服务经济指标、导出与 Agent 工具；本插件为 2D Canvas 力导向可拖拽 |
| [jelly-000/dsh-3d-plugin-graph](https://github.com/jelly-000/dsh-3d-plugin-graph) ★3 | 3D 可视化：节点=loader 条目/registry fiber，边=服务提供者×inject，状态=fiber 状态机（2 秒轮询），活动光点来自 `tools/result`；支持在图上拔插插件（双确认 + 级联影响） | 同为插件运行时图，但它是 **3D 且可写**（能启用/禁用）；本插件**只读**，侧重通信量化与只读诊断 |
| [Rex16200513/dsh-lifecycle-inspector](https://github.com/Rex16200513/dsh-lifecycle-inspector) ★1 | 生命周期诊断面板：把 effect 归组为服务/监听/命令/工具/子插件，fiber 健康信号，teardown 耗时观测，`lifecycle_inspect` 工具与 `/lifecycle` 命令 | 两者都做「状态 + 注册项」。它强在**清理与卸载耗时**，本插件强在**依赖图、事件通信、导图/表格双视图** |

### 相邻领域（看别的切面）

| 项目 | 它看什么 |
| --- | --- |
| [karla-zhang/dsh-plugin-guardkit](https://github.com/karla-zhang/dsh-plugin-guardkit) ★1 | 插件卫士：风险评分、bundle 卡片（第三方/官方、来源、安装脚本、bin）、运行时表、时间线与一键containment |
| [longyi-0x0/dsh-slot-explorer](https://github.com/longyi-0x0/dsh-slot-explorer) ★0 | Web UI 的 slot 图鉴：103 个 slot / 6 个 factory，注册选项、props、key 域、实时占用者与可逆预览 |
| [cenbonew/dsh-ctx-visualizer](https://github.com/cenbonew/dsh-ctx-visualizer) ★1 | 每次模型调用到底收到了什么上下文（system / user / tools / 工具调用），逐轮时间线与动态架构视图 |
| [datit309/dsh-live-inspector](https://github.com/datit309/dsh-live-inspector) ★0 | agent 实际读写的文件：文件树 + M/A/R 徽标 + 并排 diff |
| [hd25071/dsh-plugin-mcp-manager](https://github.com/hd25071/dsh-plugin-mcp-manager) ★0 | MCP server 管理 + 调用检查器 |
| [ianho7/dsh-port-inspector](https://github.com/ianho7/dsh-port-inspector) ★2 | 把本地 TCP 监听回溯到进程、会话、工具调用 |
| [Siom126/dsh-plugin-storage-inspector](https://github.com/Siom126/dsh-plugin-storage-inspector) ★0 | 本地存储分析 + 只读的跨项目依赖治理 |
| [guangfengs/dsh-agent-map](https://github.com/guangfengs/dsh-agent-map) ★0 | 会话的实时地图与流程graph，工具调用脉冲与活动流 |
| [fanyingnie2163663/weave-observatory](https://github.com/fanyingnie2163663/weave-observatory) ★0 | 多智能体可回放的观测台：协作拓扑、执行泳道、事件流与 agent 检查器 |

### 官方自带的

| 提供者 | 它看什么 |
| --- | --- |
| `@deepseek-ai/dsh-experimental-inspector-profile` | 可选 Web bundle：原始 Session 日志与 Chat 节点检查（**会话侧**，不是插件运行时） |
| Cordis Inspect 提供者（`@deepseek-ai/dsh-tool-cordis`） | Agent 可调的 `cordis_inspect_*`：Service / Event / Config / Tool / Slot 的**契约发现**，以及动态插件运行——查的是「能怎么用」，不是「现在是什么状态」 |
| `@deepseek-ai/dsh-host-plugin-inventory` · `dsh-plugin-package-inventory-deepseek` | 已安装插件清单（管理视角），不含 fiber 状态与服务图 |

### 生态入口

- [awesome-dsh-plugin/awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) — 社区精选列表
- [dsh-market/dsh-market](https://github.com/dsh-market/dsh-market) — 应用内插件市场
- [yunhuantian/dsh-plugin-hub](https://github.com/yunhuantian/dsh-plugin-hub) — 带依赖影响图的插件商店

> 若你知道清单里遗漏的项目，欢迎提 issue 或 PR 补充。

### 从同域项目里借鉴了什么

上面三个最接近的项目都读过源码，本插件据此补了五项：

| 借鉴点 | 来源 | 本插件的落地 |
| --- | --- | --- |
| **卸载耗时**：`unloading → disposed` 的实测时长 | lifecycle-inspector | 「运行时间」里的「上次卸载耗时」，超过 2s 标注偏慢 |
| **清理敏感资源**单独归类（timer / socket / process / pty…） | lifecycle-inspector | effect 分组多出 `resource` 一类，这类注册最容易漏清理 |
| **显式保证范围**声明 | lifecycle-inspector | 面板固定一行：只统计已登记的 effect |
| **传递影响面**（下游 BFS） | 3d-plugin-graph 的 `analyzeImpact` | 「影响面」一行：N 个插件（含 M 个直接消费者） |
| **无 fiber 时回退到配置声明的 inject** | dsh-contrib-topology | 被禁用的条目也能显示它声明要接哪些服务 |

刻意**没有**照搬的，以及原因：

- **服务作为一等节点**（topology）：更忠实，但需要重做整张图的模型。本插件用「合并边 + 边标签」表达，逐服务明细放在详情面板，改动面小得多。
- **3D + 在图上直接拔插插件**（3d-plugin-graph）：写操作与本插件的只读定位冲突；而且在几百个节点的密集图上，3D 比 2D 更难判读。
- **typert Remote 取代自建 HTTP 路由**（topology）：更标准、可复用宿主鉴权，但需要代码生成步骤；本插件坚持零构建、无依赖。
- **core / contrib / third-party 三档来源**（topology）：本机当前没有任何 `@deepseek-ai/dsh-contrib-*` 包，加这一档只会多出一个恒为 0 的筛选项。

---

## 许可

[MIT](LICENSE) © 2026 Xingcheng-wang

本插件为独立社区插件，与 DeepSeek 官方无隶属关系。它只读运行中 Harness 的公开运行时结构；配置中的密钥类字段在离开 Host 前即被打码。
