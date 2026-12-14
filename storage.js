// Keeps the order between page reloads. Only ids and quantities are saved,
// so names and prices always come from the current data.json.

const STORAGE_KEY = "product-list-cart";
const MAX_QUANTITY = 999;

// The browser can block storage completely, then even reading the property fails
function getStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function saveCart(items, storage = getStorage()) {
  const entries = items.map(({ product, quantity }) => ({ id: product.id, quantity }));

  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // storage is full or blocked: the cart still works until the page is closed
  }
}

// Returns only the entries that make sense; anything else is ignored
export function loadCart(storage = getStorage()) {
  try {
    const entries = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(entries)) return [];

    return entries
      .filter((entry) => typeof entry?.id === "string" &&
        Number.isInteger(entry.quantity) && entry.quantity > 0)
      .map(({ id, quantity }) => ({ id, quantity: Math.min(quantity, MAX_QUANTITY) }));
  } catch {
    return []; // the saved text is not valid JSON
  }
}
