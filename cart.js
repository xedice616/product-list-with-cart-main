// Cart state and calculations. Nothing here touches the page.
import { toCents, validateProduct } from "./products.js";

// The only place where the order is stored: product id -> { product, quantity }.
// A Map cannot hold the same id twice and remembers the order of adding.
const items = new Map();

export function addToCart(product) {
  if (!validateProduct(product)) return;

  if (items.has(product.id)) {
    increaseQuantity(product.id);
  } else {
    items.set(product.id, { product, quantity: 1 });
  }
}

// Used when a saved order is put back
export function restoreItem(product, quantity) {
  if (!validateProduct(product) || !Number.isInteger(quantity) || quantity < 1) return;
  items.set(product.id, { product, quantity });
}

export function increaseQuantity(id) {
  const item = items.get(id);
  if (item) item.quantity += 1;
}

export function decreaseQuantity(id) {
  const item = items.get(id);
  if (!item) return;

  item.quantity -= 1;
  if (item.quantity === 0) removeFromCart(id);
}

export function removeFromCart(id) {
  items.delete(id);
}

export function clearCart() {
  items.clear();
}

export function getItems() {
  return [...items.values()];
}

export function getQuantity(id) {
  return items.get(id)?.quantity ?? 0;
}

function getItemTotalInCents({ product, quantity }) {
  return toCents(product.price) * quantity;
}

export function getItemTotal(item) {
  return getItemTotalInCents(item) / 100;
}

export function getCartCount() {
  return getItems().reduce((count, item) => count + item.quantity, 0);
}

export function getCartTotal() {
  return getItems().reduce((cents, item) => cents + getItemTotalInCents(item), 0) / 100;
}
