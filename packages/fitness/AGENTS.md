# 项目：运动饮食减脂工具（fitness）

用 TypeScript 编写。仓库唯一业务说明文档是 README.md（减脂方法论来自视频总结），但架构与最新决策以本文件为准。

## 运行方式（独立入口/域名）
- `npm run calculate`：减脂周期计算（BMR → 热量 → 宏量档位 → 周/月目标 → 达成日期），并**自动落盘计划 JSON 到仓库内 `datas/fitness/plans/`**（`--no-save` 跳过；`--force` 覆盖已填 daily 的同名计划）
- `npm run morning`：先同步体重并完成旅程打卡，再输出短晨报 + 原完整减脂复盘；`--brief` 只看短晨报，`--graduate` 确认结束减脂
- `npm run checkin`：默认读取计划 JSON → 校验每日体重 → 输出完整减脂复盘（`--plan <名字>`、`--json`）；`--brief` 看晨报，`--history` 看旅程
- `npm run dashboard`：读取 `datas/fitness/synced/weights.json`（+ 可选计划）生成网页大盘 `datas/fitness/dashboard/index.html`（含 ECharts，自包含页面）
- `npm run sync`：从练练健身（KeepStrong）拉取数据写入仓库内 `datas/fitness/synced/<kind>.json`（默认体重、近 1 年；`--only weight|training|all`、`--days/--from/--to/--all/--dry-run/--json`），与计划**解耦**
- calculate 支持免交互：`--input '<JSON>'` 直传数据；`--json` 输出 JSON，否则输出 cli-table3 表格
- `npm run typecheck`：tsc --noEmit
- `npm run test`：vitest run（同步/晨报旅程/数据层纯函数）
- 饮食配比（food）**已下线入口**，待后续优化（`src/food/` 源码暂保留，不接命令）

## 目录结构与架构约定
```
entry/calculate.ts  entry/checkin.ts  entry/morning.ts  entry/sync.ts  entry/dashboard.ts   # 各自实例化 runner / 直接跑命令
src/core/types.ts   src/core/runner.ts   # InputPort<T>{read(argv)} / OutputPort<T>{write(result)}
                                        # createRunner(compute) —— 领域互相独立，端口可插拔
src/calculate/      # 域名 calculate：types/input/cli · output/json|table · 纯计算逻辑
src/plan/           # 计划归档（calculate 写 / checkin 读）：types · store(datas/fitness/plans/<name>.json) · save-output(输出装饰器)。计划不再承载体重（dailyWeights 仅供旧计划兜底，可选）
src/dataset/        # 数据层：读写 datas/fitness/synced/<kind>.json（store / weights：加载、按日期合并、weightsByDate）
src/checkin/        # 域名 checkin：types · analyze · validate · view-model(网页 VM) · input/cli · output/json|table · style(颜色) · sections/*(输出插槽注册表)
src/sync/           # 域名 sync：从 @ai-tiny-codes/keepstrong 拉体重/训练 → 写 datas/fitness/synced（不碰计划）
src/journey/        # 每日旅程数据：减脂/维持阶段与打卡快照，落盘 datas/fitness/journeys.json
src/morning/        # 域名 morning：纯状态流转 run · 趋势/判断 judge · 终端晨报/历史 output · 命令适配 service
src/dashboard/      # 域名 dashboard：ui.ts(共享样式/helper) · build.ts(单页两 Tab 拼装：大盘 + 复盘，ECharts CDN)
src/food/           # 域名 food：已下线入口，源码暂留待优化
src/utils/project.ts # findProjectRoot() / datasDir()：从 cwd 上溯 pnpm-workspace.yaml 定位仓库根，计划存到仓库内
src/utils/store.ts  # ~/.ai-tiny-codes/fitness/<name>.json 通用读写（如 last-calculate），薄封装自 @ai-tiny-codes/utils 的 createJsonStore("fitness")
```
> 计划文件在仓库内 `datas/fitness/plans/`（随项目上传/手改）；临时记忆（如 `last-calculate`）在 `~/.ai-tiny-codes/fitness/`。`createJsonStore(scope, { baseDir })` 支持覆盖基目录。
约定：
- 输入输出方式都实现 `src/core/types.ts` 的端口接口；加新输入/输出（excel、markdown、skill、文件）时新建类即可，不改计算层。
- 计算层保持纯函数，便于复用到其他入口。
- CLI 用 `@inquirer/prompts`（select/checkbox/number/input/confirm）；数字必须 `step: "any"`（否则整数限制，曾踩坑 96.8）；表格统一用 `@ai-tiny-codes/utils` 的 `newTable/printSection`（内部已按需注入 colAligns，避免显式传 undefined 崩溃）；颜色用 `chalk`。
- 记忆上次输入：`src/utils/store.ts` 落到 `~/.ai-tiny-codes/fitness/`。注意别把本地测试残留数据留在这（会影响默认值）。
- **输出插槽**：checkin 的每类指标是一个 `SectionBuilder`，注册在 `src/checkin/sections/index.ts`；输出层只遍历 `TrackSection[]`，增删/调整指标只改注册表，不动分析与输出。
- 公用能力来自 workspace 包 `@ai-tiny-codes/utils`（`createJsonStore` / `newTable` / `printSection` / `today` / `isValidDateString`）；练练健身接口来自 `@ai-tiny-codes/keepstrong`（`getKeepStrongBodyLogs` 等），均以 `workspace:*` 声明在本包；第三方依赖统一在仓库根 `package.json`，子包向上查找解析。

## calculate 领域口径（README 第一二模块）
- BMR：男 `88.362+13.397·kg+4.799·cm-5.677·age`；女 `447.593+9.247·kg+3.098·cm-4.330·age`
- 年龄由**出生年份 birthYear** 与开始日期年份相减得到（不再直接输入年龄）
- 训练消耗 = 强度(5/8/10) × 分钟；初始热量 = BMR + 训练消耗（大卡）
- 宏量：532=碳50/蛋30/脂20；442=碳40/蛋40/脂20；碳水/蛋白 4kcal/g，脂肪 9kcal/g
- 减脂期仅碳水渐降（快30g/中22.5g/慢15g，速率 5%/4%/3%），蛋白脂肪不变，碳水降到 100g 止 → `macroStages` 数组
- 周/月目标用**均匀线性模型**：1 月=30 天、1 周=7 天，日减=初始体重×速率÷30（用户选定的口径，勿改成自然日历）

## food 领域口径（已下线入口，待优化；以下为历史确认口径，保留供后续参考）
- 输入只有三大营养素目标（**纯手输 g**，与 calculate 松耦合：用户会从某个档位抄数字）+ 餐次(3/4) + 固定食材 + 自由食材
- 内置食材库 17 种（用户常吃清单：卷心菜/大米生/鸡胸/巴旦木/牛肉/鸡蛋/玉米油/蛋白粉/燕麦片/胡萝卜/土豆/红薯/鸡腿/彩椒/西蓝花/香菇/虾仁）；每 100g 记 `kcal/碳水/蛋白/脂肪/膳食纤维(+糖/钠)`。**分配只用碳蛋脂，纤维等仅统计展示**（用户已确认）
- 数值为“常见参考近似值”，来源口径注释在 builtin-foods；用户可按包装背标新增自定义覆盖
- 固定餐机制：用户声明的固定量（例：每天 500g 卷心菜、固定早餐 30g 燕麦+2 蛋≈100g）**先从全天目标扣除宏量**，剩余再交自由食材补齐 —— 这是用户亲自确认的“先扣再算剩余”语义，任意餐都可固定，未绑餐=全天配菜
- 自由求解按「碳水→蛋白→脂肪」顺序**逐宏扣减交叉带入**（如大米带蛋白、鸡腿带脂）后按角色(carb/protein/fat)均分补齐 → 贴近目标、偏差>5g 时出 warnings 提示（如“实际脂肪高 x g，多来自带脂蛋白…”）
- 蔬菜口径：低能蔬菜（每100g 碳水<10g，如彩椒/西蓝花/卷心菜）在自由池中**不参与碳水均分**（否则会解出几斤离谱克数），按**每餐约 100g 配额**（常量 VEGGIE_GRAMS_PER_MEAL，多选则平分）计入并统计；主食(米/薯/燕麦等)负责碳水，若主食不足会有 warnings。想要更多菜 → 走“固定食材”明确克数。曾踩坑：彩椒被均分碳水→单餐~1.5kg
- 分餐模板：3餐=早30/午40/晚30；4餐=早25/午35/加15/晚25；已绑固定的餐不参与自由分配，自由权重在其余餐之间归一
- 一周采购清单 = 7 天同一菜单按食材 ×7 汇总（用户周日统一备菜场景）；给易购换算提示（鸡蛋≈个、生米≈kg）
- 蛋白粉建议提示按手中罐装背标覆盖；全蛋 ≈50g/个

## checkin 领域口径
- **数据源**：每日体重优先取 `datas/fitness/synced/weights.json`（由 `fitness:sync` 产出），缺失的日期回退到计划 JSON 的 `dailyWeights`（旧计划兜底）；只取 `>= plan.startDate`。见 `analyze.resolveDailyWeights`
- `checkpoints` 只剩 `{ kind, index, date, planWeightKg, note? }`，**不再有 actual 字段**；节点实际值由每日数据就近（`±3 天`）派生；节点日期晚于最新数据日视为未到达，返回空（表格/网页显示 `—`）
- `checkin` 只读：先 `validatePlanFile` 校验（version/结构、daily 日期合法、体重 30~300kg、单日跳变 >2kg 提示、早于开始日提示；晚于目标日视为超期不告警），有 error 则只出校验、不分析
- 分析用 `buildContext`：`daily` = 已填数值按日期升序并算好 `ma7`；`latest`=最后一条；`status`= no-data/ongoing/overdue/reached
- **MA7**：某日往前 7 自然日内已填值的均值，窗口 <`MA_MIN`(3) 条用原始值（抗水分噪音）
- **近况速率**：最近 `RECENT_DAYS`(14) 天的 MA7 线性回归斜率 ×7 = kg/周（正数=掉秤）；全程速率同理
- 计划是**线性模型**：`该日计划体重 = 初始体重 − dailyLossKg × 距开始天数`（夹到目标体重），用 `buildPlan(input).dailyLossKg`
- 周/月节点分**两张表**（`node-table.ts` 共用）：首行是「初始」基线（开始日 + 初始体重）；**期望降幅**=计划减重；**实际降幅(环比)**=同表上一**有数据**节点的 MA7 差；两列都给「kg / 相对初始体重的百分比」；**偏差**=实际(raw)−计划，也给 kg/% 并带「偏重/偏轻/持平」文字；累计减重=初始−实际(raw)。表格下方 `notes` 输出图例（偏差含义 + 箭头含义）
- **颜色/箭头**（`src/checkin/style.ts`，用 `chalk`）：实际降幅 绿↓（减重）/红↑（长胖）；偏差 红▲（比计划重）/绿▼（比计划轻）；累计减重 绿；趋势方向上色。JSON 输出前会递归去掉 ANSI（`output/json.ts` 的 `deepStrip`），保证 `--json` 干净
- 达标判定：最新 MA7 ≤ 目标体重 → reached；`latest.date > 目标日` 且未达标 → overdue（`progress` 出「超期 X 天」并按近况速率重算 ETA）
- ETA：`预计还需 = 距目标 / 近况回归速率`；对比 `estimatedGoalDate` 给提前/延后；已达标则给提前/延后天数
- 覆盖率分母 = 开始日~目标日天数；超期额外记录天数单列
- **计划落盘**：`SavePlanOutput` 直接覆盖同名计划（体重不在计划里，已移除覆盖确认/`--force`）；`OutputPort.write` 支持异步，`runner` 已 `await`
- 输出插槽见上「约定」；阈值常量：平台期 `<0.1kg/周`、偏快 `>计划×1.5`、偏慢 `<计划×0.5`、BMI 健康区间 18.5~24.9

## morning / journey 领域口径
- **只有当天新体重才产生打卡**；同一天重跑幂等，后补体重更新当天快照但保留首次 `completedAt`，不会重复累计或重复发里程碑
- 减脂/维持阶段与每日打卡独立存于 `datas/fitness/journeys.json`；计划文件和同步原始数据保持只读输入，历史不因后续修正而改写
- 减脂晨报判断用最近 14 天回归；默认输出短晨报后复用原 `buildTrackReport` 全部 section，`--brief` 才跳过详细表格。目标候选要求 7 日均线连续 7 个日历日达标，且最近 7 天至少 5 天记录。必须显式 `--graduate`，确认当天仍属减脂旅程，第二天创建维持旅程
- 维持模式不设目标区间，至少 8 次记录且跨度 21 天才判断 28 天趋势；±0.25 kg/周内为稳定。默认输出维持概览表与最近 28 次打卡表；只给趋势判断，不根据单日波动让人增减碳水
- 连续/累计 7、30、100 天与进度 25/50/75/90/100% 为一次性里程碑；`fitness:morning` 先同步，失败时不碰旅程状态

## sync / dataset 领域口径
- **职责分离**：`fitness:sync` 只获取数据并写入 `datas/fitness/synced/<kind>.json`，**不碰计划**；`checkin` 消费数据（synced 优先，plan 兜底）
- 数据文件结构（`SyncedWeightFile` / `SyncedTrainingFile`）：`{ kind, source, syncedAt, range:{from,to}, logs|records }`；内容就是练练接口返回的 `list` **原样**
- 数据源：`getKeepStrongBodyLogs`（体重，pageSize<=100）与 `getKeepStrongTrainingRecords`（训练，pageSize<=50），分页拉全
- 日期口径：文件/接口用 `yyyyMMdd`；对外/计划用 `YYYY-MM-DD`（`toDashed`/`toCompact`）；`weightsByDate()` 输出 `YYYY-MM-DD -> kg`
- **合并策略（按范围对齐源端）**：拉取窗口 `[from,to]` 内以接口为准（新增/更新/**删除**都跟随），窗口外保留本地；重复运行幂等。`SyncWeightsReport` 含 `removed`；默认只拉近 1 年，更早的删除需 `--all`（近 3 年）覆盖到才会清理
- 默认范围近 1 年（`--days 365`），`--all` 拉满近 3 年（接口上限；若不早于某天会报 `earliest allowed date (yyyyMMdd)`，entry 会自动夹到该日重试）；可 `--from/--to`；`--only weight|training|all`（默认 `weight`）；`--dry-run` 只统计不写
- **接口限流约 10 次/分钟**（实测 11 个读请求后返回 429 + `Retry-After`≈50s，客户端 sleep 后重试）：`--all` 全量 = 5 页体重（pageSize≤100）+ 8 页训练（pageSize≤50），必然撞限流等 ~1 分钟；根命令 `pnpm update` / `calendar:sync` 因此改成近 30 天增量（2 个请求），全量走 `calendar:sync:all`
- `trainings.json` 保留原始训练记录（含 actions/groups/dropSets/容量/有氧统计）；日历侧只消费日汇总，动作级分析后续再做
- 训练按 id 去重、按范围对齐源端；同日多条训练在日历发布时聚合，不改原始文件
- API key：`entry/sync.ts` 启动时 `loadProjectEnv()`（keepstrong 导出）读取仓库根 `.env.local` / `.env` 的 `KEEPSTRONG_API_KEY`
- 计划**不再生成** `dailyWeights`（类型可选，仅老计划兜底）；`calculate` 直接覆盖计划，无覆盖保护

## dashboard 领域口径
- 入口 `entry/dashboard.ts` + `src/dashboard/build.ts`（页面拼装）+ `src/dashboard/ui.ts`（共享 CSS/JS helper）；产出 `datas/fitness/dashboard/index.html`（**单页两 Tab**，数据内嵌 + ECharts CDN + Google Fonts）
- 数据源：`datas/fitness/synced/weights.json`；计划取 `--plan`，否则取 `createdAt` 最新的计划，`--no-plan` 关闭
- **Tab1 体重大盘**：KPI、趋势（原始+MA7/30 + 计划 + 乐观/中性/悲观预测，范围切换）、累积、月度、速率、周变化、周内模式、同比 YoY、分段瀑布、平台期、波动性、BMI、日变化分布、打卡热力图（按年堆叠）、日变化热力图、分布、记录质量、极值、可搜索数据表
- **Tab2 打卡复盘**：由 `src/checkin/view-model.ts` 的 `buildCheckinViewModel(planName, plan)` 预计算成可序列化 VM（KPI/节点/偏差/速率/ETA/BMI/建议/校验/里程碑/计划-实际序列），页面只渲染
- 交互：Tab 切换（懒初始化 checkin 图表 + resize）、深色/浅色（改 `data-theme` 后 `C=getC()` 重渲染）、CSV 导出；指标多在浏览器端算（MA/回归在 TS 侧只用于 checkin VM）
- **异常剔除**：与相邻 5 点中位数相差 >8kg 的记录从图表剔除，计入 `removedOutliers` 并在页脚标注（对账源端删除后应不再出现）
- 视觉遵循 `frontend-design` skill（`.opencode/skills/frontend-design`）；本地预览用静态服务（部分工具禁 `file://`）

## 已确认的决策/边界
- 历史：food 与 calculate 拆开是因为“碳水渐降时每个档位都要能重生成配比”，配比绑定某一档宏量而非初始热量；入口结构选型 A（一体 + 预留拆分）。food 现已下线入口待优化
- 未做/以后再做：food 配比优化、角色内自定义占比、训练日/休息日两套菜单、餐次比例可编辑、食材单位换算(个/片)、USDA/中国食物成分表严格溯源、excel/markdown/skill 输出

## 注意
- 仓库历史曾误提交 node_modules 已清理；改动后记得 typecheck 并验证 `calculate`/`checkin` 两条链路
- 此项目是用户个人工具，会在另一台电脑继续开发（依赖 AGENTS.md 恢复上下文）
