# 创作流程与多语言兼容

同一个创作项目可以有多个视频、语言轨和发布记录。进入工作台后先选项目和视频，再确认本次使用的语言、平台和频道。切换上下文后检查对应的交付物和草稿。

| 记录 | 身份来源 |
| --- | --- |
| Content Project Root | Supabase `creator_projects` |
| Language Track Identity | Supabase `creator_language_tracks` |
| 语言轨文件 | 项目、语言轨与文件用途共同确定 |
| 发布记录 | 具体视频、分发版本与频道关联的发布实例 |

早期 WP_GLOB_002 的 multilingual identity foundation 不改变这套日常操作。原有项目层文件列表只读项目范围，不能把语言轨文件混入默认列表。旧项目不必为每种语言复制一份工程。创建语言轨记录本身不应触发发布、自动确认文件或改变人工锁定状态。

验证时在同一项目下使用两条独立语言轨，检查同名素材的归属、默认文件清单和发布草稿。操作明细见 [语言轨与文件作用域](creator-language-track-artifact-scope-v0.1.md) 和 [分发身份](creator-distribution-identity-v0.1.md)。
