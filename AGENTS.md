# Shared packages

## 共享文档只读本地副本

遇到 https://github.com/BuildAIWorld/docs 及其文件、目录链接，直接读本机 docs，不请求 GitHub 网页、API 或远程 raw 文件，不要自动 clone、fetch、pull。以下路径从仓库根计算，不从当前文件或 shell 子目录计算。

从 packages 仓根向上一级再进入 docs/。 文档根为 ../docs，先定位 ../docs/README.md。

- 仓库首页读取文档根 README.md。去掉链接中的 /blob/main/、/tree/main/ 或 /raw/main/，把余下的相对路径接到文档根。目录读其 README.md。查询参数不属于路径，# 后是标题锚点。URL 解码后不得越出文档根。
- 例如 https://github.com/BuildAIWorld/docs/blob/main/development/packages/README.md#pkg-0001-公共分发 对应 ../docs/development/packages/README.md，在文件内找 PKG-0001。main 引用以本地工作树为准，包括尚未提交的修订。
- 固定提交、标签或特定分支使用本地 git -C <文档根> show <版本>:<相对路径>，不要切换共享工作树。缺少检出、版本或文件时说明缺失的本地路径并询问，不要自行改读远程或替换版本。公共包的独立安装、构建和测试不依赖私有文档。

Read README.md and the guides for the target module. Inspect working and staged changes before editing. Preserve other contributors' work. In the BuildAIWorld workspace, follow the parent AGENTS.md, agree on requirements and new directories before implementation, and keep design and verification in the shared docs checkout.

Keep protocol independent of game-core. Neither package may import chain SDKs, wallets, application code, UI libraries or services. Run npm ci, npm test and git diff --check before delivery. Publishing and pushing require explicit authorization. Never commit credentials or local data.

## 业务 SDK 与素材发布顺序

遵循[同仓分发规则](../docs/requirements/technical/resource-packs.md#业务-sdk-分发)。packages 只管理 protocol、game-core 等公共基础库。blockchain/<链> 与 assets 各自维护实现及对外 SDK，分别锁定内容或合约版本、SDK 版本与兼容范围。禁止向基础库或应用搬运业务实现。

合约先更新 docs 并确认，再改合约、测试、部署上链并发布 GitHub 版本，核对两者一致后才改 SDK。

素材需求或格式变更先更新 docs 并确认。制作后校验授权、规范和摘要，预览最终字节、验收并发布版本化内容，保留可回退版本。兼容的动态纯数据只切换已审核清单，禁止执行投稿代码。内置模型、纹理代码或接口变化再更新 assets SDK，禁止将私人原件和组织投稿打入 npm。

两类 SDK 均须独立构建、测试、审包并在空项目验证安装及类型。经授权由 GitHub Actions 发布到 npm，回读通过后受影响应用才能分别锁定版本、适配并回归。禁止新增兄弟源码、dist 或本地归档依赖。候选包只用于隔离验证，旧应用在迁移前保留原锁。发布、部署与推送单独授权。

## npm 自动发布

按 [OPS-0020](../docs/development/devops/README.md#ops-0020) 执行。由本仓 GitHub Actions 的 [publish.yml](.github/workflows/publish.yml) 发布。`@myaiworld/protocol` 用 `protocol-vX.Y.Z`，`@myaiworld/game-core` 用 `game-core-vX.Y.Z`。若同时升级，先发布并回读 Protocol，再演练和发布锁定该版本的 Game Core。

1. 手动更新公开包版本，验证测试、导出及隔离安装。将改动经授权推送到 main，普通推送与 PR 不会发布 npm。
2. 在 main 手动运行 `publish.yml`，将完整标签名填入 `candidate` 做只读演练。确认 CI、演练和待发布提交一致。演练不会发布。
3. 逐包、逐版本取得明确发布授权后，由管理员在已验证的 main 提交上创建并推送对应受保护标签。禁止移动或删除标签。仅 GitHub 托管的发布作业通过 npm Trusted Publishing（OIDC）发布已校验的归档并生成来源证明，禁止本地直接发版或使用长期 npm 令牌。
4. 等待 `verify` 从公共注册表回读，核对精确版本、SHA-512 和独立安装结果。相同版本且摘要一致仅复验，摘要冲突立即停止。超时先核实 npm 状态，禁止盲目重发。通过后才可升级消费端，发包不自动部署应用。
