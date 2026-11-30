# QuotaFlow

[English](README.en.md) · [路线图](ROADMAP.md#中文) · [贡献指南](AGENTS.md)

QuotaFlow 是一个额度感知的 AI 软件研发调度工具。它按账户额度、并发和预算安排 Codex 或 OpenCode 执行任务，将改动保存在独立的 Git 工作树和检查点中，供中断后恢复。

**当前状态（2026-11-28）**　Phase 0 技术门禁有条件通过。Phase 1 单机 CLI 已具备三平台监督、检查点恢复、预算审计和可选交接笔记。Phase 2 核心闭环完成：同 HEAD CI、独立审查、Draft 与人工合并门禁、签名 Webhook、双层幂等、受限任务物化、只读审查、Bot 批准、CI 日志分类、同 SHA 限次复跑和真实 CI 修复均已验证。稳定入口为 `https://quotaflow-hooks.wangxso.com/github/webhook`，由 macOS launchd 监督。Phase 3 Dashboard 已提供实时任务视图、组合筛选、Worker Run 与受限日志，以及受控任务和 GitHub App 写操作。受控 PR [#152](https://github.com/wangxso/mcarplay/pull/152) 暴露 `Contents: write` 权限缺口后，GitHub App 与 installation 权限已完成修复。第二个受控 PR [#153](https://github.com/wangxso/mcarplay/pull/153) 随后由 Dashboard App 在 exact HEAD `1e121ec` 批准，并由 App 以 merge commit `aa0a2b8` 合并，无需管理员回退。该演练同时修复了 pending／missing CI 被误物化为修复任务的问题。后续受控 PR [#155](https://github.com/wangxso/mcarplay/pull/155) 将 Robolectric 运行时改为 Gradle 预取和本地目录加载，消除了共享 runner 的 Maven Central 429。受控 PR [#157](https://github.com/wangxso/mcarplay/pull/157) 又为 RGP08 增加仅限启动进程崩溃的单次内部重试。最终 `main` 的 `25ea99a` 在重新分配一次 runner 后，Android CI 与 Instrumentation 均通过。 [Phase 1](docs/PHASE-1.md) · [Phase 2](docs/PHASE-2.md) · [Phase 3](docs/PHASE-3.md) · [App merge 证据](docs/evidence/phase3-github-controlled-pr153-2026-11-28.json)

## 当前功能

- **任务调度**　SQLite v10 持久化任务、尝试、事件、预算租约、GitHub 门禁和 CI 复跑记录。调度器以事务方式预留账户并发槽位、额度和已配置预算。`budget audit` 可审计到期租约，恢复产生的 unknown hold 会联动账户冷却。
- **执行与恢复**　CLI 支持提交、查看、取消和重试任务。Windows 使用 Job Object。macOS 原生监督器跟踪根进程、子进程和进程组。Linux 以 subreaper 收养 detached 后代并扫描 `/proc`。保存检查点和恢复任务均要求独立验证的停止凭证。已启动的受监督尝试在缺少凭证时进入 `blocked`，并保留写入权。只读任务使用 Agent 原生只读策略，并在完成后校验工作树未变化。`--handoff` 可在中断后把与检查点匹配的简短笔记交给下一个 Agent。
- **状态备份与恢复**　`backup create` 使用 SQLite `VACUUM INTO` 创建在线一致性快照，原子写入目标，POSIX 文件权限为 `0600`。`backup inspect` 只读验证完整性、schema 和关键记录数。`backup restore --force` 在校验来源和复制文件 SHA-256 后原子替换数据库，并保留恢复前的数据库及 WAL／SHM 作为回滚副本。恢复前必须停止 Dashboard、Webhook 和健康检查服务。 [备份恢复说明](docs/deployment/backup-restore.md)
- **模型接入与用量**　默认 Codex App Server 与 OpenCode Adapter 支持 Windows、macOS 和 Linux 受监督执行。Magpie 路由需要配置中的显式授权，网关估算用于预算租约，服务商账单归属仍为 `UNKNOWN`。 [配置与适配器说明](docs/PHASE-1.md)
- **GitHub 门禁**　`github snapshot` 通过 GitHub REST 自动读取 PR、当前 HEAD 检查和正式 Review，`github gate` 校验 Draft／mergeable 状态和人工合并要求，输出 Review–Fix／CI 分流计划，并可按稳定动作键物化受尝试次数和预算约束的 Agent 任务。Bot 批准默认不计入，可通过 `githubApproval.allowBotApprovals` 或 `--allow-bot-approvals` 显式启用。`github serve-webhook` 验签后自动写入 Gate，只对显式仓库映射和分支白名单建任务，并从失败 Actions job 提取经过脱敏的分类日志。`queued`／`in_progress` 或尚未出现的 Check 分别记录为 `ci_pending`／`ci_missing`，只生成等待动作，只有已完成且未成功的 Check 才物化 `ci_fix`。仅对同一 HEAD 的纯基础设施或取消失败执行默认每 HEAD 一次的原子限额复跑，代码/测试、权限、未知和 SHA 漂移保留人工或修复路径。 [Phase 2 说明](docs/PHASE-2.md)
- **本地 Dashboard**　`dashboard` 在 `127.0.0.1:8788` 启动工作台，展示任务、事件、attempt、Worker Run、checkpoint、handoff、预算、仓库映射和 GitHub Gate/CI。项目与时间范围共享筛选上下文，Tasks 可组合 Lane，GitHub 可组合审查状态，SSE 从 SQLite event cursor 增量更新。受控 `start`／`cancel`／`retry` 使用同源校验、HttpOnly session、CSRF、精确确认、持久请求幂等和审计。GitHub App 写操作还要求仓库映射、允许 Bot 批准和输入完整 `owner/repo#pull@headSha`。合并前重新拉取 PR 并重算 CI、审查和 mergeable 门禁，执行后记录持久结果。Worker 日志只读取最后 64 KiB，并经过符号链接、ANSI、控制字符和敏感字段防护。界面采用 T3 Code 式高密度桌面层级，使用严格 CSP、无第三方资源和 `textContent` 渲染不可信文本。 [Phase 3 说明](docs/PHASE-3.md)

- **图形化设置**　在工作台侧栏打开「设置」，可修改项目映射、执行通道、额度窗口、账户预算和 GitHub 集成。保存后，后续调度和门禁操作读取新配置。 [设置与生效规则](docs/PHASE-3.md)

## 快速开始

`bun run build:standalone` 将当前平台的独立 CLI 和本地 Dashboard 打包到 `dist/standalone/`。`bun run smoke:standalone` 从归档验证 Worker、Git 检查点和 SQLite 备份恢复。运行解压后的 `quotaflow` 或 `quotaflow.exe` 无需另装 Bun。 [独立发行包指南](docs/deployment/standalone.md)

在仓库根目录运行以下 PowerShell 命令。需要 Bun 和 Git，Windows 受监督执行还需要 Windows PowerShell（`powershell.exe`）。

```powershell
bun run src/cli.ts --help
if (-not (Test-Path -LiteralPath quotaflow.config.json)) {
  Copy-Item quotaflow.config.example.json quotaflow.config.json
}
bun run src/cli.ts config validate
bun run src/cli.ts task add "Inspect the repository" --prompt "Summarize the project layout" --repo .
bun run src/cli.ts task list
```

macOS 需要 Xcode 或 Command Line Tools 提供的 `/usr/bin/cc`。Linux 需要 C 编译器与 libc 开发头文件，例如 Debian／Ubuntu 的 `gcc libc6-dev`。macOS 和 Linux 初始化文件时使用 `cp quotaflow.config.example.json quotaflow.config.json`。其余 CLI 命令与上方相同；示例配置中的 Magpie 端点为 `http://127.0.0.1:3425/v1`。

用 `task add` 返回的任务 ID 替换下方的 `TASK_ID`。示例配置的额度窗口是占位值，使用该配置调用 `worker once` 会进入 `waiting_quota`。运行真实模型前，为已授权的执行通道配置实际额度观测和适配器。 [运行配置](docs/PHASE-1.md#本地运行)

```powershell
bun run src/cli.ts task show TASK_ID
bun run src/cli.ts task events TASK_ID
bun run src/cli.ts worker once --task-id TASK_ID
bun run src/cli.ts budget status
bun run src/cli.ts budget audit --limit 100
bun run src/cli.ts backup create
bun run src/cli.ts dashboard
```

在受支持的平台上可运行 `bun run poc/demo.ts`，在临时 Git 仓库中复现额度中断和检查点接续，无需模型凭据。macOS 还需要 Xcode 或 Command Line Tools 提供的 C 编译器，Linux 需要 gcc 和 libc 开发头文件。开发时使用 `bun test` 跑测试，使用 `bun run build` 将 CLI 打包到 `dist/`。 [PoC 复跑说明](poc/README.md) · [本地命令与平台监督](docs/PHASE-1.md#本地命令与平台监督)

## 项目文档

| 文档 | 内容 |
| --- | --- |
| [路线图](ROADMAP.md#中文) · [建设计划](docs/PLAN.md) | 阶段状态、交付范围与验收门槛 |
| [架构](docs/ARCHITECTURE.md) · [编排 ADR](docs/adr/0001-orchestration-and-state.md) · [模型接入 ADR](docs/adr/0002-model-access.md) | 调度、恢复和模型接入决策 |
| [备份与恢复](docs/deployment/backup-restore.md) | SQLite 在线快照、完整性检查、停机恢复与回滚 |
| [独立发行包](docs/deployment/standalone.md) | macOS、Linux、Windows 和 WSL2 的构建、校验与启动 |
| [Phase 0 报告](docs/PHASE-0.md) · [Phase 1 说明](docs/PHASE-1.md) · [Phase 2 说明](docs/PHASE-2.md) · [Phase 3 说明](docs/PHASE-3.md) · [验收证据](docs/evidence/) | 验证方法、结果和已知限制 |
| [上游调研](docs/RESEARCH.md) · [许可证审查](docs/LICENSING-REVIEW.md) · [需求追踪](docs/TRACEABILITY.md) | 依赖评估与验收映射 |
