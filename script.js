// User interface: draws the page and reacts to clicks.
import { loadProducts, PLACEHOLDER_IMAGE } from "./products.js";
import * as cart from "./cart.js";
import { loadCart, saveCart } from "./storage.js";

// ---------- Elements ----------
const $ = (selector) => document.querySelector(selector);

const productList = $("#product-list");
const productsError = $("#products-error");

const cartTitle = $("#cart-title");
const cartCount = $("#cart-count");
const cartEmpty = $("#cart-empty");
const cartContent = $("#cart-content");
const cartList = $("#cart-items");
const cartTotal = $("#cart-total");
const cartStatus = $("#cart-status");
const confirmButton = $("#confirm-button");

const orderDialog = $("#order-dialog");
const orderList = $("#order-items");
const orderTotal = $("#order-total");
const newOrderButton = $("#new-order-button");

const productTemplate = $("#product-template");
const cartItemTemplate = $("#cart-item-template");
const orderItemTemplate = $("#order-item-template");

// Elements on the page, found by product id
const productCards = new Map(); // id -> { product, card, addButton, ... }
const cartRows = new Map(); // id -> <li>

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// ---------- Helpers ----------
function formatPrice(amount) {
  return `$${amount.toFixed(2)}`;
}

function cloneTemplate(template) {
  return template.content.firstElementChild.cloneNode(true);
}

function setText(parent, selector, text) {
  parent.querySelector(selector).textContent = text;
}

// Shows a placeholder if a picture cannot be downloaded
function setImage(image, source) {
  image.addEventListener("error", () => {
    image.closest("picture")?.querySelectorAll("source").forEach((item) => item.remove());
    image.src = PLACEHOLDER_IMAGE;
    image.classList.add("is-missing");
  }, { once: true });
  image.src = source;
}

// A short fade that draws the eye to what has just changed
function flash(element) {
  if (!element || reducedMotion.matches) return;
  element.animate([{ opacity: 0.2 }, { opacity: 1 }], 300);
}

// ---------- Product cards ----------
function createProductCard(product) {
  const listItem = cloneTemplate(productTemplate);
  const card = listItem.querySelector(".product-card");
  const image = card.querySelector(".product-card__image");
  const addButton = card.querySelector(".add-button");
  const quantityBox = card.querySelector(".quantity");
  const quantityValue = card.querySelector(".quantity__value");
  const decreaseButton = card.querySelector("[data-action='decrease']");
  const increaseButton = card.querySelector("[data-action='increase']");

  listItem.dataset.id = product.id;

  card.querySelector(".source-desktop").srcset = product.image.desktop;
  card.querySelector(".source-tablet").srcset = product.image.tablet;
  image.alt = product.name;
  setImage(image, product.image.mobile);

  setText(card, ".product-card__category", product.category);
  setText(card, ".product-card__name", product.name);
  setText(card, ".product-card__price", formatPrice(product.price));

  addButton.setAttribute("aria-label", `Add to Cart, ${product.name}`);
  quantityBox.setAttribute("aria-label", `Quantity of ${product.name}`);
  decreaseButton.setAttribute("aria-label", `Decrease quantity of ${product.name}`);
  increaseButton.setAttribute("aria-label", `Increase quantity of ${product.name}`);

  productCards.set(product.id, {
    product, card, addButton, quantityBox, quantityValue, increaseButton,
  });
  return listItem;
}

function renderProducts(products) {
  productList.append(...products.map(createProductCard));
}

// Shows the Add button or the quantity control
function renderProductCard(id) {
  const { card, addButton, quantityBox, quantityValue } = productCards.get(id);
  const quantity = cart.getQuantity(id);

  card.classList.toggle("is-selected", quantity > 0);
  addButton.hidden = quantity > 0;
  quantityBox.hidden = quantity === 0;
  quantityValue.textContent = quantity;
}

// ---------- Cart ----------
// Texts that the cart and the order dialog have in common
function fillItem(element, item) {
  setText(element, ".item-name", item.product.name);
  setText(element, ".item-quantity", `${item.quantity}x`);
  setText(element, ".item-unit-price", `@ ${formatPrice(item.product.price)}`);
  setText(element, ".item-subtotal", formatPrice(cart.getItemTotal(item)));
}

function createCartRow(product) {
  const row = cloneTemplate(cartItemTemplate);

  row.dataset.id = product.id;
  row.querySelector(".remove-button")
    .setAttribute("aria-label", `Remove ${product.name} from cart`);

  cartRows.set(product.id, row);
  cartList.append(row);
  return row;
}

// Adds, updates or removes only the row of one product
function renderCartRow(product) {
  const quantity = cart.getQuantity(product.id);

  if (quantity === 0) {
    cartRows.get(product.id)?.remove();
    cartRows.delete(product.id);
    return;
  }

  const row = cartRows.get(product.id) ?? createCartRow(product);
  fillItem(row, { product, quantity });
}

function renderCartSummary() {
  const count = cart.getCartCount();

  cartCount.textContent = count;
  cartEmpty.hidden = count > 0;
  cartContent.hidden = count === 0;
  cartTotal.textContent = formatPrice(cart.getCartTotal());
}

// Call after every change of one product
function updateInterface(product) {
  const quantity = cart.getQuantity(product.id);

  renderProductCard(product.id);
  renderCartRow(product);
  renderCartSummary();
  saveCart(cart.getItems());

  cartStatus.textContent = quantity === 0
    ? `${product.name} removed from cart`
    : `${product.name}, quantity ${quantity}`;

  flash(productCards.get(product.id).quantityValue);
  flash(cartRows.get(product.id));
  flash(cartCount);
  flash(cartTotal);
}

// Puts the saved order back. Products that no longer exist are ignored.
function restoreCart(products) {
  for (const { id, quantity } of loadCart()) {
    const product = products.find((item) => item.id === id);
    if (!product) continue;

    cart.restoreItem(product, quantity);
    renderProductCard(id);
    renderCartRow(product);
  }
  renderCartSummary();
}

// ---------- Order confirmation ----------
function createOrderItem(item) {
  const element = cloneTemplate(orderItemTemplate);

  setImage(element.querySelector(".order-item__image"), item.product.image.thumbnail);
  fillItem(element, item);
  return element;
}

function openOrderDialog() {
  const items = cart.getItems();
  if (items.length === 0) return; // an empty order cannot be confirmed

  orderList.replaceChildren(...items.map(createOrderItem));
  orderTotal.textContent = formatPrice(cart.getCartTotal());
  orderDialog.showModal();
  orderDialog.scrollTop = 0;
}

function startNewOrder() {
  cart.clearCart();
  cartList.replaceChildren();
  cartRows.clear();
  productCards.forEach((_, id) => renderProductCard(id));
  renderCartSummary();
  saveCart(cart.getItems());

  orderDialog.close();
  cartStatus.textContent = "Your cart is empty. You can start a new order.";
  productCards.values().next().value?.addButton.focus();
}

// ---------- Events ----------
// One listener for all product cards (event delegation)
productList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const id = button.closest("li").dataset.id;
  const { product, addButton, increaseButton } = productCards.get(id);
  const { action } = button.dataset;

  if (action === "add") cart.addToCart(product);
  if (action === "increase") cart.increaseQuantity(id);
  if (action === "decrease") cart.decreaseQuantity(id);
  updateInterface(product);

  // keep keyboard focus when the clicked button has just been hidden
  if (action === "add") increaseButton.focus();
  if (cart.getQuantity(id) === 0) addButton.focus();
});

// One listener for all remove buttons
cartList.addEventListener("click", (event) => {
  const button = event.target.closest(".remove-button");
  if (!button) return;

  const row = button.closest("li");
  const neighbour = row.nextElementSibling ?? row.previousElementSibling;
  const { product } = productCards.get(row.dataset.id);

  cart.removeFromCart(product.id);
  updateInterface(product);

  // keep keyboard focus inside the cart
  (neighbour?.querySelector(".remove-button") ?? cartTitle).focus();
});

confirmButton.addEventListener("click", openOrderDialog);
newOrderButton.addEventListener("click", startNewOrder);

// ---------- Start ----------
function showProductsMessage(message) {
  productsError.textContent = message;
  productsError.hidden = false;
}

async function start() {
  try {
    const { products, skippedCount } = await loadProducts();
    renderProducts(products);
    restoreCart(products);

    if (products.length === 0) {
      showProductsMessage("No products are available right now.");
    } else if (skippedCount > 0) {
      showProductsMessage("Some products are currently unavailable.");
    }
  } catch (error) {
    // details are for developers only (note: fetch needs a local server)
    console.error("Could not load data.json", error);
    showProductsMessage("We couldn't load the products. Please refresh the page and try again.");
  }
}

start();
