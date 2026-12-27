# 双商店发布操作手册

仓库推送完成后（https://github.com/moyang2024/mdmo ），发布分两部分：
**Marketplace 可以用命令行完成**（需要你的 PAT），**CWS 必须在网页控制台手工上传**（材料已备齐）。

---

## 一、VSCode Marketplace（Trusted Publishing 联合身份，无需 PAT）

> 2026-12 起 Azure DevOps 全局 PAT 已停用，官方推荐改用 Trusted Publishing（OIDC）。
> 本仓库已配好 `.github/workflows/publish.yml`（vsce ≥ 4.0 + Node 22）。

### 准备（一次性，约 5 分钟，全部在网页完成）

1. 访问 https://marketplace.visualstudio.com/manage 用 GitHub 账号（moyang2024）登录
2. Create publisher → **ID 必须是 `moyang`**（与包内标识一致）
3. 在发布者页左侧选 **Trusted Publishing** → 展开 **Create**，填：
   - Policy name：`Release workflow`（任意）
   - Repository owner：`moyang2024`
   - Repository：`mdmo`
   - Workflow：`publish.yml`
   - Environment：留空
   - 点 Create 即可，**不需要任何令牌**

### 发布（二选一）

**自动（推荐）**：仓库推到 GitHub 后，Actions → publish-vscode → Run workflow
（默认勾选 Pre-Release；跑完在 Marketplace 显示为预览通道）

**手动备选**：Marketplace 管理页 → 发布者 moyang → 直接上传
`releases/mdmo-vscode-v<版本>-pre.vsix`（网页登录即可，无需令牌；适合首次发布或 workflow 报错时兜底）

### 转正（beta 结束后）

- Run workflow 时**取消勾选 Pre-Release** 即可
- 仓库侧同步：`scripts/pack-vscode.mjs` 调用处与 `package.json` 的 `package` 脚本去掉 `--pre-release` 参数（版本递增，如 1.0.2）

---

## 二、Chrome Web Store（网页控制台手工操作）

### 准备（一次性）

1. https://chrome.google.com/webstore/devconsole 用 Google 账号注册开发者，一次性 $5 注册费
2. 隐私政策 URL（填 listing 的 Privacy policy 栏）：
   https://github.com/moyang2024/mdmo/blob/main/store/privacy-policy.md

### 上传清单

| 步骤 | 内容 | 来源 |
|---|---|---|
| 1. Upload | 上传 zip 包 | `releases/mdmo-chrome-v1.0.1.zip` |
| 2. Store listing | 描述 | `store/chrome-description.md`（短描述+详细描述逐栏粘贴） |
| | 图标 | `branding/store/icon-1024.png` |
| | 截图 | `store/screenshots/`（1280×800，已生成：明/暗 × Chrome/VSCode 四张） |
| | 小宣传图 440×280 | `branding/store/promo-440x280.png`（SVG 母版同目录） |
| 3. Privacy tab | 隐私政策 URL | 上面第 2 步的 GitHub 链接 |
| | Single purpose | `本地 Markdown 文件的阅读渲染`（见 review-notes） |
| | 权限说明 | file access 与 storage 的用途逐条照抄 `store/review-notes.md` |
| 4. Distribution | 可见性 | Public |
| 5. Review notes | 审核备注 | `store/review-notes.md` 全文粘贴 |
| 6. Submit | 提交审核 | 首次审核通常 1–3 天（含 file access 权限会人工审） |

### 转正（beta 结束后）

- `packages/chrome/public/manifest.json`：版本号 `1.0.0-beta` 不合法（只允许数字+点）——已是 `1.0.1`，直接递增 `1.0.2` 即可
- `pnpm release` → 新 zip → 控制台「提交新版本」

---

## 当前版本状态

| 项 | VSCode | Chrome |
|---|---|---|
| 版本 | 1.0.1 | 1.0.1 |
| 通道 | Pre-Release | 正式 |
| 产物 | `releases/mdmo-vscode-v1.0.1-pre.vsix` | `releases/mdmo-chrome-v1.0.1.zip` |
| 标识符 | moyang.mdmo | 墨阳 · Markdown |
