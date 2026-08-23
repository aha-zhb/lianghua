# 策略代码转换知识库架构

目标是让 AI 在 PTrade、JoinQuant、QMT 转换时拿到“足以完成当前转换”的事实与约束，而不是整库灌入上下文。

```text
用户代码 / 任务描述
        │
        ├─ 显式 API、源/目标平台、能力域识别
        │
        ├─ 官方事实索引（签名、参数、返回、章节）
        ├─ 官方转换约束（模式、版本、披露/回调边界）
        └─ 历史实践提醒（最多一条；不定义 API）
        │
        └─ 受动态 8–12 KB 文档预算约束的上下文
```

## 平台事实源

| 平台 | 主事实源 | 当前边界 |
| --- | --- | --- |
| JoinQuant | `normalized/joinquant` + web-help 索引 | 只作为 JoinQuant 本地 API 事实，不作为目标平台映射依据。 |
| PTrade | 国金 primary，申万 supplementary | 未明确券商时优先国金；同名 API 不能合并。 |
| QMT | 迅投官方资料、`builtin-python` 索引 | 未指定子模式时只按内置 Python；XtQuant/MiniQMT/VBA 不混入。 |

## 转换知识的准入

每条可注入规则必须具有：平台、任务类型、触发词、可信等级、优先级、来源 ID 和一句可执行的转换约束。规则不保存大段文档，不保存未经确认的函数映射。

- `official-guidance.json`：官方已确认的跨平台边界。
- `historical-guidance.json`：从真实历史策略蒸馏出的保护逻辑和调度语义。
- `conversion-guidance.json`：来源目录及规则文件清单；`staged/review_only` 来源不会注入。

## 后续扩展

新增 XtQuant、MiniQMT 或券商 PTrade 版本时，先建立独立 `variant` 的 raw/normalized/index 资料，再在来源目录中设为 active；只有出现跨平台的稳定且官方已确认的运行差异，才新增短规则。历史语料则继续按蒸馏 skill 的抽取卡、交叉核验和分级流程产出，不把整份策略范式直接注入转换请求。
