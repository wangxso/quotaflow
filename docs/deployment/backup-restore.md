# SQLite 备份与恢复

QuotaFlow 的持久状态保存在 SQLite 数据库中，当前 schema 版本为 10。CLI 提供在线备份、只读检查和离线恢复：

```sh
bun run src/cli.ts backup create
bun run src/cli.ts backup inspect <backup.sqlite>
bun run src/cli.ts backup restore <backup.sqlite> --force
```

## 创建备份

默认输出到数据库目录下的 `backups/quotaflow-<UTC timestamp>.sqlite`：

```sh
bun run src/cli.ts backup create
```

也可以指定目标文件：

```sh
umask 077
bun run src/cli.ts backup create \
  --output "$HOME/Backups/quotaflow/state-2026-11-28.sqlite"
```

备份使用 SQLite `VACUUM INTO` 生成事务一致的独立快照，可在 Dashboard 和 Webhook 运行时执行。创建过程使用同目录临时文件，完成完整性检查后才原子重命名。POSIX 文件权限为 `0600`，Windows 的访问权限由目标目录的 ACL 管理。

输出包含：

- 文件路径、字节数和 SHA-256。
- schema 版本与 `PRAGMA integrity_check`。
- task、attempt、event 和 GitHub delivery 数量。

目标文件已存在时命令失败，不会覆盖已有备份。

## 检查备份

```sh
bun run src/cli.ts backup inspect state-2026-11-28.sqlite
```

检查以只读方式打开数据库，验证：

- SQLite 可读且 `integrity_check=ok`。
- schema 版本在 QuotaFlow 支持范围内。
- `tasks`、`attempts` 和 `events` 表存在。
- 关键表记录数。

损坏文件、非 SQLite 文件、未知 schema 和符号链接会被拒绝。

## 恢复备份

恢复会替换数据库文件，必须先停止所有可能写入状态的 QuotaFlow 服务：

```sh
launchctl bootout "gui/$(id -u)/com.quotaflow.healthcheck"
launchctl bootout "gui/$(id -u)/com.quotaflow.dashboard"
launchctl bootout "gui/$(id -u)/com.quotaflow.webhook"
```

检查并恢复：

```sh
bun run src/cli.ts backup inspect state-2026-11-28.sqlite
bun run src/cli.ts backup restore state-2026-11-28.sqlite --force
```

恢复过程会：

1. 再次验证来源备份和复制后的 SHA-256。
2. 在目标目录创建 `0600` 临时文件。
3. 将现有数据库及其 `-wal`、`-shm` 文件重命名为 `<database>.pre-restore-<timestamp>`。
4. 原子安装恢复后的数据库。
5. 任一步失败时恢复原数据库并清理临时文件。

`--force` 是操作者确认服务已经停止并同意替换数据库的显式凭据。QuotaFlow 不会自动停止外部服务。

恢复后重新启动服务：

```sh
launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/com.quotaflow.dashboard.plist"
launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/com.quotaflow.webhook.plist"
launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/com.quotaflow.healthcheck.plist"
```

确认 `/api/health`、`/healthz` 和任务数量后再删除 `<database>.pre-restore-*` 回滚副本。

## 范围与限制

- 备份只包含 SQLite 状态，不包含 Git 仓库、Worktree、模型凭据、GitHub App private key、Webhook secret 或 Cloudflare 凭据。
- 备份未加密。任务 prompt、handoff 和 GitHub 元数据可能敏感，应存放在受控目录并限制访问。
- 恢复不会删除或改写现有 Git Worktree。恢复前应确认任务检查点和仓库状态仍然可用。
- Dashboard、Webhook 和 CLI 没有跨进程维护模式锁。恢复安全性依赖操作者停止服务并显式提供 `--force`。
- 当前没有内置定时备份、云上传或保留策略。
