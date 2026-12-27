# 双商店发布操作手册

仓库推送完成后（https://github.com/moyang2024/mdmo ），发布分两部分：
**Marketplace 可以用命令行完成**（需要你的 PAT），**CWS 必须在网页控制台手工上传**（材料已备齐）。

---

## 一、VSCode Marketplace（命令行，需你提供 PAT）

### 准备（一次性，约 5 分钟）

1. 访问 https://dev.azure.com/ 用 GitHub 账号（moyang2024）登录
2. 创建组织（任意名，如 `moyang`）
3. 右上角头像 → Personal access tokens → New Token：
   - Organization：All accessible organizations
   - Scopes：勾选 **Custom defined → Marketplace → Manage**
4. 生成的 PAT 复制保存（只显示一次）
5. 创建发布者：https://marketplace.visualstudio.com/manage → Create publisher → **ID 必须是 `moyang`**（与包内标识一致）

### 发布（在仓库目录的终端执行）

```bash
pnpm --filter mdmo exec vsce login moyang     # 粘贴上面生成的 PAT
pnpm --filter mdmo package                    # 出 releases/mdmo-vscode-v1.0.1-pre.vsix
pnpm --filter mdmo exec vsce publish          # 或 vsce publish -p <PAT> 一条完成
```

发布后 Marketplace 会显示为 **Pre-Release** 通道（包带 `--pre-release` 标记）。

### 转正（beta 结束后）

- `packages/vscode/package.json`：出包链路去掉 `--pre-release` 参数（版本可递增 1.0.2）
- `scripts/pack-vscode.mjs` 调用处去掉 `--pre-release` 参数
- `pnpm --filter mdmo package && pnpm --filter mdmo exec vsce publish`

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
