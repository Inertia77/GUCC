<!-- INERTIA-LIFECYCLE:START -->
> **Project lifecycle / 项目生命周期：`ACTIVE` · 持续开发**  
> 当前游戏数据研究与创作生产工作台；持续维护功能、数据接口、测试及发布流程。  
> 状态确认日期：2026-12-08 (JST)。此标记为维护约定，不改变 GitHub 仓库设置。
<!-- INERTIA-LIFECYCLE:END -->

# GUCC

GUCC 是我的 GameUp Creator Command Center：一个放在 GitHub Pages 上的个人游戏内容工作台，包含数据管理、视频项目工作台、封面生成器、资料库、Prompt 库和剧情资料库。

## 当前创作方式

固定 Prompt Studio 与动态 Creator OS 并列保留。固定版的成熟 Prompt 不被动态编排覆盖；两者通过显式导入资料交接。动态项目下的每条视频有独立分支、人工批准记录与发布单，共享研究可复用。

浏览器草稿、云端快照、真实本机素材分别保存。AI 回执不等于文件存在或质量通过。动态版的历史文本做无损去重，不裁剪历史；云冲突保留两端版本。发布仍需真实文件及人工确认。

设计与验证说明：[GUCC Atelier](docs/gucc-atelier.md)。

## 快速启动

本地统一使用 `localhost:8000`。Command Center 的 Supabase CORS 默认允许 `http://localhost:8000`，不要用 `127.0.0.1:8000` 测后端。

```powershell
cd C:\path\to\GUCC
python -m http.server 8000
```

打开：

```text
http://localhost:8000/
```

也可以直接用：

```powershell
.\scripts\serve-windows.bat
```

线上入口：

```text
https://inertia77.github.io/GUCC/
```

## Access Key

Portal 和主要 HTML 页面都接入了前端 Access Key 门禁。

- 当前口令：`GUCC-2026`
- 保存位置：浏览器 `localStorage`，key 为 `gucc_access_hash_v2`
- 行为：同一个浏览器输入一次后会长期记住，点击 Portal 右上角锁定入口会清除
- 修改口令：改 `assets/access-guard.js` 里的 `ACCESS_HASH`

生成新 hash 的 PowerShell 示例：

```powershell
[BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes('NEW_PASS'))).Replace('-','').ToLower()
```

注意：这是 GitHub Pages 静态站点的前端门禁，能挡住日常误入和直接打开 HTML app，但不是服务器级私有权限。真正的数据安全仍然依赖 Supabase Auth、Edge Function 和数据库权限。

## Portal 入口

| 页面 | 路径 | 用途 |
|---|---|---|
| GameUp Command Center | `apps/command-center/` | 查询和维护角色、配队、版本、资源链接 |
| 创作模式入口 | `apps/video-workspace/` | 固定与动态流程并列选择 |
| 固定 Prompt Studio | `apps/video-workspace/legacy-prompt-studio-v6.html` | 成熟七阶段 Prompt、输入草稿、复制与资料导入 |
| 动态 Creator OS | `apps/video-workspace/production-system/` | AI 自适应路线、项目及视频分支、回退、云端快照 |
| 兼容版 Production | `apps/video-workspace/production-system/legacy-v1.html` | 原有 Audio-Locked 状态机与本机助手兼容入口 |
| Cover Generator | `apps/cover-generator/` | 多比例视频封面生成 |
| Publish Console | `apps/publishing-console/` | 分平台发布单、预检、执行记录与数据复盘 |
| AI Prompt Library | `reference/ai-prompts.html` | 公告整理、兑换码、前瞻、SQL、剧情资料维护 Prompt |
| Story Library | `reference/story-library.html` | 网页阅读剧情资料库 Markdown |
| Resource Library | `reference/resource-library.html` | 游戏 Wiki、官方资料、攻略参考入口 |
| System Operations Guide | `docs/supabase-setup.html` | 当前生产架构、CI/Pages 部署与故障排查 |
| SQL Maintenance | `docs/maintenance/query-manual.html` | 已核验生产 SQL 巡检与定点维护 |
| Database Schema | `docs/maintenance/db-structure.html` | 46 张表、4 个视图的展开式字段索引 |

## 项目结构

```text
GUCC/
├─ apps/                         # 可直接打开的应用
│  ├─ command-center/             # Supabase 数据管理前端
│  ├─ video-workspace/            # 视频项目工作台（含 production-system）
│  ├─ cover-generator/            # 封面生成器
│  └─ publishing-console/         # 发布与复盘控制台
├─ archive/                      # 无损历史归档（不进入 Pages 发布包）
├─ assets/                        # 图标、素材、封面背景、PSD 模板、门禁脚本
├─ automation/                    # 本地辅助批处理和资料工作流
├─ data/                          # 数据库结构、导入 CSV、备份说明
├─ docs/                          # 部署和操作文档
├─ reference/                     # Prompt、资料库、剧情库、查询手册
├─ scripts/                       # 本地启动、项目检查、Edge Function 测试
├─ supabase/                      # Supabase SQL 和 Edge Function
└─ index.html                     # GUCC Portal
```

## Command Center

Command Center 的数据路径：

```text
GitHub Pages / local static page
  -> Supabase Auth
  -> Supabase Edge Function: gameup-api
  -> PostgreSQL JSONB RPC
```

前端公开配置只放：

```text
SUPABASE_URL
SUPABASE_ANON_KEY
EDGE_FUNCTION_NAME
```

不要把 `service_role`、数据库密码、JWT secret 放进仓库。部署细节见 [docs/supabase-setup.html](docs/supabase-setup.html)。

## Creator Identity 与存储边界

Creator Project 的正式语义是 **Content Project Root**，不是“一条 Project 永远只对应一个视频文件”。当前 `VIDEO_V1` 只是 Legacy/default final master artifact；未来同一个 Content Project Root 可以产生多个 Distribution Variant，再通过不同 Channel 形成多个 Publication。

正式身份关系是：

```text
Content Project Root
  → Distribution Variant
  → Channel
  → Publication instance
```

`platforms` 只是 **Platform Dictionary**；Platform ≠ Channel。比如 TikTok JP 与 TikTok Global 应是两个 Channel，并共同通过 `platform_id` 指向同一个 TikTok Platform，而不是创建两个 Platform。

长期存储边界保持：

```text
Local machine  = Large Media + active production files
Supabase       = State + History + Identity + Metadata
Google Drive   = Lightweight Project Archive
```

Google Drive Lightweight Project Archive **已经实现**，不是待开发能力；它只归档轻量 `.md/.json/.srt/.csv/.txt/.vtt` 等项目知识文件，不接管视频、音频、游戏录屏或剪辑工程大文件。详见 [docs/creator-archive-runtime-setup.md](docs/creator-archive-runtime-setup.md)。

Distribution Identity、未来 Artifact Scope 与 child-state 边界见 [docs/creator-distribution-identity-v0.1.md](docs/creator-distribution-identity-v0.1.md)。

## Creator Project 本地 Workspace

兼容版 Production（`production-system/legacy-v1.html`）中的 Creator Project 以 Project ID 作为本机目录身份。日常直接点击：

```text
创建 / 同步本地 Workspace
```

新目录使用 `<SafeProjectName>_<ShortProjectId>`；如果旧目录中的 `00_CONTROL/PROJECT_DATA.json.projectId` 已匹配，则继续复用旧目录，不自动改名或复制。

浏览器不可用时可以显式执行：

```powershell
npm.cmd run creator:agent -- --bootstrap-project <projectId>
```

Publish Console 会继续使用同一个 `creatorProjectId` 自动发现 `09_FINAL` 成片与 `10_RELEASE` 可选封面；多个候选会显示 Ambiguous，不按修改时间猜。本机绝对路径仅发送给 `127.0.0.1` 的 Publisher Assistant，不进入 Supabase / Drive payload。

完整操作与安全边界见 [docs/creator-local-project-workspace.md](docs/creator-local-project-workspace.md)。

## 视频发布与复盘

推荐流程是：WorkSpace 导出项目 JSON → Publish Console 自动拆分六个平台发布包并预检 → 本机助手一键上传视频、封面并填表 → 在各平台页面最终检查和发布 → 定时登记数据快照并导出 AI 复盘包。

首次运行 `npm install`，以后双击 `scripts/start-publishing-console.bat` 即可同时启动控制台和本机发布助手。

完整操作说明见 [apps/publishing-console/README.md](apps/publishing-console/README.md)。

## 常用命令

```powershell
python -m http.server 8000
node scripts/check-project.mjs
npm test
npm run publisher:assistant
npm.cmd run creator:agent -- --bootstrap-project <projectId>
.\scripts\test-edge-function.ps1
```

## 维护规则

1. 入口路径保持稳定，页面刷新用 query string 管缓存，不改目录名。
2. 新的 HTML 入口要加 `assets/access-guard.js`。
3. Prompt 和资料型内容优先放 `reference/`。
4. Supabase SQL 统一放 `supabase/sql/`，不要散落在根目录。
5. 新增图标或素材放 `assets/`，大文件只放真正复用的版本。
6. 改完前端入口后运行 `node scripts/check-project.mjs`。


## 仓库归档与正式站发布范围（2026-11-06）

历史 Supabase CSV 导出和已替代的工程审计记录已无损移入 [archive/](archive/README.md)；详见 [归档清单](archive/ARCHIVE_MANIFEST.json) 与 [审计报告](docs/operations/repo-archive-audit-20261106.md)。

开发期脚本 `scripts/`、本机自动化 `automation/` 和 Creator QA Fixture 仍留在仓库并参与必要的本地 / CI 工作，**但不再作为正式 Pages 网站资源发布**。固定版 Prompt、兼容 Production、创作素材、生产 SQL/迁移与六游资料均保留。
