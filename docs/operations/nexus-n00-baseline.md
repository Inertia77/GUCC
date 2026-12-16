# NEXUS N00｜基线与迁移检查点

- 基线 main: `343caa879ec9f9e4507f0a9e368f3b19c8d1dede`；Git tree `bb8821201cc6364bc27506d6673f9fbf54feeb9b`。
- 基线 Git 树：710 个文件，未截断；apps 106、assets 94、reference 186、scripts 108、supabase 103、automation 23、archive 35。
- 生产只读核查：47 public 表（含历史备份）、4 public 视图；37 games / 37 policies；598 characters；281 character_build_guides；566 resources / 1015 resource_relations；9 platforms / 47 platform 关联；7 creator_projects / 8 creator_video_workspaces。统计为审计快照，后续迁移必须重新查询。
- TaskRing config_revision 54；G00-A/B/C 原文已读，双库37游戏的业务策略字段完全一致。保持 TaskRing 前端、任务频率、完成度与自动化；仅在生产数据契约变化后最小更新相关指令。
- 当前用户满意的 AURA UI、DB 卡片及资料展开、四创作工作区、星环和个人状态均不得退化。

## 实际执行入口

`node scripts/nexus-action-inventory.cjs`（只读汇总）；`--json` 可输出候选审查清单（不输出带会话参数的原网址）。`node scripts/test-nexus-action-inventory.cjs` 执行回归。

14 个既有动作的原始脚本仍是迁移输入；清单是一次性迁移证据，不是运行时权威。区分 HTTPS、独立观察源、未映射游戏、本地提示页、含会话参数的平台入口。外部 URL 尚未独立核验；不得把旧记录标记为现行已验证。未来以 resources/resource_relations 和平台关联为权威，按实时 policy 解析，观察源隔离，休眠不默认启动。只狼无已核实账号不猜测。

## 后续切换门禁

1. 完整文件引用与 RPC 依赖扫描；生产视觉截图与浏览器基线验收仍未完成。
2. 信息源与平台：保留原 UUID/关系、合法来源、区服；处理现有同 URL 关系；3 个本地提醒须有等价 UI；会话型入口仅用独立验证的稳定 URL 替换，不复制凭据；无现行游戏映射保留历史。
3. AI/知识：现行11条通用 Prompt、Creator Governance（44能力、31原始分步指令、53防错条目）逐项映射；旧剧情 CURRENT_STATUS 不能作为最新运营版本；保留 Markdown、证据和历史。
4. 旧状态约束、hold_status、game_status、Creator 新旧发布链路先查依赖，不直接删字段；现有 LOCK/项目/个人状态不变。
5. 仅完成影子导入与独立回读后切换消费者；不新增重复权威表；禁止生产测试用户，保留 RLS 和显式人工发布门禁。
6. 正式 PR CI / 页面验收 / Pages 部署 / 生产回读通过才宣布上线。

本检查点不表示 N00 全部验收通过，也不表示 N01 数据迁移完成。未修改生产库、TaskRing 或正式 UI。
