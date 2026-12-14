// A very small browser driver for the end-to-end tests, without any packages.
// Chrome and Edge are controlled with CDP, Firefox with WebDriver BiDi.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const PATHS = {
  chrome: [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
  ],
  edge: [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/microsoft-edge",
  ],
  firefox: [
    "C:/Program Files/Mozilla Firefox/firefox.exe",
    "/Applications/Firefox.app/Contents/MacOS/firefox",
    "/usr/bin/firefox",
  ],
};

// A WebSocket that matches every answer to its request
async function connect(url, onEvent) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });

  const pending = new Map();
  let lastId = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (!pending.has(message.id)) return onEvent(message);

    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(JSON.stringify(message)));
    else resolve(message.result);
  };

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++lastId, { resolve, reject });
    socket.send(JSON.stringify({ id: lastId, method, params }));
  });

  return { send, close: () => socket.close() };
}

// Starts the browser and waits until it prints the address of its debug port
async function start(name, args) {
  const executable = process.env.BROWSER_PATH ?? PATHS[name]?.find(existsSync);
  if (!executable) throw new Error(`${name} was not found. Set BROWSER_PATH.`);

  const profile = await mkdtemp(path.join(os.tmpdir(), "e2e-"));
  const child = spawn(executable, args(profile));
  const address = await new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error(`${name} did not start`)), 30000);
    child.stderr.on("data", (data) => {
      output += data;
      const match = output.match(/listening on (ws:\/\/\S+)/i);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    child.on("error", reject);
  });

  const stop = async () => {
    const exited = new Promise((resolve) => child.once("exit", resolve));
    child.kill();
    await exited;
    // Windows may keep a few files locked for a moment
    await rm(profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  };
  return { address, stop };
}

async function chromium(name) {
  const errors = [];
  const { address, stop } = await start(name, (profile) => [
    "--headless=new", "--remote-debugging-port=0", "--no-first-run",
    `--user-data-dir=${profile}`, "about:blank",
  ]);

  const { port } = new URL(address);
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = await connect(targets.find((t) => t.type === "page").webSocketDebuggerUrl, (event) => {
    const { method, params } = event;
    if (method === "Runtime.exceptionThrown") errors.push(params.exceptionDetails.exception?.description);
    if (method === "Runtime.consoleAPICalled" && params.type === "error") errors.push("console.error");
    if (method === "Log.entryAdded" && params.entry.level === "error") {
      errors.push(`${params.entry.text} ${params.entry.url ?? ""}`);
    }
  });
  await page.send("Runtime.enable");
  await page.send("Log.enable");
  await page.send("Page.enable");

  return {
    errors,
    goto: (url) => page.send("Page.navigate", { url }),
    async run(expression) {
      const { result, exceptionDetails } = await page.send("Runtime.evaluate",
        { expression, returnByValue: true, awaitPromise: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description);
      return result.value;
    },
    setViewport: (width, height) => page.send("Emulation.setDeviceMetricsOverride",
      { width, height, deviceScaleFactor: 1, mobile: false }),
    async version() {
      return (await page.send("Browser.getVersion")).product;
    },
    async close() {
      page.close();
      await stop();
    },
  };
}

async function firefox() {
  const errors = [];
  const { address, stop } = await start("firefox", (profile) => [
    "--headless", "--no-remote", "--profile", profile, "--remote-debugging-port=0", "about:blank",
  ]);

  const bidi = await connect(`${address}/session`, ({ method, params }) => {
    if (method === "log.entryAdded" && params.level === "error") errors.push(params.text);
  });
  const { capabilities } = await bidi.send("session.new", { capabilities: {} });
  const { contexts } = await bidi.send("browsingContext.getTree", {});
  const { context } = contexts[0];
  await bidi.send("session.subscribe", { events: ["log.entryAdded"] });

  return {
    errors,
    goto: (url) => bidi.send("browsingContext.navigate", { context, url, wait: "complete" }),
    async run(expression) {
      const answer = await bidi.send("script.evaluate",
        { expression, target: { context }, awaitPromise: true });
      if (answer.type === "exception") throw new Error(answer.exceptionDetails.text);
      return answer.result.value;
    },
    setViewport: (width, height) =>
      bidi.send("browsingContext.setViewport", { context, viewport: { width, height } }),
    async version() {
      return `Firefox/${capabilities.browserVersion}`;
    },
    async close() {
      bidi.close();
      await stop();
    },
  };
}

export async function launchBrowser(name = "chrome") {
  const driver = name === "firefox" ? await firefox() : await chromium(name);

  // Runs an expression in the page and returns its value as normal data
  driver.evaluate = async (expression) => {
    const text = await driver.run(`(async () => JSON.stringify(await (${expression})) ?? "null")()`);
    return JSON.parse(text);
  };
  return driver;
}
