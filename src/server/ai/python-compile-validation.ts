import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type PythonCompileReport = {
  status: "pass" | "fail" | "unavailable";
  command: string;
  durationMs: number;
  error: string | null;
};

const COMPILE_TIMEOUT_MS = 5_000;

// py_compile only parses and compiles the supplied file; it does not import or execute strategy code.
export async function validatePythonCompilation(code: string): Promise<PythonCompileReport> {
  const python = process.env.LIGHTQUANT_PYTHON_BIN?.trim() || "python3";
  const startedAt = Date.now();
  const directory = await mkdtemp(join(tmpdir(), "lightquant-compile-"));
  const filePath = join(directory, "converted_strategy.py");

  try {
    await writeFile(filePath, code, "utf8");
    const result = await runPythonCompile(python, filePath);
    return { status: result.status, command: `${python} -m py_compile converted_strategy.py`, durationMs: Date.now() - startedAt, error: result.error };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function runPythonCompile(python: string, filePath: string): Promise<{ status: PythonCompileReport["status"]; error: string | null }> {
  return new Promise((resolve) => {
    const child = spawn(python, ["-m", "py_compile", filePath], { shell: false, stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    let settled = false;
    const finish = (status: PythonCompileReport["status"], error: string | null) => {
      if (!settled) { settled = true; resolve({ status, error }); }
    };
    const timeout = setTimeout(() => {
      child.kill("SIGKILL");
      finish("unavailable", "Python 编译检查超时。");
    }, COMPILE_TIMEOUT_MS);
    child.stderr.on("data", (chunk: Buffer) => { stderr = `${stderr}${chunk.toString("utf8")}`.slice(-2_000); });
    child.once("error", (error: NodeJS.ErrnoException) => {
      clearTimeout(timeout);
      finish(error.code === "ENOENT" ? "unavailable" : "fail", error.code === "ENOENT" ? "服务器未安装 Python 编译环境。" : "Python 编译检查无法启动。");
    });
    child.once("close", (code) => {
      clearTimeout(timeout);
      finish(code === 0 ? "pass" : "fail", code === 0 ? null : sanitizeCompileError(stderr));
    });
  });
}

function sanitizeCompileError(value: string) {
  return value.replace(/\/[\w./-]*converted_strategy\.py/g, "converted_strategy.py").trim().slice(0, 1_200) || "Python 语法编译失败。";
}
