# SPIKE：实测 Chrome 打开本地 .md 的行为

> 结论待填：本文件先建骨架，实测（chrome://extensions 加载 spike 插件 → 打开 samples/spike.md）完成后由用户/controller 填写。

## 结论

- `ROUTE=`（待实测填写）
- Chrome 版本：（待实测填写）
- 日期：2026-12-27

## 路线含义

- **`ROUTE=INLINE`** — Chrome 对本地 .md 内联显示（content script 生效：页面变绿且标题变为 `mdmo-spike-hit`）→ 主路线（Chrome 接管渲染）成立，Task 10/11 按计划执行。
- **`ROUTE=DOWNLOAD`** — Chrome 对本地 .md 直接触发下载（content script 无法注入）→ 主路线不成立，**停下，回报重修计划**。

## 实测步骤（供执行者参考）

1. `chrome://extensions` 开启开发者模式 → 加载已解压的扩展程序：`packages/chrome/spike`。
2. 在该扩展详情页开启「允许访问文件网址」。
3. 打开 `samples/spike.md` 的 `file://` 绝对路径。
4. 判定：页面变绿且标题变更 → `ROUTE=INLINE`；触发下载 → `ROUTE=DOWNLOAD`。
