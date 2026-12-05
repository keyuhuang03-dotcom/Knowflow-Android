# KnowFlow W2 本地联调

针对 V1.1 联合签核候选版。Python 3.10+。在仓库根目录执行。

```sh
python3 -m venv w2/.venv
. w2/.venv/bin/activate
python3 -m pip install -r w2/requirements.txt
python3 w2/contract.py
python3 w2/test_contract.py
W2_PORT=18765 w2/start.sh
# 另一终端
w2/health.sh
curl --noproxy '*' -s http://127.0.0.1:18765/api/v1/auth/token -H 'Content-Type: application/json' -d '{"username":"user-a","password":"fixture-only"}'
```

可按 mock.env.example 设置 W2_PORT。两个合成用户名 user-a、user-b 共用演示口令 fixture-only。Web 登录 Origin 精确匹配启动时打印的地址，Cookie 带 Secure。Android 可先用本机 HTTP 客户端联调；真实设备 HTTPS、原生安全存储及 Cookie 浏览器策略另验。请求与响应字段见[候选契约索引](../docs/w2-design/README.md)。

## 场景

上传 multipart 字段 file，只接受 fixtures 中两张自制几何 PNG 的原始字节。二者无照片、用户信息或第三方题目。上传、建批和重试携小写 UUID v4 幂等键，并按契约发送预期用户头。建批首次返回 QUEUED，下一次查询读到人为设定的 FAILED，以便双端练习显式重试。所有任务为 FIXTURE。工作进程重启后清空会话、任务及回执。

启动参数 `--staging WAIT` 或 `--staging RESEND_SAME_FILE` 为 user-a 预留操作 6f79bc32-33b1-413d-9a6c-e92470995001，对应 page-1.png。以 `--fault uploadAttachment:503:UPLOAD_CAPACITY_REACHED` 注入一个已声明的异常。模拟容量、等待及失败与真实资源耗尽分别验收。

## 环境隔离

Mock 绑定 IPv4 回环地址，数据库状态只在进程内，每次启动新建私有临时附件目录，退出后正常清理。无应用数据库连接、Worker、备份、AI 调用或旧路由转发。服务只适合本机使用。模拟入口的 1 MiB 保护限值仅用于两张小夹具。真机、全格式解码、真实上传流、事务、Worker 抢占、资源硬限额及 FILE_CHECK 依照验收清单另测。

`w2/init-test-env.sh` 为后续真实接口测试生成独立空 SQLite、私有附件与同文件系统临时目录，打印配置文件路径。每次分配新目录，配置仅作后端测试接线模板。环境变量接入、迁移及启动正式服务待实现。测试库由创建者按输出路径管理。不得将正式环境配置导入脚本。

## 一期入口与权限

[清单](legacy.json) 来自参赛仓库 fab68a16941e12c307b1e7a7bfdd71d5588e6111 的 app/src/app 路由导出，覆盖 31 条 API 和 /uploads/[filename]、49 个方法。包括备份 GET/POST、原上传与旧任务入口。Mock 对全部方法默认 404，自动回放匿名、已登录 Cookie 与 Bearer。真实集成默认关闭旧业务、直接读取页面、旧静态附件目录与反代别名、/_next/image 对私有图的变换及缓存，以及备份导入导出。旧页面、图片缓存、反代和历史账号绑定在实际环境分别复测。

旧 app/scripts/mistake-worker.ts、旧队列、deploy/systemd/knowflow-backup.service 和 timer 均不随 W2 启动。真实环境须另验未绑定旧账号、过期旧 Cookie、已撤销授权及已提升目标的旧任务不产生写入。兼容账号绑定及旧记录开放范围由负责人审批。

## 验证边界

静态脚本逐项比对 57 个 TypeScript 类型的字段、字面量、引用、联合和空值、11 个方法与路径及接口表中列出的数据库实体。测试校验 OpenAPI 成功与错误样例及实际 Mock 响应。数据库七表为文档草案，约束迁移、索引性能及事务一致性需真实后端验证。各项剩余断言见[验收矩阵](acceptance.md)。stateVersion 增量、恢复预算及试测参数待双方签核。

真实后端的只读权限测试命令为 `python3 w2/test_backend.py`。默认跳过；仅在隔离实例启动后设置 W2_BACKEND_TEST_PORT，A15 另需有效的合成账号令牌 W2_SYNTHETIC_A_TOKEN。请将端口指向独立真实后端。脚本不读取项目 .env。

启动时指定 `--outcome READY` 可获得可核对页数和总字节的 FIXTURE 结果，适合同账号 Web/Android 查询演练。数据库 V1.1 的 IntakeJob 草案缺少 API 候选 stateVersion 对应列。静态检查会报告该待签核差异；数据库变更由双方决定。

### B04 双端联调

1. 从仓库根目录运行 `w2/start.sh --outcome READY`。在第二个终端运行 `python3 w2/android_example.py`。示例以 Android 的 Bearer 方式登录、按顺序上传两张 PNG、建批并撤销当前会话，输出一个 jobId。它只接受本机 FIXTURE 健康响应。
2. 在本机浏览器打开 [Web 验证入口](http://127.0.0.1:18765/w2-check)，用 `user-a` 和 `fixture-only` 登录，打开上一步的 jobId，核对页序、2 页、1620 字节及 FIXTURE 标记。再次运行示例后点击「刷新任务列表」可看到新任务。退出后用 `user-b` 核对账号隔离。该页面以同源 Cookie 工作，独立后端联调时可将 `web-check.html` 作为隔离服务同源测试静态资源挂载。
3. 用 `python3 w2/run_acceptance.py` 重跑现有静态和 Mock 测试并打印 A01—A18 的子断言状态。真实隔离后端就绪后执行 `W2_BACKEND_TEST_PORT=<端口> python3 w2/run_acceptance.py --with-backend`，加入现有三个只读探针。A15 读取环境变量 W2_SYNTHETIC_A_TOKEN。逐项完整条件见[验收矩阵](acceptance.md)。
4. Android 调试构建通过本地配置传入服务基址，形如 `https://<隔离测试域名>/api/v1`。域名、证书和预置测试凭证由隔离服务提供，登录返回的 user.id 用于 X-Expected-User-Id，令牌仅存于原生安全存储。设备上的 127.0.0.1 指向设备本身。需通过 USB 接入电脑的本地服务时，可用 `adb reverse tcp:18765 tcp:18765`，调试结束用 `adb reverse --remove tcp:18765`。上述 HTTP Mock 仅用于受控本机模拟；真机 HTTPS 需使用受信任的测试证书和匹配的域名。调试基址及凭证由 Android 负责人注入对应构建，本次未更改 APK 配置。
