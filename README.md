# 知序 KnowFlow Android

知序是一款围绕个人知识体系组织错题、笔记、练习与复习资料的学习工具。本仓库负责 Android 客户端，采用 **React + TypeScript + Vite + Capacitor**，通过共享后端访问学习数据；后端独立维护于 [knowflow](https://github.com/keyuhuang03-dotcom/knowflow)。

当前以 Android 为开发重点，Web 二期暂缓。产品与 Android 由黄柯语负责，共享后端由杨锦飞（飞飞）负责，接口评审、联调和验收由双方共同完成。

## 当前状态

| 内容 | 状态与边界 |
| --- | --- |
| Android 客户端 | 已有 W1 登录与会话恢复、拍照/相册、本地图片保存、上传、处理状态、详情及公式渲染基础代码；历史验证见 [W1 报告](docs/W1-验收报告.md)，不代表当前环境已复测通过 |
| W2 工程准备 | 已有候选契约、合成样例、静态检查与本地 Mock；真实共享服务、真机 HTTPS、恢复及权限需要按用例分别验收 |
| 正式开发计划 | 项目计划书 V1.3 保持冻结；双人任务以 V1.4.1 执行手册为主，具体工时与缺口按新版记录；文档发布不等于功能已实现 |
| API 与数据库设计 | V1.1 仍为联合签核候选，不因入库或文档合并自动生效 |
| Figma 原型 | 保存最新本地 R1 检查点；最终 frame、云端同步与封板仍待确认 |

知识库、七节点图谱、文档编辑、资料刷题、批改、快照及复习单等以 [正式 PRD 修订 18](docs/product/知序KnowFlow-PRD-V2.0-正式版.md) 和 [任务总表](docs/execution/知序KnowFlow-W1-W7双人任务与交付物总表.md) 为交付依据，不能仅凭文档或原型判断已完成。

## 开发基线与文档

日常开发基线为 `develop`，`main` 为独立分支，不能假定两者内容一致。从最新 `develop` 创建任务分支，通过 PR 评审和验收后合入，禁止将待签核设计或 Mock 结果写成真实服务通过。

- [全部当前文档](docs/README.md)
- [冻结计划书 Word](docs/plan/知序KnowFlow-项目计划书-v1.3.docx) · [对应 PDF](docs/plan/知序KnowFlow-项目计划书-v1.3.pdf)
- [团队协作方案 V1.3](docs/execution/知序KnowFlow-参赛开发流程与团队协作方案-v1.3.md)
- [V1.4.1 任务手册 Word](docs/execution/知序KnowFlow-W1-W7双人任务与交付物总表-V1.4.1-word.docx) · [PDF打印版](docs/execution/知序KnowFlow-W1-W7双人任务与交付物总表-V1.4.1（打印版）.pdf) · [勘误记录](docs/execution/知序KnowFlow-W1-W7执行手册-V1.4.1-勘误记录.md)
- [W1–W7 任务与交付物](docs/execution/知序KnowFlow-W1-W7双人任务与交付物总表.md) · [联合验收清单](docs/execution/知序KnowFlow-W1-W7联合验收检查清单.md)
- [Figma—PRD—任务映射](docs/execution/KnowFlow-Figma-PRD-开发任务映射表.md) · [修改摘要与待确认事项](docs/execution/修改摘要与剩余风险.md)
- [工程接入指南](docs/execution/知序KnowFlow-双人协作接入指南.md) · [W2 模型与 API 候选](docs/w2-design/README.md)

规划投入为每周 20h＋25h，W2–W7 共 270 人时（正式任务 226h、缓冲 44h）。保留 **2027 年 1 月 13 日冻结、1 月 15 日提交**目标。旧文档版本留在本地，仓库只维护当前交付；既有 W1 报告作为历史证据保留。

## 本地启动

准备 Git、npm，以及满足当前 Vite/Capacitor 依赖要求的 Node.js。依赖版本以 `package-lock.json` 为准；Android 构建另需 Android Studio、对应 JDK 和 Android SDK。

```sh
git clone https://github.com/keyuhuang03-dotcom/Knowflow-Android.git
cd Knowflow-Android
git switch develop
npm ci
npm run dev
```

浏览器调试可以检查页面和部分网络行为；相机、私有文件及原生请求等能力必须在 Android 环境验证。

### 当前客户端的后端配置

现有 W1 客户端在 [`src/lib/api.ts`](src/lib/api.ts) 中使用：

- `API_BASE_URL = 'http://10.0.2.2:3000'`：Android 模拟器访问宿主机服务的调试地址。
- `API_ORIGIN = 'http://localhost:3000'`：需与对应后端允许的 Origin 配置一致。

当前登录仍沿用 Cookie 链路；代码尚不能因 W2 文档存在而视为已经接入 `/api/v1` Bearer 契约。这里没有已经接好的 `VITE_API_BASE_URL` 环境变量入口，不能仅创建 `.env` 就假定地址已切换。真机不应直接使用模拟器地址；接手时核对实际服务地址、证书和认证方式，并在对应任务中落实配置。

`capacitor.config.ts` 的应用 ID 为 `com.knowflow.app`，本地前端资源目录为 `dist`。现有配置允许调试混合内容，正式环境须按验收要求使用 HTTPS。

## 检查与 Android 打包

当前 `package.json` 提供：

```sh
npm run lint    # Oxlint
npm run build   # TypeScript 项目检查 + Vite 构建
npm run preview # 预览已构建的 Web 资源
```

更新 Android 包内的前端资源并打开原生工程：

```sh
npm run build
npx cap sync android
npx cap open android
```

在 Android Studio 中选择设备并运行或构建 APK。当前原生工程配置为 `minSdkVersion = 24`、`compileSdkVersion = 36`、`targetSdkVersion = 36`，以 [`android/variables.gradle`](android/variables.gradle) 为准；应用版本配置见 [`android/app/build.gradle`](android/app/build.gradle)。实际构建、签名、安装和设备结果应随交付记录，README 不替代构建或真机证据。

## W2 模拟联调与验收

[`w2/`](w2/) 是独立的 Python 联调工具，不是 Android UI，也不是真实共享后端。准备 Python 3.10+，在仓库根目录执行：

```sh
python3 -m venv w2/.venv
. w2/.venv/bin/activate
python3 -m pip install -r w2/requirements.txt
python3 w2/contract.py
python3 w2/test_contract.py
python3 w2/run_acceptance.py
```

需要交互调试时启动 Mock：

```sh
W2_PORT=18765 w2/start.sh
# 另一个终端检查服务
w2/health.sh
```

Mock 使用合成账号与夹具，只绑定本机回环地址，结果标记为 `FIXTURE`，重启后不保留业务状态；它不调用真实 AI，不证明上传持久化、Worker、数据库事务或真机链路通过。当前客户端的 W1 API 与该候选 Mock 也不能直接视为已互通。

完整参数、浏览器验证和真实隔离后端接入方式见 [W2 使用说明](w2/README.md)，逐项证据填写 [W2 验收矩阵](w2/acceptance.md)。真实权限、幂等、密钥保护从基础开发阶段实施，W6 承担完整系统回归。

## 目录

```text
src/                 客户端页面、组件、API 与样式
android/             Capacitor Android 原生工程
capacitor.config.ts  应用与原生插件配置
docs/
  plan/              冻结 V1.3 Word / PDF
  execution/         当前协作、任务、验收及映射
  product/           正式 PRD 与需求追溯
  prototype/         最新本地原型与原有验收记录
  w2-design/         V1.1 技术候选、OpenAPI 与 DTO
w2/                  静态检查、Mock 和联调探针
```

提交前记录任务编号、相关需求、实际验证和剩余阻断。不得提交凭证、服务端密钥、真实学习资料或本地数据库；APK、服务提交、契约版本和设备结果需在对应验收记录中可定位。跨端范围、最终原型和契约签核等待确认事项以当前文档为准。
