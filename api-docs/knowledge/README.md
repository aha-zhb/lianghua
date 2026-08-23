# 策略代码转换知识库

本目录只保存“转换时可按需注入”的短规则和来源注册；完整 API 签名、参数、返回结构仍以 `api-docs/index/` 与 `api-docs/normalized/` 为准。这样避免复制整站文档或把历史经验误当事实。

## 分层与优先级

1. **官方 API 事实层**：`api-docs/index/` 定位符号与章节，`normalized/` 提供可引用原文。PTrade 先国金、后申万；QMT 当前仅内置 Python；JoinQuant 使用 web-help。
2. **官方转换约束层**：`official-guidance.json`。只记录跨平台转换时容易遗漏的官方运行边界，不提供硬编码 API 对照表。
3. **历史实践层**：`historical-guidance.json`。只提醒保留已观察到的行为保护和调度语义，永远不能覆盖官方 API 定义。
4. **暂存外部来源**：注册为 `staged/review_only`，未核验前不会进入模型上下文。例如 `ptradeapi.com`。

## 运行时使用

检索器先从输入策略、需求和源/目标平台中识别显式 API 与能力域，再检索相应平台的官方索引；没有命中的 API 或能力，不因“凑齐基础章节”而注入。官方转换约束最多 3 条（QMT 模式默认规则最多 1 条），历史实践最多 1 条，且始终标为“实践提醒”。

## 维护规则

- 新 API 文档先进入 `raw/ → normalized/ → index/`，不要直接写入转换规则。
- 新规则必须绑定 `sourceIds`，来源先在 `conversion-guidance.json` 注册，并填写 authority、status、usage、平台和核验说明。
- API 签名、字段、返回结构、平台等价关系必须来自官方来源；历史策略只能沉淀行为模式和陷阱。
- 发现来源冲突时，保留双方记录并由平台解析策略决定，不在历史规则中“投票”决定 API 事实。
- 外部 skill 只能借鉴任务拆解与检查清单；其中的 API 结论必须重新核验，且不直接作为提示词正文。
- 历史语料必须先在 `evidence/` 形成带文件与行号的证据卡，才能从 `staged/review_only` 升级为可注入的历史实践来源。
