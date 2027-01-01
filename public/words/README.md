# 图词岛正式图片目录

`npm run build` 自动将 `user-images/` 中的原始 JPG/JPEG、PNG、WebP 配图转换为长边不超过 500 px 的 WebP，放入 `generated/`，并生成 `manifest.json`。不会改动或删除原图。

通常请在本地「管理单词」中更换原图，或将文件按词库 ID 命名后放入 `user-images/`（例如 `animal-lion.png`）。也可在本目录直接放入 `animal-lion.webp` 等同名静态图片作为覆盖资源。两处都有同一 ID 时，优先使用本目录的文件；同目录内优先 WebP、PNG、JPG、JPEG。不要手工编辑 `generated/` 或 `manifest.json`，它们会由构建重新生成。

详见项目根目录 README。公开站点只能读取这些静态资源，不能上传或删除公共图片。
