# Vector123 应用官网

官网源文件位于本仓库。首页由 `src/pages/index.astro` 和 `src/pages/zh-cn/index.astro` 共用的 `Home.astro` 渲染。Astro 7 在本地将每份应用配置生成英文和简体中文详情页。浏览器不需要访问发布工具或获取凭证。

## 本地预览

使用独立安装的 Node.js 24 和 npm 11。依赖已安装时可跳过第一步。

```sh
npm ci
npm run check
npm run build
npm test
npm run preview -- --host 127.0.0.1 --port 4321
```

预览地址为 [网站入口](http://127.0.0.1:4321/) 和 [简体中文首页](http://127.0.0.1:4321/zh-cn/)。本地开发用 `npm run dev`。预览服务器运行时可执行 `PREVIEW_URL=http://127.0.0.1:4321 npm test`，同时校验两个根文件的 HTTP 响应。

## 添加或更新应用

以 [SheetRef](src/content/apps/sheetref.yaml) 为例，一款产品一份 YAML。文件名决定永久网址，已公开的文件名不要随商店标题变动。

- 在 `src/content/apps/` 中添加配置，在 `public/images/<slug>/` 中放压缩后的 WebP，路径从 `/images/` 写起。
- 分类可选 tools、visual、efficiency、puzzle、life。将 visible 设为 false 可从首页、详情、推荐和站点地图移除。
- featured 为 true 的应用按 order 从小到大排列。其他应用按 publishedAt 倒序，格式为带引号的 YYYY-MM-DD。跨平台采用已核实的首发日期，未知保留 null。未知组排在有首发日期的产品之后，组内按华为在架版本上架日 versionReleasedAt 倒序。日期相同时按文件名稳定排序。
- platforms 下只放已上架的平台。googlePlay 使用正式 applicationId，harmonyOS 使用原始 bundleName。分别维护真实名称、网址、版本和隐私政策。新版本审核期间保留在架版。版本未知填 null，官网详情页不展示版本。每条商店记录的 privacyLang 标记隐私政策原文的语言（en 或 zh-CN）。中英文详情页都在「更多应用」下方按网址去重，英文链接优先。两个平台的政策网址不同时保留两个链接并标明对应平台。
- en 和 zh 分别维护标题 name、首页短句 tagline、详情页介绍 description 和至少 4 条独立的 highlights。每条亮点包含 icon、title 和 description，图标名称见 src/lib/highlights.ts。两种语言按相同顺序介绍同一组功能。商店内的实际名称参与搜索，可与展示标题不同。平台专有名称保留原始语言。
- badges 按展示顺序写 3 个简短功能标签，第一项也显示在桌面首页卡片上。两种语言应表达相同的功能范围。离线、免费、4K 和无水印需要逐项核实适用的内容、导出模式和平台。只有一端确认的功能可在亮点或问答中注明平台。核对示例见 [验收清单](REVIEW.md)。
- faqs 由至少两组 q 和 a 组成，针对用户实际会遇到的操作或限制编写。详情页和 FAQPage 结构化数据使用同一份问答。
- screenshots.en 和 screenshots.zh 按各语言的实际展示顺序填写 src 和 alt。同一张图片可以复用路径。替代文本描述画面里的内容，组件会自动附上应用名。更换图片时一起修改 alt。
- googlePlay.usPrice 填美国区下载安装价格（美元），priceCheckedAt 填核对日期。通过包名打开 Google Play 公开详情页，使用 gl=US 和 hl=en，核对购买或安装按钮与网页 Offer 一致。只在二者一致时填写。没有核实的价格，两个字段都不填。上线前重新核对，商品价格变化时同时更新日期。内购价格、订阅价格和其他平台的价格不套用该数字。
- applicationCategory 是结构化数据用的应用类型，和站内 category 分开。没有覆盖值时按站内分类映射。不要使用 ProductivityApplication。不要把其他网站的评价合并为本站评价。
- category 会在两种语言下生成独立的分类网址，例如 /category/tools/ 和 /zh-cn/category/tools/。目录只包含可见应用。旧的 #category=tools 链接会跳到对应页面。
- 修改后构建并运行测试，核对中英文页面、商店入口和隐私链接。首次从站外访问无语言前缀的页面时，浏览器按语言偏好顺序匹配中文（`zh`）和英文（`en`），没有匹配时显示英文。中文使用 `/zh-cn/` 前缀，直接访问该路径始终显示简体中文。手动切换语言时保留当前页面，选择保存在本地存储 `vector123-language` 中，后续访问优先使用。分类写入路径，搜索词只保存在网址片段中。

## 下载渠道

[下载链接生成器](src/lib/download.ts) 的 `trackingEnabled` 默认为 true。改为 false 后重新构建，可恢复所有原始商店链接并关闭本站 GA4 统计。YAML、站内链接、隐私链接和 SEO 数据始终使用原始地址。

来源固定为官网域名 `store.vector123.com`，媒介为 `referral`。按网页语言和按钮位置生成四组标记。详情区含全部在架商店，移动端底栏沿用原来的单按钮，双平台应用优先显示 Google Play。

| 页面 | 详情区 | 移动端底栏 |
| --- | --- | --- |
| 英文 | en_detail | en_sticky |
| 简体中文 | zh_cn_detail | zh_cn_sticky |

- `utm_content` 取表中的标记。`utm_campaign` 加前缀 `official_website_`，例如 `official_website_zh_cn_sticky`。
- Google Play 使用 [referrer 编码格式](https://developer.android.com/games/playgames/user-acquisition?hl=en)。在 [Play Console 商店表现报告](https://support.google.com/googleplay/android-developer/answer/6135870) 按 UTM 来源和广告系列核对，低流量渠道可能合并到 Other。
- 华为应用市场保留鸿蒙 bundleName 直达链接，在查询串中附加 UTM 以标记链接。华为的 [Android 手工拼接规则](https://developer.huawei.com/consumer/cn/doc/AppGallery-connect-Guides/agdlink-getlink-manual-0000001117762114/) 适用另一类链接。鸿蒙端目前以本站点击为准，尚未验证华为后台能否按 UTM 归因安装。

## GA4 统计

官网使用独立的 GA4 媒体资源 Vector123 Store，网址为 `https://store.vector123.com`，衡量 ID 为 `G-XDS9F8VCDW`。请勿混用博客的数据流。

[网站布局](src/layouts/Site.astro) 只在 `CF_PAGES=1`、`CF_PAGES_BRANCH=main` 的正式构建时写入官网衡量 ID，404 页面除外。[统计脚本](src/lib/analytics.ts) 还会核对当前来源和页面规范网址的来源。开发环境、本地预览和 pages.dev 均不加载 Google 标签。不要另行注入 GTM 或第二份 gtag.js。

- 中英文共用本地存储键 `vector123-analytics`。未选择或拒绝时不加载 Google 标签。访客可在「网站隐私政策」中更改选择。撤回时停用标签并清除本站前缀为 `v123store` 的分析 Cookie。浏览器禁用本地存储时，选择仅对当前页面有效。商店链接仍包含来源参数。
- 允许统计后，每个页面加载时发送一次 `page_view`。标签配置关闭自动浏览量。官网数据流已关闭增强型衡量，避免搜索时的浏览历史更新和外链点击触发额外统计。
- 点击商店按钮时发送 `store_click`。保留原生跳转，加载失败不拦截下载。复制链接、右键菜单打开、拦截统计脚本等情况可能漏计。应用安装量以商店为准。
- GA4 的页面地址使用规范网址，来源页仅保留来源域名和协议。页面事件不附带站内搜索、网址参数或片段。正式站的 GA4 可能使用分析 Cookie。上线前核对目标地区的同意设置。当前未接入同意管理平台，已禁用 Google 信号、广告存储、广告用户数据及广告个性化。

| 事件维度 | 参数 | 值 |
| --- | --- | --- |
| 官网应用标识 | `app_slug` | YAML 文件名去掉扩展名，如 pose-camera |
| 官网应用商店 | `store_name` | google_play、appgallery |
| 官网页面语言 | `page_language` | en、zh_cn，取网页实际语言 |
| 官网下载按钮位置 | `button_position` | detail、sticky |

查看点击时，在 GA4「探索」中筛选官网数据流和事件名称 `store_click`，将应用标识放在行、商店放在列，指标选事件数。页面语言和按钮位置可以作为筛选条件。要比较浏览和点击，按数据流和应用标识筛选并将事件名称放到列中。浏览事件只有详情页附带应用标识，所有页面都附带页面语言。

本地 `npm test` 使用不联网的 DOM 模拟 Google 标签事件队列。正式上线后再用实时报告核对页面访问和商店点击。

## 资料与图片

本批清单以 2026-12-19 核对的 Google Play 正式版和华为 AppGallery 在架资料为基础。共 99 款产品，含 Google Play 41 款、HarmonyOS 76 款，重叠 18 款。每个 YAML 记录对应商店地址。华为使用 bundleName 详情链接，中文商店名保留原文。英文介绍和部分英文展示名根据功能编写，不能据此推断应用内支持的语言。图片为自有应用商店素材。图标最大边 192 px，截图最大边 1280 px，按比例缩小并以 WebP 质量 84 编码。672 张应用图片约 25.8 MB。

本次核对到 41 款应用的 Google Play 公开发行日期和 7 款无上一版本的华为正式版发布时间。双平台产品目前采用已核实的 Google Play 发行日期，华为版可能更早。其余 51 款保留空值，版本更新时间不会代替首发时间。初始推荐顺序为 Pose Camera、White Border、Deep Sea Simulator、SheetRef、Nonogram、ColorMirth，可通过各自配置调整。

页面采用系统界面字体族 system-ui，不随站点分发字体。分享封面由应用图标排成，未额外嵌入字体。

## 上线后再核对

在域名正式切换后，核对生产站点跳转、404、robots.txt 和 sitemap-index.xml，向 Search Console 提交站点地图。抽查首页、分类和应用详情的规范网址以及实际索引状态。真实访问量足够后查看 Core Web Vitals 的 LCP、INP 和 CLS。不要用本机请求时间代替生产数据。

## 保护文件与上线

仓库根目录的 app-ads.txt 和 google2242dc9aee0b2b72.html 是唯一原件。两个 Astro 文件端点只读字节，输出到 dist 根目录。不要移动或编辑原件，也不要把整个仓库作为静态目录。构建产物位于 dist。[构建检查](scripts/verify-build.mjs) 校验两个原件的 SHA-256 与产物字节，异常时构建失败。[Pages 静态改写](public/_redirects) 保证 Google 验证地址保留 .html 并直接返回 200。[响应头](public/_headers) 限制 pages.dev 域名的搜索收录。

### Cloudflare Pages 本地验收

构建后运行 `npm run pages:dev`，首次运行会下载指定版本的 Wrangler。无需登录 Cloudflare。访问 [网站入口](http://127.0.0.1:8788/) 和 [简体中文首页](http://127.0.0.1:8788/zh-cn/)，另开终端执行以下测试，检查两个根文件以及中英文 404 的 HTTP 状态和内容。

```sh
PAGES_TEST_URL=http://127.0.0.1:8788 npm test
```

### 日常发布

[GitHub Actions](https://github.com/vector123x/store/actions/workflows/pages.yml) 向现有 Cloudflare Pages 直传项目 `vector123-store-live` 上传 `dist`。工作流仅接受原仓库的两个分支。无需每次操作 DNS 或在 Cloudflare 后台上传文件。

| 分支 | 地址 | GA4 |
| --- | --- | --- |
| `preview` | [预览站](https://preview.vector123-store-live.pages.dev/) | 禁用，响应头含 noindex |
| `main` | [正式站](https://store.vector123.com/) | 仅同意统计后加载 |

1. 在 `preview` 分支修改应用配置和素材。本地检查通过后提交，执行 `git push origin preview`。仓库和预览地址均公开可访问，请勿放入未公开资料或密钥。
2. 等待预览工作流成功，打开预览站核对中英文页面、商店及下载入口。预览通过后再发布。
3. 本地执行 `git switch main`、`git pull --ff-only origin main`、`git merge --ff-only preview`、`git push origin main`。如分支已分叉，先将 main 的变更合入 preview 并重新验收。直接推送 main 会发布正式站。
4. 在 Actions 查看结果。工作流先运行静态检查、构建和测试，再核对 Pages 项目、正式分支和域名。上传后会比对中英文首页、站点地图和两个保护文件，并检查 noindex。上传后的检查失败时，新版可能已经生效，先核对线上状态。紧急情况下可在 Pages 中回滚至上一个成功的生产部署，再通过 Git 撤销有问题的更改。
5. 仅修改 Markdown 文档时不自动发布。需要重新发布时，在 Actions 的 Cloudflare Pages 页面选择 Run workflow 和对应分支。避免重跑旧提交，工作流只部署当前分支的最新提交。

### 部署授权

在此仓库的 Settings → Secrets and variables → Actions 中设置变量 `CLOUDFLARE_ACCOUNT_ID` 和密钥 `CLOUDFLARE_API_TOKEN`。令牌仅需目标账号的 Cloudflare Pages 编辑权限，由上传步骤读取。令牌轮换时更新同名密钥。禁止将令牌写入仓库或日志。预览和生产共用同一个 Pages 项目，按分支区分环境，写入权限仅授予可信维护者。
