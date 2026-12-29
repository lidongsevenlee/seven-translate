# Seven Translate · Chrome 网上应用店提交资料

版本 0.3.8 · 墨蓝薄荷 · 简体中文 · Chrome 120 及以上

## 文件怎么用

在[开发者控制台](https://chrome.google.com/webstore/devconsole)上传 `seven-translate-0.3.8.zip`。扩展清单位于根目录。将 `seven-translate-0.3.8-store-kit.zip` 解压后，按下表选择对应文件。官方说明见[填写详情页](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)和[图片规范](https://developer.chrome.com/docs/webstore/images)。

| 素材 | 文件 | 规格 |
| --- | --- | --- |
| 商店图标 | [icon-128.png](icon-128.png) | 128 × 128，圆形图案直径 112，透明边距各 8 像素 |
| 1 · 原文和译文逐段对照，展开悬浮菜单 | [bilingual.png](bilingual.png) | 1280 × 800 |
| 2 · 在侧栏总结文章并追问 | [ai-reading.png](ai-reading.png) | 1280 × 800 |
| 3 · 从工具栏翻译或开启网站自动翻译 | [popup.png](popup.png) | 1280 × 800 |
| 4 · 选择译文样式、上下文和划词解释 | [reading.png](reading.png) | 1280 × 800 |
| 5 · 配置自选 AI 服务并确认数据用途 | [setup.png](setup.png) | 1280 × 800 |
| 小型宣传图 | [promo-small.png](promo-small.png) | 440 × 280 |
| 横幅宣传图 | [promo-marquee.png](promo-marquee.png) | 1400 × 560 |
| 隐私政策 | [privacy.html](privacy.html) | 独立静态页，发布到公开 HTTPS 地址后填写链接 |

示例文章和插图为本项目原创。译文与问答来自本地模拟服务。侧栏和弹窗使用实际扩展界面的截图，按浏览器中的位置与示例页排版。

## 商店详情

**名称**　Seven Translate

**简短说明**　取自 manifest.json。

在原网页上对照阅读原文和译文。使用自己的 AI 服务翻译段落、统一术语、解释选词、总结文章并追问。

**建议分类**　Productivity → Tools。默认语言选简体中文。分类可参考[官方说明](https://developer.chrome.com/docs/webstore/best-practices)。

### 详细说明 · 可复制

读外语文章时，把译文放在原文下方。看到陌生的表达，选中就能查它在这句话里的含义。读完一篇长文，还可以在侧栏围绕原文追问。

使用前请连接自己的 AI 服务。可选择 OpenAI、DeepSeek、在本机运行的 Ollama，或兼容 Chat Completions 的接口。模型服务可能收费，请使用服务商提供的可用模型名称和凭据。

**在原网页双语阅读**

- 鼠标移到网页右侧的圆形图标，点击翻译按钮。再次点击即可恢复原文。图标支持上下拖动，位置会在其他网页沿用。
- 为常读的网站开启自动翻译。滚动时，新加载的段落也会跟着翻译。
- 支持简体中文、繁体中文、英语、日语、韩语、西班牙语、法语和德语八种目标语言。

**让译文符合你的阅读习惯**

- 在侧边线、简洁和浅色底三种样式间切换。通过术语表指定专有名词的译法。
- 开启上下文，让模型参考标题、提纲和相邻段落。选中词句后点击「解释」，查看它在原文里的意思。
- 打开「AI 阅读」获取摘要、梳理背景知识或继续提问。长文使用提取正文的前 24,000 个字符。AI 回答请结合原文核对。

**管理连接和数据**

- 可以为多个模型连接设置优先级。遇到明确的余额耗尽或计费到期错误时，当前请求会转交下一条可用连接。不同服务商可能分别计费。
- 浏览器会将任务所需的网页内容、术语、问题和相关上下文发送给你配置的服务商。开启网站自动翻译后，访问该网站就会触发翻译。请谨慎处理私密页面。
- 密钥默认保存在浏览器会话中，可选择在本机记住。译文默认在本机缓存 7 天，最多 2,000 段。可在「设置 → 数据与隐私」关闭或清空缓存。

适用于普通网页中的文字。浏览器内部页面、应用商店、PDF 查看器和图片中的文字暂不支持。

## 隐私权规范填写建议

**单一用途**　帮助读者在当前网页理解外语内容，提供逐段双语对照、选词释义及围绕原文的摘要和问答。

### 权限理由

| 权限或访问范围 | 可填写的用途 |
| --- | --- |
| activeTab | 用户点击工具栏或使用快捷键时，临时访问当前网页，识别站点并执行用户发起的阅读操作。 |
| scripting | 在安装或更新前已打开、尚未加载阅读脚本的页面中，按用户指令注入扩展自带脚本。 |
| storage | 在本机保存阅读偏好、图标位置、术语表、自动翻译网站列表、连接顺序和计费暂停状态。API 密钥按用户选择存放在会话或本机存储。 |
| sidePanel | 在 Chrome 原生侧栏展示当前文章的摘要、背景知识和后续问答。 |
| contextMenus | 让用户通过网页右键菜单解释当前选中的文字。 |
| 网页访问与可选主机权限 | 普通 HTTP 和 HTTPS 页面的顶层框架需要显示悬浮菜单、响应划词和识别用户指定的自动翻译站点。配置模型或启用自动翻译时，按所选站点请求访问。用户可指定任意 HTTPS 服务。模型接口使用 HTTP 时限定在 localhost 或 127.0.0.1。 |
| 远程代码 | 否。脚本随扩展分发。模型接口返回 JSON 和文本，扩展解析数据并按纯文本展示。 |

### 数据类型与用途

下表按扩展的实际处理路径整理。提交人应结合[数据披露字段](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)和[用户数据说明](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)逐项确认，确保公开政策、实际运营和所选声明一致。

| 类别 | 填写依据 |
| --- | --- |
| 网站内容 | 处理页面标题、正文、相邻段落、选中文字和引用内容。翻译、释义和问答请求发给用户选择的模型。 |
| 身份验证信息 | 使用用户提供的 API 密钥验证接口身份。密钥按连接独立管理，可选本机记忆，未额外加密。 |
| 浏览记录与网站活动 | 根据当前页地址及标题识别阅读对象。页面来源参与缓存指纹计算。用户开启自动翻译的网站会保存在本机。扩展未申请 history 权限。 |
| 用户活动 | 在本机响应选词、滚动加载和菜单操作。选中的文本在触发解释时发送。悬浮图标位置在本机保存。 |
| 个人通信及其他敏感内容 | 用户选中的文字、私密页面、问题和最近最多六条对话消息可能包含个人通信或其他敏感信息。结合实际使用场景逐项核对。 |

接口请求直接发给用户选定的服务商，计费切换时下一条连接会收到本次请求。开发者不运营中转服务。扩展不含广告、分析 SDK 或跨站追踪。政策页列出缓存保留和删除方式、撤销连接的影响以及联系方式。发布者需核实有限使用声明和数据用途，并在详情页提供可用的支持渠道。

## 审核说明 · Test instructions

以下英文内容可用于[审核说明](https://developer.chrome.com/docs/webstore/cws-dashboard-test-instructions)。请先确认本机模型或审核专用服务可供复测。个人密钥请留在本机。

1. Readers can use Seven Translate without creating an extension account. It uses a model endpoint chosen by the reader. Open the extension and click 连接 AI 服务. You can inspect preferences and privacy controls before connecting.
2. For a keyless test, run a local Ollama service with a chat model that supports JSON responses. Under AI 服务, select Ollama · 本机, use `http://localhost:11434/v1` and enter the exact installed model ID. Leave the key empty. Alternatively, choose 自定义兼容服务 and configure an authorized Chat Completions endpoint. Review the disclosure, check the consent box, click 测试并保存 and approve the requested origin.
3. Open [the IANA example domains article](https://www.iana.org/help/example-domains) in a regular tab. Hover over the right-edge icon and click 一键翻译 or use 双语翻译 in the toolbar popup. Look for Chinese translations below English paragraphs. Click the return arrow to restore the article.
4. Select a sentence and click 解释. Open AI 阅读, click 总结本页 and ask “Which domains does the article mention?” The side panel displays the answer in the selected language.
5. Under 数据与隐私 clear the local translation cache. Under AI 服务 remove the test connection. Model requests go to the selected provider and may incur charges for a paid endpoint.

## 发布前核对

- [ ] 在[开发者控制台](https://chrome.google.com/webstore/devconsole)完成身份验证，确认发布主体、[开发者注册](https://developer.chrome.com/docs/webstore/register)和[两步验证](https://developer.chrome.com/docs/webstore/program-policies/two-step-verification)。如已有同一商品，先核对扩展 ID 与现有版本。
- [ ] 确认展示名称、支持邮箱或支持页可用。核对政策生效日期与联系渠道，发布 privacy.html，在退出登录的窗口验证链接可直接访问。
- [ ] 用独立 Chrome 配置加载解压后的上传包。测试真实模型 ID、授权提示、连接保存、翻译质量、重启和撤销授权。若启用了第二条连接，确认接收方和费用。截图中的模型名称是预填示例，实际可用性取决于服务和账号权限。
- [ ] 上传扩展 ZIP，填写详情、权限理由和数据声明。确认[分发地区和可见性](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution)，核对提供给审核员的可用服务。
- [ ] 建议首次[提交审核](https://developer.chrome.com/docs/webstore/publish)时选择审核通过后手动发布，检查详情页后再对外发布。
