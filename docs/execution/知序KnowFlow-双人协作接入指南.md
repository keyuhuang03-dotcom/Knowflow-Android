# 知序 KnowFlow 双人协作接入指南

适用对象为项目负责人和 Android 客户端负责人。参赛开发从 [新 KnowFlow 私有仓库](https://github.com/keyuhuang03-dotcom/knowflow) 的 `develop/competition` 开始。仓库的协作规范、Agent 规则、PR 模板与 Web/后端 CI 已随 [PR #1](https://github.com/keyuhuang03-dotcom/knowflow/pull/1) 合入；一期维护候选与二期实验按独立任务审查接入。

技术路线采用 C 方案。Web 二期复用现有 Next.js，Android 使用 React + Vite + Capacitor，两端通过 API 共用 Prisma / SQLite 后端及独立 Worker。首个知识包聚焦高数极限的 7 个节点。团队分工文档中较早的 Android 选型预研表述，以后来确认的 Capacitor 路线为准；首周仍验证相机、权限、本地暂存、弱网和真机安装。

## 1. 两人检出同一份代码

项目负责人在 GitHub 核对组员已接受私有仓库邀请并具备推送功能分支的权限。两人分别用自己的 GitHub 账号检出。在 macOS 项目负责人的电脑上，可将仓库放在「05 项目代码」；组员在自己选定的开发目录执行相同命令。

```sh
git clone --branch develop/competition https://github.com/keyuhuang03-dotcom/knowflow.git
cd knowflow
git remote -v
git status -sb
git log -1 --oneline
```

核对 `origin` 指向新 `knowflow`，当前分支为 `develop/competition`，工作区干净。先读根目录的 `README.md`、`CONTRIBUTING.md` 和 `AGENTS.md`；改动 Web/后端前也要读 `app/AGENTS.md`。后续更新集成分支时，在干净工作区切回该分支执行 `git pull --ff-only`。本地已有旧仓库或未提交改动时，使用新的检出目录。

## 2. 首周并行开工

| 负责人 | 开发入口 | 首次交付 |
| --- | --- | --- |
| 项目负责人，每周 20 小时 | 现有 `app/`，负责产品、共享后端、数据库、AI、三层知识体系和 Web 二期 | 启动一期基线，给出首批 API 样例，提交极限 7 节点三层模型初稿 |
| Android 客户端负责人，每周 20–30 小时 | 从 `feat/android-foundation` 建立拟定目录 `apps/mobile/`，负责移动端架构、原生能力、离线同步和 APK | 真机上演示拍照、暂存、上传和状态查询，标明桩接口或真实服务、机型和 Android 版本 |
| 双方 | 共同确认接口、鉴权、数据边界与验收口径，交叉评审 | 一次同环境联调，一次阶段演示，记录通过、失败与未验证项 |

### 项目负责人首次启动 Web 与 Worker

使用 Node.js 22。在本次新检出的仓库中，检查 `app/.env.example`，保留本机测试 SQLite 和上传路径。若已有 `.env`，先确认它指向测试环境；真实 AI 凭证留空即可验证基本工程链路。

```sh
cd app
test -f .env || cp .env.example .env
npm ci
test -e prisma/dev.db || touch prisma/dev.db
npx prisma migrate deploy
npm run db:bootstrap
npm run auth:configure
npm run dev
```

另开终端进入同一仓库的 `app/`，运行 `npm run worker`。用启动日志给出的地址打开页面，确认登录保护与测试账号登录，记录检出 SHA、Web/Worker 启动结果。真机联调用双方约定的测试地址与账号，核对网络可达性、请求来源和登录态。所有测试写入隔离库及测试附件目录；生产数据、密钥、真实照片和备份不得提交。迁移变更先协商，测试全新库及脱敏旧库副本，禁止在已有数据库上使用 reset 或演示 seed。

### Android 负责人首次开工

在 `feat/android-foundation` 创建 React + Vite + TypeScript 工程并接入 Capacitor Android。用 Android Studio 配置构建环境，记录实际采用的 JDK、SDK、插件版本、构建入口和真机型号。首个 PR 带依赖锁文件及可复现的安装、构建说明。先完成设备安装、相机权限与样例照片本地暂存；后端接口未就绪时，使用与双方约定格式一致的模拟响应。Android 通过 API 访问服务端数据，设备侧草稿和缓存由客户端负责。

## 3. 第一次接口联调

双方先确认登录、文件上传与任务状态查询三类契约，再实现。每个接口共同记录路径与方法、鉴权、请求与响应样例、失败返回、状态枚举、客户端重试及稳定记录编号。明确哪些接口沿用一期，哪些需要新增或适配；确认后的契约作为两端共同依据。兼容性、公共类型或迁移变化先在 Issue 讨论，由双方确认后随相关 PR 更新。

联调按「能安装、能登录 → 能拍照、断网能暂存 → 联网补传、查询处理状态」推进。用样例照片，验证拒绝权限、断网、重启后草稿仍可找回、同一记录重复补传等场景。用模拟响应通过的场景与已接入真实测试后端的场景分别记录。首周同时对照一条错题关联案例，核对标准知识骨架、个人学习资产和个人关联，避免两端各自解释字段和数据归属。

## 4. 第一次 Issue、提交和 PR

1. 双方先确认 Issue 中的负责人、范围、验收条件及跨端依赖。
2. 从最新 `develop/competition` 建短分支，例如 `feat/android-foundation`、`feat/shared-api` 或 `docs/api-contract`。Agent 使用同一流程，先确认范围并遵循仓库规则。
3. 提交用 Conventional Commits，例如 `feat(android): add capture foundation`。按范围运行检查；Web/后端可在 `app/` 执行 `npm run lint`、`npm run typecheck`、`npm test` 和 `npm run build -- --webpack`。Android 提供实际构建与真机记录。
4. 推送短分支并发 PR，目标选 `develop/competition`，写 `Refs #编号`，填写变更、实际验证、未验证项、契约与迁移影响。由另一位成员评审，至少一人批准、CI 通过、讨论解决后按规范合并；日常短分支优先 squash。
5. 合并后在集成分支复验，确认通过再关闭 Issue。稳定阶段版本另发 PR 至 `main`；两条长期分支禁止直接推送。Android CI 随工程入库另行接入，部署或分发 APK 按各自验收流程进行。

## 5. 接入完成的判断

双方都能独立检出并确认当前分支。项目负责人留有测试 Web/Worker 与首批接口样例；Android 负责人留有真机安装和采集验证记录。双方完成一次交叉评审，能说明当前联调使用的是桩服务还是真实测试环境，以及下一次接入要解决的问题。

## 依据

- [知序 KnowFlow 项目计划书 V1.3](../plan/%E7%9F%A5%E5%BA%8FKnowFlow-%E9%A1%B9%E7%9B%AE%E8%AE%A1%E5%88%92%E4%B9%A6-v1.3.docx)
- [知序 KnowFlow 参赛开发流程与团队协作方案 v1.0（本地参考，未上传）
- [仓库协作规范](https://github.com/keyuhuang03-dotcom/knowflow/blob/develop/competition/CONTRIBUTING.md)
