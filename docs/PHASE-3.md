# QuotaFlow Phase 3 · Dashboard 与部署

**状态** 已启动 · 2026-11-28

## 首个本地控制切片

CLI 新增本地 Dashboard：

```sh
bun run src/cli.ts dashboard --config quotaflow.config.json
# http://127.0.0.1:8788/
```

首个切片提供：

- 首页提供协调智能体对话和工作流状态。选择项目并描述目标，智能体使用支持只读的执行通道询问验收条件或拟定步骤。工作台保留对话，可继续补充要求和调整计划。
- 点击「确认并运行」后，工作流使用现有额度、预算和并发调度依次执行步骤。执行者使用可写任务，审查者使用只读任务。每一步接收前一阶段的检查点。待额度、失败、取消和完成状态在首页显示，点「查看任务」可读取结果和执行记录。
- 「任务」可直接创建单个任务。检查点发布、机器人批准与合并由协调者在各自的操作界面确认。
- 在「任务」或「合并门禁」点「从 PR 创建任务」，粘贴已配置项目的 GitHub 合并请求链接。已有门禁的 PR 可在所在行点「创建任务」。确认源提交和目标提交后，可创建只读代码审查或填写要求的修改任务，再从任务详情启动。手动只读审查支持派生仓库的 PR。修改任务遵守项目的来源授权。任务固定使用预览确认的提交，审查结论显示在工作台。
- 对于已映射的 GitHub.com 仓库，协调者可从已完成的可写任务发布检查点。系统使用本机已登录的 GitHub CLI 用户推送和创建合并请求，GitHub App 提供草稿转审查、批准和合并操作。发布确认展示仓库、分支、检查点、目标分支和发布账号。修复任务在原提交仍匹配时快速前进到新检查点。
- 任务详情根据任务状态和活跃尝试标记当前阶段，显示等待原因、下一步和可用操作，并保留执行记录、检查点、提示词、交接笔记和事件时间线。
- 合并门禁默认展示每个合并请求的最近记录，支持查看历史阻断原因、计划动作和同一提交的复跑记录。已生成的审查或修复任务可与其关联提交的门禁互相跳转。
- 预算页展示用量、余额、活跃租约和执行通道，并链接到账户预算设置。
- 左侧「设置」提供项目仓库、执行通道、额度观测、账户预算和 GitHub 集成的表单。常规页显示配置文件、SQLite 数据库和独立工作树的位置。
- 组合筛选：项目与时间范围作用于任务、事件和 GitHub 数据；Tasks 可再按 Lane 筛选，GitHub 可再按审查状态筛选，筛选偏好保存在本地浏览器。
- 实时事件：`/api/events/stream` 通过 SSE 从 SQLite event cursor 增量推送任务和运行状态，断线后自动重连。
- 受控任务操作：支持 `start`、`cancel` 和 `retry`，均要求明确确认；动作请求写入 `dashboard_action`，Worker 启动和退出写入独立生命周期事件。
- 任务页的「清除历史记录」默认选择已取消任务，按所选项目和状态预览数量。确认后从工作台列表、统计和事件流移出任务。操作记录、执行尝试、检查点和用量保留，可用 `task show` 与 `task events` 追溯。
- 聊天和已确认计划保存在任务记录里。归档一个已结束工作流下的所有任务后，首页也会移出该工作流。
- 受控 GitHub 操作：配置 GitHub App、显式允许 Bot 批准并映射仓库后，可对 current-head 门禁执行 `approve` 或 `merge`。操作前重新拉取 PR，HEAD、分支或 fork 变化会中止；合并还会重新检查 CI、审查和 mergeable 状态。
- 状态备份与恢复：`backup create` 可在服务运行时生成一致性 SQLite 快照，`backup inspect` 只读验证完整性、schema 和记录数，`backup restore --force` 在停机窗口内原子替换数据库并保留回滚副本。

服务默认绑定 `127.0.0.1:8788`，通过 `--host` 选择回环地址。`start` 为已到期且没有活跃尝试的 `queued` 或 `waiting_quota` 任务派生一次性 Worker。Worker 通过 `worker once --task-id` 定向领取任务，按当前配置检查执行通道、额度和预算。

设置保存使用 CLI 的配置校验，并原子替换配置文件。每次提交都核对读取时的修订，避免覆盖其他窗口或编辑器的更改。项目、通道、预算和门禁规则在后续操作中读取新配置。Webhook 的监听地址、端口、接收路径和凭据变量名在该服务启动时加载。数据库和工作树路径可在常规页查看，磁盘位置变化需要重启服务。

在「设置 → 执行与额度 → 角色的执行代理与模型」可分别指定协调者、工作者和审查者的执行通道。从 PR 导入的只读审查使用审查者通道。通道定义代理、模型和账户，原有额度、预算及并发规则继续适用。配置文件的 `routing.roleLanes` 将 `coordinator`、`worker` 和 `reviewer` 映射到通道编号。省略角色时按优先级自动选择。协调者和审查者需使用支持只读的通道。

### Magpie 自动额度

在「设置 → 执行与额度」的 Magpie 通道中，将「额度来源」设为「Magpie 自动同步」，并填写上游服务标识，例如 `opencode-go`。同一服务有多张额度卡片时，用 Magpie 的账户标识定位其中一张。配置文件中对应通道的 `magpieQuota` 为 `{ "provider": "opencode-go", "reservePercent": 0 }`，可选 `user` 对应账户标识。通道的服务地址用于读取 `/v1/magpie/quotas`。

工作台显示各窗口的剩余百分比、观测时间和可用的重置时间。普通任务需要每个受限窗口的剩余百分比高于保留值，并继续满足预算、并发和冷却条件。读取失败、额度不足或读数已过期时，工作流等待下次有效读数。工作台按需刷新并在 30 秒内复用一次成功请求。读数超过 5 分钟或到达窗口重置时间后，调度需要更新读数。

### 本机服务与发布验证

macOS 当前通过 `com.quotaflow.dashboard` LaunchAgent 常驻，并由现有健康检查每分钟确认 `/api/health`。Dashboard 不经过 Cloudflare Named Tunnel，也不会暴露到公网。

受控 PR #152 在 Bot 批准后以精确 HEAD 合并为 `d42c690`。合并后的 `main` 提交通过 [Android CI](https://github.com/wangxso/mcarplay/actions/runs/46128177378) 与 [Instrumentation](https://github.com/wangxso/mcarplay/actions/runs/46128177328)。Dashboard App merge 最初因缺少 `Contents: write` 被 GitHub 拒绝，最终合并使用仓库管理员授权路径。GitHub App 与 installation 的 `contents: write` 权限随后已完成设置、安装侧确认和 API 复核，Dashboard 也已重启刷新令牌。上述结果记录在[受控 PR 合并证据](evidence/phase3-github-controlled-pr-merge-2026-11-28.json)与[权限修复证据](evidence/phase3-github-app-contents-write-resolution-2026-11-28.json)。

第二个受控 PR #153 关联 Issue #81，在本地完整门禁和 current-head CI 通过后由 Dashboard App 于 exact HEAD `1e121ec` 提交 Review `6097234663`。门禁随后进入 `ready_for_human_merge`，同一个 App 通过 `contents: write` 权限以 merge commit `aa0a2b8` 完成合并，`mergedBy` 为 `app/quotaflow-review-gate-wangxso`，没有管理员回退。演练还发现并修复了 pending／missing Check 被错误物化为 `ci_fix` 任务的问题。Issue #81 的跨三条记忆路径统一和旧键迁移仍未完成，因此本 PR 只作为关联而不关闭该 Issue。

`aa0a2b8` 的 post-merge Android CI 随后连续三次收到 Robolectric 下载 Maven Central 429，而 Instrumentation 正常通过。受控 PR #155 将 API 21/35 两个 `android-all-instrumented` 运行时改为 Gradle 预取到 `app/build/robolectric-runtime`，测试 JVM 通过 `robolectric.dependency.dir` 本地加载。修复提交 `6985739` 经 Dashboard App 批准并合并为 `047cbbb`，不再通过机械重跑掩盖依赖下载竞态。证据见 [Robolectric 预取记录](evidence/phase3-github-ci-robolectric-preload-2026-11-28.json)。

随后 `047cbbb` 的 post-merge Instrumentation 暴露 RGP08 启动崩溃缺少内部重试。受控 PR #157 统一了 RGP07/RGP08 的 crash-only 判定，只在 `shortMsg=Process crashed` 且没有任何测试结论时重试一次，断言失败和超时仍立即失败。修复提交 `099ee2c` 经 Dashboard App 批准并合并为 `25ea99a`。该 merge commit 的 Android CI 通过，Instrumentation 在首次 guest system crash 后由新 runner 的第二次同 SHA attempt 通过。证据见 [RGP08 重试记录](evidence/phase3-github-rgp08-crash-retry-2026-11-28.json)。

## 视觉方向

界面参考 T3 Code 的桌面工作台密度。首页并排显示协调智能体对话与工作流状态。项目切换、最近任务和实时连接状态位于侧栏，单个任务、合并门禁和设置使用各自的页面。

运行时不从 CDN 加载字体、脚本、样式或图片。动态任务、日志、PR 和 handoff 文本全部通过 `textContent` 写入页面，避免把仓库或 CI 内容解释为 HTML。

## Web 安全边界

- 默认且仅允许回环监听。
- 页面使用严格 CSP，禁止第三方脚本、样式、frame 和表单提交。
- API 设置 `nosniff`、`DENY` frame 和 `no-referrer`。
- 设置接口回传本地数据位置、可编辑字段和凭据配置状态。可填写新值替换私钥路径和服务地址，自定义启动命令随配置文件保留。
- 读接口只接受 GET。写操作只接受带同源 Origin、HttpOnly 会话 Cookie 和 CSRF header 的 JSON POST。
- Session TTL 为 8 小时，Cookie 为 `SameSite=Strict`，session 与 CSRF token 只保存在 Dashboard 进程内存。
- 写操作要求 `confirmTaskId` 与目标任务完全一致，并用客户端 `requestId` 做持久幂等。
- 状态修改与 `dashboard_action` 审计事件在同一 SQLite 事务提交。
- `start` 的持久幂等阻止同一 `requestId` 重复派生 Worker；`dashboard_worker_started`、`dashboard_worker_exited` 和 `dashboard_worker_spawn_failed` 记录进程结果。
- GitHub 写操作要求输入完整 `owner/repo#pull@headSha`，并使用 `requestId` 在 `github_deliveries` 中原子登记 `running`、`succeeded` 或 `failed`。未知结果不会自动重放外部请求。
- Bot 批准使用当前 HEAD 的正式 Review。合并必须在重新拉取快照后通过当前门禁，并向 GitHub 发送同一 `headSha` 和固定 merge commit 策略。
- Worker 输出写入状态目录下的 `.quotaflow/dashboard-workers/<requestId>.log`，新文件权限为 `0600`；不会把 session 或 CSRF token 写入页面或日志。
- Worker 日志只对同一任务、同一 `requestId` 的 `start` 审计事件开放。读取上限为最后 64 KiB，拒绝符号链接，并清理 ANSI、控制字符和常见令牌、密码、私钥格式。
- Task/Event/PR 文本作为不可信内容展示。

审批和合并各有独立的权限、目标确认和持久幂等记录。

## 主要 API

- `GET /api/health`
- `GET /api/overview`
- `GET /api/events/stream`
- `GET /api/session`
- `GET /api/tasks`
- `GET /api/tasks/:id`
- `GET /api/tasks/:id/checkpoint`
- `GET /api/tasks/:id/publication`
- `GET /api/tasks/:id/workers/:requestId/log`
- `GET /api/task-history`
- `GET /api/github`
- `GET /api/budgets`
- `GET /api/config`
- `GET /api/settings`
- `POST /api/settings`
- `GET /api/workflows`
- `GET /api/workflows/:id`
- `POST /api/workflows`
- `POST /api/tasks`
- `POST /api/tasks/:id/actions`
- `POST /api/tasks/:id/publication`
- `POST /api/task-history`
- `POST /api/github/actions`

## 独立发行包与启动验证

`bun run build:standalone` 生成当前平台的独立 CLI 和本地 Dashboard。`--target <平台-架构>` 可跨编译，`--all` 生成 macOS、Linux glibc 和 Windows 的六个 x64／arm64 归档。每个归档包含示例配置、构建信息和 Bun 许可说明，并附 SHA-256 校验文件。 [安装与验证指南](deployment/standalone.md)

独立 Dashboard 通过自己的可执行文件启动 `worker once`。Windows 监督器从包内读取 PowerShell 和 C# 源码，在启动和恢复核验时写入独立临时目录。Windows 上的 Unix 归档显式设置可执行权限，macOS 生成的归档省略系统元数据。Ubuntu runner 验证修复了 `/proc` 中内核线程零值字段的处理，Windows 备份使用可写句柄确保 SQLite 文件可同步到磁盘。

启动检查在仓库外解压归档，校验帮助、配置和 Dashboard 资源，再通过受控 `start` 执行本地任务。验收项包含 Git 检查点、Worker 退出码、零活跃进程的停止凭证，以及独立数据库的备份恢复。WSL2 检查在 Ubuntu 子系统内访问回环 Dashboard。 [启动验证证据](evidence/phase3-standalone-2026-11-28.json)

## 下一步

1. 补齐跨平台服务自启动和升级迁移说明。
2. 完成公开发行所需的项目授权条款与嵌入运行时 SBOM 和许可声明复核。
