# 知序 KnowFlow W2 首批共享 API 契约 V1.1

2026 年 12 月 3 日 · 联合签核候选版，尚未冻结。供共享后端、Web 和 Android 对齐接口及模拟联调。正式实现以双方签核结果为准。

[OpenAPI 3.1 草案](knowflow-w2-v1.1.openapi.json) · [共享 TypeScript DTO 草案](knowflow-w2-v1.1.dto.ts) · [联调验收](#9-联合验收) · [并行开发清单](#10-并行开发与联合签核)

## 1. 工程依据与已确认决策

参赛仓库 `keyuhuang03-dotcom/knowflow` 的 `develop/competition` 仍为 `fab68a16941e12c307b1e7a7bfdd71d5588e6111`。依据根 AGENTS.md、CONTRIBUTING.md、V1.1 §6.4–6.5、§8.1、§9、§11.1 及前置审计。旧 `app/src/lib/auth.ts` 使用单账号签名 Cookie，`app/src/app/api/upload/route.ts` 的捕获分支创建错题与旧任务，`app/src/lib/mistake-queue.ts` 已使用租约。W2 复用散列校验、文件验证及租约思路，按账号对应的新表读取并授权。

[参赛固定提交](https://github.com/keyuhuang03-dotcom/knowflow/tree/fab68a16941e12c307b1e7a7bfdd71d5588e6111) · [API 契约 V1.0 历史版（本地参考，未上传） · [V1.1 数据库设计](%E7%9F%A5%E5%BA%8F%20KnowFlow%20%E4%B8%89%E5%B1%82%E7%9F%A5%E8%AF%86%E6%A8%A1%E5%9E%8B%E4%B8%8E%E6%95%B0%E6%8D%AE%E5%BA%93%E8%AE%BE%E8%AE%A1%20V1.1.md) · [W2 前置设计（本地参考，未上传） · [正式 PRD V2.0](../product/%E7%9F%A5%E5%BA%8FKnowFlow-PRD-V2.0-%E6%AD%A3%E5%BC%8F%E7%89%88.md) · [参赛协作方案（本地参考，未上传）

| 决策 | 确认方案 |
| --- | --- |
| 数据库 D1–D8 | B、B、C、B、B、B、B、C，D5 沿用增量迁移及阶段性兼容 |
| API-D1 · A＋A2 | 预置至少两个测试账号，暂不公开注册，关闭未完成权限改造的旧业务入口 |
| API-D2 · B | Web Cookie、Android Bearer，共用 AccountSession，暂不使用 Refresh Token |
| API-D3 · A | 逐张上传原图，全部 READY 后按页序建批。支持单张补传 |
| API-D4 · A | 联调期间保留上传预留和回执，限容量及并发，暂不自动过期清理 |
| API-D5 · A | 主动轮询、操作回读、显式重试和最小账号内任务列表 |
| API-D6 · A | 独立测试服务、数据库、私有附件、Worker、账号与配置 |

W2 使用现有 User 和 V1.1 的七张表。 `FILE_CHECK` 核对真实上传文件，`FIXTURE` 只在隔离环境中模拟结果。真实错题识别、资料提题、候选和正式资产属于 W3–W5。公开注册与其他分阶段能力的 PRD 优先级保持不变。

## 2. 传输、鉴权与公共类型

- 路径前缀为 `/api/v1`。JSON 使用 UTF-8 和 `Content-Type: application/json`，上传使用带 boundary 的 `multipart/form-data`。GET 无请求体。未知请求字段拒绝，响应可空字段明确返回 `null`。
- JSON 成功为 `{"data":<DTO>}`，错误为 `{"error":{"code":"...","message":"...","requestId":"..."}}`。附件二进制和 204 例外。响应发送 `Cache-Control: private, no-store`。Location 与资源路径为以 `/api/v1/` 开头的相对路径。
- 资源 ID 是 1–128 位字母、数字、下划线或连字符，客户端按不透明字符串处理。幂等键采用小写规范 UUID v4。时间为 UTC ISO 8601，数值均为 JSON 整数，文件大小单位为字节。
- 先认证再处理数据。当前账号来自服务端会话，跨账号的资源与不存在同为 404。已验证会话的 Web 写请求因来源不合规时返回 403。

| 通道 | 凭证及访问要求 |
| --- | --- |
| Web | 同源登录，设置仅主机的 `knowflow_v1_session` Cookie，Path=/、HttpOnly、Secure、SameSite=Strict，寿命与服务端会话一致。登录及 Cookie 写请求要求 Origin 与部署配置精确相符，拒绝跨站请求。退出清同名同路径 Cookie |
| Android | 原生 HTTPS 登录，后续显式带 `Authorization: Bearer <accessToken>`。固定服务域名，凭证不放入 URL 或日志，不跟随跨主机重定向。安全存储与原生网络选型归 Android 负责人 |
| 共用 | 登录验证实际 Account，随机高熵凭证只以摘要关联 AccountSession 与 User。每次登录独立会话。请求同时出现本系统 Cookie 与 Bearer 时返回 401。过期、撤销和停用均不可用；退出仅撤销当前会话。旧无主体 Cookie 无法访问 W2 |

Android Token 登录使用无本系统会话 Cookie 的受控通道，服务不开放通配 CORS。错账号、错密码及停用账号用同一 `401 INVALID_CREDENTIALS`，避免暴露账号是否存在。登录请求先限流。未授权请求不进入新旧业务执行器。Web 会话 JSON 不返回令牌。

## 3. 正式接口与 DTO

路径省略 `/api/v1`。三个业务 POST 需 `Idempotency-Key`。登录与 GET 当前会话之外的已认证接口均须提交 `X-Expected-User-Id`（ResourceId）。Cookie 写请求另验 Origin。下表给出方法、输入、成功响应、主要非成功状态和数据库依赖。每个 HTTP 状态可返回的机器码由配套 OpenAPI 的 responses 列出，含通用限流、服务和内部错误。

| 方法与路径 | 请求与鉴权 | 成功响应、主要异常与实体 |
| --- | --- | --- |
| `POST /auth/session` | 同源、Origin 必填、JSON LoginRequest | 200 SessionResponse 和 Set-Cookie。400/401/403/408/413/415/429。Account → User → AccountSession |
| `POST /auth/token` | Android 原生 HTTPS，JSON LoginRequest | 200 TokenSessionResponse。400/401/403/408/413/415/429。Account → User → AccountSession |
| `GET /auth/session` | Cookie 或 Bearer，无请求体 | 200 SessionResponse；失效 401，不续期。AccountSession → Account → User |
| `DELETE /auth/session` | Cookie 或 Bearer，无请求体 | 204 空体，Web 清 Cookie。401/403。AccountSession 撤销 |
| `POST /attachments` | 已登录，multipart 唯一 file | 201 附件就绪，200 已就绪重放，均为 AttachmentResponse，Location 指向内容。202 StagingOperationResponse 指向操作回读并带 Retry-After。400/401/403/408/409/410/413/415/422/429/503。Attachment、ClientOperation、文件系统 |
| `GET /attachments/{attachmentId}/content` | 已登录，owner 与 READY 检查 | 200 原始字节、可信 Content-Type、Content-Length、`X-Content-Type-Options: nosniff`。401/404/429/503。Attachment、文件；W2 不提供字节续传 |
| `POST /intake-batches` | 已登录，JSON CreateIntakeRequest | 202 CreateIntakeResponse，事务提交时状态 QUEUED；重放 200 读同批次与任务的当前状态。Location 指向任务。400/401/403/404/408/409/410/413/415/429/503。Attachment、IntakeBatch、BatchAttachment、IntakeJob、ClientOperation |
| `GET /intake-jobs` | 已登录。limit 可选整数 1–50，默认 20；cursor 可选字符串 | 200 IntakeJobListResponse；非法分页 400、401、429。IntakeBatch.userId 限域后查 IntakeJob |
| `GET /intake-jobs/{jobId}` | 已登录，校验 IntakeBatch.userId | 200 IntakeJobResponse；401/404/429。IntakeBatch、IntakeJob、BatchAttachment |
| `POST /intake-jobs/{jobId}/retry` | 已登录，JSON RetryIntakeRequest，读取最新 FAILED 后提交 | 202 IntakeJobResponse，事务提交时 QUEUED；重放 200 读同任务当前状态。Location 指向任务。400/401/403/404/408/409/410/413/415/429/503。409 还可能为附件未 READY。IntakeJob、IntakeBatch、BatchAttachment、Attachment、ClientOperation |
| `GET /operations/{operationId}` | 已登录，路径参数与幂等键同格式 | 200 OperationResponse；401/404/429。先查当前账号 ClientOperation，再查附件预留。200 WAIT 必带 Retry-After；其他动作不带。已移除资源返回 REMOVED，暂时故障不映射为移除 |

### 3.1 字段、空值与分页

未标可选的字段必传。数字字段传整数。结果复用命名 DTO，具体范围及枚举见配套文件。

| DTO | 字段 |
| --- | --- |
| LoginRequest | `username:string` 1–100 字符、`password:string` 1–256 字符，非空 |
| SessionView / TokenSessionView | `user:{id:string,name:string},expiresAt:string`；TokenSessionView 另含 `accessToken:string,tokenType:"Bearer"`，均非空 |
| AttachmentView | `attachmentId:string,state:"READY",mediaType:"image/jpeg"或"image/png"或"image/webp",byteSize:number,contentPath:string` |
| CreateIntakeRequest | `attachmentIds:string[]`，1–6 项、无重复、有页序 |
| IntakeJobSummary | `jobId:string,batchId:string,executionMode:"FILE_CHECK"或"FIXTURE",status:JobStatus,inputVersion:1,stateVersion:number,createdAt:string,updatedAt:string,completedAt:string或null`。createdAt 取批次建立时间 |
| CreateIntakeView | 摘要字段加 `attachmentIds:string[]`，按页序。202 为提交时 QUEUED |
| IntakeJobList | `items:IntakeJobSummary[],nextCursor:string或null`。空列表返回 []；末页游标为 null |
| IntakeJobView | 摘要、`attachmentIds:string[],attempts:number,maxAttempts:3,pollAfterMs:number或null,canRetry:boolean,result:Result或null,error:JobFailure或null`。Result 为 `{schemaVersion:1,mode,inputVersion:1,verifiedPages:number,byteSize:number}`；JobFailure 为 `{code,message}`，空值按 §5 |
| RetryIntakeRequest | `inputVersion:1,expectedStateVersion:number`；后者等于要重试的失败状态版本 |
| OperationView | `operationId:string,kind:OperationKind,state:STAGING/COMMITTED/REMOVED,nextAction:WAIT/RESEND_SAME_FILE或null,result:OperationResult或null`。STAGING 仅上传、nextAction 非空；COMMITTED 为判别联合。UPLOAD_ATTACHMENT 的 result 只允许 `{resourceType:"ATTACHMENT",resourceId:string,path:string}`；CREATE_INTAKE 和 RETRY_INTAKE 的 result 只允许 `{resourceType:"INTAKE_JOB",resourceId:string,path:string}`；REMOVED 的 result 与 nextAction 均为空 |
| ApiErrorResponse | `error:{code,message,requestId}`，均非空字符串。机器码见 §7 |

列表摘要不含附件 ID、结果和错误详情。按 `IntakeBatch.createdAt DESC, IntakeBatch.id DESC` 排序，游标持有末条排序键，下一页严格小于该键并重新加账号过滤。游标建议用无填充 Base64URL 封装版本、时间和 ID，限 512 字符，仅为翻页提示。新任务出现时刷新第一页，只有明确打开的任务详情才定时轮询。无全量搜索、跨账号筛选、结果订阅和取消/删除接口。上传回执的 resultKind 固定为 ATTACHMENT，建批与重试的 resultKind 为 INTAKE_JOB，均按类别重新查归属。写入时在事务内构造合法的 kind/resultKind 配对，读取时重新核验；遇到非法组合，统一视为内部一致性问题（500 INTERNAL_ERROR），记录 requestId，禁止返回伪造的 COMMITTED 或回退到另一资源。

## 4. 幂等、落盘与恢复

### 4.1 指纹与一致性

操作空间为 `(userId, operationId)`，三个写动作共享键空间。指纹由服务端将已验证字段按以下数组顺序序列化为紧凑 UTF-8 JSON，用 SHA-256 求小写十六进制摘要。摘要、枚举、ID 均为约束过的 ASCII，大小和版本为十进制整数。表单名称及请求边界不影响相同操作的判定。

| 动作 | 指纹输入 |
| --- | --- |
| UPLOAD_ATTACHMENT | `[1,"UPLOAD_ATTACHMENT",sha256Hex,byteSize,detectedMediaType]`。摘要取原始字节，文件名仅作显示 |
| CREATE_INTAKE | `[1,"CREATE_INTAKE",[attachmentId1,attachmentId2,...]]`，页序影响指纹 |
| RETRY_INTAKE | `[1,"RETRY_INTAKE",jobId,inputVersion,expectedStateVersion]` |

同账号同键同动作同指纹复用资源 ID，回读资源当前状态。改字节、改页序及同键跨动作均为 409 IDEMPOTENCY_CONFLICT。所有业务写事务必须同时检查回执和上传预留，防跨动作竞争。读回执与重放优先于业务新建配额和状态校验，上传重放仍须核对原字节。资源已移除时，操作 GET 返回 REMOVED，写重放返回 410 并保留原回执。

### 4.2 私有存储和事务边界

1. 先认证并查同账号的操作回执/上传预留，判断新上传、续办或只读校验。POST 始终保留入口体积、时限及并发检查，即使重放也不能仅靠请求键确认指纹。
2. 对需要写新文件的路径，在专用预算内流式写入同文件系统私有临时目录，验证类型、大小、静态图像可解码性和像素，计算摘要。在 DB 写事务核对同键回执、指纹、用户额度及会话有效性，再预留 STAGING，绑定唯一 ID、storageKey、摘要和租约。已有预留续办复用其记录，DB 拒写时禁止发布最终文件。
3. 持有效租约者同步已校验字节后排他发布至最终路径。已有最终文件时核验其大小和摘要，使用同一个对象。租约接管者换 token，但沿用预留 ID/storageKey。旧执行者不得提交新租约的结果或删除最终文件。
4. 文件持久化后，DB 写事务复核有效会话、有效 token、owner 和 STAGING，将 Attachment 置 READY 并写 ClientOperation、清租约。随后才返回首次 201。若文件已发布但 READY 事务拒写，STAGING 及该文件保留给同账号恢复，重放不生成新 ID。
5. 全部附件 READY 后，在另一事务校验会话、owner 及页序，写入批次、从 0 开始的 ORIGINAL 引用、唯一任务与回执。客户端在批次回执确认前保留原图和各页稳定上传副本。

### 4.3 容量判断与既有上传恢复

| 路径 | 需要的额度及验证 | 达到安全线时 |
| --- | --- | --- |
| 新上传 | 占用每账号/全服务上传槽与有界临时空间。新建 STAGING 时将真实字节一次计入账号额度。预留和同键检测放在同一 SQLite 写事务 | 无可用槽返回 429。无法安全接纳新占用返回 503 UPLOAD_CAPACITY_REACHED；预留不成立时不发布文件 |
| 已有 STAGING 且最终文件不存在 | 同键、同账号、同指纹才可接管过期租约。复用既有账号预留。若需重新接收字节和写临时文件，仍要取得上传槽和实际临时空间 | 可以暂停当前补传；保持原预留及本地副本。现有预留不构成突破物理硬上限的权限 |
| 已有 STAGING 且已发布最终文件 | 可有界流式验证客户端重发的字节，不新写完整临时副本；再校验最终对象，按租约和会话约束提交 READY 与回执。并发槽及 DB 写安全条件仍适用 | 仅在不增加附件字节、DB 有安全写空间且校验一致时允许确认；否则 503。核验失败保留对象隔离供检查，禁止覆盖或误删 |
| 已有成功回执 | GET 会话及操作只读回执或当前资源状态，绕开上传槽和附件额度。POST 同键重放仍验证字节，优先有界流式散列，避免新的文件占用 | 只读不因附件额度用尽而失效；DB 或存储不可用时仍可 503。已确认移除返回 REMOVED，不重建 |

账号额度按既有 STAGING 和待引用 READY 预期字节各计一次，STAGING 转 READY 不重复收费。同一文件被多个批次引用不多占附件额度；解绑后若成为待引用 READY，纳入计量。临时目录、已发布文件、孤立对象和正在写入的已承诺空间均受全局硬配额控制；同一物理文件的硬链接不得作为额外可用空间。容量判断区分逻辑账与实际磁盘，保守计量不确定对象。

入口在写盘前为每个上传槽预留最坏情况下的临时预算（不能信任 Content-Length），流写时累计长度并执行请求体与文件硬上限。按隔离环境的单上传进程维护并发空间承诺，按文件系统可用量扣除在途承诺后检查配额和低水位，写入期间及最终发布前复核。DB 空间/WAL 与附件共盘时必须为事务预留安全余量。达到低水位时停止产生新字节，正在写入也不得继续越界。存储无法验证、DB 拒写或预算核算不完整时停止新占用并保留已受理状态。已写临时字节可在确认仅归本请求后安全清除，已发布或可能仍被引用的对象不得由失败请求清理。

联调期保持预留及回执。有效 BatchAttachment、可恢复 STAGING 和未知归属旧文件都不参与误删式回收。W2 无客户端删除和自动过期清理。若授权清理孤立临时文件，须核对租约、引用及 V1.1 §8.1 的目录隔离规则。恢复、删除和新增引用相互竞争时，数据库约束与端侧缓存不能替代服务端状态校验。

### 4.4 GET operations 的等待、退避与停止

| 回读结果 | HTTP 与返回头 | 双端动作 |
| --- | --- | --- |
| STAGING / WAIT | GET 返回 200，确认同一负载且活跃时上传 POST 可返回 202。两者必有 Retry-After（正整数秒）；表示当前仍有活跃提交或恢复占用 | 只回读 GET，不重复发送字节。下次等待取 Retry-After 与端侧退避间隔的较大值。建议从 2 秒逐步退避，局部间隔最多约 10 秒，但不能压缩 Retry-After |
| STAGING / RESEND_SAME_FILE | GET 返回 200，不带 Retry-After。表示现有租约已过期或无活跃持有者。只读查询不会核验、接管或提交文件 | 当前账号、显式授权的恢复窗口和冻结字节都有效时，最多自动发送一次同键同副本；根据实时状态仍可能重新取得 WAIT、429 或 503。服务端可能只需核验已发布文件，不一定产生新临时文件 |
| COMMITTED / REMOVED | GET 返回 200，无 Retry-After | COMMITTED 定位原资源并停止补传。REMOVED 停止重试，保留回执佐证，重新采集需用户发起新操作 |
| 未找到、限流或服务故障 | 404 或 429/503 | 404 仅表示当时无可见记录。同账号确认后才在同一恢复窗口尝试一次同键原字节。429 遵守 Retry-After。503 若为容量耗尽或无法判断状态，停止自动发送；其他临时 503 按 Retry-After 退避，在恢复预算内仅查询 |

自动恢复只针对已发起的同一操作。前台等待预算建议最多 6 次成功等待/瞬时失败后的后续回读或 120 秒，先到即停；Retry-After 超出剩余预算时直接暂停。该数值待签核。离线、退后台、会话失效或切换、文件缺失或摘要不匹配、约定预算耗尽、409 指纹冲突、410、以及重复收到需重发提示时停止自动补传。保留原键、上传副本和上次动作，恢复前台或用户确认继续后先 GET，再决定是否发送。避免 404、429、503 相互交替形成无限循环。

## 5. 任务状态与重试

| 当前 | 事件 → 下一状态 | 事务数据及返回 |
| --- | --- | --- |
| 无任务 | 建批 → QUEUED | stateVersion=1、attempts=0；result、error、completedAt 为 null，pollAfterMs 有值 |
| QUEUED | 领取 → RUNNING | 新 leaseToken，attempts 和 stateVersion 各加 1 |
| RUNNING | 暂时失败且仍有次数 → QUEUED | 写 availableAt 退避，清租约并增版；查询空值规则同 QUEUED |
| RUNNING | 校验完毕 → READY | 同事务写 resultJson、completedAt 和版本。error、pollAfterMs 为 null，canRetry=false |
| RUNNING | 永久故障或耗尽 → FAILED | 记录稳定 JobFailure，清租约，result、completedAt、pollAfterMs 为 null，canRetry 由错误类别判断 |
| RUNNING | 过期租约 → 接管或 FAILED | 有次数时仍 RUNNING，换 token 且增加 attempts/version。耗尽转 FAILED |
| FAILED | 用户显式重试、版本吻合 → QUEUED | 同 jobId、inputVersion，清错误及旧租约，attempts=0，版本加 1，事务写重试回执 |
| QUEUED / RUNNING | 受控取消 → CANCELLED | W2 无客户端取消；result、error、completedAt、pollAfterMs 均为 null，canRetry=false |
| 已受理操作重放 | 任意当前态 → 不变 | 返回同任务当前状态，不增加次数或版本 |

执行器领取用已有状态、到期时间、输入代次及 stateVersion 作 CAS，领取成功时换 token、增加 attempts 与 stateVersion。结果或失败提交匹配 RUNNING、inputVersion、领取后的 stateVersion、leaseToken、有效租约及未放弃批次。纯续租仅在原 token、同版本且租约仍有效时延长 leaseUntil，不变更 stateVersion、attempts 或业务状态。过期或被接管的执行结果拒写。FILE_CHECK 校验每张图的类型、大小和摘要，所有页通过并持久化后才 READY。FIXTURE 使用相同流程、明确模式，只从独立测试配置注入。任务 FAILED 仍是详情 HTTP 200。真实 AI 尚未纳入 W2。

**唯一建议的 Schema 增量。** 在 W2 IntakeJob 增 `stateVersion Int @default(1)`，不增表和索引。 `updatedAt` 展示时间保留。毫秒时间可能重复，同代任务在手动重试后会再次进入 FAILED，attempts 可回到同一个值，无法仅凭时间、inputVersion 或尝试次数防止旧提交误命中新失败轮次。以状态转换单调版本作为并发令牌，纯续租不增版本。新增任务以 1 初始化；若独立联调库已有记录，初始化与消费者切换必须同步评审。一次实际转换只增加一次，失败 CAS、只读与幂等重放都不增加。纯续租触发的内部更新时间变化不用于客户端的状态排序。同一次切换需覆盖所有修改新任务状态的写路径。当前实际 Schema 及 V1.1 均未修改，需联合接受此字段或评审等效方案后再冻结。

显式重试在同一 SQLite 写事务校验会话、owner 及同键回执后，再核对目标 IntakeJob、其未放弃且同账号的 IntakeBatch、inputVersion、status=FAILED 和 expectedStateVersion。核对有效 ORIGINAL 引用为 1–6 项、页序有效、无重复，且每个附件都存在、归该账号、状态 READY。批次失效、缺附件、引用异常或错 owner 返回 409 JOB_NOT_RETRYABLE，响应不披露问题附件身份；同 owner 的附件暂未 READY 返回 409 ATTACHMENT_NOT_READY。版本或任务状态变化返回 409 JOB_STATE_CHANGED。仅当全部通过，才清租约与错误、重置 attempts、增版并同时落回执；中途失败整体回滚，不创建回执或消耗成功重试额度。文件字节完整性由 Worker 在事务外复核。两个不同键针对同一失败版本并发最多一个成功，已有回执按原操作回读，不再次执行这些新写检查。

### 5.1 客户端任务状态的单调合并

以 `当前账号 + jobId` 保存已接受的最高 stateVersion。先校验请求会话代号（§6.1），再合并列表、详情、重试和建批响应：

- 版本较低的响应不覆盖任务状态、失败信息、统计或结果，也不重启轮询。原请求传输已获得回执这件事可记录在**同一有效会话**的队列上，与任务状态合并分别处理。
- 版本相等时，可用详情补齐缺失字段。列表摘要缺少详情字段时不得清空现有数据。若同版本的共享状态字段矛盾，保持已有值并重新读详情。 `updatedAt` 和轮询提示只用于展示/调度，不改变版本比较结果。
- 版本较高时更新视图。若新响应仅为摘要，立即标记旧详情过期并回读，页面禁止使用旧结果、错误字段或过期的重试依据。端侧即使暂时收不到新版详情，也不能把旧详情当作当前版本。
- 翻页会合并同一 jobId 的摘要，某个列表页没有该任务不表示任务删除。会话切换后只恢复当前账号的缓存；如测试数据库重置，必须显式切换测试数据配置或清理旧测试缓存，不能在普通响应中静默接受版本倒退。

### 5.2 轮询

主动轮询首间隔 2 秒，无变化逐步退避到 5–10 秒。终态停止，后台暂停，恢复前台主动刷新。尊重服务端 pollAfterMs 和 429/503 Retry-After（秒），适当加入抖动。未知模式或状态停止自动动作并报协议不兼容。网络恢复仅续办用户已发起的 W2 操作。

## 6. 调用时序与恢复

```mermaid
sequenceDiagram
    participant Android
    participant API
    participant SQLite
    participant Files
    participant Worker
    participant Web
    Android->>API: Token 登录
    API->>SQLite: 创建 AccountSession
    API-->>Android: Bearer 和 user.id
    Android->>Android: 保存原图和每页操作 ID
    Android->>API: 上传单页 O1
    API->>SQLite: 预留 STAGING
    API->>Files: 排他发布已校验字节
    API->>SQLite: 同事务 READY 与成功回执
    Android->>API: 响应丢失后用 O1 查询操作
    API-->>Android: COMMITTED 与原 attachmentId
    Android->>API: 逐页获取全部附件 ID
    Android->>API: 以 B1 按页序创建采集
    API->>SQLite: 一次提交批次、引用、任务和回执
    API-->>Android: 202 与 jobId
    Worker->>SQLite: 领取任务并登记租约
    Worker->>Files: 核对真实文件
    Worker->>SQLite: 校验令牌和版本后提交 READY
    Android->>API: 按 jobId 轮询详情
    API-->>Android: FILE_CHECK 与持久结果
    Web->>API: 同账号的 Cookie 会话读取任务列表
    API-->>Web: 发现同一个 jobId
    Web->>API: 查询任务详情
    API-->>Web: 相同模式与结果
```

| 情形 | 应从客户端保留到服务器回读的内容 |
| --- | --- |
| 断网与重启 | 先将本地原图、账号、每页 ID、顺序、附件 ID、建批键/重试键及请求副本写入持久暂存。成功上传一张不代表批次受理。重启后查询当前会话、回读已知操作、单页补传、然后建批。未确认数据不随普通缓存清理 |
| 响应丢失 | 优先 GET 原操作 ID。若为 COMMITTED，复用 attachmentId 或 jobId；若为 STAGING，按提示等待或以原键原字节重传；404 允许原键重发。仅已收到最终响应或回执确认时显示成功 |
| 登录失效 | 401 时保留未同步数据和原键，暂停请求。重新登录并校验相同 user.id 后继续，通常先回读再补传。没有刷新令牌 |
| 账号切换或退出 | 停止前一账号轮询和后台发送，隔离旧账号待传数据，清理当前凭证和可重新获取的缓存。新账号不重用旧用户操作，即便字符串相同。仅收到成功撤销响应才能确认服务端退出；离线可先退出本地 |
| Worker 中断 | Android/Web 继续按同一 jobId 回读，服务端接管过期租约，不重复建批。任务 FAILED 且可恢复才允许显式重试 |
| 同账号双端 | 已受理任务可由另一端的账号内列表发现并查询，支持打开相关附件。未上传的本地照片和无回执草稿不会出现在服务器任务列表 |

### 6.1 会话代号与在途请求

客户端每次登录、明确退出、会话失效或切换账号时更新本地会话代号。每个异步请求在**调度前**绑定 userId、会话代号和原操作 ID。实际发送前再次校验此上下文与当前凭证一致。除登录和 GET 当前会话外，发送 `X-Expected-User-Id`，始终取调度时绑定的用户。这是服务器一致性检查，授权身份仍来自会话。若 Cookie 被另一标签页换成 B 而旧请求仍绑定 A，或该头缺失/无效，则服务器在接收大请求或写入前返回 401 SESSION_INVALID，无副作用。收到任何结果（含 401、429、成功回执或二进制）时再次核验；旧会话迟到响应只可在脱敏诊断中计数，不能修改当前账号缓存、登录状态、轮询、队列或自动补传。主动取消 HTTP 只是端侧控制，不能证明服务器已取消。

| 本地可知状态 | 退出、失效或切换时 | 同一账号重新登录后 |
| --- | --- | --- |
| 尚未发送 | 停止调度并保留归原用户的草稿。没有服务器受理证据 | 核对账号后由用户继续原动作，可使用未发送的原键 |
| 发送已开始、结果未知 | 发送之前持久化「可能发出」，进入回读队列。即使超时、断网、主动中断或旧响应迟到，均不把它降回未发送 | 先以原操作 ID 查询，按 §4.4 处理。仅当证明/合理判定未提交且原字节可用时继续同键 |
| STAGING | 保留预留线索、上传副本与原键。退出/失效不释放预留 | 已无活动租约时可按规则接管原预留；已提交则按原回执回读 |
| COMMITTED | 保留原账号归属的资源及回执。退出不撤销已经提交的资源或已受理任务 | 同账号可从操作回执、任务列表和详情读取。运行中的已受理任务继续由 Worker 处理 |

后端在入口鉴权，并在**预留、READY 与回执、建批、手动重试**等发生实际写入的事务内重新校验发起的 AccountSession、到期、撤销与 Account 停用状态。撤销和业务提交通过同一 SQLite 写入串行化，先撤销则后续旧会话提交失败，先提交则回执及任务仍有效。若文件已发布但数据库因会话失效拒绝 READY 提交，保持 STAGING，由同账号新会话续办。Worker 消费已提交任务按批次归属和租约运行，不依赖原 HTTP 会话持续有效。离线退出先更新本地会话代号并清凭证，服务端撤销需有 204 确认；账号切换不沿用另一个账号的未发送、在途或服务器受理操作。

### 6.2 Android 原图与冻结上传副本

原图是用户采集或选取的照片，Android 按账号私有暂存，保证重启后读回。格式、像素或大小需要兼容转换时，在创建上传操作 ID **之前**取得合规上传副本并持久化；支持保留原始字节时可共用同一个不可变文件。服务端保存的是实际上传字节，转码后的附件不宣称与原图字节相同。

为每页保存本地原图标识、上传副本位置、大小、摘要、页序、所属账号和操作 ID。上传操作 ID 绑定预先冻结的那份副本。进程重启、超时及接管均读取相同字节，禁止重新拍摄、压缩、旋转、修改 EXIF 或临时从可变 URI 生成内容再复用原键。副本丢失时先回读：若已 COMMITTED，复用已持久附件；若仍需上传，仅能恢复原字节且校验一致，或经用户确认变更后选择新副本和新操作 ID。保留旧操作的回读证据，禁止将改过的页静默写入已受理批次。原图与未同步副本受本地草稿规则保护，普通缓存清理不删除它们。具体转码和存储技术由 Android 负责人决定。

## 7. HTTP 错误与处理矩阵

| HTTP | 稳定机器码 | 客户端行为 |
| --- | --- | --- |
| 400 | INVALID_REQUEST、INVALID_IDEMPOTENCY_KEY、INVALID_CURSOR | 核对输入或从第一页刷新。已占用操作不换内容重放 |
| 401 | INVALID_CREDENTIALS、SESSION_INVALID | 登录时提示验证失败；已登录时暂停操作并保留内容，重新认证 |
| 403 | ORIGIN_NOT_ALLOWED | 核对联调来源与通道配置，停止按原配置循环重试 |
| 404 | RESOURCE_NOT_FOUND | 资源无权或不存在。若是已知操作回读未找到，核对账号后用原 ID 重发 |
| 408 | BODY_READ_TIMEOUT | 保留原请求与键，查操作后重试 |
| 409 | IDEMPOTENCY_CONFLICT、ATTACHMENT_NOT_READY、JOB_STATE_CHANGED、JOB_NOT_RETRYABLE | 键冲突先核对原操作；附件未就绪先恢复上传；任务变化先刷新；不可重试时保留原图并提示 |
| 410 | RESOURCE_REMOVED | 回执表明原资源之前已受理，停止重放，只有用户明确操作才能重新采集 |
| 413 | REQUEST_TOO_LARGE、FILE_TOO_LARGE、BATCH_LIMIT_EXCEEDED | 展示试测限值，保留原图。用户拆批或重新选择后生成新动作 ID |
| 415 / 422 | UNSUPPORTED_MEDIA_TYPE / INVALID_IMAGE | 提示授权格式或图像约束。保留原图，重新选取合规文件 |
| 429 | RATE_LIMITED | 尊重 Retry-After，保持原键，禁止并发抢占 |
| 503 | SERVICE_UNAVAILABLE、UPLOAD_CAPACITY_REACHED、ATTACHMENT_UNAVAILABLE | 保留文件和操作，按提示回读或等服务恢复。有 Retry-After 时尊重。容量不足不自动反复发送 |
| 500 | INTERNAL_ERROR | 记录 requestId，保持原键先回读。连接失败或代理非 JSON 视为结果未知 |

任务层错误候选为 FILE_UNAVAILABLE、FILE_INTEGRITY_FAILED、WORKER_INTERRUPTED、CHECK_FAILED。可恢复文件缺失、临时进程问题由服务端策略给 canRetry，确认字节不匹配禁止在同批次盲试。错误消息不传栈、账户存在性、文件系统路径和凭证。网关若无法提供 JSON 错误体，端侧按传输异常处理，不用其文本判定幂等。

## 8. W2 初始配置与测试环境

### 8.1 参数表

| 参数 | W2 初始配置 | 状态与度量 |
| --- | --- | --- |
| 文件格式、大小、像素 | 静态 JPG、PNG、WebP；单张 ≤10 MiB；宽乘高 ≤20,000,000 像素 | 用户确认的初始试测值 |
| 采集原图 | 1–6 张，合计 ≤24 MiB | 初始试测；独立于资料提题限制 |
| 并发与用户额度 | 每账号上传并发 1，全服务 2，每账号待引用 READY ＋ STAGING 的字节合计 ≤100 MiB | 初始试测；对同键回读无新增额度占用 |
| 轮询与尝试 | 前台首间隔 2 秒，可退至 5–10 秒；Worker 每轮最多执行 3 次 | 初始试测；退避上限待真机验证 |
| 请求体硬上限 | multipart 11 MiB；登录 JSON 4 KiB，其他 JSON 16 KiB | **暂定建议**；代理与应用一致，流式检查不能仅依赖 Content-Length |
| 全局存储及磁盘低水位 | W2 私有文件与临时对象合计 1 GiB；空闲容量低于 512 MiB 或 15% 时停止新占用（任一条件命中） | **暂定建议**；按测试分区和 2 核 2 GB 环境实测。计量包含预留和临时写入空间，别重复计算已引用同一对象 |
| 手动重试限流 | 每账号每 60 秒接受 2 次新的手动重试，429 返回剩余秒数。已接受操作重放不计入 | **暂定建议**；状态变化和上限互相独立。以 ClientOperation 的 userId、kind、createdAt 在事务内统计短窗口，首轮无新增索引 |
| STAGING 自动恢复预算 | 每个前台继续窗口最多 6 次后续回读或 120 秒，先到即暂停；同窗口最多一次原字节自动补传 | **暂定建议**；须尊重 Retry-After，账号变化立即停止 |
| 会话有效期 | 正常联调建议 8 小时固定，到期不续签；过期用例单设 60 秒 | **暂定建议**；验证 Web/Android 实际登录设备及退出撤销 |
| 租约和执行退避 | Upload/Worker 租约建议 90 秒，Worker 心跳约 30 秒，失败退避可从 5 秒起 | **暂定建议**；测进程停机、闪断及磁盘写入耗时后再确认 |

容量以状态及文件占用管控。并发路由限额在入流前预约，预留与 READY 引用判断在同一 DB 写事务按最新状态检查。达到限额保留已经接受的预留及引用，允许无新增占用路径安全回读/确认。既有 STAGING 若仍需临时写，同样检查物理预算。未接受的新请求按错误矩阵退回。服务端设置统一的私有目录总量与磁盘低水位，不用自动删除历史填空间。双方核实具体支撑部署的容器卷、反代限制及磁盘容量后再冻结暂定值。

### 8.2 独立环境与权限封锁

- 至少两个独立测试账号，固定测试 HTTPS 地址，隔离 SQLite、附件目录、Worker、会话配置和测试凭证。FILE_CHECK 与 FIXTURE 分开运行和记录。本阶段的真实图片检验只使用经授权的样例照片。
- 对外显式开放 W2 路由、受控登录/测试页及健康入口。在反代和应用两层关闭未改造旧 API、旧附件与静态映射、`/_next/image` 对旧文件的取用、旧页面/RSC、旧备份两个方法及旧 Worker。应用端继续按真实 owner 验每一类新资源。验证内部监听端口无法绕过外部规则。
- 兼容测试如后续需要，以 V1.1 §6.4 的审核流程在隔离脱敏范围执行。未确认历史归属的数据不注入测试源。测试产生的账号及文件不进入一期正式服务。
- 联调记录明确运行环境、模式、提交 SHA、APK/设备、请求 ID 和复现证据。模拟结果只验契约与故障分支，真实 AI 需要独立的后续验收。

## 9. 联合验收

示例附录与 OpenAPI 供模拟。下表为将来联合验收用例，本轮未执行运行时测试。

| 编号 | 用例 | 通过标准 |
| --- | --- | --- |
| A01 | 两个账号登录、越权读任务、附件、回执及批次引用 | 跨账号与不存在同为 404；列表始终限域；新会话不得打开已关闭的旧页面、附件或备份 |
| A02 | A 在 Android 建批，Web 用同账号刷新任务第一页 | 相同 jobId、状态和 FILE_CHECK 摘要。用相同创建毫秒的测试批次验证游标无重叠和遗漏 |
| A03 | 两页照片逐页上传，第二页断网重启后补传 | 第一张原 attachmentId 保持一致；第二张使用原键重传；全部 READY 后仅建一批；页序、图片字节数正确 |
| A04 | 同键并发和跨动作冲突 | 同键同负载仅一个 STAGING 及回执。异文件、调换页序、同键跨动作均 409，无额外关联 |
| A05 | 上传、建批和重试的持久提交后丢响应 | 通过操作回读同一资源，携原键重放不创建副本、不重置尝试次数 |
| A06 | 文件发布后、DB 确认前崩溃；DB 拒写；磁盘低水位 | STAGING 可复原；文件校验后只一次 READY；新上传拒绝而已受理可回读。有效引用、预留、未知旧资源均不误删 |
| A07 | Worker 过期、接管、旧执行者迟到 | 新 token 接管，次数符合上限，旧结果不落库，任务 ID 和代次稳定 |
| A08 | 两端用不同键重试一个失败版本，再尝试前一失败版本 | 只一笔 202；另一笔 409。再次 FAILED 后旧 expectedStateVersion 仍不能排队 |
| A09 | 会话失效、同账号恢复、换账号及撤销 | 401 不产生新业务写，原文件和键保留。同账号恢复可继续；账号切换无法发送前一账号队列；已撤销会话 401 |
| A10 | 单页/批次超限、并发、用户额度、总盘空间 | 413、429、503 分支可识别且记录有效配置；重放不新增额度，未同步内容和已有附件可恢复 |
| A11 | 同一用例在 FILE_CHECK 和 FIXTURE 分开验证 | 真机基于真实文件完成 FILE_CHECK。模拟路径标记 FIXTURE。均不创建正式错题，不用于证明 AI 拆题 |
| A12 | 容量恢复负例：分别占满账号额度、临时槽、磁盘低水位，构造未发布 STAGING、已发布 STAGING 和成功回执 | 新占用失败。未发布的补传同样受物理预算限制；已发布者可无新增文件字节核验且仅在 DB 写安全时确认；GET 回执不受上传槽限制。确认无有效对象被误删 |
| A13 | STAGING 等待/停止负例：活跃与失效租约、超预算 Retry-After、反复 RESEND_SAME_FILE | WAIT 仅等或回读，头为正整数秒。到期才允许同字节补传。窗口限制、身份变化、冲突或文件缺失时停止，保留原键 |
| A14 | 任务响应乱序：先接收 v8 的详情，再接收 v7 列表、v6 轮询和同版本摘要；随后收到 v9 摘要 | 旧版本不能覆盖 v8，也不重启终态轮询。同版摘要保留详情。v9 摘要先显示最新版状态，旧详情禁用并重新查询 |
| A15 | 会话竞态负例：A 发出上传/建批随后切 B，延迟 A 的成功或 401；另让 Web 第二标签页替换 Cookie，使请求预期用户与实际主体不同。再模拟撤销先于业务提交、业务提交先于撤销 | B 的登录、缓存、队列及轮询均不变化，不向服务器发 A 的原件。若 Cookie 已被替换，旧请求即使抵达也因预期账号不匹配返回 401。撤销先提交则无旧会话新业务提交；业务先提交则 A 重登后可读旧回执 |
| A16 | 非法回执组合负例：构造 UPLOAD_ATTACHMENT → INTAKE_JOB、CREATE_INTAKE/RETRY_INTAKE → ATTACHMENT | OpenAPI 和 DTO 拒绝全部三组。后端测试读取非法历史记录，应返回内部错误；客户端解析后不采用结果 |
| A17 | 字节稳定性：上传副本经首次兼容转码后重启，尝试再次压缩并用原键发送 | 正常重传保持摘要，ID 唯一。改字节拒绝或端侧停止，持久保留原件及恢复证据 |
| A18 | 重试引用负例：同失败版本下批次已放弃、附件错属主、位置缺失或 READY 被撤销。结合普通续租、迟到 Worker 与双端重试 | 非法输入不更改状态版本、次数、回执或额度。附件暂未 READY 可安全提示，外账号数据不披露。纯续租不增版；新持有者接受后旧写拒绝 |

## 10. 并行开发与联合签核

| 顺序 | 后端及 Web 负责人 | Android 负责人 | 联合门槛 |
| --- | --- | --- | --- |
| 评审 | 核对七表与 stateVersion 提议、DTO、路由授权、配额及 Worker 规则 | 评审原生 HTTPS、会话保存、持久队列、二进制资源和弱网策略 | 确认本节待评审项，确定同一模拟契约及测试数据 |
| 模拟联调 | 用 OpenAPI 示例提供模拟响应与故障注入拟案 | 独立构建相机、照片暂存、操作 ID、401 恢复、分页与状态界面 | 同一份 DTO，按 A01–A18 样例标注模拟、真实及待测 |
| 获批后实现 | 按阶段开发身份及旧路径封锁，再实现附件/回执、建批、列表、Worker 和重试 | 接入真实测试地址，验证 APK 登录、文件与跨端发现，记录设备和反馈 | 路由权限负例先过，再开放多账号；在独立空库和批准的脱敏测试库验证 |
| 联合验收 | 汇总 SHA、运行证据、故障注入及旧域隔离效果 | 验证真机弱网、进程重启、补传及同账号回读 | 双方确认实际接口和未验证项，按协作规范评审 PR |

待联合确认的最小事项为 **IntakeJob.stateVersion 增量**、§8 暂定容量与恢复预算及会话参数、测试 HTTPS 地址与代理配置、Android 凭证存储及请求行为实测、默认关闭路径清单、模拟素材和联调负责人。API-D1–D6 与 D1–D8 无需重新选型。

| 签核项 | 状态 |
| --- | --- |
| 项目负责人 | 待评审 |
| Android 负责人 | 待评审 |
| 冻结版本、SHA、日期、例外 | 待共同确认 |

本轮只交付契约与模拟用草案，未修改业务代码、实际 Schema 或数据库，未执行迁移、部署、提交或推送。

### V1.0 → V1.1 修订摘要

| 项 | 修订位置 |
| --- | --- |
| 拟议 stateVersion、纯续租、服务端 CAS 和版本合并 | §5、§5.1 |
| STAGING 恢复、物理容量上限、等待和退避 | §4.2–4.4、§8.1 |
| 成功回执的动作/资源类型约束 | §3.1、OpenAPI、DTO、附录 |
| 会话切换、原图及上传冻结副本 | §6.1–6.2 |
| 手动重试的批次、附件、归属和 READY 校验 | §5、§9 |
| 运行时负例及验收 | §9 A12–A18 |

**签核仍待确认。** 维持 stateVersion 为唯一拟议 Schema 增量；双方需要确认版本比较规则、暂定容量和恢复参数、预期用户请求头、在途提交边界，以及真实测试地址和旧入口封锁。已选架构决策维持原案。

**运行验证仍待执行。** 无真实文件写入、磁盘配额、会话撤销竞争、Worker 异常注入或真机联调。本轮不涉及实际 Prisma Schema、数据库、迁移、部署、提交或推送。

## 11. 请求与响应示例

以下仅用合成资源和测试凭证占位。实际 Bearer 取登录响应，Web 由浏览器发送 Cookie。省略自动生成的请求长度；文件占位代表对应字节。第二页 att-a2 以独立操作上传 406312 字节。job-a2 演示另一笔任务的失败重试。OpenAPI 按 [OpenAPI 3.1 官方规范](https://spec.openapis.org/oas/v3.1.1.html) 表述。

### 11.1 Web 登录

```http
POST /api/v1/auth/session
Origin: https://w2.example.invalid
Content-Type: application/json

{"username":"w2-a","password":"<测试凭证占位符>"}

HTTP/1.1 200 OK
Cache-Control: private, no-store
Set-Cookie: knowflow_v1_session=<测试会话>; Path=/; HttpOnly; Secure; SameSite=Strict
Content-Type: application/json

{"data":{"user":{"id":"user-a","name":"测试账号 A"},"expiresAt":"2026-12-03T12:00:00.000Z"}}
```

### 11.2 Android 登录

```http
POST /api/v1/auth/token
Content-Type: application/json

{"username":"w2-a","password":"<测试凭证占位符>"}

HTTP/1.1 200 OK
Cache-Control: private, no-store
Content-Type: application/json

{"data":{"user":{"id":"user-a","name":"测试账号 A"},"expiresAt":"2026-12-03T12:00:00.000Z","accessToken":"placeholder-token","tokenType":"Bearer"}}
```

### 11.3 当前会话

```http
GET /api/v1/auth/session
Authorization: Bearer <测试令牌>

HTTP/1.1 200 OK
Cache-Control: private, no-store
Content-Type: application/json

{"data":{"user":{"id":"user-a","name":"测试账号 A"},"expiresAt":"2026-12-03T12:00:00.000Z"}}
```

### 11.4 退出当前会话

```http
DELETE /api/v1/auth/session
Cookie: knowflow_v1_session=<测试会话>
Origin: https://w2.example.invalid
X-Expected-User-Id: user-a

HTTP/1.1 204 No Content
Cache-Control: private, no-store
Set-Cookie: knowflow_v1_session=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Strict
```

### 11.5 单图上传

```http
POST /api/v1/attachments
Idempotency-Key: 6f79bc32-33b1-413d-9a6c-e92470995001
Authorization: Bearer <测试令牌>
Content-Type: multipart/form-data; boundary=sample
X-Expected-User-Id: user-a

--sample
Content-Disposition: form-data; name="file"; filename="page1.jpg"
Content-Type: image/jpeg

<400000 字节 JPEG 样例>
--sample--

HTTP/1.1 201 Created
Cache-Control: private, no-store
Location: /api/v1/attachments/att-a1/content
Content-Type: application/json

{"data":{"attachmentId":"att-a1","state":"READY","mediaType":"image/jpeg","byteSize":400000,"contentPath":"/api/v1/attachments/att-a1/content"}}
```

### 11.6 受权读取附件

```http
GET /api/v1/attachments/att-a1/content
Cookie: knowflow_v1_session=<测试会话>
X-Expected-User-Id: user-a

HTTP/1.1 200 OK
Cache-Control: private, no-store
Content-Type: image/jpeg
Content-Length: 400000
X-Content-Type-Options: nosniff

<400000 字节 JPEG 样例>
```

### 11.7 创建批次和任务

```http
POST /api/v1/intake-batches
Authorization: Bearer <测试令牌>
Content-Type: application/json
Idempotency-Key: 6f79bc32-33b1-413d-9a6c-e92470995003
X-Expected-User-Id: user-a

{"attachmentIds":["att-a1","att-a2"]}

HTTP/1.1 202 Accepted
Cache-Control: private, no-store
Location: /api/v1/intake-jobs/job-a1
Content-Type: application/json

{"data":{"jobId":"job-a1","batchId":"batch-a1","executionMode":"FILE_CHECK","inputVersion":1,"stateVersion":1,"status":"QUEUED","createdAt":"2026-12-03T04:05:01.000Z","updatedAt":"2026-12-03T04:05:01.000Z","completedAt":null,"attachmentIds":["att-a1","att-a2"]}}
```

### 11.8 Web 发现同账号任务

```http
GET /api/v1/intake-jobs?limit=20
Cookie: knowflow_v1_session=<测试会话>
X-Expected-User-Id: user-a

HTTP/1.1 200 OK
Cache-Control: private, no-store
Content-Type: application/json

{"data":{"items":[{"jobId":"job-a1","batchId":"batch-a1","executionMode":"FILE_CHECK","inputVersion":1,"stateVersion":5,"status":"READY","createdAt":"2026-12-03T04:05:01.000Z","updatedAt":"2026-12-03T04:05:06.120Z","completedAt":"2026-12-03T04:05:06.120Z"}],"nextCursor":null}}
```

### 11.9 查询任务详情

```http
GET /api/v1/intake-jobs/job-a1
Authorization: Bearer <测试令牌>
X-Expected-User-Id: user-a

HTTP/1.1 200 OK
Cache-Control: private, no-store
Content-Type: application/json

{"data":{"jobId":"job-a1","batchId":"batch-a1","executionMode":"FILE_CHECK","inputVersion":1,"stateVersion":5,"status":"READY","createdAt":"2026-12-03T04:05:01.000Z","updatedAt":"2026-12-03T04:05:06.120Z","completedAt":"2026-12-03T04:05:06.120Z","attachmentIds":["att-a1","att-a2"],"attempts":2,"maxAttempts":3,"pollAfterMs":null,"canRetry":false,"result":{"schemaVersion":1,"mode":"FILE_CHECK","inputVersion":1,"verifiedPages":2,"byteSize":806312},"error":null}}
```

### 11.10 同代重试另一笔失败任务

```http
POST /api/v1/intake-jobs/job-a2/retry
Authorization: Bearer <测试令牌>
Content-Type: application/json
Idempotency-Key: 6f79bc32-33b1-413d-9a6c-e92470995004
X-Expected-User-Id: user-a

{"inputVersion":1,"expectedStateVersion":7}

HTTP/1.1 202 Accepted
Cache-Control: private, no-store
Location: /api/v1/intake-jobs/job-a2
Content-Type: application/json

{"data":{"jobId":"job-a2","batchId":"batch-a2","executionMode":"FILE_CHECK","inputVersion":1,"stateVersion":8,"status":"QUEUED","createdAt":"2026-12-03T04:05:01.000Z","updatedAt":"2026-12-03T04:05:10.123Z","completedAt":null,"attachmentIds":["att-a1","att-a2"],"attempts":0,"maxAttempts":3,"pollAfterMs":2000,"canRetry":false,"result":null,"error":null}}
```

### 11.11 建批响应丢失后按操作回读

```http
GET /api/v1/operations/6f79bc32-33b1-413d-9a6c-e92470995003
Authorization: Bearer <测试令牌>
X-Expected-User-Id: user-a

HTTP/1.1 200 OK
Cache-Control: private, no-store
Content-Type: application/json

{"data":{"operationId":"6f79bc32-33b1-413d-9a6c-e92470995003","kind":"CREATE_INTAKE","state":"COMMITTED","nextAction":null,"result":{"resourceType":"INTAKE_JOB","resourceId":"job-a1","path":"/api/v1/intake-jobs/job-a1"}}}
```

### 11.12 失败与重放补充

job-a2 的失败状态经详情返回 200。旧版本提交重试返回 409；原重试键已被受理时重放 200，回读同一 jobId。以下是两个独立响应的数据。

```json
{"data":{"jobId":"job-a2","batchId":"batch-a2","executionMode":"FILE_CHECK","inputVersion":1,"stateVersion":7,"status":"FAILED","createdAt":"2026-12-03T04:05:01.000Z","updatedAt":"2026-12-03T04:05:06.120Z","completedAt":null,"attachmentIds":["att-a1","att-a2"],"attempts":3,"maxAttempts":3,"pollAfterMs":null,"canRetry":true,"result":null,"error":{"code":"WORKER_INTERRUPTED","message":"处理暂时中断，可重试。"}}}
```

```json
{"error":{"code":"JOB_STATE_CHANGED","message":"任务已更新，请刷新后重试。","requestId":"req-demo-1"}}
```

同一上传键在活跃租约、租约到期和已提交三种情况下可分别得到以下回读。已核对同负载的上传 POST 若返回 202，响应体同 WAIT，并提供 Location 与 Retry-After。并发限流先触发时可返回 429。

```http
GET /api/v1/operations/6f79bc32-33b1-413d-9a6c-e92470995001
Authorization: Bearer <测试令牌>
X-Expected-User-Id: user-a

HTTP/1.1 200 OK
Cache-Control: private, no-store
Retry-After: 4
Content-Type: application/json

{"data":{"operationId":"6f79bc32-33b1-413d-9a6c-e92470995001","kind":"UPLOAD_ATTACHMENT","state":"STAGING","nextAction":"WAIT","result":null}}
```

```http
GET /api/v1/operations/6f79bc32-33b1-413d-9a6c-e92470995001
Authorization: Bearer <测试令牌>
X-Expected-User-Id: user-a

HTTP/1.1 200 OK
Cache-Control: private, no-store
Content-Type: application/json

{"data":{"operationId":"6f79bc32-33b1-413d-9a6c-e92470995001","kind":"UPLOAD_ATTACHMENT","state":"STAGING","nextAction":"RESEND_SAME_FILE","result":null}}
```

```http
GET /api/v1/operations/6f79bc32-33b1-413d-9a6c-e92470995001
Authorization: Bearer <测试令牌>
X-Expected-User-Id: user-a

HTTP/1.1 200 OK
Cache-Control: private, no-store
Content-Type: application/json

{"data":{"operationId":"6f79bc32-33b1-413d-9a6c-e92470995001","kind":"UPLOAD_ATTACHMENT","state":"COMMITTED","nextAction":null,"result":{"resourceType":"ATTACHMENT","resourceId":"att-a1","path":"/api/v1/attachments/att-a1/content"}}}
```

手动重试成功的回执仍用 INTAKE_JOB：

```json
{"data":{"operationId":"6f79bc32-33b1-413d-9a6c-e92470995004","kind":"RETRY_INTAKE","state":"COMMITTED","nextAction":null,"result":{"resourceType":"INTAKE_JOB","resourceId":"job-a2","path":"/api/v1/intake-jobs/job-a2"}}}
```

以下是三个故意无效的回执负例，均应被 OpenAPI、DTO 和客户端边界拒绝。它们不会作为成功示例收录。

```text
{"data":{"operationId":"6f79bc32-33b1-413d-9a6c-e92470995003","kind":"UPLOAD_ATTACHMENT","state":"COMMITTED","nextAction":null,"result":{"resourceType":"INTAKE_JOB","resourceId":"job-a1","path":"/api/v1/intake-jobs/job-a1"}}}
```

```text
{"data":{"operationId":"6f79bc32-33b1-413d-9a6c-e92470995003","kind":"CREATE_INTAKE","state":"COMMITTED","nextAction":null,"result":{"resourceType":"ATTACHMENT","resourceId":"att-a1","path":"/api/v1/attachments/att-a1/content"}}}
```

```text
{"data":{"operationId":"6f79bc32-33b1-413d-9a6c-e92470995003","kind":"RETRY_INTAKE","state":"COMMITTED","nextAction":null,"result":{"resourceType":"ATTACHMENT","resourceId":"att-a1","path":"/api/v1/attachments/att-a1/content"}}}
```

### 11.13 本轮验证

- V1.0 三份原件逐字节比对一致。V1.1 保持 11 项方法与路径，正文、OpenAPI 和 DTO 规则已核对。
- OpenAPI 通过官方 3.1 元 Schema 校验。138 项样例和参数通过结构校验，19 个合法 DTO 例子经 TypeScript strict 类型检查，三个回执错配负例在 OpenAPI 与 DTO 中均被拒绝。
- Mermaid 时序图通过语法解析。含拟议 stateVersion 的 W2 七表增量仅在临时 Prisma 文件上通过静态 validate。
- A12–A18 的实际容量、等待中止、迟到响应、账号切换、稳定字节和事务并发检查留双端联调执行。没有修改实际 Schema，也没有连接业务数据库。
