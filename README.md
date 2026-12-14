# Product List with Cart

A dessert shop page with a working shopping cart, built as a solution to the [Frontend Mentor](https://www.frontendmentor.io) "Product list with cart" challenge. It uses plain HTML, CSS and JavaScript, with no framework, no build step and no packages to install.

The purpose of the project is to practise rendering data from JSON, managing state in JavaScript and building an accessible, responsive interface from a design.

![Design reference of the challenge](./preview.jpg)

## Features

- Product cards are rendered from `data.json`
- Add to Cart, increase and decrease the quantity, remove a product
- Cart count, line totals and order total update immediately
- Empty cart state
- Order confirmation dialog and "Start New Order"
- The cart is kept when the page is reloaded (`localStorage`)
- Responsive layout: mobile, tablet (from 640px) and desktop (from 1120px)
- Keyboard focus is managed, cart changes are announced to screen readers, and animations respect "reduced motion"
- A message is shown if the products cannot be loaded

## Technologies

- HTML5 (`<template>`, `<picture>`, `<dialog>`)
- CSS3 (Grid, Flexbox, custom properties, media queries)
- JavaScript (Vanilla JS) with ES Modules
- JSON

## Project structure

```
index.html        Page markup and HTML templates
styles.css        All styles, mobile first
script.js         User interface: rendering and event handling
cart.js           Cart state and calculations
products.js       Loading and validating the product data
storage.js        Saving and restoring the cart
data.json         Product data
assets/           Images and fonts
design/           Design files of the challenge
tests/
  unit.test.js    Tests for cart.js, products.js and storage.js
  e2e.js          Tests of the whole page in a browser
  browser.js      Small browser driver used by e2e.js
package.json      Test and start commands (no dependencies)
style-guide.md    Colours and typography of the challenge
```

`cart.js`, `products.js` and `storage.js` never touch the page. Only `script.js` does. The cart is stored in a `Map`, money is added up in whole cents, and only product ids and quantities are saved, so prices always come from `data.json`.

## Installation and running

There is nothing to install for the app itself. You need a local web server; the one below comes with [Python 3](https://www.python.org/downloads/).

1. Download or clone the project.
2. Open a terminal in the project folder (the one that contains `index.html`).
3. Start the server:

   ```bash
   python -m http.server 5500
   ```

4. Open <http://localhost:5500> in the browser.
5. Press `Ctrl + C` in the terminal to stop the server.

### Why not just open `index.html`?

Opened from disk, the address starts with `file://`. Chrome and Edge treat such pages as having no origin and block both ES modules and `fetch("./data.json")`, so the page only shows an error message. Firefox currently allows it, but a local server behaves the same way in every browser.

## Testing

The tests need [Node.js](https://nodejs.org/) 22 or newer (they were run with Node 24). No `npm install` is required.

**Unit tests** (cart calculations, data validation, saved cart):

```bash
npm test
```

**End-to-end tests** (the real page in a headless browser; the browser must be installed):

```bash
npm run test:e2e
```

Chrome is used by default. To choose another browser, set `BROWSER` to `edge` or `firefox`:

```bash
# PowerShell
$env:BROWSER = "firefox"; npm run test:e2e

# macOS, Linux, Git Bash
BROWSER=firefox npm run test:e2e
```

If the browser is installed in an unusual place, set `BROWSER_PATH` to its executable.

## Browser support

| Browser | Status |
|---|---|
| Chrome 158 (Windows) | All end-to-end tests passed |
| Edge 159 (Windows) | All end-to-end tests passed |
| Firefox 148 (Windows) | All end-to-end tests passed |
| Safari (macOS, iOS) | **Not tested** |

Judging by the features used, Safari 15.4+, Chrome and Edge 105+ and Firefox 121+ should work. These minimum versions have not been tested.

## Known limitations

- Not tested in Safari, on a real phone or with a screen reader.
- The cart is saved in one browser only and is not synchronised between open tabs.
- A restored quantity is limited to 999.
- The price of Salted Caramel Brownie is $4.50, as in `data.json`; the design shows $5.50.
- The border of the "Add to Cart" button has a contrast of 2.99:1, slightly below the 3:1 guideline. The colour comes from the challenge style guide.
- The author name in the page footer is still a placeholder.

## Author

*Your Name Here* (replace this and the footer in `index.html`)

Challenge by [Frontend Mentor](https://www.frontendmentor.io?ref=challenge). The Red Hat Text font is licensed under the [SIL Open Font License](./assets/fonts/OFL.txt).
