# QMT 官方知识与历史策略蒸馏接入说明

## 结论

QMT 转换知识采用两层证据模型：

1. **官方事实层（优先）**：迅投知识库与数据字典中的 API 签名、参数、返回形态、运行时约束和数据可用性。
2. **历史实践层（补充）**：历史策略蒸馏得到的保护条件、调度语义和高频转换陷阱；它不定义 API，不覆盖官方事实。

运行时不会读取 `.codebuddy` 目录。经过筛选的知识被固化为 `api-docs/knowledge/conversion-guidance.json`，由 API 文档检索器在任务命中时按需加载。

## 官方素材与已提炼事实

| 知识主题 | 运行时使用的事实 | 官方来源 |
| --- | --- | --- |
| QMT 子模式 | 内置 Python、XtQuant/MiniQMT、VBA 不能混用；未指定时默认内置 Python | [迅投知识库](https://docs.thinktrader.net/) |
| 内置 Python 行情 | `ContextInfo.get_market_data_ex` 的周期、复权、停牌填充与订阅语义；不要在 `init` 中依赖其取得实时数据 | [行情函数](https://dict.thinktrader.net/innerApi/data_function.html) |
| XtData 返回形态 | K 线为字段到 DataFrame 的字典，tick 为合约到 ndarray 的字典 | [XtQuant.XtData](https://dict.thinktrader.net/nativeApi/xtdata.html) |
| 历史/实时数据边界 | 历史数据需下载或读取本地数据；`get_full_tick` 为当前快照；订阅超限可能产生旧值填充 | [行情常见问题](https://dict.thinktrader.net/innerApi/question_answer.html) |
| 下单触发 | `quickTrade` 的 0/1/2 触发时机不同；委托提交不代表成交 | [QMT 下单失败说明](https://dict.thinktrader.net/innerApi/question_answer.html) |
| 财务可用时间 | 财务表需预先下载；报告期和披露期口径不同，回测应遵从披露时点 | [股票数据字典](https://dict.thinktrader.net/dictionary/stock.html) |

已有 `api-docs/normalized/qmt/builtin-python/` 与事实索引仍是 API 签名和字段的主来源。本次不复制整站文档，也不把网页全文注入模型。

## 历史蒸馏产物如何使用

`.codebuddy/skills/quant-strategy-distillation/output/` 产物中，只有满足以下条件的内容进入运行时实践层：

- 有明确来源策略或抽取卡；
- 不包含未经官方确认的目标平台 API 签名；
- 表达为“转换时应保留的策略语义”，而不是接口事实；
- 能以少量触发词精准命中。

当前纳入两条高价值实践规则：

- 下单前的可卖量、停牌/涨跌停、有效价格、现金和整手保护应保留；
- `run_daily`、`run_monthly`、`every_bar` 等调度频率与状态推进应保留，并由目标平台原生回调或时间门控实现。

`04-api-mapping-table.md` 中标注为“近似”“待确认”或来自历史样本的映射不能直接进入官方事实层；必须先补充迅投官方来源，再作为确定性 API 事实使用。

## 按需检索策略

```text
用户代码/需求
  -> 已有 API 符号检索（签名、参数、返回值）
  -> 命中 QMT 子模式与 API 关键词
  -> 最多 1 条模式边界 + 2 条官方运行语义 + 1 条历史实践提醒
  -> 与原有 API 证据一起压缩到任务文档预算
```

规则按 `platforms`、`taskTypes` 与 `triggerTerms` 筛选。QMT 转换只有在目标/源平台涉及 QMT 时才注入默认模式边界；非 QMT 任务不会携带 QMT 内容。历史实践规则有独立“实践提醒”标签，防止模型把它误解为官方 API 定义。

## 后续维护

1. 优先将迅投新页面抓取并规范化到 `api-docs/raw`、`api-docs/normalized`，再重建事实索引。
2. 只有跨转换样本反复出现且有源策略证据的模式，才追加到 `conversion-guidance.json`。
3. 官方文档与历史样本冲突时，保留冲突记录，以官方文档为准，不在转换时猜测。
4. 新增规则时至少补充 `scripts/smoke-ai-api-document-context.ts`，覆盖“命中”“不误注入”“官方优先”三类断言。
