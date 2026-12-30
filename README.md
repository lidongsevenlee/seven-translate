# Seven Translate

[产品主页](https://lidongsevenlee.github.io/seven-translate/) · [在线体验](https://lidongsevenlee.github.io/seven-translate/#demo) · [隐私政策](https://lidongsevenlee.github.io/seven-translate/privacy.html) · [反馈问题](https://github.com/lidongsevenlee/seven-translate/issues)

Seven Translate 是一款 Chrome 桌面扩展。它会根据网页结构和布局识别正文，默认在外语原文下方显示简体中文，并检查译文是否被裁切或遮挡相邻内容。阅读长文时可以在原生侧栏获取摘要、补充背景或连续提问。用户自行选择模型服务商，模型调用费用由服务商决定。

![双语阅读示例，使用本地模拟接口](store/bilingual.png)

## 安装与试用

1. [下载源码 ZIP](https://github.com/lidongsevenlee/seven-translate/archive/refs/heads/main.zip) 并解压到固定目录。在 Chrome 120 或更新版本打开 `chrome://extensions`，开启开发者模式，点击「加载已解压的扩展程序」，选择其中的 [extension](extension/) 目录。
2. 在扩展列表中固定「Seven Translate」。点击图标，选择「连接 AI 服务」，确认接口地址、模型名、数据用途和费用后，点击「测试并保存」。建议把密钥保存在当前会话。可选的设备记忆使用 Chrome 扩展本地存储，未额外加密。
3. 打开普通英文网页，例如 [IANA Example Domains](https://www.iana.org/help/example-domains)。将鼠标移到网页右侧的 Seven Translate 图标，点击正左方的墨蓝色翻译按钮。再次展开后，点击同一位置的回转箭头即可恢复原文。Mac 默认快捷键为 Option + Shift + T，其他平台为 Alt + Shift + T。冲突时在 `chrome://extensions/shortcuts` 调整。
4. 点击悬浮菜单左上方的「AI 阅读」后，可总结当前页、询问背景或追问。Enter 发送，Shift + Enter 换行。切换页面会清空对话。点击左下方「设置」可打开偏好页。
5. 划选文字，点击「解释」。页面尚未加载 Seven Translate 时，也可选中文字后使用浏览器右键菜单。
6. 常用网站可单独打开自动翻译。每次访问这些站点都可能发送页面内容并使用模型额度。在「设置 → 自动翻译」可移除网站。与其他翻译扩展同时使用时，建议每个网站选择一个自动翻译工具。

## 网页悬浮按钮

![拖动 Seven Translate 悬浮图标和查看翻译进度](store/dock.gif)

普通 HTTP 和 HTTPS 网页会在主框架加载 Seven Translate。已打开的页面在更新后刷新一次即可。图标默认贴在右边界，露出一半。鼠标移上去，图标滑入页面，三个圆形按钮从左上方沿逆时针方向依次展开，分别是 AI 阅读、翻译和设置。鼠标移出菜单或按 Esc 收起。用键盘聚焦图标时按 Enter 展开，再按 Tab 选择操作。动画跟随系统的减少动态效果偏好。

按住主图标沿右侧上下拖动，松手后 Seven Translate 会在当前 Chrome 配置文件中记住高度，并同步到其他网页。位置按窗口高度的比例保存，顶部和底部会留出展开菜单的空间。

翻译时主图标保持完整显示，外圈转动。当前批次完成后，图标显示绿色对勾，鼠标已移开时自动收回半边。向下滚动时，Seven Translate 会继续翻译新进入阅读区域的段落。灰色横线表示当前页面尚未识别到可翻译的内容。遇到红色感叹号时，将鼠标移到图标上可查看原因，点击红色重试按钮会再次请求失败的段落。展开菜单后，点击正左方的回转箭头即可结束翻译。

拖动图标和展开菜单都不会调用模型。已授权自动翻译的网站继续按网站设置翻译。可在「设置 → 阅读偏好」关闭「网页悬浮按钮」并保存，翻译状态会改由当前标签页的工具栏图标显示。管理页面脚本访问范围请前往 Chrome 扩展详情。

## 模型设置

服务均通过 Chat Completions 接口调用。自定义地址可填到 API 版本路径，也可填写完整的 `/chat/completions` 路径。模型应支持 system 和 user 消息，并能按指令返回 JSON。

| 预设 | 接口地址 | 示例模型 |
| --- | --- | --- |
| [OpenAI](https://developers.openai.com/api/docs/models) | `https://api.openai.com/v1` | `gpt-6-luna` |
| [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing) | `https://api.deepseek.com/v1` | `deepseek-flash` |
| [Ollama](https://docs.ollama.com/api/openai-compatibility) | `http://localhost:11434/v1` | 填写本机已运行的模型名 |
| 自定义 | 兼容的 HTTPS 地址，或回环地址 | 服务商提供的模型标识 |

**模型与费用**　OpenAI 预设为 `gpt-6-luna`。使用此模型时，双语翻译请求携带 `reasoning_effort: "none"`，其他任务使用模型默认值。升级时，使用 OpenAI 官方预设的旧版 `gpt-4.1-mini` 配置会自动切换至 Luna，其他模型和自定义接口保留原设置。

**多模型连接**　在「AI 服务」中点击「添加连接」，为每条连接填写模型、地址和密钥，确认数据用途并测试保存。同一个模型可以配置多把密钥，用连接名称来区分。上下箭头调整顺序，开关控制是否参与切换。旧版的单条连接升级后排在首位。会话密钥失效时，编辑该连接可重新输入密钥。

**自动切换**　翻译、划词、摘要和问答按优先级请求。服务返回 HTTP 402 或明确的额度、余额、计费上限及订阅过期错误码时，Seven Translate 会暂停该连接，立即将当前请求交给下一条可用连接。新的服务商可能收到原文、上下文和对话历史，并按其规则收费。每条连接每次任务最多尝试一次。普通限流、网络异常及鉴权错误会显示对应提示。计费暂停状态在重启后保留，充值后点击「重新测试」可恢复原顺序。判定依据见 [OpenAI 错误码](https://developers.openai.com/api/docs/guides/error-codes) 和 [DeepSeek 错误码](https://api-docs.deepseek.com/quick_start/error_codes)。

**本机翻译缓存**　默认开启，每段有效期 7 天，最多 2,000 段。相同网站、连接、模型、翻译指令、原文和上下文可以复用译文。重启后仍须有可用的模型连接。缓存保存译文、指纹和过期时间。无痕窗口跳过缓存。可在「数据与隐私」关闭或清空缓存，断开连接也会清空缓存。

**网络与代理**　连接测试、翻译、摘要、释义和问答均通过扩展后台调用模型，默认跟随 [Chrome 的代理规则](https://developer.chrome.com/docs/extensions/reference/api/proxy)。Chrome 使用系统设置时，远程接口按操作系统的 HTTPS 代理及例外规则路由。浏览器策略、启动参数和 PAC 规则可能改变具体路径。接口地址请填写模型服务的 API 地址，代理的主机与端口由 Chrome 管理。本机模型使用回环地址，Chrome 默认对回环地址直连。

本机服务须允许该扩展来源访问。若 403 提示国家或地区受限，请核对[服务支持范围](https://help.openai.com/en/articles/7947663-chatgpt-and-openai-api-supported-countries-and-territories)。若提示权限不足，请核对项目、模型和密钥的授权。模型在 27 秒内未完成会提示超时。连接测试通过表示可以获取文本响应，模型的结构化翻译效果需用实际段落验证。

在「阅读偏好」选择语言、侧边线、简洁或浅色底样式，可加入翻译要求。术语表每行一组，例如 `attention = 注意力`。每批最多发送 60 组匹配术语。

## 当前覆盖范围

### 内嵌翻译如何选择内容

1. **语义识别**。根据主栏、文章、标题和无障碍标记定位阅读区域，排除可识别的广告、导航、搜索、工具栏和相关推荐。Medium 信息流优先选择文章标题和摘要，长文按文章结构处理。
2. **布局识别**。在浏览器内比较相邻栏的宽度和位置，结合文字密度、链接文字占比和重复结构，筛掉疑似侧栏和快捷导航。正文、翻译上下文和 AI 阅读共用区域筛选。窗口尺寸变化时会重新判断。
3. **译后检查**。限行标题的译文尽量放在同栏的限高区域下方。插入后检查裁切、越界和相邻元素重叠，尝试换行、调整行距和间距。空间仍不足时撤回该处译文。已翻译的段落会在尺寸变化后重新检查，并复用当前页面中的翻译结果。

区域判断和排版检查均在本地执行。页面结构、字体或主题非常规时，仍可能误选或漏选内容。

### 页面支持与限制

- 优先处理 HTML 正文、列表、标题、X 帖子和长文、GitHub Markdown 和 Hacker News 评论。页面脚本按视口分批处理，并监听增量变化。单个页面同时最多两批请求。
- 上下文可包含文章提纲、相邻文字和引用帖。侧栏正文上限 24,000 字符，超长文章会标明范围。动态信息流的摘要以触发时页面仍保留的内容为准。
- 适用于普通网页的主框架。浏览器内部页面、商店等受限页面、PDF 查看器、视频字幕、图片 OCR、封闭 Shadow DOM 与跨域子框架暂未覆盖。自定义站点主题和虚拟列表仍可能影响排版。
- 网页中的译文可被该网站读取。请谨慎决定哪些页面适合交给模型服务。详见[隐私政策](store/privacy.html)。

## 开发与验收

扩展运行时使用原生 JavaScript 和 Manifest V3，可从源码目录加载。开发工具使用 Node.js 22+、npm、zip 和 unzip。

```sh
npm ci
npx playwright install chromium --no-shell
npm test
npm run test:release
npm run test:site
npm run store
```

- `npm test` 以独立 Chrome for Testing 配置加载测试副本，预授予本机接口、测试模型域名、X 和 GitHub 仿真页权限。隔离的本机代理验证远程模型请求的 HTTPS CONNECT 和本机模型的回环连接。站点由测试进程拦截，本机模型返回固定示例。另有 Medium 信息流与长文、无标记多栏页面、窄屏切换、译文裁切与重叠、异步网格变化、折叠控件、滚动加载和动态复用卡片的测试。生成的样例译文用于验证行为和展示排版。
- `npm run test:release` 先构建白名单 ZIP，再用新的浏览器配置加载解压内容，核对初始权限、引导、偏好和隐私页。
- `npm run test:site` 验证产品页的双语切换、划词释义、预设问答、安装指引及隐私链接，覆盖 320 至 1920 像素宽度。
- `npm run store` 运行发布包检查，用原创示例文章和本地模拟接口生成商店截图，再导出两张宣传图和上架资料。`dist/` 下的扩展 ZIP 用于提交，文件名带 `-store-kit` 的 ZIP 内含[填写指南](store/README.md)和素材。
- `npm run icons` 从 [统一图标源文件](extension/mark.js) 生成工具栏 PNG 和各界面的 SVG。网页悬浮按钮也使用同一份矢量图形。修改扩展后在 Chrome 扩展管理页重新加载，并刷新原网页。

主要代码见 [悬浮菜单](extension/dock.js)、[页面脚本](extension/reader.js)、[布局识别与译后检查](extension/layout.js)、[模型适配](extension/ai.js)、[连接管理](extension/connections.js)、[后台与权限](extension/worker.js)、[侧栏](extension/panel.js)。上架文案、截图和提交检查项见 [store](store/README.md)。

## 产品主页

[docs](docs/) 是静态站点。GitHub Pages 从 `main` 分支的 `/docs` 目录发布到 [Seven Translate](https://lidongsevenlee.github.io/seven-translate/)。打开 `docs/index.html` 可本地预览。交互演示使用内置例文、释义和示例回答，页面无需密钥。

图标和隐私政策分别对应 `extension/assets/mark.svg` 和 `store/privacy.html`。更新这两个文件时，请同步到 `docs/assets/mark.svg` 和 `docs/privacy.html`，然后运行 `npm run test:site`。网站的背景与翠鸟插图由 OpenAI 图像生成工具创作。
