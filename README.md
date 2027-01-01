# 图词岛 · Picture Words

一个面向移动设备的看图学英语单词应用。提供图片联想、英语发音、例句朗读、分类学习、学习标记、本地进度保存和本地自定义图片管理。

## 本地运行

```bash
pnpm install --frozen-lockfile
npm run dev
```

打开终端显示的 localhost 地址。也可使用 `npm install`，然后执行 `npm run dev`。

## 图库更新（给网站管理者）

1. 在本地开发网页右上角「管理单词」上传 JPG、PNG 或 WebP（5 MB 以内）。仅在本机 localhost 开发页面提供上传、恢复默认功能。
2. 或直接将配图按 `src/words.ts` 的 `id` 命名，放进 `user-images/`，例如 `apple.jpg`、`animal-lion.png`、`nature-forest.webp`。不要只看展示单词，必须使用对应 ID。
3. 推荐原图为 500 × 500 正方形。现有原始文件保留不变，构建时自动优化为最长边不超过 500 px 的 WebP，不裁剪、不拉伸、不放大较小图片。
4. 可另在 `public/words/` 中放入同 ID 的 JPG/JPEG、PNG、WebP，作为网站发布图片的手动覆盖；编译时优先选择该目录的文件。同目录优先 WebP、PNG、JPG、JPEG。同一 ID 多个文件、无法匹配或读取的文件会记录在报告。不要编辑 `public/words/generated/` 或 `manifest.json`。
5. 执行 `npm run prepare:images` 检查图片构建结果，在根目录查看 `image-build-report.json`（含缺图 ID、重复、错误及实际压缩体积）。
6. 提交原图或覆盖文件至 GitHub。Vercel 构建时会自动生成静态配图与索引；访客只能浏览，无法改写公共图片。没有配图或图片加载失败时自动显示原有 Emoji。

## 构建及验证生产版本

```bash
npm run build
npm run preview
```

输出目录：`dist`。Vercel 设置：Vite 框架、仓库根目录、构建命令 `npm run build`、输出目录 `dist`。使用支持当前 Vite 的 Node.js 版本（推荐 Node.js 22.12+ 或 24）。生产预览包含优化图片（`/words/generated/`）及 `/words/manifest.json`，不提供本地上传 API。每次更新图片会生成包含内容哈希的新 URL，避免旧缓存覆盖新图。

生产版本支持 PWA，可从手机浏览器添加到主屏幕。学习记录仍保存在该浏览器的 `localStorage` 中，并不会影响其他访客；更换设备或域名不会自动同步进度。

## 添加单词

编辑 `src/words.ts`，按现有结构添加唯一 `id` 的单词。保存原图、构建、预览、再发布；不需要逐个修改图片路径。

## 后续路线

- 增加测验、错题本和间隔复习
- 继续补齐原创或获授权的单词插图
- 接入云端账号与跨设备同步
- 使用 Capacitor 打包为 Android/iOS 应用
