# 豆包工作桥 · dsh-doubao-work

把**本机已登录的豆包桌面客户端**里的「工作」模型接入 DeepSeek Harness 的模型选择器。
它是一个 `dsh-doubao-dock@0.11.0` 的精简 fork（MIT）：保留「豆包工作模型 provider」与精简的
「豆包工作」设置/状态面板，把浏览器扫码登录、账号池和账号备份等入口拿掉，并在输入框常驻显示单账号
实时积分，在面板提供额度明细与每日签到。

> 非官方实现，与豆包 / 字节跳动、DeepSeek 无关联。请求经本机豆包桌面客户端的官方页面签名后发出，
> 仍然可能随上游调整而失效，也会真实消耗你自己账号的工作额度。请自行评估账号风险。

## 它解决什么

| 别的路线 | 问题 | 这个 fork |
| --- | --- | --- |
| 拉起豆包客户端在豆包里新建任务会话 | 会话在豆包那边，没有 DSH 的项目上下文，工具也由豆包执行 | 只把**工作模型**当 LLM 用；消息、项目上下文、工具调用与执行全部留在 DSH |
| 桥接网页版 / 网关 | 不定时没有图片输入 | 走桌面客户端「工作」模式同一套协议，支持图片输入（默认开启） |
| 豆包 CLI | 本机没装就不能用 | 直接用已登录的桌面客户端，不需要装 CLI |

和 `dsh-connect-workbuddy` 的定位一样：**只「借」模型能力，不借对方的 Agent 会话**。

## 工作原理

- 作为 bundle 注册 DSH 模型供应商：provider id `doubao`，显示名「豆包工作 · 本机客户端」。
- 只暴露豆包目录里 `default_mode = 3`（工作任务）的模型；「对话」模型不会出现在选择器里。
- 登录态完全复用**已登录的豆包桌面客户端**，有两条读取路径：
  - `transport: auto / direct`（默认 auto）：从磁盘读客户端的 Chromium Cookie 数据库（macOS 用
    Keychain「Doubao Safe Storage」密钥解密，`security` + `sqlite3`），叠加之前保存的 UA / 请求参数；
    **不需要豆包客户端进程在跑**，直接 HTTPS 请求豆包接口（`/chat/completion`、`brief_list`）。
  - `transport: bridge` / 首次没有任何元数据时：通过客户端 DevTools 调试端口（默认 9222）读取账号身份与
    `brief_list` 真实请求参数，并让官方页面代发请求补签名（签名算法不落进插件）。
- 模型输出的 `doubao-tool` 代码围栏会被转成 DSH 的 `tool-call`；实际读写文件 / 执行命令 / 联网由
  DSH 宿主完成，再把 `[tool result]` 回传给模型（提示词模拟的工具调用）。
- 模型在长会话里偶尔会把工具调用写成漂移格式：用 `<doubao-tool>…</doubao-tool>` 标签包住 JSON，
  在 `doubao-tool` 围栏前泄漏 `<|…|>` 内部 token，或在完整句子（`。！？.!?`）后紧贴围栏
  （如 `…点击。```doubao-tool`）。插件会扣留这些原始标记、不展示给用户，把其中的 JSON 交给与标准
  围栏相同的“已声明工具 + 参数 schema”校验；通过后照常生成 DSH 工具调用，工具名未开放、JSON 无效
  或参数不符时仍拒绝，按纠正提示重试一次，仍不通过则明确报 `INVALID_TOOL_CALL`。完整 JSON 仅缺少
  闭合围栏时也会接受，真正截断的 JSON 仍拒绝。普通正文里提到 `doubao-tool`、冒号引入的行内示例与
  普通代码围栏里的示例仍按普通文本处理。
- 图片输入：走官方页面的资源上传通道；默认对所有工作模型开启（上游菜单不返回逐模型模态标记，
  由 `enableImages` 全局开关控制）。
- 确认卡同步：豆包工作流里出现需要用户确认的审批 / 本地操作卡时，插件暂停等待，并在当前会话输入框
  上方显示确认条（`conversation.input.dock`）：显示豆包给出的标题、环境和原始选项，只提供
  「允许本次 / 拒绝」，不记忆「总是允许」。Web 端每 1.5 秒读取本会话的挂起确认，用户点击后把选择交回
  正在执行的请求；等待超过 10 分钟按不可用处理并停止上游。`REQUIRE_ESCALATED`（scene 2）确认按官方
  客户端行为用原始 `{actionType, schemaPayload}` 载荷调 `interaction.submit_decision`，再上传
  `upload_ask_human_warn_result`；其他可动作卡走通用动作提交。官方客户端桥不可用、回调被拒绝或卡面
  缺少可提交字段时，立即停止上游并返回可操作报错，不自动确认。文件夹选择、表单填写等复杂交互分支仍
  会提示回豆包客户端处理。

## 安装与运行

前置：

- macOS（本轮只在 macOS 上验证；源码保留了 dock 原有的 Windows / Linux 分支，未实测）。
- 已安装并登录豆包桌面客户端（`/Applications/Doubao.app`）。
- DSH `0.2.2-rc.5` ～ `<0.5.0-0`（兼容声明保留 0.2/0.3，并适配 `0.4.0-rc.1`；当前 desktop profile：`0.4.0-rc.1`）。

安装方式：在 Harness 的插件页添加本目录，或使用 `plugin_manager` 的 `install_bundle` 指向本目录。
已经装进 desktop profile 的话，本地改动并构建后，对 `include:dsh-doubao-work` 先 `set_plugin(enabled=false)`
再 `set_plugin(enabled=true)` 强制重新加载模块（只设 enabled=true 且状态未变时不会重载）。

首次使用（没有 `~/.config/dsh-doubao-work/state.json`）时：

1. 还没有请求元数据（UA / query），`auto` 会先走 bridge 同步一次：连接 9222 调试端口；客户端没开调试端口时
   会**退出并重启豆包客户端**（`autoRestartRunning: true` 默认开启，会关豆包现有窗口，请先保存）。
2. 读取当前桌面客户端账号 → 保存为 `local` 账号 → 用客户端真实请求参数拉取工作模型目录并写盘。
3. 之后（登录态超过 6 小时后的下一次请求前）只从磁盘重读 Cookie 并直连，**不会再启动豆包客户端**。
   也可以把 `transport` 设为 `direct`（有元数据时完全不碰客户端 / 不碰调试端口）或 `bridge`（旧行为）。
4. 宿主收到 `llm/models-updated` 后模型选择器出现「豆包工作 · 本机客户端」。

在模型选择器里选一个工作模型即可对话（建议先试 `auto_tier_fast` /「较快」）。

### 首次同步与风控验证

- **首次同步等待就绪**：桌面客户端刚启动时，调试端口可能先于登录页请求就绪。插件会等待页面发出带完整
  工作请求参数的签名请求（最多 20 秒）后再读取登录态和模型目录；超时会明确提示「工作页面在 20 秒内
  未就绪」、记录同步失败并保留已保存账号，不会继续用残缺身份抓目录。客户端未运行或未开启调试端口时
  手动重新同步会返回明确的 `DESKTOP_NOT_RUNNING` 提示并记录失败。
- **风控验证等待与继续**：豆包明确拒绝请求（`RISK_CHALLENGE`）且尚未产生任何可见输出时，本轮不再直接
  以冷却错误结束，而是在输入框上方显示「豆包安全验证」卡片，提示到官方客户端工作页查看并在需要时手动
  完成验证。点击「已完成验证，继续」后，插件重新读取当前登录态、解除该账号的本地验证暂停与这次 429
  冷却，并重试原请求；「停止本轮」、取消或超时则保持原失败。已开始输出或结果不确定的请求不会自动重放。
  并发的同账号请求若被冷却拒绝但该账号已进入验证暂停，也会一起等待同一张验证卡。
- **确认卡队列与轮询**：同一会话有多条待确认请求时，卡片显示当前请求并提示剩余数量与后续标题；页面隐藏
  时暂停轮询，回到前台立即刷新。安全验证卡片最长等待 30 分钟，可随时停止。

## 可视化设置面板

入口：DeepSeek Harness → 设置 → **豆包工作**（在「WorkBuddy」与「归档会话」之间）。

- **查看**：当前账号与登录态来源、传输方式是否直连生效、工作模型启用数 / 开启图片输入数、
  最近同步时间、模型目录（启用、图片、思考、工具、订阅专享标记、计费倍率）以及最近 12 条活动。
- **账号管理**：列出全部已保存账号（来源、同步时间、请求暂停 / 冷却状态）并标记当前账号；支持本地切换
  「设为当前」、改名、带确认的移除；可填写可选账号名称后点「打开登录浏览器」，在独立浏览器中登录豆包
  账号，面板会显示登录进度并可取消；成功后自动保存会话、设为当前账号并刷新账号与模型目录；
  `accountSwitchSupported` 开启时可设置自动选择开关与参与账号池（自动
  选择开启时至少保留一个入池账号）；支持「同步到豆包」（确认后通过官方客户端账号菜单切换并核对身份，
  仅 `desktopAccountSwitchSupported` 且账号已验证身份时可用）；「导出备份」下载包含登录 Cookie 的 JSON
  文件，「导入备份」在确认后上传文件并逐一验证会话、新增或更新对应账号。备份文件请妥善保管，不要分享。
  当前生产连接下自动选择通常不可用，面板会显示不可用原因并禁用它，手动切换不受影响。
  有未保存的模型修改时，切换当前账号或移除当前账号会先确认（取消则不切换且保留草稿）；改名、自动选择、
  调整账号池与移除其他账号不会重置未保存的模型草稿。切换/移除当前账号后模型草稿按新账号配置重置；
  同账号外部模型目录更新时，未修改的草稿会自动跟随更新，已修改的草稿会保留。
- **实时积分**：显示官方套餐名、可用积分、七天内到期积分，以及套餐积分 / 活动赠送额度等明细窗口的
  剩余额度、已用进度与重置时间；面板打开期间每 30 秒自动刷新，也可点「刷新积分」立即强制读取。
  积分来自当前登录账号的官方额度接口，只读展示，不修改账号设置。
- **输入框常驻积分**：当前会话选中 `doubao` 提供商时，在输入框模型选择器左侧显示 `豆包 · 可用积分`
  （例如 `豆包 · 8,042`）；每 30 秒自动刷新，窗口回到前台或页面可见时立即刷新。读取失败时保留上次
  余额，悬浮提示展示套餐、可用 / 到期积分与更新时间；选中其他提供商时不渲染，避免与对应插件的积分条重叠。
- **每日签到**：显示今日（按北京时间）的签到状态与原因；「立即签到」提交当前账号的一次领取请求，
  「核对状态」只读打开官方活动页确认当前账号今日状态，不提交领取；账号列表每行显示该账号的签到徽标，
  并提供「签到」「核对」按钮直接操作该行账号，不需要切换当前账号。有多个账号时签到卡片提供「全部签到」，
  逐个处理全部已保存账号；已签到账号自动跳过，待核对或暂不可签到的账号不会重复提交。「每日自动签到」
  默认关闭，开启后每天北京时间 09:00 起自动签到；当天 09:00 后开启或插件启动时会补签未完成账号，
  已签到账号自动跳过。对已提交但结果未确认的请求保留核对屏障，不会盲目重试。
- **设置**：登录态读取方式（`auto` / `direct` / `bridge`）、图片输入开关、自动重启豆包客户端开关。
  点「保存设置」后立即生效（切换传输方式下次请求即按新方式选路；图片开关会同步改写模型目录）。
- **重新同步登录态与模型**：重新读磁盘 Cookie（`direct` / `auto`）或经客户端桥接（`bridge`）同步，
  并刷新模型目录；成功后立即重新拉取当前账号积分，无需等待下一次 30 秒轮询。
- 面板保存的三个选项写入 `~/.config/dsh-doubao-work/runtime-settings.json`，重启后优先于
  `cordis.patch.yml` / 插件 Config 里的默认值；Config 仍作为未保存过时的默认来源。
  `enabled` 开关不在此面板内，仍在插件管理里启停：插件停用后本面板也会随模块卸载而消失。
- **模型管理**：模型目录每行可启停、上移 / 下移、展开编辑名称、工作模型 Key、上下文长度、输出上限、思考
  模式以及图片 / 思考 / 工具能力；保存时保留目录中的隐藏元数据（角标、倍率、推理档位、订阅要求等），并
  携带 `expectedRevision` 与当前账号绑定防止覆盖他人修改。支持撤销、重新加载、刷新模型目录（可能启动
  豆包客户端）以及按能力运行模型测试（文本 / 图片输入 / 思考 / 生图；会发起一次真实请求并可能消耗积分）。
  保存或测试遇到配置版本冲突时提示并可直接加载最新配置。测试只针对已保存配置，未保存修改时会禁用测试。
- **工作超时**：可调整首段响应超时（1–3600 秒）、空闲超时（1–3600 秒）和单次任务总时限（1–240 分钟），
  总时限不能短于前两项；保存使用条件更新，其他页面已修改时提示冲突并保留草稿、可重新加载最新设置。
- **诊断与维护**：可折叠诊断摘要只展示安全运行字段（版本、平台、账号数、暂停 / 冷却计数、模型数与来源、
  登录态、存储保护、最近签名桥状态、工具执行边界），不展示 Cookie、UA、账号 ID 或凭据绑定细节；有已保存
  账号时登录态显示「已保存登录态」，不显示误导性的「待同步」；支持
  刷新诊断。最近活动卡片提供带确认的「清空活动」。
- **面板 API** 挂在宿主已鉴权的 `/plugins/dsh-doubao-work/*` 上：`GET /state`、`POST /settings`、
  `POST /refresh`、`GET /quota`、`POST /quota/refresh`、`POST /checkin`、`POST /checkin/status`、
  `POST /checkin/all`、`POST /checkin/settings`、`GET /confirmation`、`POST /confirmation/answer`、`POST /models/save`、
  `POST /models/discover`、`POST /models/test`、`POST /work-timeouts`、`POST /activities/clear`、
  `GET /diagnostics`、`GET /login/status`、`POST /login/start`、`POST /login/cancel`、
  `POST /accounts/activate`、`POST /accounts/save`、`POST /accounts/remove`、
  `POST /accounts/auto-switch`、`POST /accounts/export`、`POST /accounts/import-file`。除显式导出接口
  `/accounts/export` 返回备份所需的会话 Cookie 外，其余响应均不返回 Cookie、UA 等凭据内容；
  导入接口的请求体上限放宽到备份大小限制，其他接口仍限制 32 KiB；`/settings` 仅接收
  `transport`、`enableImages`、`autoRestartRunning` 三个字段；`POST /checkin` 与 `POST /checkin/status`
  可带 `{ id }` 指定已保存账号，省略时操作当前账号；`POST /checkin/all` 逐个处理全部已保存账号。

### 配置（插件 config）

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 启用豆包工作模型桥接 |
| `autoRestartRunning` | `true` | 仅在走 bridge（首次引导 / bridge 模式）且豆包未开调试端口时，自动退出并带调试端口重启 |
| `transport` | `auto` | `auto`：有元数据就用磁盘 Cookie 直连，缺元数据才用 bridge 同步一次；`direct`：只用磁盘 Cookie，绝不启动客户端；`bridge`：始终经官方客户端页面签名 |
| `enableImages` | `true` | 为所有工作模型开启图片输入（个别模型不支持时可关） |
| `allowedPluginTools` | `[]` | 额外允许交给豆包模拟调用的插件工具全名（默认只放行 Harness 内置工具） |

环境变量：`DOUBAO_WORK_BRIDGE_PORT`（默认 9222）、`DOUBAO_WORK_HOME`（默认 `~/.config/dsh-doubao-work`）、
`DOUBAO_WORK_SIGNED_BRIDGE` / `DOUBAO_WORK_DESKTOP_IDENTITY`（默认开启，不建议改）。
状态文件 `~/.config/dsh-doubao-work/state.json`（凭据用本机 `credentials.key` 的 AES-GCM 密封）。

## 已验证 / 未验证

已在本机真实账号上验证（2026-12-21）：

- 桌面客户端 CDP 登录态读取：拿到账号 `3367150575434896`、Cookie 长度 3535，客户端设备身份一致。
- 无客户端直连（2026-12-21 18:05 实测，豆包进程不存在、9222 关闭）：从磁盘解密 28 条 Cookie，
  直接 POST `/brief_list` 得到 22 个模型；直接 POST `/chat/completion` 得到「1+1 等于 **2**。」。
- 无客户端整条插件链路（新建临时 state，旧 capturedAt + 过期 Cookie 占位 → auto 走磁盘刷新）：
  23 项目录、22 启用、22 开图片，adapter 拿到回复「2」，前后 `pgrep` 均无豆包进程、端口均关闭。
- 无客户端直连的工具调用：`auto_tier_fast` 输出 `read_file` 的 `tool-call`（`finish: tool-calls`）。
- 无客户端直连的图片输入：上传红色 PNG → 回答「红色」。
- 用桌面客户端真实 `brief_list` 参数拉目录：23 项（22 个工作模型 + 生图），22 个默认启用；若用网页版
  `aid=497858` 参数只能拿到 3 个自动档模型，所以 fork 把客户端真实请求参数一起带上了。
- DSH 宿主里插件 entry fiber `active`，自动写入账号（source `local`）与模型目录（22/23 开启图片）。
- 经 adapter 层真实调用：`auto_tier_fast` 流式返回「1+1 等于 2。」（约 3 秒）。
- 工具调用：声明 `read_file` 后，`auto_tier_fast` 输出 `read_file` 的 `tool-call`（`finish: tool-calls`）。
- 图片输入：上传 160×120 红色 PNG，`auto_tier_fast` 回答「红色」。
- `pnpm typecheck`、`pnpm build`、`pnpm test`：2022 passed / 9 skipped（99 文件；已删掉上游 UI、发布脚本
  与上游浏览器登录流程测试；新增 Cookie 解密、面板设置、面板积分/签到接口、输入框积分条、
  面板浏览器登录入口、工具调用格式漂移归一化与前端展示逻辑测试）。
- 可视化面板（2026-12-21 20:24–20:27，桌面宿主设置窗口）：设置 → 豆包工作 可打开，显示账号
  「七年择夏瑾凉安」、直连生效、21 / 22 启用、21 个开启图片、模型目录与最近活动；
  把图片输入关掉保存后 `runtime-settings.json` 与 `state.json` 同步变为关闭，再开启保存恢复为 21，
  且生图入口 `image-gen` 保持 `images:false`（修复了再开启时把生图入口也设为 images:true 触发校验失败的问题）。
  强制停用再启用插件后设置能读回。新增 `tests/panel-settings.test.ts` 覆盖上述回归。
- 实时积分与签到面板（2026-12-21 21:21–21:23，桌面宿主设置窗口）：重载插件后显示官方套餐
  「标准套餐」、可用 8,042 积分、5,942 积分将在 7 天内到期，以及「套餐积分」2,100 / 2,100、
  「活动赠送额度」已用 1,458 / 7,400、剩余 5,942 及各自重置时间；点击「刷新积分」后额度更新时间
  从 21:21 更新到 21:22，随后 30 秒自动刷新在 21:23:23 再次更新 `quota.updatedAt`。
  「核对状态」只读打开官方活动页并返回「今日已签」，面板状态同步更新且「立即签到」按钮禁用；
  未提交真实领取请求。`tests/panel-actions.test.ts` 覆盖额度缓存/强制刷新、签到幂等、待核对拦截、
  只读核对确认后可重试、失败安全报错与自动签到开关持久化；`tests/panel-client.test.ts` 覆盖积分格式化
  与签到状态推导。
- 手动停止生成修复（2026-12-21 20:36–20:38 实测）：此前 `direct` 模式下 `break_stream` 的 Content-Type
  是 `application/json`，豆包网关返回 HTTP 502，停止未被确认，账号被持久化为 `GENERATION_UNCONFIRMED`
  并暂停后续请求（正是「上一笔生成的停止结果尚未确认」报错）。改为与 bridge 一致的
  `application/json; encoding=utf-8` 后，真实流式生成 abort 得到 HTTP 200、`status_code:0`，
  结算为 `cancelled` 而不是 `uncertain`；随后一条完整请求正常返回。已有暂停屏障可用面板的
  「重新同步登录态与模型」重读磁盘 Cookie 并通过 `resumeAccountScheduler` 解除。
- 确认卡同步（2026-12-21 22:24–22:37，真实桌面宿主 + 豆包官方客户端）：在独立测试会话用豆包「较快」
  模型触发真实文件确认卡，输入框上方确认条实际显示标题「确认操作或授权」、豆包原始选项「允许 / 拒绝」
  和「允许本次 / 拒绝」按钮。点「拒绝」后确认条收起，同一轮流在 10 秒内继续输出（内置写入被沙箱拒绝），
  26 秒后正常结束；点「允许本次」后同一轮流继续，模型用本次宽限沙箱成功把 `hello` 写入真实磁盘的
  `confirmation-probe.txt` 并回读确认，44 秒后正常结束，界面明确显示该宽限仅本次生效。真实抓到的
  `REQUIRE_ESCALATED`（scene 2）卡片 `schema_payload` 含 `client_option.params.authorization_id` 与
  `server_option.{callback_id,scene,params.approve}`；仅上传结果或仅调用带通用包装的后台 RPC 都不足以
  续流，必须按客户端原样提交原始载荷并上传 `upload_ask_human_warn_result`。离线测试覆盖允许/拒绝映射、
  `REQUIRE_ESCALATED` 原始载荷与回调上传、重复帧、失败兜底、宿主挂起确认的会话隔离/超时/中止。
- 风控验证等待、首次同步就绪等待、模型 / 超时 / 诊断 / 清理与确认卡队列（2026-12-22）：新增
  `tests/adapter-verification-wait.test.ts`、`tests/desktop-signer-ready.test.ts`、
  `tests/desktop-sync-ready-timeout.test.ts`、`tests/panel-maintenance.test.ts` 并扩展
  `tests/panel-client.test.ts` 等覆盖等待与重试边界、浏览器登录态文案、错误码保留、模型字段保留与冲突、
  超时条件更新与冲突、诊断脱敏、确认队列与确认暂停。另在临时测试页用真实 React + 无头 Chrome 驱动
  `SettingsPage` 与 `ConfirmationDock`，验证了模型启停 / 冲突重载 / 思考测试 / 目录刷新、工作超时
  冲突、诊断脱敏、确认后清空活动、确认卡队列切换以及页面隐藏时停止轮询、恢复可见后立即刷新。
- 多账号面板（2026-12-22）：新增 `tests/panel-accounts.test.ts` 覆盖安全账号快照、本地切换、改名、
  自动选择与账号池校验、显式备份导出（含超过 32 KiB 请求体的导入）、导入结果摘要、移除当前 / 非当前账号
  且凭据不泄露；并在临时测试页用真实 React + 无头 Chrome 验证账号列表、自动选择 / 池锁定、本地切换、
  同步到豆包确认、行内改名、真实文件下载导出、文件上传导入（确认提示与结果摘要）、移除到空账号未登录状态。

未验证：

- 没有在 DSH 网页选择器里目视确认模型分组（当前桌面宿主会话凭证只在 Electron 内存里，真实 Chrome 无法访问；
  本轮改在桌面端设置窗口验证面板），宿主注册与发现逻辑已验证。
- 没有跑完整的「DSH 选模型 → 多轮工具执行 → 图片上下文」长会话；工具/图片/流式分别测过。
- 上游改版、风控（`710022004` 等）没做压力测试。直连模式不带官方页面签名，若遇到风控可把
  `transport` 切回 `bridge`。账号切换、过期 Cookie 的自动刷新未真实复现账号切换（6 小时后的
  「读磁盘 Cookie → 直连列表」已在临时 store 里复现）。
- 全新安装（从未同步过元数据）时仍需用 bridge 跑一次拿到 UA / 请求参数；那一次会连接/启动客户端。
  当前机器的状态已同步过，之后可以完全不启动客户端。
- 没有在真实账号上再次提交今日签到领取（官方活动已确认今日已签到，不应重复领取）；签到提交成功、重复
  点击幂等、未确认屏障、确认后重试、自动签到开关与防重复领取由离线注入测试覆盖。每日 09:00 自动补签
 的真实定时触发未在官方页面实测。
- 风控验证等待（卡片 → 官方页面验证 → 点击继续重读登录态 → 重试原请求）与首次同步 20 秒超时提示
  目前只有离线 / 组件测试覆盖，尚未在完整重启后的真实桌面宿主里触发一次真实风控验证；超时路径的真实
  20 秒等待也未在真实客户端上复现。
- 多账号的「同步到豆包」真实菜单切换与「导入备份」真实浏览器会话验证尚未在真实桌面客户端 / 真实账号上
  端到端实测；目前由离线服务测试、面板 HTTP 测试和模拟接口的组件交互测试覆盖。自动选择账号在生产共享
  签名桥下默认不可用。
- 真实端到端只验证了 `REQUIRE_ESCALATED`（scene 2）确认卡；`PRE_TOOL_CALL_SAFETY`（scene 11）等需要
  额外授权选择或目录选择的卡片尚未实测，仍可能回退到报错。官方客户端内部入口随客户端升级可能变化。
- 工具调用格式漂移已由离线解析 / adapter / 分片流测试覆盖（`<doubao-tool>` 标签、泄漏 token 前缀围栏
  解析为已声明的工具调用；未声明工具、schema 不符、无效 JSON 仍拒绝并最多纠正重试一次）；真实长会话
  中的漂移样例取自本机会话记录，尚未在修复后重新跑长会话验证是否还会再次漂移。
- Windows / Linux 未实测。

## 与上游 dsh-doubao-dock@0.11.0 的差异

- 去掉：上游 Web 设置面板（263KB 的 `client.js`）、`/plugins/dsh-doubao-dock/*` 全量路由、
  上游完整浏览器扫码登录流程与上游完整账号池 UI（已补回精简的独立浏览器登录入口、多账号列表、切换、
  自动选择开关 / 池与备份导入导出）、
  上游 docs / 发布脚本 / 测试。
- 重新加入：精简的 `client.js`（`dsh.client` Web 入口，React 组件 + `settings.section` slot），
  当前账号的实时积分卡片（30 秒自动/手动刷新、额度明细）与签到卡片（立即签到、只读核对、全部签到、每日自动签到），
  模型目录编辑 / 测试 / 刷新、工作超时、诊断摘要与活动清理，以及
  精简多账号列表（每行含按账号签到 / 核对）/ 切换 / 备份导入导出与独立浏览器登录入口，以及
  `/plugins/dsh-doubao-work/{state,settings,refresh,quota,quota/refresh,checkin,checkin/status,checkin/all,checkin/settings,confirmation,confirmation/answer,models/save,models/discover,models/test,work-timeouts,activities/clear,diagnostics,login/status,login/start,login/cancel,accounts/activate,accounts/save,accounts/remove,accounts/auto-switch,accounts/export,accounts/import-file}`
  面板接口；`/settings` 仅覆盖 transport / 图片 / 自动重启三项设置。
- 增加：`readDesktopSignerSession`（CDP 读桌面登录态 + `brief_list` 真实请求参数、设备与 UA）、
  `DockService.ensureDesktopAccount`（懒加载同步、并发去重、6 小时刷新、失败回退旧账号）、
  `autoRestartRunning` 默认 `true`、`enableImages` 全局开关（默认 `true`，替代上游逐模型图片开关）。
- provider id 仍是 `doubao`（与原 dock 冲突：不能同时启用两个 `llm.registerAdapter(['doubao'])` 插件）。

## 开发

```sh
cd "/Users/diaowanjun/DeepSeek Harness/dsh-doubao-work"
pnpm install --ignore-scripts
pnpm typecheck && pnpm test && pnpm build
node --import tsx scripts/dev-service-sync.ts   # 真实同步（会重启未开调试端口的豆包）
node --import tsx scripts/dev-live-call.ts      # 真实模型流式调用（消耗额度）
node --import tsx scripts/dev-live-tool.ts auto_tier_fast   # 工具声明 → tool-call
node --import tsx scripts/dev-live-image.ts auto_tier_fast # 图片上传 → 读图
```

上游：<https://github.com/Jensen0925/dsh-doubao-dock>（MIT，见 `LICENSE`、`THIRD_PARTY_NOTICES.md`）。
