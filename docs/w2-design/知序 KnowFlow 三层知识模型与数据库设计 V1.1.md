# 知序 KnowFlow 三层知识模型与数据库设计 V1.1

修订日期 2026 年 12 月 3 日。适用于参赛数据库开发、共享 API 草案及 Web / Android 联调评审。

## 1. 设计依据与当前工程基线

| 依据 | 本次使用方式 |
| --- | --- |
| 参赛集成分支 | 重新通过 GitHub 查询 `keyuhuang03-dotcom/knowflow` 的 `develop/competition`，仍为 `fab68a16941e12c307b1e7a7bfdd71d5588e6111`，与前置审计 SHA 完全一致，无提交差异。沿用该固定提交的源码快照及完整文件树证据 |
| 协作规则和工程入口 | 根 `AGENTS.md`、`app/AGENTS.md`、`README.md`、`CONTRIBUTING.md` 要求共享契约及迁移先共同确认，保留一期和参赛集成的版本边界 |
| 数据和服务 | `app/prisma/schema.prisma` 共 15 个模型，10 项 SQL 迁移。SQLite、Prisma 6.19.3、Next.js 和独立 Worker。实际读写入口包括 `app/src/lib/{auth,request-guard,mistake-service,mistake-queue,catalog-queue}.ts`、`app/src/app/api/{auth,upload,mistakes,notes,backup}` |
| 产品及架构 | 以 V2.0 正式版修订 18、参赛协作 V1.0 和 C 方案为约束。双人接入指南确认 React + Vite + Capacitor，服务端以 2 核 2 GB 单机为规划边界 |
| 历史与实验 | 一期线上发布记录依据 `f8f761e`，线上实例未访问。本地旧仓库 `codex/md-limit-graph-pilot@233c3f1` 的 Markdown、资料处理及作答试验不计入参赛实现 |

[参赛固定提交](https://github.com/keyuhuang03-dotcom/knowflow/tree/fab68a16941e12c307b1e7a7bfdd71d5588e6111) · [V1.0 历史版（本地参考，未上传） · [前置审计（本地参考，未上传） · [正式 PRD](../product/%E7%9F%A5%E5%BA%8FKnowFlow-PRD-V2.0-%E6%AD%A3%E5%BC%8F%E7%89%88.md) · [需求验收追溯](../product/%E9%9C%80%E6%B1%82%E4%B8%8E%E9%AA%8C%E6%94%B6%E8%BF%BD%E6%BA%AF%E6%8A%A5%E5%91%8A.md) · [参赛协作方案（本地参考，未上传） · [双人接入指南](../execution/%E7%9F%A5%E5%BA%8FKnowFlow-%E5%8F%8C%E4%BA%BA%E5%8D%8F%E4%BD%9C%E6%8E%A5%E5%85%A5%E6%8C%87%E5%8D%97.md) · [C 方案技术架构（本地参考，未上传）

文档内 Schema、字段名、状态码、索引和事务规则供工程评审。客户端请求及响应名称、认证传输方式和兼容窗口在后续契约评审确认。

## 2. 已确认的技术决策

| 决策 | 最终方案 | 实现落点 |
| --- | --- | --- |
| D1 | B · 独立标准知识骨架 | 公共 KnowledgePack 和标准节点独立维护。个人记录由认证主体的 userId 确定归属 |
| D2 | B · 正式关联与 AI 候选分离 | RecognitionCandidate 保存建议，确认事务写正式题、附件及显式关联 |
| D3 | C · 文件系统＋附件元数据表 | 私有文件、附件元数据、有类型的引用和可恢复的清理 |
| D4 | B · 在线优先＋本地可靠暂存 | 服务端 SQLite 为正式源，设备缓存和待提交数据分开保存 |
| D5 | B · 增量迁移与阶段性兼容 | 在现有库增量建设，保留一期资产、ID、URL、查询和经过授权的兼容写路径 |
| D6 | B · 统一 Markdown 文档模型 | LearningDocument 支持普通、图片笔记和个人理解 |
| D7 | B · 动态计算点亮状态 | 查询正式错题、笔记和已保存非空理解，按用户计算 |
| D8 | C · 独立刷题集＋练习快照 | 题集可编辑，每次练习冻结题目及必要图文，作答与批改独立维护 |

## 3. 三层知识模型总体架构

```mermaid
flowchart TB
    web["Web"]
    mobile["Android 本地草稿与缓存"]
    api["共享 Next.js API 与身份校验"]
    worker["独立 Worker"]
    files["私有持久文件目录"]
    subgraph db["同一 Prisma / SQLite 数据库"]
        account["支撑层：账号、会话、幂等记录"]
        standard["标准知识层：包、学科、章节、标准节点和关系"]
        link["个人知识关联层：正式连接、理解归属、逐题关联"]
        asset["个人学习资产层：错题、文档、附件、练习"]
        draft["过程数据：采集批次、任务、逐题草稿、AI 候选"]
        legacy["一期兼容：旧目录、笔记、错题及队列"]
        link --> standard
        link --> asset
        draft -->|"用户确认事务"| asset
    end
    web --> api
    mobile --> api
    api --> account
    api --> standard
    api --> link
    api --> asset
    api --> draft
    api --> legacy
    worker --> draft
    worker --> legacy
    api --> files
    worker --> files
```

标准层由发布流程维护，供已认证用户共用。关联层负责资产归类和个人积累查询，其中理解归属复用文档外键。资产层保存正式内容和生命周期。采集、识别、旧目录及兼容字段有独立的读写语义。三层与支撑实体处在同一个数据库，复用现有 Next.js、SQLite、独立 Worker 和文件目录。

## 4. ER 图

完整图保留既有外键及新增外键。连线表示外键基数，标注引用角色和删除动作。草稿题和作答等业务必填条件另见 §6。二期核心图保留延续使用的 User 和 MistakeItem，移除纯历史域及桥接边。分层图按关联子表的职责拆分，跨层父实体会重复出现。旧连接表在图中写作 MistakeNodesJoin 和 KnowledgeNodeToNoteJoin。

### 完整兼容 ER 图

```mermaid
erDiagram
    User ||..o{ StudySession : "用户 Cascade"
    User ||..o{ Task : "用户 Cascade"
    Subject ||..o{ Chapter : "学科 Cascade"
    Subject ||..o{ KnowledgeNode : "学科 Cascade"
    Chapter o|..o{ KnowledgeNode : "章节 SetNull"
    KnowledgeNode o|..o{ KnowledgeNode : "父节点 SetNull"
    KnowledgeNode ||..o{ KnowledgeNodeRelation : "源节点 Cascade"
    KnowledgeNode ||..o{ KnowledgeNodeRelation : "目标节点 Cascade"
    Subject o|..o{ MistakeItem : "学科 Cascade"
    KnowledgeNode o|..o{ MistakeItem : "主节点 SetNull"
    KnowledgeNode ||--o{ MistakeNodesJoin : "A Cascade"
    MistakeItem ||--o{ MistakeNodesJoin : "B Cascade"
    KnowledgeNode ||--o{ KnowledgeNodeToNoteJoin : "A Cascade"
    Note ||--o{ KnowledgeNodeToNoteJoin : "B Cascade"
    Subject ||..o{ StudySession : "学科 Cascade"
    Subject o|..o{ Task : "学科 SetNull"
    Subject ||..o{ Resource : "学科 Cascade"
    KnowledgeNode o|..o{ Resource : "节点 SetNull"
    MistakeItem ||..o| MistakeJob : "错题 Cascade"
    Subject ||..o{ CatalogJob : "学科 Cascade"
    MistakeNodesJoin {
        string A FK
        string B FK
    }
    KnowledgeNodeToNoteJoin {
        string A FK
        string B FK
    }
    DailyReview {
        string id PK
    }
    WorkerLease {
        string id PK
    }
    AiUsageDay {
        string day PK
    }
    User ||..o| Account : "user Restrict"
    Account ||..o{ AccountSession : "account Cascade"
    User ||..o{ ClientOperation : "user Restrict"
    User ||..o{ Attachment : "user Restrict"
    User ||..o{ IntakeBatch : "user Restrict"
    IntakeBatch ||..o{ BatchAttachment : "batch Cascade"
    Attachment ||..o{ BatchAttachment : "attachment Restrict"
    IntakeBatch ||..o| IntakeJob : "batch Cascade"
    KnowledgePack ||..o{ StandardSubject : "pack Restrict"
    StandardSubject ||..o{ StandardChapter : "subject Restrict"
    StandardChapter ||..o{ StandardNode : "chapter Restrict"
    StandardNode o|..o{ StandardNode : "parent Restrict"
    StandardNode ||..o{ StandardEdge : "source Restrict"
    StandardNode ||..o{ StandardEdge : "target Restrict"
    KnowledgeNode ||..o| LegacyNodeMapping : "legacyNode Restrict"
    StandardNode ||..o{ LegacyNodeMapping : "standardNode Restrict"
    IntakeBatch ||..o{ QuestionDraft : "batch Cascade"
    QuestionDraft ||..o{ RecognitionCandidate : "draft Cascade"
    StandardNode ||..o{ RecognitionCandidate : "node Restrict"
    QuestionDraft ||..o{ DraftAttachment : "draft Cascade"
    Attachment ||..o{ DraftAttachment : "attachment Restrict"
    MistakeItem ||..o{ MistakeKnowledge : "mistake Cascade"
    StandardNode ||..o{ MistakeKnowledge : "node Restrict"
    MistakeItem ||..o{ MistakeAttachment : "mistake Cascade"
    Attachment ||..o{ MistakeAttachment : "attachment Restrict"
    User ||..o{ LearningDocument : "user Restrict"
    StandardSubject o|..o{ LearningDocument : "subject Restrict"
    StandardNode o|..o{ LearningDocument : "understandingNode Restrict"
    Note o|..o| LearningDocument : "legacyNote SetNull"
    LearningDocument ||..o{ DocumentKnowledge : "document Cascade"
    StandardNode ||..o{ DocumentKnowledge : "node Restrict"
    LearningDocument ||..o{ DocumentAttachment : "document Cascade"
    Attachment ||..o{ DocumentAttachment : "attachment Restrict"
    User ||..o{ PracticeSet : "user Restrict"
    IntakeBatch o|..o| PracticeSet : "sourceBatch SetNull"
    PracticeSet ||..o{ PracticeQuestion : "set Cascade"
    MistakeItem o|..o{ PracticeQuestion : "sourceMistake SetNull"
    PracticeQuestion ||..o{ PracticeQuestionKnowledge : "question Cascade"
    StandardNode ||..o{ PracticeQuestionKnowledge : "node Restrict"
    PracticeQuestion ||..o{ QuestionAttachment : "question Cascade"
    Attachment ||..o{ QuestionAttachment : "attachment Restrict"
    User ||..o{ PracticeSession : "user Restrict"
    PracticeSet o|..o{ PracticeSession : "set SetNull"
    PracticeSession ||..o{ QuestionSnapshot : "session Cascade"
    PracticeQuestion o|..o{ QuestionSnapshot : "sourceQuestion SetNull"
    MistakeItem o|..o{ QuestionSnapshot : "sourceMistake SetNull"
    QuestionSnapshot ||..o{ SnapshotAttachment : "snapshot Cascade"
    Attachment ||..o{ SnapshotAttachment : "attachment Restrict"
    QuestionSnapshot ||..o| AnswerRecord : "snapshot Cascade"
    AnswerRecord ||..o| GradingJob : "answer Cascade"
    AnswerRecord ||..o{ GradingRevision : "answer Cascade"
    AnswerRecord ||..o{ MistakeCollection : "answer Cascade"
    MistakeItem o|..o{ MistakeCollection : "mistake SetNull"
    User o|..o{ MistakeItem : "user Restrict"
    StandardSubject o|..o{ MistakeItem : "standardSubject Restrict"
    QuestionDraft o|..o| MistakeItem : "sourceDraft SetNull"
    AnswerRecord ||..o{ AnswerAttachment : "answer Cascade"
    Attachment ||..o{ AnswerAttachment : "attachment Restrict"
```

### 二期核心 ER 图

```mermaid
erDiagram
    User ||..o| Account : "user Restrict"
    Account ||..o{ AccountSession : "account Cascade"
    User ||..o{ ClientOperation : "user Restrict"
    User ||..o{ Attachment : "user Restrict"
    User ||..o{ IntakeBatch : "user Restrict"
    IntakeBatch ||..o{ BatchAttachment : "batch Cascade"
    Attachment ||..o{ BatchAttachment : "attachment Restrict"
    IntakeBatch ||..o| IntakeJob : "batch Cascade"
    KnowledgePack ||..o{ StandardSubject : "pack Restrict"
    StandardSubject ||..o{ StandardChapter : "subject Restrict"
    StandardChapter ||..o{ StandardNode : "chapter Restrict"
    StandardNode o|..o{ StandardNode : "parent Restrict"
    StandardNode ||..o{ StandardEdge : "source Restrict"
    StandardNode ||..o{ StandardEdge : "target Restrict"
    IntakeBatch ||..o{ QuestionDraft : "batch Cascade"
    QuestionDraft ||..o{ RecognitionCandidate : "draft Cascade"
    StandardNode ||..o{ RecognitionCandidate : "node Restrict"
    QuestionDraft ||..o{ DraftAttachment : "draft Cascade"
    Attachment ||..o{ DraftAttachment : "attachment Restrict"
    MistakeItem ||..o{ MistakeKnowledge : "mistake Cascade"
    StandardNode ||..o{ MistakeKnowledge : "node Restrict"
    MistakeItem ||..o{ MistakeAttachment : "mistake Cascade"
    Attachment ||..o{ MistakeAttachment : "attachment Restrict"
    User ||..o{ LearningDocument : "user Restrict"
    StandardSubject o|..o{ LearningDocument : "subject Restrict"
    StandardNode o|..o{ LearningDocument : "understandingNode Restrict"
    LearningDocument ||..o{ DocumentKnowledge : "document Cascade"
    StandardNode ||..o{ DocumentKnowledge : "node Restrict"
    LearningDocument ||..o{ DocumentAttachment : "document Cascade"
    Attachment ||..o{ DocumentAttachment : "attachment Restrict"
    User ||..o{ PracticeSet : "user Restrict"
    IntakeBatch o|..o| PracticeSet : "sourceBatch SetNull"
    PracticeSet ||..o{ PracticeQuestion : "set Cascade"
    MistakeItem o|..o{ PracticeQuestion : "sourceMistake SetNull"
    PracticeQuestion ||..o{ PracticeQuestionKnowledge : "question Cascade"
    StandardNode ||..o{ PracticeQuestionKnowledge : "node Restrict"
    PracticeQuestion ||..o{ QuestionAttachment : "question Cascade"
    Attachment ||..o{ QuestionAttachment : "attachment Restrict"
    User ||..o{ PracticeSession : "user Restrict"
    PracticeSet o|..o{ PracticeSession : "set SetNull"
    PracticeSession ||..o{ QuestionSnapshot : "session Cascade"
    PracticeQuestion o|..o{ QuestionSnapshot : "sourceQuestion SetNull"
    MistakeItem o|..o{ QuestionSnapshot : "sourceMistake SetNull"
    QuestionSnapshot ||..o{ SnapshotAttachment : "snapshot Cascade"
    Attachment ||..o{ SnapshotAttachment : "attachment Restrict"
    QuestionSnapshot ||..o| AnswerRecord : "snapshot Cascade"
    AnswerRecord ||..o| GradingJob : "answer Cascade"
    AnswerRecord ||..o{ GradingRevision : "answer Cascade"
    AnswerRecord ||..o{ MistakeCollection : "answer Cascade"
    MistakeItem o|..o{ MistakeCollection : "mistake SetNull"
    User o|..o{ MistakeItem : "user Restrict"
    StandardSubject o|..o{ MistakeItem : "standardSubject Restrict"
    QuestionDraft o|..o| MistakeItem : "sourceDraft SetNull"
    AnswerRecord ||..o{ AnswerAttachment : "answer Cascade"
    Attachment ||..o{ AnswerAttachment : "attachment Restrict"
```

### 标准知识层

```mermaid
erDiagram
    KnowledgePack ||..o{ StandardSubject : "pack Restrict"
    StandardSubject ||..o{ StandardChapter : "subject Restrict"
    StandardChapter ||..o{ StandardNode : "chapter Restrict"
    StandardNode o|..o{ StandardNode : "parent Restrict"
    StandardNode ||..o{ StandardEdge : "source Restrict"
    StandardNode ||..o{ StandardEdge : "target Restrict"
```

### 个人知识关联层

```mermaid
erDiagram
    MistakeItem ||..o{ MistakeKnowledge : "mistake Cascade"
    StandardNode ||..o{ MistakeKnowledge : "node Restrict"
    LearningDocument ||..o{ DocumentKnowledge : "document Cascade"
    StandardNode ||..o{ DocumentKnowledge : "node Restrict"
    PracticeQuestion ||..o{ PracticeQuestionKnowledge : "question Cascade"
    StandardNode ||..o{ PracticeQuestionKnowledge : "node Restrict"
```

### 个人学习资产层

```mermaid
erDiagram
    User ||..o{ Attachment : "user Restrict"
    MistakeItem ||..o{ MistakeAttachment : "mistake Cascade"
    Attachment ||..o{ MistakeAttachment : "attachment Restrict"
    User ||..o{ LearningDocument : "user Restrict"
    StandardSubject o|..o{ LearningDocument : "subject Restrict"
    StandardNode o|..o{ LearningDocument : "understandingNode Restrict"
    Note o|..o| LearningDocument : "legacyNote SetNull"
    LearningDocument ||..o{ DocumentAttachment : "document Cascade"
    Attachment ||..o{ DocumentAttachment : "attachment Restrict"
    User ||..o{ PracticeSet : "user Restrict"
    IntakeBatch o|..o| PracticeSet : "sourceBatch SetNull"
    PracticeSet ||..o{ PracticeQuestion : "set Cascade"
    MistakeItem o|..o{ PracticeQuestion : "sourceMistake SetNull"
    PracticeQuestion ||..o{ QuestionAttachment : "question Cascade"
    Attachment ||..o{ QuestionAttachment : "attachment Restrict"
    User ||..o{ PracticeSession : "user Restrict"
    PracticeSet o|..o{ PracticeSession : "set SetNull"
    PracticeSession ||..o{ QuestionSnapshot : "session Cascade"
    PracticeQuestion o|..o{ QuestionSnapshot : "sourceQuestion SetNull"
    MistakeItem o|..o{ QuestionSnapshot : "sourceMistake SetNull"
    QuestionSnapshot ||..o{ SnapshotAttachment : "snapshot Cascade"
    Attachment ||..o{ SnapshotAttachment : "attachment Restrict"
    QuestionSnapshot ||..o| AnswerRecord : "snapshot Cascade"
    AnswerRecord ||..o{ GradingRevision : "answer Cascade"
    AnswerRecord ||..o{ MistakeCollection : "answer Cascade"
    MistakeItem o|..o{ MistakeCollection : "mistake SetNull"
    User o|..o{ MistakeItem : "user Restrict"
    StandardSubject o|..o{ MistakeItem : "standardSubject Restrict"
    QuestionDraft o|..o| MistakeItem : "sourceDraft SetNull"
    AnswerRecord ||..o{ AnswerAttachment : "answer Cascade"
    Attachment ||..o{ AnswerAttachment : "attachment Restrict"
```

### 账号、采集与兼容支撑

```mermaid
erDiagram
    User ||..o| Account : "user Restrict"
    Account ||..o{ AccountSession : "account Cascade"
    User ||..o{ ClientOperation : "user Restrict"
    User ||..o{ IntakeBatch : "user Restrict"
    IntakeBatch ||..o{ BatchAttachment : "batch Cascade"
    Attachment ||..o{ BatchAttachment : "attachment Restrict"
    IntakeBatch ||..o| IntakeJob : "batch Cascade"
    KnowledgeNode ||..o| LegacyNodeMapping : "legacyNode Restrict"
    StandardNode ||..o{ LegacyNodeMapping : "standardNode Restrict"
    IntakeBatch ||..o{ QuestionDraft : "batch Cascade"
    QuestionDraft ||..o{ RecognitionCandidate : "draft Cascade"
    StandardNode ||..o{ RecognitionCandidate : "node Restrict"
    QuestionDraft ||..o{ DraftAttachment : "draft Cascade"
    Attachment ||..o{ DraftAttachment : "attachment Restrict"
    AnswerRecord ||..o| GradingJob : "answer Cascade"
```

## 5. 数据字典与拟议 Prisma Schema

字典列出目标新增字段和现有 MistakeItem 的增量。问号为可空，— 表示无显式默认，`@updatedAt` 由 Prisma 维护。FK 在 SQL 层执行，表级复合索引及唯一性列在各实体之后。已有字段、默认值、约束及兼容表继续使用原 Schema 和前置审计数据字典。阶段指建议的首次落库周次。IntakeBatch 的 kind 只在 W5 增业务类型，W2 批次仅供文件校验，省略 kind 字段。支持手写作答的 AnswerAttachment 属于 P1。

### Account · W2 · 支持层

登录主体，与一期用户档案一对一。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 认证主体标识 |
| `userId` | `String` | — | @unique / FK → User.id（Restrict） | 绑定学习档案 |
| `loginName` | `String` | — | @unique | 规范化账号名 |
| `passwordHash` | `String` | — | — | 带算法及盐的密码散列 |
| `disabledAt` | `DateTime?` | — | — | 停用时间 |
| `createdAt` | `DateTime` | `now()` | — | 创建时间 |

### AccountSession · W2 · 支持层

共用的可撤销服务端会话。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 会话记录 ID |
| `accountId` | `String` | — | FK → Account.id（Cascade） | 登录账号 |
| `tokenHash` | `String` | — | @unique | 随机令牌摘要 |
| `expiresAt` | `DateTime` | — | — | 过期时间 |
| `revokedAt` | `DateTime?` | — | — | 撤销时间 |
| `createdAt` | `DateTime` | `now()` | — | 签发时间 |

表级约束 `@@index([accountId, expiresAt])`。

### ClientOperation · W2 · 支持层

账号范围内的请求重放凭据。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `userId` | `String` | — | FK → User.id（Restrict） | 归属用户 |
| `operationId` | `String` | — | — | 设备生成并持久化的操作 ID |
| `kind` | `String` | — | — | 操作类型 |
| `requestHash` | `String` | — | — | 规范化请求摘要 |
| `resultKind` | `String` | — | — | 结果资源类型，成功回执只在正式提交时写 |
| `resultId` | `String` | — | — | 结果资源 ID |
| `createdAt` | `DateTime` | `now()` | — | 提交时间 |

表级约束 `@@id([userId, operationId])`。

### Attachment · W2 · 资产层

私有文件和校验元数据。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 附件 ID |
| `userId` | `String` | — | FK → User.id（Restrict） | 归属用户 |
| `storageKey` | `String` | — | @unique | 预留时生成且永不复用的私有存储键 |
| `uploadOperationId` | `String?` | — | — | 用户范围内的上传操作 ID，新客户端上传须有 |
| `uploadRequestHash` | `String?` | — | — | 已验证参数和文件摘要组成的固定请求指纹 |
| `uploadLeaseToken` | `String?` | — | — | 本次落盘或恢复的执行凭据 |
| `uploadLeaseUntil` | `DateTime?` | — | — | 允许后续请求接管的租约期限 |
| `originalName` | `String?` | — | — | 原文件名 |
| `mimeType` | `String` | — | — | 验签后的媒体类型 |
| `byteSize` | `Int` | — | — | 原件字节数 |
| `sha256` | `String` | — | — | 原件摘要 |
| `state` | `AttachmentState` | `STAGING` | — | 存储与发布状态 |
| `createdAt` | `DateTime` | `now()` | — | 创建时间 |
| `updatedAt` | `DateTime` | — | @updatedAt | 状态更新时间 |

表级约束 `@@unique([userId, uploadOperationId])`、`@@index([userId, createdAt])`、`@@index([state, updatedAt])`。

### IntakeBatch · W2 · 支持层

用户主动发起的一次多页采集。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 批次 ID |
| `userId` | `String` | — | FK → User.id（Restrict） | 所属用户 |
| `kind` | `IntakeKind` | `MISTAKE_CAPTURE` | — | W5 扩展为支持资料提题 |
| `discardedAt` | `DateTime?` | — | — | 用户确认放弃时间 |
| `createdAt` | `DateTime` | `now()` | — | 创建时间 |
| `updatedAt` | `DateTime` | — | @updatedAt | 最后修改时间 |

表级约束 `@@index([userId, createdAt])`。

### BatchAttachment · W2 · 支持层

批次原件和可选过程照片。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `batchId` | `String` | — | FK → IntakeBatch.id（Cascade） | 采集批次 |
| `attachmentId` | `String` | — | FK → Attachment.id（Restrict） | 附件 |
| `role` | `AttachmentRole` | — | — | 文件在批次中的用途 |
| `position` | `Int` | — | — | 同用途内排序 |

表级约束 `@@id([batchId, role, position])`、`@@index([attachmentId])`。

### IntakeJob · W2 · 支持层

持久处理任务，复用一期租约和退避机制。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 独立任务 ID |
| `batchId` | `String` | — | @unique / FK → IntakeBatch.id（Cascade） | 关联采集批次 |
| `inputVersion` | `Int` | `1` | — | 处理代次，主动重识别才增加 |
| `executionMode` | `IntakeExecutionMode` | `FILE_CHECK` | — | W2 文件检查或隔离测试，W3/W5 可用真实模式 |
| `resultJson` | `Json?` | — | — | 该代持久结果，含模式、输入代次与轻量摘要 |
| `completedAt` | `DateTime?` | — | — | 该代成功就绪时刻 |
| `status` | `JobStatus` | `QUEUED` | — | 执行状态 |
| `attempts` | `Int` | `0` | — | 当前代次尝试次数 |
| `maxAttempts` | `Int` | `3` | — | 重试上限草案 |
| `availableAt` | `DateTime` | `now()` | — | 下次可执行时间 |
| `leaseUntil` | `DateTime?` | — | — | 领取租约到期 |
| `leaseToken` | `String?` | — | — | 每次领取的随机执行凭据 |
| `errorCode` | `String?` | — | — | 可公开的机器错误码 |
| `createdAt` | `DateTime` | `now()` | — | 创建时间 |
| `updatedAt` | `DateTime` | — | @updatedAt | 最后变化时间 |

表级约束 `@@index([status, availableAt])`、`@@index([status, leaseUntil])`。

### KnowledgePack · W3 · 标准层

受控发布的标准知识包。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 知识包 ID |
| `code` | `String` | — | @unique | 固定包代码 |
| `title` | `String` | — | — | 知识包名称 |
| `revision` | `Int` | `0` | — | 已发布修订号，0 表示尚未发布 |
| `state` | `PackState` | `DRAFT` | — | 发布状态 |
| `sourceRef` | `String` | — | — | 教材版本和范围说明 |
| `reviewedBy` | `String?` | — | — | 审核人记录 |
| `publishedAt` | `DateTime?` | — | — | 发布或最近一次更新时刻 |

### StandardSubject · W3 · 标准层

公共标准学科。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 学科 ID |
| `packId` | `String` | — | FK → KnowledgePack.id（Restrict） | 所属知识包 |
| `code` | `String` | — | @unique | 稳定学科编码 |
| `name` | `String` | — | — | 显示名称 |
| `sortOrder` | `Int` | `0` | — | 包内顺序 |

表级约束 `@@index([packId, sortOrder])`。

### StandardChapter · W3 · 标准层

标准学科下章节。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 章节 ID |
| `subjectId` | `String` | — | FK → StandardSubject.id（Restrict） | 公共学科 |
| `code` | `String` | — | @unique | 稳定章节编码 |
| `title` | `String` | — | — | 章节名称 |
| `sortOrder` | `Int` | `0` | — | 学科内顺序 |

表级约束 `@@index([subjectId, sortOrder])`。

### StandardNode · W3 · 标准层

标准定义、公式与内容来源。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 永久标识 |
| `chapterId` | `String` | — | FK → StandardChapter.id（Restrict） | 标准章节 |
| `parentId` | `String?` | — | FK → StandardNode.id（Restrict） | 可选同学科父节点 |
| `code` | `String` | — | @unique | 稳定节点编码 |
| `title` | `String` | — | — | 节点名称 |
| `definitionMarkdown` | `String` | — | — | 标准定义正文 |
| `formulaMarkdown` | `String?` | — | — | 公式正文 |
| `sourceRef` | `String` | — | — | 教材页码或章节定位 |
| `sortOrder` | `Int` | `0` | — | 章内顺序 |
| `retiredAt` | `DateTime?` | — | — | 下线时间，历史引用保留 |

表级约束 `@@index([chapterId, sortOrder])`、`@@index([parentId])`。

### StandardEdge · W3 · 标准层

审核后的有向标准知识关系。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `sourceId` | `String` | — | FK → StandardNode.id（Restrict） | 起点 |
| `targetId` | `String` | — | FK → StandardNode.id（Restrict） | 终点 |
| `kind` | `String` | — | — | 审核清单中的关系类型码 |
| `label` | `String?` | — | — | 可读说明 |

表级约束 `@@id([sourceId, targetId, kind])`、`@@index([targetId])`。

### LegacyNodeMapping · W3 · 支持层

经审核的一期节点映射，缺行表示未批准。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `legacyNodeId` | `String` | — | @id / FK → KnowledgeNode.id（Restrict） | 一期节点 |
| `standardNodeId` | `String` | — | FK → StandardNode.id（Restrict） | 经审核标准节点 |
| `reviewedBy` | `String` | — | — | 审核人 |
| `reviewedAt` | `DateTime` | `now()` | — | 审核时间 |

表级约束 `@@index([standardNodeId])`。

### QuestionDraft · W3 · 支持层

一张图可识别多题，每题分别确认。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 逐题草稿 ID |
| `batchId` | `String` | — | FK → IntakeBatch.id（Cascade） | 采集批次 |
| `inputVersion` | `Int` | — | — | 来源处理代次 |
| `position` | `Int` | — | — | 当次题序 |
| `state` | `DraftState` | `RAW` | — | 草稿状态 |
| `revision` | `Int` | `1` | — | 用户校对并发版本 |
| `aiResultJson` | `Json?` | — | — | 同代首个被接受的 AI 结果，只写一次 |
| `userEditJson` | `Json?` | — | — | 用户校对版，由用户保存并递增 revision |
| `confirmationJson` | `Json?` | — | — | 终态凭据，含正式错题 ID、确认版本与节点顺序 |
| `confirmedAt` | `DateTime?` | — | — | 正式确认时间 |
| `createdAt` | `DateTime` | `now()` | — | 创建时间 |
| `updatedAt` | `DateTime` | — | @updatedAt | 更新时间 |

表级约束 `@@unique([batchId, inputVersion, position])`、`@@index([batchId, state])`。

### RecognitionCandidate · W3 · 支持层

草稿的 AI 知识点推荐。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `draftId` | `String` | — | FK → QuestionDraft.id（Cascade） | 逐题草稿 |
| `nodeId` | `String` | — | FK → StandardNode.id（Restrict） | 推荐的标准节点 |
| `packRevision` | `Int` | — | — | 生成推荐时该节点所属包的发布版本 |
| `position` | `Int` | — | — | 推荐顺序 |
| `reason` | `String?` | — | — | 可读推荐原因 |

表级约束 `@@id([draftId, nodeId])`、`@@unique([draftId, position])`、`@@index([nodeId])`。

### DraftAttachment · W3 · 支持层

草稿题图及过程图片。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `draftId` | `String` | — | FK → QuestionDraft.id（Cascade） | 逐题草稿 |
| `attachmentId` | `String` | — | FK → Attachment.id（Restrict） | 私有附件 |
| `role` | `AttachmentRole` | — | — | 图像用途 |
| `position` | `Int` | — | — | 同用途排序 |

表级约束 `@@id([draftId, role, position])`、`@@index([attachmentId])`。

### MistakeKnowledge · W3 · 关联层

用户确认的错题正式知识关联。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `mistakeId` | `String` | — | FK → MistakeItem.id（Cascade） | 正式错题 |
| `nodeId` | `String` | — | FK → StandardNode.id（Restrict） | 标准节点 |
| `position` | `Int` | — | — | 正式关联顺序 |
| `confirmedAt` | `DateTime` | `now()` | — | 确认时间 |

表级约束 `@@id([mistakeId, nodeId])`、`@@unique([mistakeId, position])`、`@@index([nodeId, mistakeId])`。

### MistakeAttachment · W3 · 资产层

正式错题原件、插图及作答过程引用。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `mistakeId` | `String` | — | FK → MistakeItem.id（Cascade） | 正式错题 |
| `attachmentId` | `String` | — | FK → Attachment.id（Restrict） | 私有附件 |
| `role` | `AttachmentRole` | — | — | 原件或图像用途 |
| `position` | `Int` | — | — | 同用途排序 |

表级约束 `@@id([mistakeId, role, position])`、`@@index([attachmentId])`。

### LearningDocument · W4 · 资产层

统一 Markdown 文档。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 文档 ID，回填可复用旧 Note ID |
| `userId` | `String` | — | FK → User.id（Restrict） | 所属用户 |
| `subjectId` | `String?` | — | FK → StandardSubject.id（Restrict） | 独立笔记的归档学科，历史未分类允许空 |
| `understandingNodeId` | `String?` | — | FK → StandardNode.id（Restrict） | 个人理解的唯一指定节点 |
| `kind` | `DocumentKind` | — | — | 普通笔记、图片笔记或个人理解 |
| `legacyNoteId` | `String?` | — | @unique / FK → Note.id（SetNull） | 兼容映射标识 |
| `title` | `String` | — | — | 文档标题 |
| `bodyMarkdown` | `String` | — | — | 已保存正文 |
| `revision` | `Int` | `1` | — | 写入版本 |
| `createdAt` | `DateTime` | `now()` | — | 创建时间 |
| `updatedAt` | `DateTime` | — | @updatedAt | 更新时间 |

表级约束 `@@unique([userId, understandingNodeId])`、`@@index([userId, subjectId, updatedAt])`。

### DocumentKnowledge · W4 · 关联层

普通与图片笔记的正式关联。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `documentId` | `String` | — | FK → LearningDocument.id（Cascade） | 独立笔记 |
| `nodeId` | `String` | — | FK → StandardNode.id（Restrict） | 标准节点 |
| `position` | `Int` | — | — | 正式关联顺序 |
| `confirmedAt` | `DateTime` | `now()` | — | 确认时间 |

表级约束 `@@id([documentId, nodeId])`、`@@unique([documentId, position])`、`@@index([nodeId, documentId])`。

### DocumentAttachment · W4 · 资产层

纸质笔记原件及普通文档图片。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `documentId` | `String` | — | FK → LearningDocument.id（Cascade） | 文档 |
| `attachmentId` | `String` | — | FK → Attachment.id（Restrict） | 私有附件 |
| `role` | `AttachmentRole` | — | — | 原件或内嵌图片 |
| `position` | `Int` | — | — | 同用途排序 |

表级约束 `@@id([documentId, role, position])`、`@@index([attachmentId])`。

### PracticeSet · W5 · 资产层

独立可编辑的刷题集。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 刷题集 ID |
| `userId` | `String` | — | FK → User.id（Restrict） | 所属用户 |
| `kind` | `PracticeSetKind` | — | — | 通用或逐题知识关联 |
| `origin` | `PracticeOrigin` | — | — | 资料导入或错题组卷 |
| `sourceBatchId` | `String?` | — | @unique / FK → IntakeBatch.id（SetNull） | 资料提取来源批次 |
| `title` | `String` | — | — | 刷题集名称 |
| `revision` | `Int` | `1` | — | 题集整体版本 |
| `createdAt` | `DateTime` | `now()` | — | 创建时间 |
| `updatedAt` | `DateTime` | — | @updatedAt | 更新时间 |

表级约束 `@@index([userId, updatedAt])`。

### PracticeQuestion · W5 · 资产层

可编辑题目的图文和初始答案。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 题目 ID |
| `setId` | `String` | — | FK → PracticeSet.id（Cascade） | 题集 |
| `sourceMistakeId` | `String?` | — | FK → MistakeItem.id（SetNull） | 仍存在的源错题 |
| `originKey` | `String` | — | — | 题目所属谱系键，复制时保持 |
| `position` | `Int` | — | — | 题集中排序 |
| `kind` | `QuestionKind` | — | — | 客观或主观 |
| `stemMarkdown` | `String` | — | — | 题干及结构化附件地址 |
| `optionsJson` | `Json?` | — | — | 结构化选项 |
| `referenceAnswer` | `String?` | — | — | 参考答案 |
| `explanationMarkdown` | `String?` | — | — | 附带解析 |

表级约束 `@@unique([setId, position])`、`@@index([sourceMistakeId])`。

### PracticeQuestionKnowledge · W5 · 关联层

刷题集逐题知识关联。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `questionId` | `String` | — | FK → PracticeQuestion.id（Cascade） | 题集题目 |
| `nodeId` | `String` | — | FK → StandardNode.id（Restrict） | 标准节点 |
| `position` | `Int` | — | — | 关联顺序 |

表级约束 `@@id([questionId, nodeId])`、`@@unique([questionId, position])`、`@@index([nodeId])`。

### QuestionAttachment · W5 · 资产层

可编辑题目的独立附件引用。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `questionId` | `String` | — | FK → PracticeQuestion.id（Cascade） | 题集题目 |
| `attachmentId` | `String` | — | FK → Attachment.id（Restrict） | 必要附件 |
| `role` | `AttachmentRole` | — | — | 题图用途 |
| `position` | `Int` | — | — | 同用途排序 |

表级约束 `@@id([questionId, role, position])`、`@@index([attachmentId])`。

### PracticeSession · W5 · 资产层

每次开始练习的独立会话。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 练习会话 ID |
| `userId` | `String` | — | FK → User.id（Restrict） | 所属用户 |
| `setId` | `String?` | — | FK → PracticeSet.id（SetNull） | 仍存在的来源题集 |
| `setTitle` | `String` | — | — | 开始练习时的题集名称 |
| `setRevision` | `Int` | — | — | 开始时的题集版本 |
| `state` | `SessionState` | `IN_PROGRESS` | — | 作答状态 |
| `revision` | `Int` | `1` | — | 同步进度版本 |
| `startedAt` | `DateTime` | `now()` | — | 开始时间 |
| `submittedAt` | `DateTime?` | — | — | 提交时间 |

表级约束 `@@index([userId, startedAt])`、`@@index([setId])`。

### QuestionSnapshot · W5 · 资产层

单次练习不可变题目快照。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 快照 ID |
| `sessionId` | `String` | — | FK → PracticeSession.id（Cascade） | 练习会话 |
| `sourceQuestionId` | `String?` | — | FK → PracticeQuestion.id（SetNull） | 仍存在的来源题目 |
| `sourceMistakeId` | `String?` | — | FK → MistakeItem.id（SetNull） | 开始练习时仍存在的具体源错题 |
| `sourceQuestionKey` | `String` | — | — | 冻结的来源题目 ID |
| `originKey` | `String` | — | — | 冻结的谱系键，与源题相同 |
| `position` | `Int` | — | — | 快照题序 |
| `kind` | `QuestionKind` | — | — | 冻结题型 |
| `stemMarkdown` | `String` | — | — | 冻结题干 |
| `optionsJson` | `Json?` | — | — | 冻结选项 |
| `initialAnswer` | `String?` | — | — | 冻结参考答案 |
| `explanationMarkdown` | `String?` | — | — | 冻结解析 |
| `knowledgeJson` | `Json` | — | — | 冻结节点 ID、编码、名称及顺序 |

表级约束 `@@unique([sessionId, position])`、`@@index([sourceQuestionId])`、`@@index([sourceMistakeId])`、`@@index([originKey])`。

### SnapshotAttachment · W5 · 资产层

每次练习独立保管历史题图。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `snapshotId` | `String` | — | FK → QuestionSnapshot.id（Cascade） | 练习题目快照 |
| `attachmentId` | `String` | — | FK → Attachment.id（Restrict） | 必要附件 |
| `role` | `AttachmentRole` | — | — | 图像用途 |
| `position` | `Int` | — | — | 同用途排序 |

表级约束 `@@id([snapshotId, role, position])`、`@@index([attachmentId])`。

### AnswerRecord · W5 · 资产层

一个快照的一次持续作答。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 作答 ID |
| `snapshotId` | `String` | — | @unique / FK → QuestionSnapshot.id（Cascade） | 唯一对应快照 |
| `answerMarkdown` | `String` | — | — | 作答内容 |
| `revision` | `Int` | `1` | — | 任意写入 CAS 版本 |
| `answerVersion` | `Int` | `1` | — | 作答正文或作答附件变化才递增 |
| `referenceVersion` | `Int` | `1` | — | 本次练习参考答案变化才递增 |
| `gradingState` | `GradingState` | `UNREVIEWED` | — | 批改状态 |
| `currentReferenceAnswer` | `String?` | — | — | 当前练习有效参考答案 |
| `verdict` | `Verdict?` | — | — | 当前有效判定，无有效结论为空 |
| `verdictAnswerVersion` | `Int?` | — | — | 有效判定对应作答版本 |
| `verdictReferenceVersion` | `Int?` | — | — | 有效判定对应参考答案版本 |
| `createdAt` | `DateTime` | `now()` | — | 首次保存时间 |
| `updatedAt` | `DateTime` | — | @updatedAt | 最近修改时间 |

### GradingJob · W5 · 支持层

作答批改可恢复任务。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 批改任务 ID |
| `answerId` | `String` | — | @unique / FK → AnswerRecord.id（Cascade） | 同一作答只有一项调度槽 |
| `inputRevision` | `Int` | — | — | 排队提交后预期的 AnswerRecord CAS 版本 |
| `inputAnswerVersion` | `Int` | — | — | 排队时作答内容版本 |
| `inputReferenceVersion` | `Int` | — | — | 排队时本次参考答案版本 |
| `basisJson` | `Json` | — | — | 请求时冻结的作答正文、参考答案及版本化附件标识 |
| `status` | `JobStatus` | `QUEUED` | — | 执行状态 |
| `attempts` | `Int` | `0` | — | 已经尝试次数 |
| `availableAt` | `DateTime` | `now()` | — | 下次可执行时间 |
| `leaseUntil` | `DateTime?` | — | — | 过期后允许重新领取 |
| `leaseToken` | `String?` | — | — | 本次领取的凭据 |
| `errorCode` | `String?` | — | — | 面向用户的错误分类 |
| `updatedAt` | `DateTime` | — | @updatedAt | 更新时间 |

表级约束 `@@index([status, availableAt])`、`@@index([status, leaseUntil])`。

### GradingRevision · W5 · 资产层

批改、主动重批及人工修订记录。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 批改修订 ID |
| `answerId` | `String` | — | FK → AnswerRecord.id（Cascade） | 对应作答 |
| `sequence` | `Int` | — | — | 同一作答内的序号 |
| `event` | `GradingEvent` | — | — | 请求、应用、修改、撤回或失败 |
| `kind` | `GradingKind` | — | — | 事件来源，程序、模型或人工 |
| `answerVersion` | `Int` | — | — | 本次事件所依据的作答版本 |
| `referenceVersion` | `Int` | — | — | 本次事件所依据的参考答案版本 |
| `basisJson` | `Json` | — | — | 本次事件依据的正文、参考答案及作答附件标识 |
| `beforeJson` | `Json` | — | — | 修订前状态和依据 |
| `afterJson` | `Json` | — | — | 修订后状态和依据 |
| `createdAt` | `DateTime` | `now()` | — | 修改时间 |

表级约束 `@@unique([answerId, sequence])`。

### MistakeCollection · W5 · 资产层

主动收录与作答回流的可追溯记录。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `id` | `String` | `uuid()` | @id | 回流记录 ID |
| `answerId` | `String` | — | FK → AnswerRecord.id（Cascade） | 发生回流的作答 |
| `mistakeId` | `String?` | — | FK → MistakeItem.id（SetNull） | 尚存在的目标错题 |
| `mistakeKey` | `String` | — | — | 冻结的目标错题 ID |
| `originKey` | `String` | — | — | 冻结的题目谱系键 |
| `createdAt` | `DateTime` | `now()` | — | 关联或收录时间 |

表级约束 `@@unique([answerId, originKey])`、`@@index([mistakeId])`、`@@index([originKey])`。

### MistakeItem · W3 · 资产层

兼容扩展，既有字段及连接保留。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `userId` | `String?` | — | FK → User.id（Restrict） | 仅过渡期可空，审核后补齐 |
| `standardSubjectId` | `String?` | — | FK → StandardSubject.id（Restrict） | 二期标准学科，历史可未映射 |
| `assetState` | `MistakeAssetState` | `LEGACY` | — | 与旧 AI 和复习状态独立 |
| `sourceDraftId` | `String?` | — | @unique / FK → QuestionDraft.id（SetNull） | 正式入库来源 |
| `originKey` | `String?` | — | — | 正式错题的谱系键，历史空值待审核 |
| `revision` | `Int` | `1` | — | 正式资产更新版本 |

表级约束 `@@unique([userId, originKey])`、`@@index([userId, standardSubjectId, assetState, createdAt])`。

### AnswerAttachment · P1 · 资产层

手写拍照作答的版本化附件。

| 字段 | Prisma 类型 | 默认 | 键或引用 | 业务含义 |
| --- | --- | --- | --- | --- |
| `answerId` | `String` | — | FK → AnswerRecord.id（Cascade） | 作答记录 |
| `answerVersion` | `Int` | — | — | 题目本次作答内容版本 |
| `position` | `Int` | — | — | 该版本附件顺序 |
| `attachmentId` | `String` | — | FK → Attachment.id（Restrict） | 手写作答照片 |

表级约束 `@@id([answerId, answerVersion, position])`、`@@index([attachmentId])`。

### 状态与类型枚举

| 类型 | 值 |
| --- | --- | --- |
| AttachmentState | `STAGING`、`READY`、`DELETING` |
| AttachmentRole | `ORIGINAL`、`QUESTION_FIGURE`、`USER_WORK`、`INLINE_IMAGE` |
| JobStatus | `QUEUED`、`RUNNING`、`READY`、`FAILED`、`CANCELLED` |
| PackState | `DRAFT`、`PUBLISHED`、`RETIRED` |
| DraftState | `RAW`、`PENDING_REVIEW`、`PENDING_LINK`、`CONFIRMED`、`DISCARDED`、`SUPERSEDED` |
| DocumentKind | `NOTE`、`IMAGE_NOTE`、`UNDERSTANDING` |
| MistakeAssetState | `LEGACY`、`FORMAL` |
| PracticeSetKind | `GENERAL`、`KNOWLEDGE_LINKED` |
| PracticeOrigin | `IMPORT`、`MISTAKES` |
| QuestionKind | `OBJECTIVE`、`SUBJECTIVE` |
| SessionState | `IN_PROGRESS`、`SUBMITTED` |
| GradingState | `UNREVIEWED`、`PENDING`、`GRADED`、`NEEDS_REVIEW`、`FAILED` |
| Verdict | `CORRECT`、`INCORRECT` |
| GradingKind | `PROGRAM`、`AI`、`HUMAN` |
| IntakeKind | `MISTAKE_CAPTURE`、`PRACTICE_IMPORT` |
| IntakeExecutionMode | `FILE_CHECK`、`FIXTURE`、`MISTAKE_AI`、`PRACTICE_AI` |
| GradingEvent | `REQUESTED`、`ANSWER_CHANGED`、`REFERENCE_CHANGED`、`RESULT_APPLIED`、`VERDICT_CORRECTED`、`WITHDRAWN`、`FAILED` |

### Prisma 草案

以下代码块包含完整新增模型、枚举及既有 User、KnowledgeNode、Note、MistakeItem 的增量片段。后四者合并到原定义内。继续使用参赛版本的 generator、SQLite datasource 和旧迁移。字段类型与 Prisma 6.19.3 一致，业务条件见 §6，避免把所有业务条件寄托在 FK 上。该目标稿用于分批拆解，W2 只落 §11 指定部分。

```prisma
enum AttachmentState {
  STAGING
  READY
  DELETING
}

enum AttachmentRole {
  ORIGINAL
  QUESTION_FIGURE
  USER_WORK
  INLINE_IMAGE
}

enum JobStatus {
  QUEUED
  RUNNING
  READY
  FAILED
  CANCELLED
}

enum PackState {
  DRAFT
  PUBLISHED
  RETIRED
}

enum DraftState {
  RAW
  PENDING_REVIEW
  PENDING_LINK
  CONFIRMED
  DISCARDED
  SUPERSEDED
}

enum DocumentKind {
  NOTE
  IMAGE_NOTE
  UNDERSTANDING
}

enum MistakeAssetState {
  LEGACY
  FORMAL
}

enum PracticeSetKind {
  GENERAL
  KNOWLEDGE_LINKED
}

enum PracticeOrigin {
  IMPORT
  MISTAKES
}

enum QuestionKind {
  OBJECTIVE
  SUBJECTIVE
}

enum SessionState {
  IN_PROGRESS
  SUBMITTED
}

enum GradingState {
  UNREVIEWED
  PENDING
  GRADED
  NEEDS_REVIEW
  FAILED
}

enum Verdict {
  CORRECT
  INCORRECT
}

enum GradingKind {
  PROGRAM
  AI
  HUMAN
}

enum IntakeKind {
  MISTAKE_CAPTURE
  PRACTICE_IMPORT
}

enum IntakeExecutionMode {
  FILE_CHECK
  FIXTURE
  MISTAKE_AI
  PRACTICE_AI
}

enum GradingEvent {
  REQUESTED
  ANSWER_CHANGED
  REFERENCE_CHANGED
  RESULT_APPLIED
  VERDICT_CORRECTED
  WITHDRAWN
  FAILED
}

model Account {
  id String @id @default(uuid())
  userId String @unique
  loginName String @unique
  passwordHash String
  disabledAt DateTime?
  createdAt DateTime @default(now())
  user User @relation(fields: [userId], references: [id], onDelete: Restrict)
  sessions AccountSession[]
}

// 合并进现有 User，保留该模型原字段与属性
model User {
  account Account?
  operations ClientOperation[]
  attachments Attachment[]
  intakeBatches IntakeBatch[]
  documents LearningDocument[]
  practiceSets PracticeSet[]
  practiceSessions PracticeSession[]
  ownedMistakes MistakeItem[]
}

model AccountSession {
  id String @id @default(uuid())
  accountId String
  tokenHash String @unique
  expiresAt DateTime
  revokedAt DateTime?
  createdAt DateTime @default(now())
  account Account @relation(fields: [accountId], references: [id], onDelete: Cascade)
  @@index([accountId, expiresAt])
}

model ClientOperation {
  userId String
  operationId String
  kind String
  requestHash String
  resultKind String
  resultId String
  createdAt DateTime @default(now())
  user User @relation(fields: [userId], references: [id], onDelete: Restrict)
  @@id([userId, operationId])
}

model Attachment {
  id String @id @default(uuid())
  userId String
  storageKey String @unique
  uploadOperationId String?
  uploadRequestHash String?
  uploadLeaseToken String?
  uploadLeaseUntil DateTime?
  originalName String?
  mimeType String
  byteSize Int
  sha256 String
  state AttachmentState @default(STAGING)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  user User @relation(fields: [userId], references: [id], onDelete: Restrict)
  batchLinks BatchAttachment[]
  draftLinks DraftAttachment[]
  mistakeLinks MistakeAttachment[]
  documentLinks DocumentAttachment[]
  questionLinks QuestionAttachment[]
  snapshotLinks SnapshotAttachment[]
  answerLinks AnswerAttachment[]
  @@unique([userId, uploadOperationId])
  @@index([userId, createdAt])
  @@index([state, updatedAt])
}

model IntakeBatch {
  id String @id @default(uuid())
  userId String
  kind IntakeKind @default(MISTAKE_CAPTURE)
  discardedAt DateTime?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  user User @relation(fields: [userId], references: [id], onDelete: Restrict)
  attachments BatchAttachment[]
  job IntakeJob?
  drafts QuestionDraft[]
  practiceSet PracticeSet?
  @@index([userId, createdAt])
}

model BatchAttachment {
  batchId String
  attachmentId String
  role AttachmentRole
  position Int
  batch IntakeBatch @relation(fields: [batchId], references: [id], onDelete: Cascade)
  attachment Attachment @relation(fields: [attachmentId], references: [id], onDelete: Restrict)
  @@id([batchId, role, position])
  @@index([attachmentId])
}

model IntakeJob {
  id String @id @default(uuid())
  batchId String @unique
  inputVersion Int @default(1)
  executionMode IntakeExecutionMode @default(FILE_CHECK)
  resultJson Json?
  completedAt DateTime?
  status JobStatus @default(QUEUED)
  attempts Int @default(0)
  maxAttempts Int @default(3)
  availableAt DateTime @default(now())
  leaseUntil DateTime?
  leaseToken String?
  errorCode String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  batch IntakeBatch @relation(fields: [batchId], references: [id], onDelete: Cascade)
  @@index([status, availableAt])
  @@index([status, leaseUntil])
}

model KnowledgePack {
  id String @id @default(uuid())
  code String @unique
  title String
  revision Int @default(0)
  state PackState @default(DRAFT)
  sourceRef String
  reviewedBy String?
  publishedAt DateTime?
  subjects StandardSubject[]
}

model StandardSubject {
  id String @id @default(uuid())
  packId String
  code String @unique
  name String
  sortOrder Int @default(0)
  pack KnowledgePack @relation(fields: [packId], references: [id], onDelete: Restrict)
  chapters StandardChapter[]
  documents LearningDocument[]
  mistakes MistakeItem[]
  @@index([packId, sortOrder])
}

model StandardChapter {
  id String @id @default(uuid())
  subjectId String
  code String @unique
  title String
  sortOrder Int @default(0)
  subject StandardSubject @relation(fields: [subjectId], references: [id], onDelete: Restrict)
  nodes StandardNode[]
  @@index([subjectId, sortOrder])
}

model StandardNode {
  id String @id @default(uuid())
  chapterId String
  parentId String?
  code String @unique
  title String
  definitionMarkdown String
  formulaMarkdown String?
  sourceRef String
  sortOrder Int @default(0)
  retiredAt DateTime?
  chapter StandardChapter @relation(fields: [chapterId], references: [id], onDelete: Restrict)
  parent StandardNode? @relation("StandardNodeTree", fields: [parentId], references: [id], onDelete: Restrict)
  children StandardNode[] @relation("StandardNodeTree")
  outgoingEdges StandardEdge[] @relation("StandardEdgeSource")
  incomingEdges StandardEdge[] @relation("StandardEdgeTarget")
  legacyMappings LegacyNodeMapping[]
  recommendations RecognitionCandidate[]
  mistakeLinks MistakeKnowledge[]
  understandings LearningDocument[]
  documentLinks DocumentKnowledge[]
  practiceLinks PracticeQuestionKnowledge[]
  @@index([chapterId, sortOrder])
  @@index([parentId])
}

model StandardEdge {
  sourceId String
  targetId String
  kind String
  label String?
  source StandardNode @relation("StandardEdgeSource", fields: [sourceId], references: [id], onDelete: Restrict)
  target StandardNode @relation("StandardEdgeTarget", fields: [targetId], references: [id], onDelete: Restrict)
  @@id([sourceId, targetId, kind])
  @@index([targetId])
}

model LegacyNodeMapping {
  legacyNodeId String @id
  standardNodeId String
  reviewedBy String
  reviewedAt DateTime @default(now())
  legacyNode KnowledgeNode @relation(fields: [legacyNodeId], references: [id], onDelete: Restrict)
  standardNode StandardNode @relation(fields: [standardNodeId], references: [id], onDelete: Restrict)
  @@index([standardNodeId])
}

// 合并进现有 KnowledgeNode，保留该模型原字段与属性
model KnowledgeNode {
  standardMapping LegacyNodeMapping?
}

model QuestionDraft {
  id String @id @default(uuid())
  batchId String
  inputVersion Int
  position Int
  state DraftState @default(RAW)
  revision Int @default(1)
  aiResultJson Json?
  userEditJson Json?
  confirmationJson Json?
  confirmedAt DateTime?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  batch IntakeBatch @relation(fields: [batchId], references: [id], onDelete: Cascade)
  candidates RecognitionCandidate[]
  attachments DraftAttachment[]
  confirmedMistake MistakeItem?
  @@unique([batchId, inputVersion, position])
  @@index([batchId, state])
}

model RecognitionCandidate {
  draftId String
  nodeId String
  packRevision Int
  position Int
  reason String?
  draft QuestionDraft @relation(fields: [draftId], references: [id], onDelete: Cascade)
  node StandardNode @relation(fields: [nodeId], references: [id], onDelete: Restrict)
  @@id([draftId, nodeId])
  @@unique([draftId, position])
  @@index([nodeId])
}

model DraftAttachment {
  draftId String
  attachmentId String
  role AttachmentRole
  position Int
  draft QuestionDraft @relation(fields: [draftId], references: [id], onDelete: Cascade)
  attachment Attachment @relation(fields: [attachmentId], references: [id], onDelete: Restrict)
  @@id([draftId, role, position])
  @@index([attachmentId])
}

model MistakeKnowledge {
  mistakeId String
  nodeId String
  position Int
  confirmedAt DateTime @default(now())
  mistake MistakeItem @relation(fields: [mistakeId], references: [id], onDelete: Cascade)
  node StandardNode @relation(fields: [nodeId], references: [id], onDelete: Restrict)
  @@id([mistakeId, nodeId])
  @@unique([mistakeId, position])
  @@index([nodeId, mistakeId])
}

// 合并进现有 MistakeItem，保留该模型原字段与属性
model MistakeItem {
  standardLinks MistakeKnowledge[]
  attachments MistakeAttachment[]
  practiceQuestions PracticeQuestion[]
  snapshots QuestionSnapshot[]
  collections MistakeCollection[]
  userId String?
  standardSubjectId String?
  assetState MistakeAssetState @default(LEGACY)
  sourceDraftId String? @unique
  originKey String?
  revision Int @default(1)
  user User? @relation(fields: [userId], references: [id], onDelete: Restrict)
  standardSubject StandardSubject? @relation(fields: [standardSubjectId], references: [id], onDelete: Restrict)
  sourceDraft QuestionDraft? @relation(fields: [sourceDraftId], references: [id], onDelete: SetNull)
  @@unique([userId, originKey])
  @@index([userId, standardSubjectId, assetState, createdAt])
}

model MistakeAttachment {
  mistakeId String
  attachmentId String
  role AttachmentRole
  position Int
  mistake MistakeItem @relation(fields: [mistakeId], references: [id], onDelete: Cascade)
  attachment Attachment @relation(fields: [attachmentId], references: [id], onDelete: Restrict)
  @@id([mistakeId, role, position])
  @@index([attachmentId])
}

model LearningDocument {
  id String @id @default(uuid())
  userId String
  subjectId String?
  understandingNodeId String?
  kind DocumentKind
  legacyNoteId String? @unique
  title String
  bodyMarkdown String
  revision Int @default(1)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  user User @relation(fields: [userId], references: [id], onDelete: Restrict)
  subject StandardSubject? @relation(fields: [subjectId], references: [id], onDelete: Restrict)
  understandingNode StandardNode? @relation(fields: [understandingNodeId], references: [id], onDelete: Restrict)
  legacyNote Note? @relation(fields: [legacyNoteId], references: [id], onDelete: SetNull)
  knowledgeLinks DocumentKnowledge[]
  attachments DocumentAttachment[]
  @@unique([userId, understandingNodeId])
  @@index([userId, subjectId, updatedAt])
}

// 合并进现有 Note，保留该模型原字段与属性
model Note {
  document LearningDocument?
}

model DocumentKnowledge {
  documentId String
  nodeId String
  position Int
  confirmedAt DateTime @default(now())
  document LearningDocument @relation(fields: [documentId], references: [id], onDelete: Cascade)
  node StandardNode @relation(fields: [nodeId], references: [id], onDelete: Restrict)
  @@id([documentId, nodeId])
  @@unique([documentId, position])
  @@index([nodeId, documentId])
}

model DocumentAttachment {
  documentId String
  attachmentId String
  role AttachmentRole
  position Int
  document LearningDocument @relation(fields: [documentId], references: [id], onDelete: Cascade)
  attachment Attachment @relation(fields: [attachmentId], references: [id], onDelete: Restrict)
  @@id([documentId, role, position])
  @@index([attachmentId])
}

model PracticeSet {
  id String @id @default(uuid())
  userId String
  kind PracticeSetKind
  origin PracticeOrigin
  sourceBatchId String? @unique
  title String
  revision Int @default(1)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  user User @relation(fields: [userId], references: [id], onDelete: Restrict)
  sourceBatch IntakeBatch? @relation(fields: [sourceBatchId], references: [id], onDelete: SetNull)
  questions PracticeQuestion[]
  sessions PracticeSession[]
  @@index([userId, updatedAt])
}

model PracticeQuestion {
  id String @id @default(uuid())
  setId String
  sourceMistakeId String?
  originKey String
  position Int
  kind QuestionKind
  stemMarkdown String
  optionsJson Json?
  referenceAnswer String?
  explanationMarkdown String?
  set PracticeSet @relation(fields: [setId], references: [id], onDelete: Cascade)
  sourceMistake MistakeItem? @relation(fields: [sourceMistakeId], references: [id], onDelete: SetNull)
  knowledgeLinks PracticeQuestionKnowledge[]
  attachments QuestionAttachment[]
  snapshots QuestionSnapshot[]
  @@unique([setId, position])
  @@index([sourceMistakeId])
}

model PracticeQuestionKnowledge {
  questionId String
  nodeId String
  position Int
  question PracticeQuestion @relation(fields: [questionId], references: [id], onDelete: Cascade)
  node StandardNode @relation(fields: [nodeId], references: [id], onDelete: Restrict)
  @@id([questionId, nodeId])
  @@unique([questionId, position])
  @@index([nodeId])
}

model QuestionAttachment {
  questionId String
  attachmentId String
  role AttachmentRole
  position Int
  question PracticeQuestion @relation(fields: [questionId], references: [id], onDelete: Cascade)
  attachment Attachment @relation(fields: [attachmentId], references: [id], onDelete: Restrict)
  @@id([questionId, role, position])
  @@index([attachmentId])
}

model PracticeSession {
  id String @id @default(uuid())
  userId String
  setId String?
  setTitle String
  setRevision Int
  state SessionState @default(IN_PROGRESS)
  revision Int @default(1)
  startedAt DateTime @default(now())
  submittedAt DateTime?
  user User @relation(fields: [userId], references: [id], onDelete: Restrict)
  set PracticeSet? @relation(fields: [setId], references: [id], onDelete: SetNull)
  snapshots QuestionSnapshot[]
  @@index([userId, startedAt])
  @@index([setId])
}

model QuestionSnapshot {
  id String @id @default(uuid())
  sessionId String
  sourceQuestionId String?
  sourceMistakeId String?
  sourceQuestionKey String
  originKey String
  position Int
  kind QuestionKind
  stemMarkdown String
  optionsJson Json?
  initialAnswer String?
  explanationMarkdown String?
  knowledgeJson Json
  session PracticeSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  sourceQuestion PracticeQuestion? @relation(fields: [sourceQuestionId], references: [id], onDelete: SetNull)
  sourceMistake MistakeItem? @relation(fields: [sourceMistakeId], references: [id], onDelete: SetNull)
  attachments SnapshotAttachment[]
  answer AnswerRecord?
  @@unique([sessionId, position])
  @@index([sourceQuestionId])
  @@index([sourceMistakeId])
  @@index([originKey])
}

model SnapshotAttachment {
  snapshotId String
  attachmentId String
  role AttachmentRole
  position Int
  snapshot QuestionSnapshot @relation(fields: [snapshotId], references: [id], onDelete: Cascade)
  attachment Attachment @relation(fields: [attachmentId], references: [id], onDelete: Restrict)
  @@id([snapshotId, role, position])
  @@index([attachmentId])
}

model AnswerRecord {
  id String @id @default(uuid())
  snapshotId String @unique
  answerMarkdown String
  revision Int @default(1)
  answerVersion Int @default(1)
  referenceVersion Int @default(1)
  gradingState GradingState @default(UNREVIEWED)
  currentReferenceAnswer String?
  verdict Verdict?
  verdictAnswerVersion Int?
  verdictReferenceVersion Int?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  snapshot QuestionSnapshot @relation(fields: [snapshotId], references: [id], onDelete: Cascade)
  gradingJob GradingJob?
  gradingHistory GradingRevision[]
  collections MistakeCollection[]
  attachments AnswerAttachment[]
}

model GradingJob {
  id String @id @default(uuid())
  answerId String @unique
  inputRevision Int
  inputAnswerVersion Int
  inputReferenceVersion Int
  basisJson Json
  status JobStatus @default(QUEUED)
  attempts Int @default(0)
  availableAt DateTime @default(now())
  leaseUntil DateTime?
  leaseToken String?
  errorCode String?
  updatedAt DateTime @updatedAt
  answer AnswerRecord @relation(fields: [answerId], references: [id], onDelete: Cascade)
  @@index([status, availableAt])
  @@index([status, leaseUntil])
}

model GradingRevision {
  id String @id @default(uuid())
  answerId String
  sequence Int
  event GradingEvent
  kind GradingKind
  answerVersion Int
  referenceVersion Int
  basisJson Json
  beforeJson Json
  afterJson Json
  createdAt DateTime @default(now())
  answer AnswerRecord @relation(fields: [answerId], references: [id], onDelete: Cascade)
  @@unique([answerId, sequence])
}

model MistakeCollection {
  id String @id @default(uuid())
  answerId String
  mistakeId String?
  mistakeKey String
  originKey String
  createdAt DateTime @default(now())
  answer AnswerRecord @relation(fields: [answerId], references: [id], onDelete: Cascade)
  mistake MistakeItem? @relation(fields: [mistakeId], references: [id], onDelete: SetNull)
  @@unique([answerId, originKey])
  @@index([mistakeId])
  @@index([originKey])
}

model AnswerAttachment {
  answerId String
  answerVersion Int
  position Int
  attachmentId String
  answer AnswerRecord @relation(fields: [answerId], references: [id], onDelete: Cascade)
  attachment Attachment @relation(fields: [attachmentId], references: [id], onDelete: Restrict)
  @@id([answerId, answerVersion, position])
  @@index([attachmentId])
}
```

## 6. 数据完整性、权限与状态约束

### 6.1 用户归属与数据库约束

- `Account.userId` 必须绑定已确认的 User。凭证复用 scrypt 校验思路，会话只存高熵随机令牌的摘要，执行到期、停用及撤销检查。Web 会话保护及 Android 令牌传输方式由双方评审。注册及测试账号开通方式待确认。
- 新业务从会话解析 User ID。列表按 userId 过滤，详情和更新使用 `id + userId`。子实体通过父表验证归属，一次事务内同时校验附件、题目来源、学习资产和会话。禁止用请求体提供的 owner 决定授权。附件、生成结果、状态、导出、历史和幂等回读均适用。以资源 ID 访问其他账号记录时按不可见处理。
- 显式 FK 检查存在性。跨表同用户、同标准学科及状态约束由事务服务统一执行。SQLite CHECK 适用的行内规则在后续迁移评审时写入 SQL。若导入、兼容入口或后台脚本绕过服务，必须进行同等校验，发布前检查是否有越权或跨用户引用。
- 主资源均保持稳定 ID。子表使用复合唯一键或唯一 FK 防止重复关联。顺序字段非负，重排使用同一写事务中的删建或安全临时排序。版本号为正，尝试数及字节数满足非负或有效范围。Attachment 摘要用 SHA-256，storageKey 由服务器生成，读取严格限定在私有根目录。
- 新建 `FORMAL` 错题必须有 owner、标准学科和至少一条同学科正式关联，删除最后一条应拒绝或转入经产品确认的草稿路径。历史 `LEGACY` 未归属行对新账号 API 不可见。旧版 Skill 删除限制在兼容期保持。
- 独立笔记允许零到多节点。理解只通过 understandingNodeId 归属一个节点，要求非空节点键，禁止在 DocumentKnowledge 再挂一遍。理解的 subjectId 与节点章节所属学科一致。普通与图片笔记 understandingNodeId 为 NULL，SQLite 多个 NULL 不触发复合唯一冲突。历史独立笔记未分类时可空，有关联时需验证标准学科一致。IMAGE_NOTE 提交须存在有效原图引用，具体多页限制待确认。
- 题集和会话 owner 必须一致。通用集不要求知识关联，知识关联集可保留暂未匹配题。会话创建至少含一份快照。已冻结的业务字段及附件只读，残留 FK 可在来源删除时自动置空。历史可读使用冻结来源键和冻结版本。Grade 修订、作答当前值和递增版本在同一事务更新。
- 标准节点、知识边、文件和用户默认采取限制删除。学习文档或已授权删除的正式题连带删除自己的连接；附件生命周期独立。来源 SetNull 不触碰独立题集图文、练习历史和回流谱系。会话或账户擦除流程、期限与归档政策待确认。

### 6.2 标准包与处理状态

- 建包时登记来源教材、版本和章节。管理员事务一次校验并发布节点、关系及 `revision`。首次发布必须人工审核正式七节点：函数极限、左右极限、极限运算法则、夹逼准则、无穷小量、等价无穷小、极限存在条件。ID 与编码一经发布保留，名称修订独立。可用节点要求包已发布且节点未下线。父子关系不可环，跨学科边和自环均须在发布校验中禁止，边类型取审核清单。既有引用始终保留。首轮只维护当前版本和审核发布清单，历史练习靠快照保存当时展示数据。
- 任务 READY、批次投影、逐题状态以及批改的状态转换由 §6.5、§6.6 和 §7.2 具体定义。
- **数据库保证**主外键、唯一性和索引。行内 CHECK 及允许的 NULL 组合在迁移评审补 SQL。SQLite 下 Prisma 枚举是客户端类型约束，若依赖直接 SQL 写入也须考虑行内检查。
- **事务保证**用户/附件/资产归属、正式稿关系、生成去重、状态转换、版本条件及不可变快照。应用启动时需确认 SQLite 外键实际启用。**应用与部署保证**请求鉴权、数据域、合法 JSON、文件安全、兼容入口、环境模式和备份权限。

### 6.3 兼容表保留、扩展与退出

| 集合 | 现阶段设计 | 退出或治理条件 |
| --- | --- | --- |
| User | 保持原档案字段，新增一对一 Account 及新资产反向关系 | 共享库启用前移除首用户定位，改用审核过的兼容账号和实际主体 |
| Subject、Chapter、KnowledgeNode、KnowledgeNodeRelation、_MistakeNodes、_KnowledgeNodeToNote | 保留旧目录、状态、理解与连接。LegacyNodeMapping 保存批准的一对一旧节点映射，允许多旧节点映射到同一标准节点 | 未审核或一对多歧义保留原数据和待处理记录。旧目录与复习页面按兼容计划逐步退出。禁止随标准骨架替换而删旧表 |
| MistakeItem | 原 ID、Skill、图片及一期字段保持，扩展正式语义和 owner。新增草稿由 IntakeBatch 流程持久化 | 第一阶段由正式关系投影一期可表达的数据，旧字段可退出的条件包括兼容读取、历史核对、回滚验收与双方批准 |
| Note、Resource | Note 保持，审核后以相同业务 ID 回填 LearningDocument 并建立 legacyNoteId。Resource 保留旧用途 | 写入逐步切到统一文档服务，待旧客户端停用及恢复验收后评审退役。孤立资源不批量清理 |
| StudySession、Task、DailyReview | 保留。若向多账号开放会话、待办及每日复盘，必须同时补 owner 过滤，并为 DailyReview 补用户归属及每日报表唯一性；本次 W2 按 §6.4 限域保留 | 旧接口的账户隔离完成前仅向绑定的兼容账号开放 |
| MistakeJob、CatalogJob、WorkerLease、AiUsageDay | 保留原队列、租约及日预算，W2 复用受控 Worker 进程分批领取 IntakeJob。旧任务继续处理旧记录 | 多账号开放前按 §6.4 停换旧实现及校验作用域。各队列事务短小，限制并发和批大小。历史队列收尾后才能评审停用。KnowFlow 新业务无需共享旧任务 ID |

正文内部链接使用带资源类型和稳定 ID 的逻辑地址。保存时做引用格式和可见性校验，渲染时再次授权并清理危险 HTML、脚本及不允许的 URL 协议。模型输出按结构化数据校验。目标删除后保留链接文字并标记失效。首轮可以按 owner 抽取正文中的链接，反向查询仅在已持久化正文上执行，成本实测后再决定是否增加可重建索引。正文链接对正式关联、计数和复习单候选无写作用。实现优先级沿 PRD §10.3。

### 6.4 一期入口逐项隔离（R01，W2 开放多账号之前）

基线会话由 `app/src/lib/auth.ts` 签名，载荷无 userId，旧 API 多仅通过 `request-guard.ts` 判断是否登录，`app/src/proxy.ts` 的 matcher 排除 API。以下清单覆盖基线 31 个 API 路由、旧图片入口、直接服务端页面及 Worker。按固定提交源路径定位，组内通配符仅指本行枚举的入口。

**兼容绑定。** 由授权维护人审核并登记唯一兼容 `User.id` 和允许的历史数据范围，配置 `LEGACY_COMPAT_USER_ID` 初始留空。启用时还须存在启用的 Account，校验会话解析出的 userId 与显式绑定相等。仅一期同源 Web 承接旧学习功能。Android 与新账号走新的账号型契约，共享库。旧无主体 Cookie 在共享服务启用时失效，原 Web 登录如保留则改为绑定账号的有效认证入口，再签发主体明确的会话。新的有效登录会话本身不会授予旧路径权限。升级期间旧无账号实例可以在既有单账号环境继续按原方式运行；共享 SQLite 一旦开放多账号，禁止旧未加闸版本接入。兼容绑定缺失、歧义、停用或资产归属证据不足时当场拒绝相应访问。

| 基线路径或组件 | W2 权限与必须改造 | 后续写入界线 |
| --- | --- | --- |
| `/api/auth/login`、`/api/auth/logout` | 验证实际主体、拒绝无主体旧 Cookie。保持 Web 同源校验及限流，退出撤销所用会话。具体 Android 会话传输待契约评审 | 旧环境凭证可经审核绑定到一个历史档案，禁止用环境默认值或首条 User 批量授权 |
| `/api/health/live`、`/api/health/ready` | live 只返回通用存活。ready 改为受控运维检查或原有认证的最小状态输出，禁止输出用户、配置、路径及计数 | 健康检查使用专用运行权限，不借此获得业务访问 |
| `/api/user`、`/api/study-sessions`、`/api/tasks`、`/api/tasks/[id]` | 旧入口兼容账号专用。用户档案按主体 ID。StudySession/Task 的列表、聚合和按 ID 改动都加已有 userId 条件。拦截历史默认用户及跨用户关联 | 新账号需要时调用经过租户隔离的新服务 |
| `/api/daily-review`、`/api/recent-intakes` | 兼容账号专用；DailyReview 无 owner，只有核准历史范围可看。旧 recent-intakes 对错题、目录任务等来源先限域。日报的学习时长、旧任务和错题聚合各自限域 | 未审核日报或其聚合输入不开放。旧 recent-intakes 与 P1 最近学习记录各用各自数据语义 |
| `/api/mistakes`、`/api/mistakes/[id]`、`/api/mistakes/[id]/processing`、`/api/mistakes/[id]/skill`、`/api/mistakes/[id]/skill/word` | 兼容账号专用，旧错题访问限于已核准历史域。文档导出 GET 同样执行资源范围控制及写保护。未核准附件、Skill 或记录禁止读取、诊断或导出 | W3 新旧边界由 assetState、归属及兼容提升状态校验。已提升资产改由同一个受权业务服务写入，旧处理重试不得对其入队 |
| `/api/notes`、`/api/notes/[id]` | Note 无 owner。只访问经过审核的旧笔记域。检查列表、详情以及添加节点 ID 时的归属 | 提升后的 Note 只为兼容投影所用，旧笔记写统一委托同一文档服务或关闭写操作 |
| `/api/knowledge`、`/api/knowledge/[id]`、`/api/knowledge/create`、`/api/knowledge/relations`、`/api/knowledge/review`、`/api/subjects/[id]`、`/api/subjects/[id]/catalog` | Subject、Chapter、KnowledgeNode、Relation、CatalogJob 和 Resource 无 owner。旧知识目录及其混合的理解、状态和附件只在经批准的旧域可见。核对关系两端、目录导入目标与下载范围 | 所有旧节点创建、复习、目录覆盖、修改教材作用于旧域，标准骨架仅由审核发布写路径更新 |
| `/api/ai/advice`、`/api/ai/analyze-mistake`、`/api/ai/categorize`、`/api/ai/extract-knowledge`、`/api/ai/knowledge-advice` | 兼容账号专用。只允许访问已授权主体和旧域的节点、原图及相关上下文。AI 分类写入旧节点前验明旧学科 | 旧 AI 自动分类与二期标准节点写入完全无交集。新版业务单独校验 owner、预算和任务 |
| `/api/upload`、`/uploads/[filename]`、`/_next/image` 及静态别名 | 旧上传与旧作业继续同源且旧账号专用。旧相对 URL 保留，从经审核的文件名单或有权旧业务引用解析，禁止从猜测文件名取文件。应用、Next 图片优化器、反代及静态目录都不能绕过检查 | 新附件走 owner 校验、私有根目录与附件 ID。旧附件由业务引用登记后过渡到新下载服务。关闭私有文件共享缓存和裸静态映射，默认 `private, no-store`，直接下载与变换均执行归属验证 |
| `/api/backup` GET / POST | 基线按全表导出和删除恢复。共享实例两个方法对所有普通账号关闭，包括兼容账号。旧开关或已有会话不能开放。保留界面时改受控说明或明确不可用 | 全量恢复在授权的离线维护流程停全部写入与清理后执行。用户级导出若后续纳入，须另建按 owner 管理的能力 |
| 服务端页面、RSC、导出和直接数据访问 | 检查 `app/src/app` 的页面和 `app/src/lib` 直连数据读取。兼容闸位于服务端查询入口，同时保护 API、页面、服务端渲染及文件流。隐藏菜单不构成授权 | 保持 `private, no-store`，测试缓存不会在账号之间复用，资料导出及派生图遵循同一归属 |
| `app/scripts/mistake-worker.ts`、`mistake-queue.ts`、`catalog-queue.ts` | 在共享库切换前停旧二进制与定时脚本并排空租约。未确认来源的旧任务保持暂停。旧可执行任务须先按已审核的错题、学科、部分及附件范围筛选；领取和回写都复查范围、代次及租约 | 旧任务仅写一期队列和核准旧数据；W3 识别目标已提升时禁止写正式错题字段。保留全服务预算与租约作为基础设施。二期按批次 owner 和执行模式调度，不消费旧队列语义 |

**无 owner 历史数据。** W2 无需 给每张旧表增加 owner。若某旧域经人工证明完全属于唯一兼容账号，可整域开放经审查的旧路由；若只批准部分记录，则须有可执行的范围筛选（含所有派生关联及附件），实现前关闭该域入口。缺少授权证据时，原行、文件及任务留在原位，既不合入新账号聚合，也不参与自动清理。禁止拿运行中 SQLite 做跨端同步。

**联调门槛。** 用已绑定旧账号、新账号、未登录访问和过期旧 Cookie 四组，分别回放 31 个 API 的适用方法、服务端页面、直接 URL、图片变换、备份和任务状态。使用已知他人 ID、手工 URL 和图片缓存复测。旧备份两个方法对 Web 账号始终失败。再用测试记录检验未核准旧任务及已提升目标无法提交。检查范围表应附到 W2 PR。

### 6.5 W2 任务交付边界（R03）

W2 仅开 `FILE_CHECK` 和隔离测试模式 `FIXTURE`。模式由服务端运行环境选定并持久存入 IntakeJob，新请求不能指定。真实联调执行器 `FILE_CHECK` 从已认证账号的 BatchAttachment 按位置读取 READY 原件并复核私有路径、格式、大小和 SHA-256，可统计页数和校验结果。它是实际文件处理，结果无题干、候选和正式题。 `FIXTURE` 用测试数据走同一领取、失败、持久化和回读流程，必须明确标记结果及环境。W2 正常验收须至少有一次真机通过 FILE_CHECK，演示只出现 FIXTURE 不算真实文件处理。真实题目识别为 W3 的 `MISTAKE_AI`，真实资料提题为 W5 的 `PRACTICE_AI`，两者单独验收。

| 台阶 | 数据及可验证结果 |
| --- | --- |
| 建批 | 同一事务创建批次、同 owner 的 READY 原件引用、该批唯一 IntakeJob 与创建回执。入队前检查附件计数、用途和角色 |
| 领取与恢复 | 通过状态、availableAt/leaseUntil、inputVersion 条件更新到 RUNNING，设置新 leaseToken。I/O 在事务外完成。过期可重新领取，重试时保留附件。终态失败填稳定 errorCode |
| 结果提交 | 受控结果示例 `{"schemaVersion":1,"mode":"FILE_CHECK","inputVersion":1,"verifiedPages":2,"byteSize":806312}`。只有 owner 关联、批次未放弃、状态 RUNNING、代次与令牌均匹配且租约有效时，写 resultJson、completedAt、READY，并清执行租约。缺任一字段或只在内存获得结果时不返回 READY。W3 的逐题结果和候选与 READY 同事务 |
| 查询与重试 | 通过账号内任务 ID，或创建操作 ID 解析批次及任务，返回模式、代次、状态、尝试次数、已持久结果或可恢复错误。资源越权和不存在不区分，读取不触发处理。显式重试失败的同代执行重新排队，已到 READY 的同代按幂等回读。主动重识别是 W3 独立操作 |

### 6.6 逐题草稿、人工校对及批次生命周期（R06、R08）

QuestionDraft 的 revision 为用户编辑及终态的 CAS 版本，inputVersion 固定为创建它的识别代次。Worker 可在同一成功事务写入该代新草稿的 `aiResultJson`、候选表和任务摘要，校验题序后按唯一键去重。允许 W2 升级时从失败批次保留一份 RAW 载体，填充 RAW 时还要断言无用户校对、无终态且 AI 字段未写。不会将同代重试解释为重写 AI 结果。用户校对写 `userEditJson`、稿件状态与 revision，候选不作正式关联。确认时在事务重新解析有效正文、附件、标准节点与包发布状态，并验 revision。以下为独立字段的建议载荷，字段结构待 API 评审。

```json
{
  "aiResultJson": {"schemaVersion":1,"title":"函数极限题","stemMarkdown":"求给定函数的极限","referenceAnswer":null,"explanationMarkdown":null,"warnings":["MISSING_ANSWER"]},
  "userEditJson": {"schemaVersion":1,"title":"函数极限题（校对）","stemMarkdown":"求 x 趋于 0 时的函数极限","referenceAnswer":null,"explanationMarkdown":"用户核对后的解析","selectedNodeIds":["node-1","node-2"]},
  "candidateRows": [{"nodeId":"node-1","packRevision":1,"position":0,"reason":"涉及函数极限"}],
  "confirmationJson": {"schemaVersion":1,"mistakeId":"mistake-1","appliedDraftRevision":3,"inputVersion":2,"nodeIds":["node-1","node-2"]}
}
```

候选为独立行，示例的 candidateRows 只表示查询结果。用户显式清空内容与用户未校对分开解析，校对字段采用完整结构或定义明确的可空字段，禁止用空值回退到原 AI 答案。附件从授权连接读取。确认内容取经用户复核的有效稿、明确选择的节点及当前附件，正式快照写入 MistakeItem 与关联。确认后保留成功凭据和确认时间。草稿须先获得受保护的保留边界，清理可以解除已关闭稿的附件引用，不能删去仍用于防重的确认凭据。向同一稿发第二次确认应回读原 ID，源错题已删时返回已移除状态，不能从旧确认稿重新创建。唯一 sourceDraftId、终态与回执三重防重。未能正式提交时用户校对、原图与草稿原样保留。

| 当前状态 | 触发与目标状态 | 限制 |
| --- | --- | --- |
| 批次已提交，任务 QUEUED/RUNNING | 完成校验或识别，任务 READY；可重试失败回 QUEUED，耗尽转 FAILED | 只有结果持久化才能 READY；过期 Worker 或已放弃批次无提交资格 |
| RAW、PENDING_REVIEW | 用户校对写新 revision；无适用节点时转 PENDING_LINK；有节点且完成确认时转 CONFIRMED | 不能从结果缺失、未审核包、不合法学科或用于确认的必要原图不可读直接入库 |
| PENDING_LINK | 保留原图及校对。补充有效节点、审核内容后允许 CONFIRMED | 仍缺节点就保持待关联；草稿和候选不参与聚合 |
| RAW、PENDING_REVIEW、PENDING_LINK | 用户明确舍弃可转 DISCARDED；主动重识别可产生新代新稿 | 旧待处理稿原样保留，用户确认以新稿替换后才转 SUPERSEDED。禁止自动舍弃已校对内容、自动复制确认或自动合并新旧题 |
| CONFIRMED、DISCARDED、SUPERSEDED | 终态只读。原错题删除后确认凭据与原目标键保留 | 不得恢复为可确认稿。作答回流的重新收录需来自新练习和用户主动新确认，不能重放旧确认 |
| 部分确认 | 有正式确认且仍有活跃未决草稿，投影为「部分处理」 | 继续显示并保留未决稿原件。任务 READY 仍可与未处理资产共存 |
| 全部处理或明确全部舍弃 | 有 CONFIRMED 且无未决稿可投影为「已处理」。只有未曾确认任何题，用户明确放弃全部时设置 discardedAt 并取消活跃任务 | 部分已确认时「放弃其余」只关闭可弃草稿及停止相应再识别，不取消已有正式资产。全部舍弃后的新采集使用新批次 |

批次投影先判断 discardedAt，再展示任务模式/执行状态与草稿计数，两者可同时出现。重识别中若已有确认历史，计数不清零。无逐题表的 W2 只投影任务和放弃时间。W3 失败批次无逐题结果时仍可由批次读取原图。正常清理按 §8，保留确认防重凭据与必要依赖，原图可释放后的批次不再提供基于缺失原件的重识别。原错题删除不改变任务、终态及投影中的已处理历史。

## 7. 核心数据流与完整示例

示例用账号 U1、采集 B1、任务 J1、逐题稿 D31、错题 M1、题集 S1 说明记录演进。编号为说明用标识，非接口约定。

| 步骤 | 读写变化 | 必须保证 |
| --- | --- | --- |
| 1. 拍摄并上传两页 | Android 持久保存原图和操作 ID。上传后获 A1、A2，批次 B1 按顺序连接原件，与 J1 及批次操作幂等记录同事务提交 | 丢失响应时恢复同一 A1/A2 与 B1/J1。账户切换不补传旧账号的照片 |
| 2. AI 拆成两题 | J1 真实识别代次认领成功，产生 D31、D32 和题面附件。D31 的候选为函数极限、左右极限，D32 未匹配。W2 只读取文件检查摘要，本例从此步进入 W3 真实识别，J1 按新代次进入真实模式 | 草稿和候选仅可由 U1 读取。任务 READY 和结果同时落库。此时两节点均没有因采集而增加积累 |
| 3. 核对并确认第一题 | U1 的校对写入 userEditJson 并增版本，人工选择函数极限和左右极限。事务校验草稿 revision、任务代次、当前骨架和附件，创建 M1 及两条 MistakeKnowledge 和正式附件连接，D31 标记 CONFIRMED | 同稿唯一入库。D32 留 PENDING_LINK，不计正式资产。用户舍弃后按附件依赖清理。操作失败保留原图、稿件和候选 |
| 4. 显示及编辑 | 两个节点各显示 M1，一次首页聚合按 M1 只计一条。批量新增关联保持已有连接。移动端补存图片笔记后关联左极限，正式连接使该节点笔记数增加 | 同账号内节点计数可分别计入同一资产。独立未关联笔记属于学科首页文档统计，不点亮节点。理解空白或仅空白字符不计积累 |
| 5. 从错题组卷 | 以 M1 复制图文、选项、初始答案和附件引用到 S1 的 Q1，记录活跃 sourceMistakeId 和永久 originKey。知识关联集复制正式链接供检索 | 题集具有独立的可读内容。练习或题集的知识关联本身不点亮 |
| 6. 两次练习 | 会话 P1 创建快照 F1，记录作答 R1。退出后追回同一会话和快照。再次练习 P2 创建 F2 与 R2 | 幂等重放开始请求不新增会话，新操作才开启新练习。修改 S1、删除 Q1 或 M1 后 F1、F2 仍可读。修正 R1 的参考答案或判定只写本次当前依据及修订 |
| 7. 作答回流 | M1 仍存在时，明确判定对或错的 R1/R2 关联到 M1 的练习记录，生成幂等的回流关联。若 M1 已删除，再做错时允许 U1 主动确认创建 M2 | 同一次作答重批更新原记录，练习次数不增加。M2 沿用 M1 的 originKey，后续从 S1 或重新组卷仍可解析到同一存续谱系。旧 R1 的回流和 D31 的确认凭据照旧。删除后再次做错且主动确认才可重新收录 |

资料提题沿用 W5 扩展的 IntakeBatch 和 IntakeJob，类型为 PRACTICE_IMPORT。正常成功时一次事务保存题集及有效图文，sourceBatchId 按批次防重。部分失败、缺图及待选择的题目共用 QuestionDraft 的处理结果字段及附件。生成失败保留可恢复的中间结果，首先重试保存。约束与取舍详见 §12。

首页与节点由共享查询服务实现。针对给定账号和学科，节点读已发布骨架、`FORMAL` 错题连接、两类独立笔记连接和已保存非空理解。每个节点按错题及文档 ID 分别去重，理解以固定归属纳入节点文档数。首页按整个学科的资产 ID 去重，包含无节点的已保存独立笔记。点亮等于该节点的正式错题数或有效文档数大于零，统计与节点列表使用同一读快照。删除、清空内容或调整关联后按当前数据重新聚合。旧复习等级及复习时间继续服务旧页面。

### 7.1 错题谱系与回流事务（R04）

| V1.0 字段 | V1.1 语义 |
| --- | --- |
| sourceMistakeId | PracticeQuestion 的可空 FK 记录组卷时的具体源资产，QuestionSnapshot 在开始练习时复制当时仍有效的 FK，只要来源删除就置空。无跨账号引用，重收录时不回写这个 FK |
| sourceMistakeKey、practiceOriginKey、originQuestionKey | 统一为不可变 `originKey`，分别存于活跃错题、题集题目、冻结快照和回流记录。源资产 ID、题集题目 ID 与谱系键各有职责 |

手入或采集正式题采用服务器生成的 `mistake:<首次正式错题ID>`。资料导入从已持久化提取项得到 `import:<持久提取项ID>`，同一导入操作重试使用原项而不是重算文本指纹。不同资料批次暂不靠题干相似性合并，跨导入去重规则待产品确认。组卷、题集复制和开练习都复制既有 originKey。重新收录沿用被冻结的键，并给新错题分配新 ID。同一账号多个题集来自同一谱系时共用键，`MistakeItem(userId,originKey)` 确保最多一条存续正式题。历史缺失谱系待审核，不能用相似文字推定。

作答已明确对错时，授权服务先检查该作答已有回流，再按 `owner + originKey` 查存续错题；命中则按同一作答补写或复用 `(answerId,originKey)` 回流行，判定展示读取匹配当前版本的有效 verdict。若只有已删除来源，且出自一次符合 PRD 的再次做错，用户主动确认正确节点后才能创建同谱系新题，再记录回流；旧已处理作答的重放返回原目标凭据，不成为重新收录。对于同一作答的再次批改、修正、撤回，不增加同一目标的回流行，也不增加练习次数。事务先核验快照与账号、判定、作答及参考答案版本，再校验新旧记录，写错题、关系、附件与回执。并发唯一键冲突后重读同用户存续错题与原操作回执，分辨回读、版本变化或用户需要重新确认。旧回流行保留冻结 mistakeKey。成功重收录后再次组卷继续使用相同 originKey，多个题集仍能解析到同一存续资产。

### 7.2 批改版本与历史修订（R07）

| 变更 | 当前记录、任务和历史 |
| --- | --- |
| 首次保存 | 文本答案及本次参考答案（从 initialAnswer 初始化）分别以 answerVersion=1、referenceVersion=1 开始。改动无共享快照写入 |
| 更新作答 | 递增 answerVersion 和通用 revision，同时取消旧活跃任务并清租约。旧 verdict 的版本已过期，清空当前结论，保留旧历史。P1 的作答附件集随语义版本提交 |
| 修正参考答案 | 递增 referenceVersion 和 revision，生成 REFERENCE_CHANGED，取消旧活跃任务，清空依赖旧答案的有效判定；等待主动重批或人工核对。选择同步源题和错题属于 P1，须独立验证引用仍有效、同 owner，分别用 PracticeSet.revision 和 MistakeItem.revision 执行版本校验。禁止按 originKey 自动同步已删除来源或新收录题。其他历史快照不变 |
| 请求重批 | 保存 REQUESTED 和冻结输入，GradingJob 固定 inputRevision、inputAnswerVersion、inputReferenceVersion 与 basisJson。已有且仍有效的判定如何在重批停留期间呈现按当前 UI 评审，数据库在进入 PENDING 时清除有效判定并保留历史。相同操作重放不覆盖任务版本 |
| 程序或 AI 应用 | 领取后计算，回写事务核验三项版本、当前任务状态、有效租约及令牌。成功写 verdict 及两项依据版本、RESULT_APPLIED 和任务终态。超时或校验失败转 FAILED 或 NEEDS_REVIEW，保留作答，不增加错误计数 |
| 人工修正或撤回 | 此类写入递增通用 revision 并取消旧活跃任务，使正在运行的任务不能回写。人工修正填写当前依据版本，撤回清 verdict 及依据版本，写 VERDICT_CORRECTED 或 WITHDRAWN。撤回后从正确率分子与分母移除；历史修订保持 |
| 审计与次数 | GradingRevision sequence 在同一作答上唯一，与业务更新同事务递增。basisJson 记录触发事件时的作答与本次参考答案，beforeJson/afterJson 保存各版本、状态和判定。练习次数单题练习次数用 AnswerRecord 去重，整次练习用 PracticeSession 去重，历史修订永不作为新作答。snapshot 的题干、初始答案、插图与来源版本保持冻结 |

对迟到回写，既校验作答当前 revision，也校验输入内容/答案版本及任务身份。历史正确率按当前有明确 CORRECT 或 INCORRECT 且依据版本匹配的记录计算，分母为零显示暂无有效判定。失败与无答案不当作答错。人工可以为当前作答给出明确判定并保存其依据。

## 8. 附件生命周期

| 引用主体 | 存储及保留规则 |
| --- | --- |
| BatchAttachment / DraftAttachment | 采集原图按页保留，失败和待关联时可读。草稿题图为派生文件，过程图片另用 USER_WORK。批次和草稿被确认放弃，或已正式保存且完成 PRD D-035 的全部依赖检查后，释放适用的临时引用 |
| MistakeAttachment | 按需保存题目原件、插图和错误作答照片。错题删除只释放该题的引用。题集及快照的独立引用保持 |
| DocumentAttachment | 图片笔记引用原始文件且保留页序。正文通过附件逻辑 ID 读取，用户从图片笔记可回看原件。原件以收到的字节保存，客户端传输前是否允许转换待确认。预览派生图可重建。本轮只设计保留与展示 |
| QuestionAttachment / SnapshotAttachment | 组卷复制引用及顺序，继续保有必要图文。新会话在冻结快照的事务中建立独立引用。即便源题或题集删除，快照仍可读 |
| AnswerAttachment（P1） | 保留各作答内容版本的手写照片。批改引用按版本追溯，变化与保留见 §8.2 |
| 旧附件 URL | 兼容期应纳入引用保护。未完成旧库与正文引用盘点之前，旧上传目录不参与新孤儿文件扫描或自动清理 |

正常入库后释放临时原件引用须同时验证四项条件：结构化数据已成功持久化，正式题所需插图及资源已妥善保存，没有未处理草稿依赖原件，没有刷题集或历史快照依赖资源。用户明确放弃全部识别结果时，可释放已放弃且没有依赖的临时资源。正式文档的原件引用继续保留。

**清理并发。** 先在 DB 事务中校验用户、附件状态及全部引用表，确认无引用且超过宽限期后将 READY 条件更新为 DELETING。建立新引用的事务必须读取 READY 并保证并发写一致，遇 SQLite 写锁争用重试整笔事务。后台仅删除 DELETING 对应的物理文件，文件不存在可视为已完成，再移除元数据。中途失败保留状态幂等重试。不按目录时间批量删文件，不对有有效引用的文件执行清理。PRD D-035 的四项条件及原图保留政策先于孤儿扫描。短期未关联的 READY 附件需有最短保护期，以支持上传后建批次或保存文档。保留期及上限待确认。

**备份。** 冻结写入和清理窗口或取得文件与 SQLite 的一致性快照。完整备份包含 SQLite 一致快照及文件清单、附件与旧上传、Skill 档案、发布资料及必要配置。保存版本、时间、摘要和恢复说明，密钥独立受控。旧 JSON 导出仅用于原有范围，不能替代完整备份。恢复优先核对丢失文件、摘要、外键、旧路径和快照图文。STAGING/DELETING 及运行中任务按恢复检查结果续处理。

### 8.1 单附件上传的可恢复提交（R02）

上传使用账号内的稳定 operationId。 `Attachment(userId, uploadOperationId)` 持久锁定一笔上传的预留附件 ID 及 storageKey，`ClientOperation(userId, operationId)` 记录正式成功结果。上传预留和成功回执是两个时间点。新客户端使用操作 ID 时，预留与回执必须使用同一 userId、同一 operationId 和相同指纹。全服务约定 operationId 只属于一种动作，**所有使用 ClientOperation 的写入事务**都需先检查以同一键预留的上传；其他动作一律拒绝。上传预留事务也先检查同键 ClientOperation，以避免跨动作竞争。SQLite 单写者的锁冲突应重开事务，再读最新状态。派生或历史导入附件的上传字段可空，另走相应受控来源幂等路径，不能冒充客户端上传成功。

| 持久状态 | 落盘和提交动作 | 重放及恢复 |
| --- | --- | --- |
| 无预留、无回执 | 权限和文件大小通过后，将请求写入私有临时目录，流式验签并计算 SHA-256。以约定版本序列化用途、已验证字段和文件摘要，算 requestHash。数据库事务预留 Attachment 为 STAGING，写 owner、操作 ID、指纹、期望字节数与摘要、唯一 storageKey、当前租约 | 预留事务拒写时禁止发布最终文件，临时文件可释放或由孤立扫描处理。等待中的相同键请求回读；不同指纹或不同动作报告冲突 |
| STAGING，无目标文件 | 活跃租约只允许同一次上传继续；并发同键同指纹请求回传进行中。租约过期可条件更新 token 和期限，复用原预留 ID 和 storageKey。恢复 Worker 只能使用已经存在且匹配的私有候选，否则等待客户端重传同一内容 | 各请求临时文件各自独立。目标文件不存在时只有具备有效租约且经过校验的请求尝试发布。服务器临时文件丢失不会改变预留或导致近似内容替换 |
| STAGING，存在目标文件 | 临时文件 flush 后在同一文件系统以排他方式发布，例如原子硬链接到新路径并同步目标目录。目标存在时校验且采用内容完全吻合的对象，禁止覆盖。租约接管可能在旧进程尝试发布期间发生，旧进程即使先发布也只能写入同一份预期字节，无法通过令牌校验完成提交 | 崩溃、文件写入失败或 READY 事务拒写时，回读已有文件并核对字节数、摘要和路径，匹配则现有持有者完成提交。损坏对象报告故障并受控隔离，禁止后台直接覆盖有疑问对象 |
| READY 与成功回执同事务提交 | 锁定预留记录，校验 owner、状态、指纹、有效租约和最新 token，复核目标已校验并持久落盘。原子设置 READY、清租约、创建成功回执，均成功后才应答。READY 才允许被业务引用 | 响应丢失通过回执回读同一 attachmentId。重复请求不重新落盘；正式附件已删时回执保留且返回已删除，禁止复活。服务启动扫描检查 READY 丢文件，走恢复流程并保留引用 |

现存目标文件的检查和最终化由持有有效租约的执行者完成。正常提交后只有清理器能够删最终文件。请求或旧执行者只能清理自己持有的临时文件。扫描临时目录先检查活跃租约及宽限期。扫描最终目录按 storageKey 与数据库保留状态比对，数据库不可用或查询结果不完整时停止清理。STAGING 即使没有有效租约也属于有效预留，禁止作为孤儿删。没有任何数据库记录或历史 URL 依赖的对象需跨两次扫描核对并等待宽限期，并在移入隔离目录前复查。storageKey 从不被新预留复用，避免孤立扫描和写入抢占同一路径。异常持久预留的配额、超期关闭策略及回执保留期限待确认。W2 先保留预留键与回执，避免因定时清理丢失幂等证据。

**约束归属。** Prisma 负责复合唯一、FK 及索引。上传 ID、指纹成对，mimetype 和正字节数、STAGING/READY 租约字段合法组合，作为后续行级 CHECK 候选。预留和回执互斥、租约校验、新引用与 DELETING 并发阻断属于事务规则。白名单、文件类型识别、哈希、磁盘持久性、路径及代理权限属于应用与运行配置。首轮规模沿既有上传限额，上传上限与 M2 资料导入暂定值分开验证。

### 8.2 P1 手写拍照作答（R05）

AnswerAttachment 按 `answerId + answerVersion + position` 保护某次作答的照片序列。提交或编辑照片时，经 AnswerRecord → QuestionSnapshot → PracticeSession 校验 owner，再校验附件 owner、READY 和用途；写新版本、照片序列和作答摘要需同事务完成。每个版本保留所需的附件引用，旧批改 basisJson 中的 ID 仅作审计定位，真正的删除保护由 AnswerAttachment 的 FK 引用提供。文本修正后若继续使用同一组照片，复制有效引用到新 answerVersion，旧版本的引用仍保留。上游照片或题图由其他有效业务使用时，作答删除不影响其保留。清理器要枚举 AnswerAttachment，按同一归属和引用规则处理；需要清除作答历史时一并评审审计版本和图片。该表属于目标草案的 P1 扩展，W2 和 M2 P0 验收均不依赖手写照片。P0 仍验文字及公式作答。

## 9. 双端数据边界与同步

| 环节 | Web 与 Android | 服务端约束 |
| --- | --- | --- |
| 登录与账号 | Web 继续受同源与会话保护。Android 使用评审确定的客户端通道保存会话凭证。失效后同账号重新登录，保留正在编辑和待传数据 | 当前旧 API 写请求仅支持配置 origin，W2 在隔离环境验证新通道，不放宽旧入口。保护私有附件和状态回读，共用账号档案 |
| 本地原图与队列 | 私有持久目录保存原图和操作记录。记录 owner、动作、操作 ID、来源文件及顺序、目标 ID、版本、最近失败。先原子写暂存元数据，再向用户显示已暂存 | 以服务端响应或回读确认受理为准。上传成功但建批次失败时复用附件 ID。返回尚未到达时按同键重试 |
| 缓存 | 已加载的正式内容可缓存，显示缓存时间或刷新状态。普通缓存清理不覆盖未上传原图、待提交编辑和作答 | 缓存按账号隔离，更换账号不显示旧账号缓存。在线刷新按页面或写入结果主动回读 |
| 幂等与断网 | 一个用户动作生成一个持久 ID。相同内容沿用，同一键下内容变化先解决冲突。保留失败原因、文件和未确认的操作 | ClientOperation 的主键为 userId 与 operationId，kind 及 requestHash 共同判定负载。上传在成功回执提交之前先以 Attachment 预留操作 ID，任何其他操作也须检验该预留，见 §8.1。同用户同键同操作返回原资源；不同负载返回冲突。回执与业务更新同事务。删除资源后回执仍指向原 ID，重放返回已删除或不可读状态，禁止复活 |
| 任务、超时与重试 | 超时先按任务 ID 或操作 ID 查状态。若尚无受理证据，用原操作重试。尊重可重试标志与退避。网络恢复不自动发起未经确认的 AI 请求 | 401、权限错误、负载冲突、限流、任务暂时失败和终态应有稳定分类。区分传输重试与显式重识别，后者以新操作 ID 并更新代次 |
| 文档冲突 | 提交保存时携带读取时的 revision。冲突时保留本地编辑与服务器版本，用户选择继续编辑、显式覆盖或整合 | 通过 userId、文档 ID、revision 的条件更新实施 CAS。提交成功才清本地草稿。覆盖和整合依然使用目标最新 revision 并检测期间第三次修改 |
| 练习进度 | P0 提供手动恢复与可靠同步，继续既有会话；P1 自动同步增强遵循 D-030 | 会话 revision 与作答 revision 校验过期写入。不同快照的更新可以独立重试，由手动恢复解决同题进度冲突 |

上传简化为单个附件使用一个操作 ID，多页由批次组装。兼容当前多文件 API 时，适配器保留旧返回结构，W2 新操作的协议细节由双方确认。W2 幂等回执先不自动过期，保留期由后续评审结合补传窗口、删除语义和空间预算决定。Android 本地存储、加密存储和后台执行机制由客户端负责人决定，服务端不依赖该实现。Web 也须在正式保存成功之前保护编辑内容。

## 10. 增量迁移、兼容及回滚

| 阶段 | 动作 | 通过条件 |
| --- | --- | --- |
| A. 盘点与恢复预演 | 固定参赛 SHA，读取真实应用之前先准备独立空库和脱敏旧库。对脱敏旧库记录旧关系、用户、目录版次、文件、Skill、待处理任务、备份可用性 | 列出旧数据量、空值、孤儿、双关系冲突、丢文件及批准人。测试备份能同时恢复库和附件 |
| B. 新增结构 | 将 W2、W3、W4、W5 分成独立迁移。先添加 W2 支撑表；W3 扩展 MistakeItem 可空 owner、来源和状态，保留旧列、实例 ID 和数据 | 旧表结构兼容。共享库使用已加闸的 Web 与 Worker 版本，原无主体版本禁止重新接入。空数据库可从初始迁移顺序创建。SQLite 如需重建现表，应在脱敏副本验证列、索引及外键完整，记录停写窗口及耗时 |
| C. 审核及回填 | 由负责人批准每个历史域及可绑定账户的记录范围。只用批准的旧节点映射回填。在映射前合并核对主节点和隐式多对多，保持已有顺序证据。处理旧默认 linksConfirmed 时同时校验真实确认依据及关联情况。旧描述经内容审核才转理解 | 未审核或冲突的记录保持原值并进入人工清单。旧 Note 正文与 ID 保持；检查附件原件、正文链接和 Skill。以可重复结果为准，按批次记录导入与冲突状态，重跑不重复生成 |
| D. 兼容读写 | 先完成 §6.4 的默认拒绝、备份封锁、文件读取检查与 Worker 停换，再启用新会话。审核后旧 UI 可继续兼容 DTO 和受权 URL。旧资产尚未提升时保留旧写路由。资产提升时切换单一写入服务，能映射的数据在同一事务更新兼容表达，其余保持旧原始信息及显式可见边界 | 不允许新旧客户端各自覆盖同一权威列。旧 AI Worker 禁止覆盖已提升资产的正式字段和关联，改路由或阻止相应重试。其他账号不得使用裸查旧入口 |
| E. 对照与切换 | 比对同账号资产、映射后的关联、图片、任务、版本和科目统计，按已审批账号启用新读路径。完成历史和旧版回归后评审停用兼容写 | 上线前留档切换清单、关键查询结果和回滚阈值。旧迁移、未映射数据及历史引用保留至明确验收 |
| F. 回滚 | 优先停用新入口并保留扩展后的库。暂停相关 Worker 及清理，恢复最近一次具备兼容闸的旧业务路径。禁止把原无主体版本直接切回含多账号数据的共享库。若需整库恢复，先保存失败现场、二期新增记录、文件和操作回执，明确对账回放策略，再用验证过的配套快照恢复 | 禁止把不含二期写入的旧库直接覆盖新写入现场。恢复后校验旧客户端和历史附件，同时核对新写记录可追溯。业务删列或删表另行授权 |

**回填原则。** 旧业务主键保持原值。示例中多个获准旧节点收敛到同一标准节点时复合 PK 去重。顺序冲突交由批准的映射处理。存在明确的正式历史证据及有效关联才能提升为 FORMAL。谱系键按审核通过的旧资产 ID 建立，不凭文本判为同源。未确定的仍由旧库兼容展示。未归属资产不能通过默认账号或创建时间推断所有权。旧上传文件先登记和校验，元数据就绪后再提交引用，原路径继续服务旧客户端。日志禁止保存真实凭证、照片和正文。

**后续测试计划。** 空库逐项应用阶段迁移，测试外键删除动作、编号唯一性、空理解、再建同节点理解、跨账号读写、并发确认、快照不可变和缓存恢复。脱敏旧库进行迁移前后比对，验证总量、主键、待确认清单、旧 Note、旧图谱、旧错误状态、旧附件和 Skill；运行 `PRAGMA integrity_check` 与 `PRAGMA foreign_key_check`，并在独立环境验证完整恢复与兼容回滚。模拟 DB 拒写、磁盘写失败、超时丢响应、竞争清理和旧 Worker 迟到回写。真实应用测试及任何迁移执行留待后续开发授权。

## 11. 分阶段实施和验收

| 周次 / PRD 阶段 | 依赖 | 交付数据模型与行为 | 阶段验收 |
| --- | --- | --- | --- |
| W2 12/02–12/08 · M0 开始联调 | 共享测试环境、账号绑定、文件大小和请求来源确认 | Account、AccountSession、ClientOperation、Attachment、IntakeBatch、BatchAttachment、IntakeJob。重用 User、上传校验和 Worker 基础，提供登录、上传、创建、轮询、重试的契约草案。Worker 持久化 FILE_CHECK 摘要，FIXTURE 单独标记 | 真机登录、两页拍照、回读及 401 恢复；两账号互不可读；模拟响应丢失复用同一附件及任务；Worker 中断后可回读和重试。通过 §11.2 的真实文件检查及故障切点用例。真实 AI 单列到 W3/W5 |
| W3 12/09–12/15 · M1 正式错题链路 | W2 可恢复，七节点与关系人工审核 | 标准骨架、LegacyNodeMapping、QuestionDraft、RecognitionCandidate、DraftAttachment、MistakeItem 扩展与正式两类连接。批次支持逐题确认和补传 | 两题图产生独立稿。未匹配可恢复，无积累。确认多节点后进入个人错题库，单次重放不增记录。重识别前后比对校对稿，删正式题后旧稿不能重新入库。草稿、候选和附件不能越权 |
| W4 12/16–12/22 · M1 知识空间 | 标准节点、正式资产和关联读口径稳定 | LearningDocument、DocumentKnowledge、DocumentAttachment，统一读图谱与节点明细，支持普通、图片笔记和理解 | 双端读同版本，普通笔记多关联，非空理解点亮，一用户一节点只一份理解，纸质笔记可查看原件；保存冲突保护双方内容，删除后节点统计更新 |
| W5 12/23–12/29 · M2 刷题与回流 | W3 正式错题及附件生命周期稳定 | 题集、题目及知识关联、附件、练习、快照、作答、批改任务及修订和回流记录。手写作答附件仍为 P1；复习单沿原排期并读取正式连接 | 两次新练习独立，续练恢复，修改题集及删除旧错题后历史图文可读。批改状态与完成状态独立，重批不增练习次数，主动收录幂等。用两个题集复验同源谱系，模拟答案修正时旧任务迟到，撤回后正确率排除旧判定 |
| W6–W7 · M3/M4 验收与交付 | 上述数据链路可运行并完成阶段验收 | 双端回归、完整恢复、性能及数据可靠性证据。P1 按 PRD 已批准范围推进 | 用实际设备和服务验收备份、并发、弱网和 2 核 2 GB 约束。区分已验证、未测和阻断项 |

W3 两类连接指错题正式知识连接与附件连接。表中周次用于原排期的落库顺序，P0/P1 交付优先级仍按正式 PRD。

### 11.1 W2 最小 Schema 子集及依赖（R12）

在参赛 Schema 上只增加七张表及 User 的四个反向关系，既有表和迁移继续保留。以下是单独可合并的增量，W2 不安装 §5 中的整套目标模型。保留 datasource 和 generator。 `IntakeExecutionMode` 的 W2 枚举只有 FILE_CHECK、FIXTURE。真实 AI 模式随其实施阶段加入。共享 `AttachmentRole` 可复用目标枚举，W2 仅允许批次原件 ORIGINAL 及经评审接入的 USER_WORK。W2 任务没有 QuestionDraft 依赖。P1 AnswerAttachment 也不进入 W2。

| 实体 | 依赖 | W2 能力 |
| --- | --- | --- |
| Account、AccountSession | 既有 User → Account → AccountSession | 显式账号档案、可撤销会话与真实归属 |
| ClientOperation、Attachment | 既有 User，二者通过账号及操作键在同一数据库事务协调 | 操作回读、STAGING 上传预留、原子 READY 与成功回执 |
| IntakeBatch、BatchAttachment | 既有 User，已归属的 Attachment | 多页原件有序关联，只有 READY 对象可用于建批 |
| IntakeJob | IntakeBatch，一批一条 | 文件校验模式和隔离测试模式、结果摘要、租约、失败恢复 |
| 收口改造 | 共用授权入口、旧路由和页面、旧附件传输、受控 Worker、离线备份 | 按 §6.4 做服务和运行权限改造，不需要在 W2 为一期所有表加 owner |

每次推出新渠道之前先通过旧路径封锁负例。没有真实兼容映射时，使用独立测试账号走新的 W2 链路，关掉相关旧域。新增字段后的旧应用能否启动与多账号隔离是否成立分别验证。

```prisma
enum AttachmentState {
  STAGING
  READY
  DELETING
}

enum AttachmentRole {
  ORIGINAL
  QUESTION_FIGURE
  USER_WORK
  INLINE_IMAGE
}

enum JobStatus {
  QUEUED
  RUNNING
  READY
  FAILED
  CANCELLED
}

enum IntakeExecutionMode {
  FILE_CHECK
  FIXTURE
}

model Account {
  id String @id @default(uuid())
  userId String @unique
  loginName String @unique
  passwordHash String
  disabledAt DateTime?
  createdAt DateTime @default(now())
  user User @relation(fields: [userId], references: [id], onDelete: Restrict)
  sessions AccountSession[]
}

// 合并进现有 User，保留该模型原字段与属性
model User {
  account Account?
  operations ClientOperation[]
  attachments Attachment[]
  intakeBatches IntakeBatch[]
}

model AccountSession {
  id String @id @default(uuid())
  accountId String
  tokenHash String @unique
  expiresAt DateTime
  revokedAt DateTime?
  createdAt DateTime @default(now())
  account Account @relation(fields: [accountId], references: [id], onDelete: Cascade)
  @@index([accountId, expiresAt])
}

model ClientOperation {
  userId String
  operationId String
  kind String
  requestHash String
  resultKind String
  resultId String
  createdAt DateTime @default(now())
  user User @relation(fields: [userId], references: [id], onDelete: Restrict)
  @@id([userId, operationId])
}

model Attachment {
  id String @id @default(uuid())
  userId String
  storageKey String @unique
  uploadOperationId String?
  uploadRequestHash String?
  uploadLeaseToken String?
  uploadLeaseUntil DateTime?
  originalName String?
  mimeType String
  byteSize Int
  sha256 String
  state AttachmentState @default(STAGING)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  user User @relation(fields: [userId], references: [id], onDelete: Restrict)
  batchLinks BatchAttachment[]
  @@unique([userId, uploadOperationId])
  @@index([userId, createdAt])
  @@index([state, updatedAt])
}

model IntakeBatch {
  id String @id @default(uuid())
  userId String
  discardedAt DateTime?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  user User @relation(fields: [userId], references: [id], onDelete: Restrict)
  attachments BatchAttachment[]
  job IntakeJob?
  @@index([userId, createdAt])
}

model BatchAttachment {
  batchId String
  attachmentId String
  role AttachmentRole
  position Int
  batch IntakeBatch @relation(fields: [batchId], references: [id], onDelete: Cascade)
  attachment Attachment @relation(fields: [attachmentId], references: [id], onDelete: Restrict)
  @@id([batchId, role, position])
  @@index([attachmentId])
}

model IntakeJob {
  id String @id @default(uuid())
  batchId String @unique
  inputVersion Int @default(1)
  executionMode IntakeExecutionMode @default(FILE_CHECK)
  resultJson Json?
  completedAt DateTime?
  status JobStatus @default(QUEUED)
  attempts Int @default(0)
  maxAttempts Int @default(3)
  availableAt DateTime @default(now())
  leaseUntil DateTime?
  leaseToken String?
  errorCode String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  batch IntakeBatch @relation(fields: [batchId], references: [id], onDelete: Cascade)
  @@index([status, availableAt])
  @@index([status, leaseUntil])
}
```

### 11.2 W2 验收用例

| 用例 | 预期及证据 |
| --- | --- |
| W2-01 主体与兼容 | 新账号和过期旧 Cookie 无法进入兼容域。经批准的兼容账号只读写已批准资源。四组访问矩阵覆盖全部旧 API、旧附件、RSC 和图片代理。备份两个方法对普通会话一律关闭 |
| W2-02 同键并发 | 同账号、同键、同文件及指纹并发上传，仅一项预留和一项成功结果。异负载冲突，另一个账号不能看到对方预留和回执 |
| W2-03 故障注入 | 分别在临时文件写入、预留持久化、目标文件发布、READY 事务和响应阶段制造故障。DB 拒写只留可恢复预留或可隔离临时件。逐次发同操作重试确认稳定 ID、文件摘要和最终唯一回执 |
| W2-04 文件清理与保护 | 并发建批和文件清理时，事务只允许一方取得状态。活跃引用、STAGING 预留、未知归属旧文件都不能被扫掉。DB 不可用时清理暂停。终态删除后同键重放不复活 |
| W2-05 真机文件校验 | 真实 APK 登录并上传两图，回读 READY 的 FILE_CHECK 持久摘要和页数。重启 Web/Worker 后仍可查询。暂停执行者至租约过期、篡改测试文件、两账号交叉轮询，确认迟到回写失败、错误可恢复、越权无结果 |
| W2-06 模拟边界 | FIXTURE 明确限隔离环境和标记来源，验证失败后重试和响应丢失回读。一期旧 AI 仅作为兼容链路独立验证。W3 才验真实 AI 拆题和候选生成 |
| W2-07 阶段迁移 | 从空库、脱敏旧库分别应用 W2 增量，旧记录数量和附件完整。模拟停用新入口后保留扩展表和回执，再验证受控旧读写。该用例需后续授权执行 |

## 12. PRD 需求追溯（R09）

对照正式 V2.0 修订 18 的业务规则、§10 功能优先级及 §11 验收。表中数据层、服务层及后续验收分别列明。验收编号是后续用例引用。

| 正式依据 | 数据库直接支撑 | 业务服务、后续模块及待确认 | 验收 |
| --- | --- | --- | --- |
| §04、D-001、KG-001–004、KD-001–002 | 标准包、定义、公式、关系、稳定编码 | 发布前人工审核七节点与来源。标准包版本、下线及教材由负责人确认 | AC-005、AC-006 |
| EC-001–014、D-004、KB-001–009、KB-020 | 批次、附件、持久结果、逐题稿、独立候选和有序正式关联 | 多题拆分和校对，待关联与原图稿恢复，逐题确认。批量关联只追加。分类、筛选、批量删除和二次确认由服务/界面实现 | AC-002–003、AC-018、AC-020–021 |
| KB-010–019、D-003、D-031、NFR-009 | 统一正文、用户与理解节点唯一、revision | 显式保存、空理解不计入。离开提醒与冲突处理保留双方内容，P0 旧版本及再次过期覆盖要失败。P1 可视化差异与手动整合按原计划 | AC-006、AC-022、AC-036、AC-065 |
| PRD 外已批准的纸质笔记原图 | IMAGE_NOTE、DocumentAttachment 与有序 ORIGINAL | 保留原件、受权读取、删除只解除引用。原件格式转换和保留细则待确认 | 原图变更用例，AC-040 的依赖保护 |
| D-002、KG-010、KB-021 | 稳定资源 ID，显式连接独立于正文 | 正式关联独立统计为 P0，正文跳转及反向链接交互按 PRD 优先级。链接失效保留原文字，反向索引另评 | M1 数据验收，链接交互按条件验收 |
| HM-003–006、D-005–007、D-010、KG-005–007/009/011 | 正式连接、已保存正文、理解归属 | 动态按账号与学科聚合，资产以 ID 去重。首页同学科包含已保存独立笔记、非空理解，草稿/失效关联除外。知识积累分子按点亮节点数，分母按当前标准骨架 | AC-005、AC-013 |
| HM-008–009、D-008–009 | 错题/文档创建和更新时间、已完成练习时间可取 | P1/M4 最近记录涵盖同一账号全学科的新增或编辑错题、笔记、编辑理解、完成练习，含通用集，首页默认 5 条并可查全部。若需保留每次编辑而非只展示每资产最近事件，需补活动事件或等效审计源，留后续模块设计。旧 recent-intakes 不能替代 | AC-057 |
| QZ-001–005、D-015–020、NFR-005、NFR-017 | 类型化提题批次、输入附件、结果及题集来源唯一 | PDF/图片 P0，Word P1；暂定单文件 20 MB、单次文档 30 页、单次导入 100 题。依次在上传、解析、提取结果层校验。与现有上传限制分开配置。Word 计页、边界及实际容量见 T-004。部分成功可选有效题或重识别，未知总题量不报完整率。全部失败无空题集。缺答案保题、允许作答，不编答案。必要插图缺失标记不完整，允许修正或舍弃，练习入口是否接收未修正题由 T-013 决定。保存失败重用中间稿，保留原件 | AC-007、AC-026–031、AC-047、AC-050 |
| KB-007/022、QZ-006–014、D-011–014、B-001/002 | 独立题集与附件，快照、作答、谱系键和批改修订 | 组卷、题集编辑及可靠续练。有明确判定的对错才计结果，分母零不显示 0%。缺答案、失败与撤回保留作答。源答案同步、手写拍照作答及整卷考试均按 P1。删除旧题后可主动重新收录，保留原题快照 | AC-010–011、AC-031–035，P1 条件验收 |
| D-021、NFR-018 | 批改任务、内容/答案版本、判定与修订历史 | 复杂题对照参考答案，非可靠结论转人工。对旧结果做版本拦截。撤回或重批不新建练习 | AC-032–034、AC-047 |
| HM-011、RS 模块、D-022–028 | 查询当前账号可选正式知识关联、理解/文档、题目、原件和结构化次序 | 导出阶段保持 D-025：按复习单知识点展示顺序归入首个已选关联节点，并标注资产全部关联节点，每资产只输出一次。选择内容、可选 AI 总结、标题/空区、A4 PDF/打印、错因/手写空间及答案排版由原模块实现。展示顺序、样张及导出快照是否另存待专项评审 | AC-012–013、AC-017、T-011/T-012 |
| D-034/035、AS-010、NFR-010/011、T-006/007 | 附件元数据、各引用表、冻结历史、可恢复状态 | 原件、题图和附件依赖保持。正常入库按四条件清理，放弃按无剩余依赖处理。完整备份与授权离线恢复，包括旧文件和配置 | AC-035、AC-040–041、AC-046 |
| AS-001–008、D-029–033、NFR-007–009/013–015/022/028 | 账号、所有权、操作键、数据库正式数据、版本 | 安全传输、双端同源数据语义、已加载缓存按优先级、待同步数据保护。P0 手动恢复，P1 自动作答同步。笔记须显式保存，网络恢复不自动发起 AI。两台 2 核 2 GB 资源分别独立测量，共用一个权威 SQLite。容量、会话选型和缓存期限留双方评审 | AC-023–025、AC-036–039、AC-044–045、AC-050 |
| AS-009、NFR-014/015/017–020 | 任务和候选版本、元数据 | 复用安全的服务端 AI 配置，密钥不通过普通接口分发。AI 提取、推荐及批改质量由 T-011 专项和真实样本验收；不得从短路测试推断 AI 能力通过 | AC-047 等专项 |

矩阵描述数据相关规则的承接。视觉、技术限值调整、所有功能验收及发布确认仍以正式 PRD 及已批准变更为准。

## 13. 待确认事项、风险与评审清单

| 待议事项 | 影响与建议验证 | 责任 |
| --- | --- | --- |
| 测试及正式账号开通、旧环境绑定、Android 认证传输与同源策略 | 未明确时，无法证明注册、会话撤销和双端隔离；W2 联调补登录、过期及撤销测试 | 双方 |
| 教材版次、七节点稳定编码、边类型及标准包下线规则 | 影响正式关联和旧映射。试点「极限」项不直接替代「极限存在条件」 | 项目负责人 |
| 历史归属、复用旧连接和 Skill 的处置 | 审批不足或映射不清会导致错绑和漏读，使用脱敏旧库和签字清单 | 项目负责人 |
| 附件原件尺寸、转码允许范围、保留期、磁盘上限、清理触发 | 影响实际容量和原件质量，验证多页图和快照共享引用。W2 不扩大现有上传容量，实际限额以契约评审为准 | 双方 |
| 兼容窗口、旧新写映射和恢复时新写入的保留 | 关系切换期间可能产生读写分叉，正式迁移前做一次完整回滚演练 | 项目负责人 |
| 上传分步、回执保留、冲突与重试边界 | 核对 Web 和 APK 错误处理，确认存储预算和保留期限 | 双方 |
| 通用集源题身份、缺参考答案、批改任务并发上限及会话/资产删除策略 | 影响连续练习与错误回流，M2 前以独立快照及历史恢复场景评审 | 双方 |

- [ ] 项目负责人核对 D1–D8、正式七节点、用户归属、映射审批和本次原图变更。
- [ ] 后端评审核对每个新增外键及删除规则、短事务、版本比较、操作幂等、下载鉴权和备份恢复条件。
- [ ] Android 负责人评审真实设备登录与请求来源、相机图片格式、原图暂存、手动恢复、同账号补传及冲突提示，并独立决定本地存储实现。
- [ ] 双方用 W2 同一组样例评审共享字段、错误和任务状态，记录允许先联调的最小范围，后续另行冻结 API。

### R01–R12 逐项修订结果

「已解决」指文档已形成具体约束与验收方法。「部分解决」指本版覆盖数据与接入边界，专项仍有未决细节。状态栏所列为设计审查状态，所有运行项目仍按下方未验证范围管理。

| 编号 | 状态 | 修订结果及对应章节 |
| --- | --- | --- |
| R01 | 已解决，兼容账号实际绑定待确认 | §6.3–6.4、§10–11。逐项限定旧 API、URL、备份、直接读取和 Worker，旧数据未审核即关闭相应入口 |
| R02 | 已解决，保留期限待确认 | §5、§8.1、§9、§11.2。上传预留唯一，落盘排他发布，READY 和回执原子提交，覆盖重复请求及崩溃点 |
| R03 | 已解决 | §5、§6.5、§11。W2 持久化文件校验摘要和查询结果，独立区分真实文件、模拟及真实 AI |
| R04 | 已解决，跨资料批次语义合并待确认 | §5、§7.1、§10。统一 originKey，保留存续源 FK 与删除后重收录；同一作答谱系最多一条回流 |
| R05 | 已解决，P1 落地未验证 | §4–5、§8.2。按作答版本保存手写照片及引用，不提高优先级 |
| R06 | 已解决，公共 payload 名称待契约评审 | §5、§6.6。AI、人工编辑、候选及正式确认拆分，提供 JSON 与并发规则 |
| R07 | 已解决，实际源同步交互待确认 | §5、§7.2。独立版本、冻结依据、迟到拒写、改判与撤回 |
| R08 | 已解决 | §6.6、§7–8。批次状态投影、部分确认、全部舍弃、原件及删除后的确认凭据 |
| R09 | 部分解决 | §12。已补齐数据相关追溯和既有优先级。Word 计页、不完整题入口限制、最近记录事件源、复习单专项、真实 AI 门槛留原专项 |
| R10 | 已解决 | §5、§11.1。语义化关系字段，集合复数、单实体单数，仅歧义关系保留命名别名 |
| R11 | 已解决 | §4。完整兼容图、二期核心图和原分层图同时保留。核心图的 User 与 MistakeItem 是持续复用的域实体，仅展示二期关系 |
| R12 | 已解决 | §11.1–11.2。七张表、独立子集、依赖、必要兼容改造与验收用例 |

**本文档验证。** 完整与 W2 两套草案分别增量合并到参赛 Schema 的临时文件，通过 Prisma 6.19.3 静态校验。核对字段、索引、外键、数据字典及图中的关系，七张 Mermaid 图通过语法解析。V1.0 原件保留。

**待确认。** 账号开通及绑定、允许开放的历史数据范围、上传预留／回执保留期、教材审查及部分 PRD 专项见本节表格。API 字段和鉴权载体尚未正式冻结。

**未验证。** 没有启动或连接业务数据库，实际约束迁移、并发抢占与 fsync、故障恢复、备份恢复、真机和真实 AI 均待开发验证。报告中的验收表为拟执行用例。
