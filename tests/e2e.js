// End-to-end tests in a real (headless) browser.
// Run: node --test tests/e2e.js      BROWSER = chrome (default) | edge | firefox
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

import { launchBrowser } from "./browser.js";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".json": "application/json", ".svg": "image/svg+xml", ".jpg": "image/jpeg",
  ".png": "image/png", ".ttf": "font/ttf", ".woff2": "font/woff2",
};

let server;
let browser;
let url;
let dataOverride = null; // { status, body } replaces data.json in the fault tests
const requested = [];

before(async () => {
  server = http.createServer(async (request, response) => {
    let file = decodeURIComponent(request.url.split("?")[0]);
    if (file === "/") file = "/index.html";
    requested.push(file);

    if (file === "/data.json" && dataOverride) {
      response.writeHead(dataOverride.status, { "content-type": "application/json" });
      return response.end(dataOverride.body);
    }
    try {
      const body = await readFile(path.join(root, file));
      response.writeHead(200, {
        "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
        "cache-control": "no-store",
      });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${server.address().port}/`;

  browser = await launchBrowser(process.env.BROWSER);
  console.log(`Testing in ${await browser.version()}`);
});

after(async () => {
  await browser?.close();
  server?.close();
});

// ---------- Helpers ----------
async function waitFor(expression) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await browser.evaluate(expression).catch(() => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out: ${expression}`);
}

async function open() {
  await browser.goto(url);
  await waitFor(`document.querySelectorAll(".product-card").length === 9`);
}

const card = (index) => `document.querySelectorAll(".product-card")[${index}]`;
const click = (selector) => browser.evaluate(`document.querySelector('${selector}').click()`);
const add = (index) => browser.evaluate(`${card(index)}.querySelector(".add-button").click()`);
const increase = (index) =>
  browser.evaluate(`${card(index)}.querySelector("[data-action=increase]").click()`);
const decrease = (index) =>
  browser.evaluate(`${card(index)}.querySelector("[data-action=decrease]").click()`);

// Everything the user can see about the order
const view = () => browser.evaluate(`(() => {
  const texts = (selector) => [...document.querySelectorAll(selector)]
    .map((element) => element.textContent.replace(/\\s+/g, " ").trim());
  return {
    title: texts("#cart-title")[0],
    rows: texts(".cart-item"),
    total: texts("#cart-total")[0],
    emptyShown: !document.querySelector("#cart-empty").hidden,
    selected: document.querySelectorAll(".is-selected").length,
    focus: document.activeElement.getAttribute("aria-label") ?? document.activeElement.id,
  };
})()`);

const brokenImages = (selector) => browser.evaluate(`Promise.all(
  [...document.querySelectorAll('${selector}')].map((image) =>
    image.decode().then(() => null, () => image.src))
).then((results) => results.filter(Boolean))`);

beforeEach(async () => {
  dataOverride = null;
  await browser.setViewport(1440, 900);
  await open();
  await browser.evaluate("localStorage.clear()");
  await open();
  browser.errors.length = 0;
});

const noErrors = () => assert.deepEqual(browser.errors, []);

// ---------- Tests ----------
test("product cards and images come from data.json", async () => {
  const data = JSON.parse(await readFile(path.join(root, "data.json"), "utf8"));
  const cards = await browser.evaluate(`[...document.querySelectorAll(".product-card")].map((c) =>
    [".product-card__name", ".product-card__category", ".product-card__price"]
      .map((selector) => c.querySelector(selector).textContent))`);

  assert.deepEqual(cards, data.map((p) => [p.name, p.category, `$${p.price.toFixed(2)}`]));
  assert.deepEqual(await brokenImages("img"), []);
  noErrors();
});

test("the WOFF2 font is used", async () => {
  await browser.evaluate("document.fonts.ready.then(() => true)");
  const statuses = await browser.evaluate(`[...document.fonts]
    .filter((font) => font.family.includes("Red Hat Text")).map((font) => font.status)`);

  assert.deepEqual(statuses, ["loaded"]);
  assert.ok(requested.some((file) => file.endsWith(".woff2")));
  assert.ok(!requested.some((file) => file.endsWith(".ttf")), "TTF fallback was downloaded");
});

test("add to cart, change quantity and totals", async () => {
  await add(0);
  await add(1);
  await increase(1);
  await increase(1);
  await decrease(1);

  const state = await view();
  assert.equal(state.title, "Your Cart (3)");
  assert.equal(state.total, "$20.50");
  assert.equal(state.rows.length, 2);
  assert.equal(state.selected, 2);
  assert.equal(state.emptyShown, false);
  noErrors();
});

test("decreasing to zero brings the Add button back and keeps focus", async () => {
  await add(0);
  await decrease(0);

  const state = await view();
  assert.equal(state.emptyShown, true);
  assert.equal(state.selected, 0);
  assert.equal(state.focus, "Add to Cart, Waffle with Berries");
  noErrors();
});

test("remove buttons and the empty state", async () => {
  await add(0);
  await add(1);
  await click(".remove-button");

  let state = await view();
  assert.equal(state.rows.length, 1);
  assert.match(state.focus, /^Remove /);

  await click(".remove-button");
  state = await view();
  assert.equal(state.title, "Your Cart (0)");
  assert.equal(state.emptyShown, true);
  assert.equal(state.focus, "cart-title");
  noErrors();
});

test("order confirmation and Start New Order", async () => {
  await click("#confirm-button");
  assert.equal(await browser.evaluate(`document.querySelector("#order-dialog").open`), false);

  await add(0);
  await increase(0);
  await add(8);
  await click("#confirm-button");
  assert.equal(await browser.evaluate(`document.querySelector("#order-dialog").open`), true);
  assert.equal(await browser.evaluate(`document.querySelectorAll(".order-item").length`), 2);
  assert.equal(await browser.evaluate(`document.querySelector("#order-total").textContent`), "$19.50");
  assert.deepEqual(await brokenImages(".order-item__image"), []);

  await click("#new-order-button");
  const state = await view();
  assert.equal(state.title, "Your Cart (0)");
  assert.equal(state.total, "$0.00");
  assert.equal(state.selected, 0);
  assert.equal(await browser.evaluate(`document.querySelector("#order-dialog").open`), false);

  await open(); // the finished order must not come back
  assert.equal((await view()).title, "Your Cart (0)");
  noErrors();
});

test("the cart survives a page reload", async () => {
  await add(3);
  await add(1);
  await increase(1);
  const earlier = await view();

  await open();
  const restored = await view();

  assert.deepEqual({ ...restored, focus: "" }, { ...earlier, focus: "" });
  await decrease(1); // the restored controls still work
  assert.equal((await view()).title, "Your Cart (2)");
  noErrors();
});

test("invalid or outdated stored data is handled", async () => {
  const load = async (text) => {
    await browser.evaluate(`localStorage.setItem("product-list-cart", ${JSON.stringify(text)})`);
    await open();
    return view();
  };

  for (const text of ["{oops", "{}", "[null]", '[{"id":"Waffle with Berries","quantity":-2}]']) {
    assert.equal((await load(text)).title, "Your Cart (0)", text);
  }

  const state = await load(JSON.stringify([
    { id: "A product that no longer exists", quantity: 4 },
    { id: "Waffle with Berries", quantity: 2, price: 0.01 }, // a stored price is ignored
  ]));
  assert.equal(state.title, "Your Cart (2)");
  assert.equal(state.total, "$13.00");
  noErrors();
});

test("responsive layout from 320px to 1920px", async () => {
  await add(0);
  await add(1);

  for (const width of [320, 375, 639, 640, 768, 1119, 1120, 1440, 1920]) {
    await browser.setViewport(width, 900);
    const size = width >= 1120 ? "desktop" : width >= 640 ? "tablet" : "mobile";
    await waitFor(`[...document.querySelectorAll(".product-card__image")]
      .every((image) => image.complete && image.currentSrc.endsWith("-${size}.jpg"))`);

    const layout = await browser.evaluate(`({
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      columns: getComputedStyle(document.querySelector("#product-list")).gridTemplateColumns.split(" ").length,
    })`);
    assert.deepEqual(layout, { overflow: false, columns: width >= 640 ? 3 : 1 }, `width ${width}`);
  }
  noErrors();
});

test("a problem with data.json shows a message", async () => {
  const cases = [
    [500, "{}", "We couldn't load the products. Please refresh the page and try again."],
    [200, "[{oops", "We couldn't load the products. Please refresh the page and try again."],
    [200, "[]", "No products are available right now."],
  ];
  for (const [status, body, message] of cases) {
    dataOverride = { status, body };
    await browser.goto(url);
    await waitFor(`!document.querySelector("#products-error").hidden`);
    assert.equal(
      await browser.evaluate(`document.querySelector("#products-error").textContent`), message);
  }
});

// Chrome and Edge block ES modules on file://, Firefox allows them
test("opening index.html directly from disk", async () => {
  await browser.goto(pathToFileURL(path.join(root, "index.html")).href);

  if (process.env.BROWSER === "firefox") {
    await waitFor(`document.querySelectorAll(".product-card").length === 9`);
  } else {
    await waitFor(`!document.querySelector("#products-error").hidden`);
    assert.equal(await browser.evaluate(`document.querySelectorAll(".product-card").length`), 0);
  }
});
