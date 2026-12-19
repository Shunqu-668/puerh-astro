# 首页选茶与询价统计

沿用原有目标。复盘时先排除 `traffic_type=qa`，再按访问拆分以下动作。一次访问能打开多次、修改多次，动作次数不能直接用作人数。

| 观察项 | 目标与筛选 | 含义 |
| --- | --- | --- |
| 选茶 | `pd_navigation`，`action=tea_picker` | `stage=open/add/remove/intent` 分别指打开、增选、取消、改变采购意向。无 `target_path`。统计跳转时单独排除此类事件。 |
| 进入目录 | `pd_navigation`，`action=category` | 到分类页的点击，选择器内链接带 `tea_action=catalog`。 |
| 进入询价或样品页 | `pd_inquiry_click` | `tea_action=quote/form/catalog` 分别表示首页直接询价、选择器去填表、选择器去按商品名选样。以 `destination=contact/sample` 区分落点。 |
| 联系渠道 | `pd_contact_click` | `tea_action=telegram` 是选择器草稿链接，`chat` 是首页找茶区的渠道链接。只表示点击，是否发送、收到、有效需另核。 |
| 表单进度 | `pd_inquiry_start`、`pd_form_error`、`pd_inquiry_success`、`pd_sample_success` | 每次事件读取当前意向和有效茶类。清除后不沿用原链接的茶类。成功仍以匹配回执为准，`accepted` 与 `delivered` 分开看。 |

`intent` 为 `quote/sample/both`。例如 `tea_codes=puer.white.yinzhen` 表示普洱及白毫银针，`tea_count=2`。六类代码为 `puer/oolong/red/green/white/gaba`，白茶细项为 `yinzhen/mudan/shoumei`。白茶细项只随 `white` 出现，不额外计类。`items` 仍指具体商品数。看某类增减可按 `stage=add/remove` 筛选 `tea_changed`，看最终选择用表单事件的 `tea_codes`。打开空面板计 0 类，无茶类的表单省略茶类字段。

新参数仅取固定代码。统计事件不读取询价正文、联系方式、Telegram 草稿或原始链接。明细页浏览地址沿用既有清洗规则，保留已批准的渠道参数，去除 `pick`。诊断沿用 `?pd_qa=1`，静默检查沿用 `?pd_qa=offsite`。构建后运行 `node scripts/verify-analytics.mjs`，检查本地模拟事件和隐私字段。真实后台收到数据及询盘质量需另核。
