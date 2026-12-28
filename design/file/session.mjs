// One FigCraft without a window, open for the whole build. Starting the tool again for each step read and wrote the whole
// file every time, which was most of the build. The rest of the build waits for each answer, so the talking is done in a
// worker and `ask` blocks until it is back.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { MessageChannel, Worker, isMainThread, receiveMessageOnPort, workerData } from "node:worker_threads";

if (!isMainThread && workerData?.designSession) {
  const { port, bell, roots } = workerData.designSession;
  const tool = spawn("figcraft-cli", ["mcp", "--headless", ...roots.flatMap((root) => ["--automation-read-root", root]), "--automation-write-root", roots[0]], { stdio: ["pipe", "pipe", "ignore"] });
  const waiting = new Map();
  let last = 0;
  const send = (message) => tool.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
  const call = (method, params) => new Promise((resolve) => { waiting.set(++last, resolve); send({ id: last, method, params }); });
  const stopped = (why) => { for (const resolve of waiting.values()) resolve({ error: { message: `FigCraft stopped: ${why}` } }); waiting.clear(); };
  tool.on("error", (error) => stopped(error.message));
  tool.on("exit", (code) => stopped(`exit ${code}`));
  createInterface({ input: tool.stdout }).on("line", (line) => {
    const answer = JSON.parse(line);
    waiting.get(answer.id)?.(answer);
    waiting.delete(answer.id);
  });
  const ready = call("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "design-build", version: "1" } }).then(() => send({ method: "notifications/initialized" }));
  port.on("message", async ({ name, args }) => {
    await ready;
    const { result, error } = await call("tools/call", { name, arguments: args });
    const text = result?.content?.map((part) => part.text ?? "").join("");
    port.postMessage(error || result.isError ? { error: error?.message ?? text } : { text });
    Atomics.add(bell, 0, 1);
    Atomics.notify(bell, 0);
  });
}

/** Opens a session on a new, empty document. roots: the folders it may use; it writes only in the first. */
export function openSession(roots) {
  const bell = new Int32Array(new SharedArrayBuffer(4)), { port1, port2 } = new MessageChannel();
  const worker = new Worker(new URL(import.meta.url), { workerData: { designSession: { port: port2, bell, roots } }, transferList: [port2] });
  worker.unref();
  port1.unref();
  return function ask(name, args) {
    const rung = Atomics.load(bell, 0);
    port1.postMessage({ name, args });
    if (Atomics.wait(bell, 0, rung, 300_000) === "timed-out") throw new Error(`FigCraft did not answer ${name} within 5 minutes`);
    const { text, error } = receiveMessageOnPort(port1).message;
    if (error !== undefined) throw new Error(String(error).slice(0, 900));
    return JSON.parse(text);
  };
}
