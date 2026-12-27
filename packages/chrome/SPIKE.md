# Chrome spike 实测结论

ROUTE=INLINE

- Chrome 版本：159.0.8154.113（Windows 10）
- 日期：2026-12-27
- 方法：临时隔离 profile + `--load-extension`（禁用 DisableLoadExtensionCommandLineSwitch）+ CDP `--remote-debugging-port` 观测 target 列表
- 证据：`file:///...samples/spike.md` 以 page target 存在（标题 spike.md），无任何下载产物（临时 profile 与用户 Downloads 目录均已检查）→ **Chrome 对本地 .md 内联显示，不触发下载**
- 已知保留：内容脚本注入未验证（CDP 标题仍为 spike.md——「允许访问文件网址」默认关闭，命令行加载的 unpacked 扩展不自动开）。注入验证按计划归 Task 10 Step 5 手动清单（引导开启开关后确认）。
- 结论含义：INLINE → Task 10/11 按计划 content script 主路线执行。
