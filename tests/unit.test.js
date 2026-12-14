// Unit tests for the logic modules. Run: node --test tests/unit.test.js
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import * as cart from "../cart.js";
import { validateProduct, toCents, PLACEHOLDER_IMAGE } from "../products.js";
import { loadCart, saveCart } from "../storage.js";

const product = (name, price) => validateProduct({ name, price });

// Behaves like localStorage, but lives in memory
function fakeStorage(initial) {
  let value = initial ?? null;
  return { getItem: () => value, setItem: (key, text) => { value = text; } };
}

beforeEach(() => cart.clearCart());

test("adding the same product twice increases its quantity", () => {
  const waffle = product("Waffle", 6.5);
  cart.addToCart(waffle);
  cart.addToCart(waffle);

  assert.equal(cart.getItems().length, 1);
  assert.equal(cart.getQuantity("Waffle"), 2);
});

test("totals are exact", () => {
  cart.addToCart(product("A", 0.1));
  cart.addToCart(product("B", 0.2));

  assert.equal(cart.getCartTotal(), 0.3);
  assert.equal(cart.getCartCount(), 2);
});

test("decreasing to zero and removing take the product out", () => {
  cart.addToCart(product("A", 1));
  cart.addToCart(product("B", 2));
  cart.decreaseQuantity("A");
  cart.removeFromCart("B");

  assert.deepEqual(cart.getItems(), []);
  assert.equal(cart.getCartTotal(), 0);
});

test("invalid input does not change the cart", () => {
  cart.addToCart(null);
  cart.addToCart({ id: "x", name: "x", price: "1" });
  cart.increaseQuantity("missing");
  cart.restoreItem(product("A", 1), 0);
  cart.restoreItem(product("A", 1), 1.5);

  assert.deepEqual(cart.getItems(), []);
});

test("product validation", () => {
  assert.equal(validateProduct({ name: "", price: 1 }), null);
  assert.equal(validateProduct({ name: "x", price: -1 }), null);
  assert.equal(validateProduct({ name: "x", price: NaN }), null);
  assert.equal(validateProduct({ name: "x", price: 1 }).image.mobile, PLACEHOLDER_IMAGE);
  assert.equal(toCents(5.5), 550);
});

test("every product in data.json is valid and unique", async () => {
  const data = JSON.parse(await readFile(new URL("../data.json", import.meta.url), "utf8"));
  const products = data.map(validateProduct);

  assert.ok(products.every(Boolean));
  assert.equal(new Set(products.map((item) => item.id)).size, data.length);
});

test("a saved cart can be loaded again; only ids and quantities are stored", () => {
  const storage = fakeStorage();
  cart.restoreItem(product("A", 1), 3);
  saveCart(cart.getItems(), storage);

  assert.equal(storage.getItem(), '[{"id":"A","quantity":3}]');
  assert.deepEqual(loadCart(storage), [{ id: "A", quantity: 3 }]);
});

test("invalid stored data is ignored", () => {
  for (const text of ["{oops", "{}", "null", '"text"', "[null, 5, {}]"]) {
    assert.deepEqual(loadCart(fakeStorage(text)), [], text);
  }

  const mixed = JSON.stringify([
    { id: "A", quantity: -1 }, { id: "B", quantity: "2" }, { id: 3, quantity: 1 },
    { id: "C", quantity: 1.5 }, { id: "D", quantity: 5000, price: 0 },
  ]);
  assert.deepEqual(loadCart(fakeStorage(mixed)), [{ id: "D", quantity: 999 }]);
});

test("blocked storage does not break anything", () => {
  const blocked = {
    getItem: () => { throw new Error("blocked"); },
    setItem: () => { throw new Error("blocked"); },
  };

  assert.doesNotThrow(() => saveCart([], blocked));
  assert.deepEqual(loadCart(blocked), []);
  assert.deepEqual(loadCart(null), []);
});
