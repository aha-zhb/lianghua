import assert from "node:assert/strict";
import { assessConversionQuality } from "../src/server/ai/conversion-quality";

const validCode = [
  "def initialize(context):",
  "    run_daily(rebalance, time='09:31')",
  "",
  "def rebalance(context):",
  "    order_value('000001.SZ', 10000)"
].join("\n");

void main();

async function main() {
const valid = await assessConversionQuality({
  sourcePlatform: "JoinQuant",
  targetPlatform: "PTrade",
  sourceCode: validCode,
  generatedCode: validCode,
  finalAnswerMarkdown: `\`\`\`python\n${validCode}\n\`\`\``
});

assert.equal(valid.pythonCompile?.status, "pass");
assert.equal(valid.status, "pass");

const invalid = await assessConversionQuality({
  sourcePlatform: "JoinQuant",
  targetPlatform: "PTrade",
  sourceCode: validCode,
  generatedCode: "def initialize(context):\n    if context:",
  finalAnswerMarkdown: "```python\ndef initialize(context):\n    if context:\n```"
});

assert.equal(invalid.status, "block");
assert.ok(invalid.issues.some((issue) => issue.id === "python_py_compile_failed"));

console.log(JSON.stringify({ ok: true, checked: ["isolated py_compile passes valid target code", "isolated py_compile blocks invalid Python"] }));
}
