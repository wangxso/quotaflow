# QuotaFlow 独立发行包

每个归档内含 `quotaflow`（Windows 为 `quotaflow.exe`）、示例配置、构建信息和 Bun 许可说明。可执行文件内嵌 Bun、Dashboard 资源和各平台的进程监督器源码。使用与系统架构对应的归档及其 `.sha256` 文件。

| 平台 | 归档后缀 | 执行任务所需工具 |
| --- | --- | --- |
| macOS Apple Silicon／Intel | `macos-arm64`／`macos-x64` | Git、Xcode 或 Command Line Tools（`/usr/bin/cc`） |
| Linux glibc x64／arm64 | `linux-x64`／`linux-arm64` | Git、C 编译器和 libc 开发头文件，例如 Ubuntu 的 `build-essential` |
| Windows x64／arm64 | `windows-x64`／`windows-arm64` | Git、Windows PowerShell（`powershell.exe`，用于 Job Object 监督器） |
| Windows + WSL2 | 按 Linux 子系统架构选择 `linux-x64` 或 `linux-arm64` | 在 WSL2 Linux 内安装 Git、C 编译器和 libc 开发头文件 |

配置 Codex 或 OpenCode Lane 时，在运行 QuotaFlow 的系统里安装对应 CLI 并设置凭据。环境变量从启动进程继承。

## macOS、Linux 和 WSL2

WSL2 可从 Windows 运行 `wsl.exe --list --verbose` 确认发行版 `VERSION` 为 `2`。在 Linux 子系统内运行以下命令，将归档、状态目录和工作树放在 Linux 文件系统。

以下示例使用 macOS arm64 归档。Linux 和 WSL2 上将首行改为对应文件名，并用 `sha256sum -c "$archive.sha256"` 校验。

```sh
archive=quotaflow-0.1.0-macos-arm64.tar.gz
shasum -a 256 -c "$archive.sha256"
tar -xzf "$archive"
cd "${archive%.tar.gz}"
cp quotaflow.config.example.json quotaflow.config.json
./quotaflow --help
./quotaflow config validate
./quotaflow dashboard
```

## Windows PowerShell

```powershell
$archive = 'quotaflow-0.1.0-windows-x64.tar.gz'
$expected = (Get-Content "$archive.sha256").Split(' ')[0]
if ((Get-FileHash $archive -Algorithm SHA256).Hash -ne $expected) { throw 'SHA-256 mismatch' }
tar.exe -xzf $archive
Set-Location ($archive -replace '\.tar\.gz$', '')
Copy-Item quotaflow.config.example.json quotaflow.config.json
.\quotaflow.exe --help
.\quotaflow.exe config validate
.\quotaflow.exe dashboard
```

浏览器打开 `http://127.0.0.1:8788/`。终端显示实际监听地址，`/api/health` 返回 `status: ok`。使用 `--port 0` 可由系统分配回环端口。执行真实任务前，在配置中设置 `defaultRepo`、Lane 和对应预算。相对路径以配置文件所在目录为基准。使用 `--config <file>` 可将配置、状态和工作树放在独立目录。

## 从源码构建和验证

用 Bun 1.4.5、Git 和 `tar` 运行以下命令。构建会读取对应 Bun 版本的上游许可说明。跨平台构建需要下载目标平台的 Bun 运行时。

```sh
bun run build:standalone
bun run smoke:standalone
bun run build:standalone --target linux-x64
bun run build:standalone --all
```

归档和 SHA-256 校验文件生成在 `dist/standalone/`。启动验证在临时目录解压归档，校验帮助、配置和 Dashboard，执行一次本地任务并检查 Git checkpoint、进程停止凭证和 SQLite 备份恢复。可用 `bun run smoke:standalone <archive>` 验证指定的本平台归档。

归档用于本地和 CI 验证。公开发行前需完成项目授权条款及嵌入运行时的 SBOM 与许可声明复核。 [QuotaFlow 源码与文档](https://github.com/wangxso/quotaflow) · [上游许可证与依赖面审查](https://github.com/wangxso/quotaflow/blob/main/docs/LICENSING-REVIEW.md)
