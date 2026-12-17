# GUCC 数据库工程

此目录供接口维护和离线回归使用。生产迁移历史由原仓库保管。这里没有可直接部署的全量基线。

| 路径 | 作用 |
| --- | --- |
| functions/gameup-api、functions/creator-project-api | 数据管理和创作接口源码。测试只读取代码，不部署函数。 |
| contracts | 筛选后的历史 SQL 样本，供契约测试和内存数据库回归读取。完整性加固脚本已去掉针对历史数据的修复段。 |
| sql | 架构检查、安装逻辑及验收样本，保留执行语义，禁止对线上环境批量执行。 |
| ../scripts/fixtures/source-inventory.json | 历史迁移文件名和已退役路径，用于检查版本冲突。清单不包含生产记录，不能用于恢复。 |

在仓库根目录运行 `npm ci` 后，可用 `node scripts/test-migration-discipline.cjs` 验证历史编号，用 `node scripts/test-stabilization-db.cjs` 在 PGlite 内存数据库中验证发布记录和项目身份约束。

禁止将导出、所有者注册入参、真实 Notion 关联和 Drive 目录标识放进源码。配置使用本机开发标识。保留原有的函数鉴权逻辑，未授权的请求不得取得任何业务数据。新建开发库需要独立评审的基线和回滚验证。不得将 contracts 移入 migrations 或对生产运行 db push、reset、历史补跑。
