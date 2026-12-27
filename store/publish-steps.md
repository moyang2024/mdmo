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

### 发布（打 tag 自动触发，均为正式版）

```bash
git tag v<版本> && git push origin v<版本>
```

推 tag 后 Action（`.github/workflows/publish.yml`）自动完成：

1. 校验 tag 与 `packages/vscode/package.json` 版本一致（不一致直接失败提醒）
2. `pnpm release` 打包 VSIX + Chrome zip
3. `vsce publish --oidc` 发 Marketplace 正式版（发布的即 GitHub 附件同一文件）
4. 建 GitHub Release：标题带版本号，正文取 `store/github-release-v<版本>.md`（不存在则指向 CHANGELOG），附件为两件产物

日常推送（不打 tag）不会触发发布；workflow 失败可在 Actions 页直接重跑该 tag。

**手动兜底**：Marketplace 管理页 → 发布者 moyang → 直接上传
`releases/mdmo-vscode-v<版本>.vsix`（网页登录即可，无需令牌）

---

## 二、Chrome Web Store（网页控制台手工操作）

### 准备（一次性）

1. https://chrome.google.com/webstore/devconsole 用 Google 账号注册开发者，一次性 $5 注册费
2. 隐私政策 URL（填 listing 的 Privacy policy 栏）：
   https://github.com/moyang2024/mdmo/blob/main/store/privacy-policy.md

### 上传清单

| 步骤 | 内容 | 来源 |
|---|---|---|
| 1. Upload | 上传 zip 包 | `releases/mdmo-chrome-v1.0.2.zip` |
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

### 更新版本（后续迭代）

- 递增 `packages/chrome/public/manifest.json` 的版本号（只允许数字+点）
- `pnpm release` → 新 zip → 控制台「提交新版本」

---

## 当前版本状态

| 项 | VSCode | Chrome |
|---|---|---|
| 版本 | 1.0.2 | 1.0.2 |
| 通道 | 正式 | 正式 |
| 产物 | `releases/mdmo-vscode-v1.0.2.vsix` | `releases/mdmo-chrome-v1.0.2.zip` |
| 线上 | [moyang.mdmo](https://marketplace.visualstudio.com/items?itemName=moyang.mdmo)（1.0.1 为预览通道残留） | 未上架（待 CWS 审核） |
