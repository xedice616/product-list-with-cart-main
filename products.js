// Product data: loading and validation. Nothing here touches the page.

export const PLACEHOLDER_IMAGE = "./assets/images/illustration-empty-cart.svg";
const IMAGE_SIZES = ["mobile", "tablet", "desktop", "thumbnail"];

function isText(value) {
  return typeof value === "string" && value.trim() !== "";
}

// Money is calculated in whole cents to avoid errors like 0.1 + 0.2
export function toCents(amount) {
  return Math.round(amount * 100);
}

// A missing picture is replaced by another size, or by the placeholder
function validateImage(image) {
  const fallback = IMAGE_SIZES.map((size) => image?.[size]).find(isText) ?? PLACEHOLDER_IMAGE;

  return Object.fromEntries(
    IMAGE_SIZES.map((size) => [size, isText(image?.[size]) ? image[size] : fallback])
  );
}

// Returns a clean copy of a product, or null if it cannot be sold.
// Name and price are required. Category and images have fallbacks.
export function validateProduct(data) {
  if (!data || !isText(data.name)) return null;
  if (!Number.isFinite(data.price) || toCents(data.price) < 1) return null;

  return {
    id: String(data.id ?? data.name), // data.json has no id, so the name is used
    name: data.name,
    category: isText(data.category) ? data.category : "",
    price: toCents(data.price) / 100,
    image: validateImage(data.image),
  };
}

// Keeps only valid products with a unique id and name
function validateProducts(data) {
  if (!Array.isArray(data)) throw new Error("data.json must contain an array");

  const products = [];
  data.forEach((entry, index) => {
    const product = validateProduct(entry);
    const isDuplicate = product &&
      products.some((other) => other.id === product.id || other.name === product.name);

    if (!product || isDuplicate) {
      console.warn(`data.json: item ${index} was skipped (invalid or duplicate)`);
    } else {
      products.push(product);
    }
  });
  return products;
}

export async function loadProducts() {
  const response = await fetch("./data.json");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const data = await response.json();
  const products = validateProducts(data);

  return { products, skippedCount: data.length - products.length };
}
