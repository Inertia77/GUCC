# Automation · NEXUS

Windows / VS Code 的 15 项行动菜单。正式网页部署并完成登录后使用。旧目录下的 14 项独立脚本和历史菜单原文保留供迁移追溯，不再作为默认入口；不建议直接执行旧脚本（可能含过时列表或会话型网址）。

- 文件管理器：双击 `automation-launcher.bat`，选择 01–15。
- VS Code：`Ctrl+Shift+B` 打开同一菜单；Tasks: Run Task 也提供 αβ、γ、δ 快捷入口。
- `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\automation\nexus-launcher.ps1 -Action game.ab`
- `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\automation\nexus-launcher.ps1 -NoLaunch`：仅输出 15 个网页导航地址，不打开浏览器。

新版菜单只传递固定行动 ID，实际目标网址、默认选择、实时 αβγδε 分级由 GUCC Supabase 配置决定。浏览器需要已有 GUCC 登录，使用者点击「启动所选」后才创建标签页；不自动登录、发布、抓取、执行任意本地命令，也不在本机复制数据库密钥。网络或登录失败时不会回退旧硬编码链接。独立观察源不默认选中。

旧菜单原文：`archive/nexus-legacy/automation-launcher.bat`。原有各独立 Batch/PS1 为迁移证据，尚未全部退役，禁止在新菜单递归发现执行。
