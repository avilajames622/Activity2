/* ================= IMAGE / ICON ASSET RESOLVER =================
   Drop any picture into the images/ folder to replace an icon or photo.
   - Icons:   images/<name>.png|jpg|jpeg|svg|webp|gif  (e.g. images/search.png)
   - Photos:  images/<name>.jpg by default, any other format also works
   - Nothing found => the original SVG/text (or a clean empty space) is kept.
   Uses <img> probing, so it works on file:// and on a local server.
   NOTE: every DOM lookup below is null-safe — one missing element in the
   markup no longer aborts the rest of the script. */
const ASSET_EXTS = ['png', 'jpg', 'jpeg', 'svg', 'webp', 'gif'];
const PHOTO_EXTS = ['jpg', 'png', 'jpeg', 'webp', 'gif', 'svg'];
const assetCache = new Map();

/* null-safe element helpers */
const byId = (id) => document.getElementById(id);
const bySel = (sel) => document.querySelector(sel);

function resolveAsset(name) {
  if (assetCache.has(name)) return assetCache.get(name);
  const promise = new Promise((resolve) => {
    let i = 0;
    const tryNext = () => {
      if (i >= ASSET_EXTS.length) { resolve(null); return; }
      const url = `images/${name}.${ASSET_EXTS[i++]}`;
      const probe = new Image();
      probe.onload = () => resolve(url);
      probe.onerror = tryNext;
      probe.src = url;
    };
    tryNext();
  });
  assetCache.set(name, promise);
  return promise;
}

function makeAssetImg(name, width, height) {
  const img = document.createElement('img');
  img.setAttribute('data-asset', name);
  img.setAttribute('data-asset-done', '1');
  img.alt = '';
  if (width) img.setAttribute('width', width);
  if (height) img.setAttribute('height', height);
  return img;
}

function applyAsset(el) {
  if (!el) return;
  const name = el.getAttribute('data-asset');
  if (!name || el.getAttribute('data-asset-done')) return;
  el.setAttribute('data-asset-done', '1');
  resolveAsset(name).then((url) => {
    if (!url || !el.isConnected) return;
    const tag = el.tagName.toLowerCase();
    if (tag === 'svg') {
      // swap the inline SVG for the picture, keeping the exact same size
      const img = makeAssetImg(name, el.getAttribute('width'), el.getAttribute('height'));
      img.src = url;
      el.replaceWith(img);
    } else if (tag === 'img') {
      el.src = url;
    } else {
      // text/icon container (avatar, stars, hamburger, confirm tick...)
      const img = makeAssetImg(name);
      img.src = url;
      el.textContent = '';
      el.appendChild(img);
    }
  });
}

function applyAssets(root) {
  (root || document).querySelectorAll('[data-asset]').forEach(applyAsset);
}

/* Featured tile: drop images/featured-bg.* to replace the brown background */
function applyBackgroundAsset(el) {
  if (!el) return;
  const name = el.getAttribute('data-bg');
  if (!name || el.getAttribute('data-bg-done')) return;
  el.setAttribute('data-bg-done', '1');
  resolveAsset(name).then((url) => {
    if (!url || !el.isConnected) return;
    el.style.backgroundImage = `url("${url}")`;
    el.classList.add('has-bg');
  });
}

function applyBackgroundAssets(root) {
  (root || document).querySelectorAll('[data-bg]').forEach(applyBackgroundAsset);
}

/* ---------- Photos: any extension, natural "no image" when missing ---------- */
function setPhoto(img, url) {
  if (!img) return;
  img._photoBase = null;
  img._photoTried = [];
  img.style.display = '';
  if (img.parentElement) img.parentElement.classList.remove('img-missing');
  img.src = url;
}

/* Parse a local images/... photo URL. Handles images/x.jpg, ./images/x.jpg,
   /assets/images/x.jpg and strips query/hash. Returns null for external URLs. */
function photoInfoFromSrc(src) {
  const clean = (src || '').split(/[?#]/)[0];
  const m = /^(.*\/)?images\/(.+?)\.([A-Za-z0-9]+)$/.exec(clean);
  if (!m) return null;
  return { base: (m[1] || '') + 'images/' + m[2], ext: m[3].toLowerCase() };
}

function watchPhotoError(img) {
  const info = photoInfoFromSrc(img.getAttribute('src') || '');
  if (!info) {
    // external/remote photo failed (hotlink blocked, offline, 404): hide it
    // cleanly instead of showing the native broken-image icon
    img.style.display = 'none';
    if (img.parentElement) img.parentElement.classList.add('img-missing');
    return;
  }
  const { base, ext } = info;
  if (img._photoBase !== base) {
    img._photoBase = base;
    img._photoTried = [];
    img.style.display = '';
    if (img.parentElement) img.parentElement.classList.remove('img-missing');
  }
  if (img._photoTried.indexOf(ext) === -1) img._photoTried.push(ext);
  const next = PHOTO_EXTS.find((e) => img._photoTried.indexOf(e) === -1);
  if (next) { img.src = `${base}.${next}`; return; }
  // every format missing -> hide naturally, no broken-image icon
  img.style.display = 'none';
  if (img.parentElement) img.parentElement.classList.add('img-missing');
}

// error doesn't bubble, but capture on document still sees every <img> failure
document.addEventListener('error', (e) => {
  const el = e.target;
  if (el && el.tagName === 'IMG') watchPhotoError(el);
}, true);

// images that failed before this script ran (cached/404 during parsing)
document.querySelectorAll('img[src]').forEach((img) => {
  if (!img.complete || img.naturalWidth !== 0) return;
  if (!photoInfoFromSrc(img.getAttribute('src') || '')) return;
  const confirm = new Image(); // re-check: a loaded file may just have no intrinsic size (SVG)
  confirm.onload = () => {};
  confirm.onerror = () => watchPhotoError(img);
  confirm.src = img.getAttribute('src');
});

/* ---------- Browser tab icon (images/favicon.ico / .png / .svg) ---------- */
function installFavicon() {
  const candidates = [
    ['images/favicon.ico', 'image/x-icon'],
    ['images/favicon.png', 'image/png'],
    ['images/favicon.svg', 'image/svg+xml']
  ];
  let i = 0;
  const tryNext = () => {
    if (i >= candidates.length) return;
    const href = candidates[i][0];
    const type = candidates[i][1];
    i += 1;
    const probe = new Image();
    probe.onload = () => {
      if (document.querySelector('link[rel~="icon"]')) return;
      const link = document.createElement('link');
      link.rel = 'icon';
      link.href = href;
      link.type = type;
      document.head.appendChild(link);
    };
    probe.onerror = tryNext;
    probe.src = href;
  };
  tryNext();
}

document.addEventListener('DOMContentLoaded', () => {

  /* ================= PRODUCT DATA ================= */
  const PRODUCTS = [
    { id: 'glazed-donut',     name: 'Glazed Donut',      price: 45, img: 'https://i.pinimg.com/736x/a4/0d/fb/a40dfbf27d812616d1f4085aa7659b7b.jpg',    desc: 'Classic yeast-raised donut, hand-dipped in a warm vanilla glaze while still fresh from the fryer.' },
    { id: 'cinnamon-roll',    name: 'Cinnamon Roll',     price: 75, img: 'https://i.pinimg.com/736x/3c/05/69/3c05697e1a2abb118021be93470e1d54.jpg' },
    { id: 'choc-donut',        name: 'Choc. Donut',       price: 55, img: 'https://i.pinimg.com/736x/00/3f/38/003f38994ecabfe1a830919184ac9343.jpg' },
    { id: 'sugar-twist',       name: 'Sugar Twist',       price: 45, img: 'https://i.pinimg.com/736x/bb/1c/46/bb1c46084296ddfb63335891e4db2480.jpg',     desc: 'Twisted brioche dough, deep-fried until golden and rolled in cinnamon sugar.' },
    { id: 'fruit-tart',        name: 'Fruit Tart',         price: 85, img: 'https://i.pinimg.com/736x/d3/91/65/d39165fa81de925a4a3708e0d86ba5fc.jpg',      desc: 'Buttery tart shell with vanilla pastry cream, topped with seasonal fruit.' },
    { id: 'grissini',          name: 'Grissini',          price: 60, img: 'https://i.pinimg.com/1200x/1d/c2/66/1dc266a2a93539684ec4ade7eb0eef69.jpg',        desc: 'Thin, crisp Italian breadsticks baked with olive oil and flaked sea salt.' },
    { id: 'berry-danish',      name: 'Berry Danish',       price: 65, img: 'https://i.pinimg.com/1200x/dc/ab/af/dcabafc6a18a00b71b12d3bc1c17e9f5.jpg',     desc: 'Flaky laminated pastry filled with a mixed berry compote.' },
    { id: 'sourdough-loaf',    name: 'Sourdough Loaf',    price: 95, img: 'https://i.pinimg.com/736x/75/d4/d2/75d4d20de7860a933cd1b0afc28464bd.jpg',   desc: 'Naturally leavened sourdough, proofed for 24 hours for a deep, tangy crumb and crackling crust.' },
    { id: 'baguette',          name: 'Baguette',          price: 85, img: 'https://i.pinimg.com/236x/60/d7/a6/60d7a670bc98f14e6f2eae1530f1cd66.jpg',        desc: 'Classic French baguette with a crisp crust and an airy, open crumb.' },
    { id: 'croissant',         name: 'Croissant',          price: 65, img:'https://i.pinimg.com/1200x/b6/2c/30/b62c302cd14bd1d4ea15f80883e6db40.jpg',        desc: 'All-butter croissant, laminated by hand and baked to a golden, flaky finish.' },
    { id: 'choc-croissant',    name: 'Choc. Croissant',   price: 105, img: 'https://i.pinimg.com/736x/40/68/91/4068916f81fc85625e4d2d450c5fd820.jpg',   desc: 'Buttery croissant dough wrapped around two batons of dark chocolate.' },
    { id: 'bagel',             name: 'Bagel',             price: 55, img: 'https://i.pinimg.com/236x/56/39/59/563959f384e3d6dc654735aaa254a7db.jpg',            desc: 'Boiled and baked New York–style bagel, chewy inside with a golden crust.' },
    { id: 'blueberry-muffin',  name: 'Blueberry Muffin',  price: 65, img: 'https://i.pinimg.com/736x/1f/49/63/1f4963a40dafb584e63e7c19ebb7c59e.jpg', desc: 'Moist vanilla muffin studded with wild blueberries and a crisp sugar top.' },
    { id: 'eclair',            name: 'Éclair',            price: 75, img: 'https://i.pinimg.com/1200x/82/93/84/8293847d490ee88bc1010a46f01d8fd2.jpg',           desc: 'Choux pastry piped and baked, filled with vanilla cream and topped with chocolate glaze.' },
    { id: 'macaron',           name: 'Macaron (Box of 3)',price: 60, img: 'https://i.pinimg.com/736x/28/4d/5f/284d5fd51730f94df1d6d29c907e94eb.jpg',          desc: 'Delicate almond meringue shells sandwiching a silky ganache filling.' },
  ];
  const INITIAL_VISIBLE = 7; // plus the featured brand card makes 8 tiles in the first view
  const DELIVERY_FEE = 4.50;

  let showingAll = false;
  let cart = {}; // id -> quantity

  const money = (n) => `$${(Number(n) || 0).toFixed(2)}`;
  const productById = (id) => PRODUCTS.find(p => p.id === id);

  /* ================= RENDER PRODUCT GRID ================= */
  const grid = byId('product-grid');
  const seeAllBtn = byId('see-all');

  function cardHTML(p) {
    return `
      <div class="card" data-id="${p.id}" tabindex="0" role="button" aria-label="View details for ${p.name}">
        <div class="thumb">
          <img src="${p.img}" alt="${p.name}" loading="lazy">
          <button class="add-btn" data-id="${p.id}" aria-label="Add ${p.name} to cart">+</button>
        </div>
        <div class="card-label"><span class="name">${p.name}</span><span class="price">${money(p.price)}</span></div>
      </div>`;
  }

  const featuredHTML = `
    <div class="card-featured" data-bg="featured-bg">
      <div class="thumb" style="display:flex;align-items:center;justify-content:center;">
        <svg data-asset="featured-logo" width="52" height="52" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2 L14 7 L19 7.5 L15.2 11 L16.3 16 L12 13.3 L7.7 16 L8.8 11 L5 7.5 L10 7 Z" fill="#1b1613"/>
        </svg>
      </div>
      <div class="featured-text">
        <div class="name">Maison Flour</div>
        <div class="tag">Baked Fresh Daily</div>
      </div>
    </div>`;

  function renderGrid() {
    if (!grid) return;
    const visibleProducts = showingAll ? PRODUCTS : PRODUCTS.slice(0, INITIAL_VISIBLE);
    let html = '';
    visibleProducts.forEach((p, i) => {
      html += cardHTML(p);
      if (i === 0) html += featuredHTML; // keep the brand tile in its original slot
    });
    grid.innerHTML = html;

    Array.from(grid.children).forEach((el, i) => {
      el.style.animationDelay = `${i * 50}ms`;
    });

    const remaining = PRODUCTS.length - INITIAL_VISIBLE;
    if (seeAllBtn) seeAllBtn.textContent = showingAll ? 'Show Less' : `See All (${remaining} more)`;

    wireCardEvents();
    applyAssets(grid);
    applyBackgroundAssets(grid);
  }

  function wireCardEvents() {
    if (!grid) return;
    grid.querySelectorAll('.card').forEach(card => {
      card.addEventListener('click', () => openProductModal(card.dataset.id));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openProductModal(card.dataset.id);
        }
      });
    });
    grid.querySelectorAll('.add-btn').forEach(btn => {
      resolveAsset('add').then((url) => {
        if (!url || !btn.isConnected || btn.querySelector('img') || btn.textContent.trim() !== '+') return;
        btn.textContent = '';
        const addImg = makeAssetImg('add');
        addImg.src = url;
        btn.appendChild(addImg);
      });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const product = productById(btn.dataset.id);
        if (!product) return;
        addToCart(product.id, 1);
        bumpAddButton(btn);
        showToast(`${product.name} added to cart`);
      });
    });
  }

  function bumpAddButton(btn) {
    const img = btn.querySelector('img');
    if (img) {
      const originalSrc = img.src;
      btn.classList.add('added');
      resolveAsset('added').then((url) => {
        if (url && btn.isConnected && btn.classList.contains('added')) img.src = url;
      });
      setTimeout(() => {
        if (!btn.isConnected) return;
        img.src = originalSrc;
        btn.classList.remove('added');
      }, 900);
      return;
    }
    const original = btn.textContent;
    btn.textContent = '✓';
    btn.classList.add('added');
    setTimeout(() => {
      if (!btn.isConnected) return;
      btn.textContent = original;
      btn.classList.remove('added');
    }, 900);
  }

  if (seeAllBtn) seeAllBtn.addEventListener('click', () => {
    showingAll = !showingAll;
    renderGrid();
    if (!showingAll) {
      const menuSec = byId('menu');
      if (menuSec) menuSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  if (grid) renderGrid();

  /* ================= CART STATE ================= */
  const cartBadge = byId('cart-badge');

  function cartCount() {
    return Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  }
  function cartSubtotal() {
    return Object.entries(cart).reduce((sum, [id, qty]) => {
      const p = productById(id);
      return sum + (p ? p.price * qty : 0);
    }, 0);
  }

  function addToCart(id, qty) {
    cart[id] = (cart[id] || 0) + qty;
    updateCartUI();
  }
  function setCartQty(id, qty) {
    if (qty <= 0) { delete cart[id]; }
    else { cart[id] = qty; }
    updateCartUI();
  }
  function removeFromCart(id) {
    delete cart[id];
    updateCartUI();
  }

  function updateCartUI() {
    const count = cartCount();
    if (cartBadge) {
      cartBadge.textContent = count;
      cartBadge.classList.toggle('show', count > 0);
      cartBadge.classList.remove('bump');
      void cartBadge.offsetWidth;
      cartBadge.classList.add('bump');
    }
    renderCartDrawer();
  }

  /* ================= CART DRAWER ================= */
  const cartDrawer = byId('cart-drawer');
  const cartBackdrop = byId('cart-backdrop');
  const cartItemsEl = byId('cart-items');
  const cartEmptyEl = byId('cart-empty');
  const cartFooterEl = byId('cart-footer');
  const cartSubtotalEl = byId('cart-subtotal');

  function renderCartDrawer() {
    const entries = Object.entries(cart);
    if (entries.length === 0) {
      if (cartItemsEl) {
        if (cartEmptyEl) {
          cartItemsEl.innerHTML = '';
          cartEmptyEl.hidden = false;
        } else {
          cartItemsEl.innerHTML = '<p class="cart-empty">Your cart is empty.</p>';
        }
      }
      if (cartFooterEl) cartFooterEl.style.display = 'none';
      return;
    }
    if (cartEmptyEl) cartEmptyEl.hidden = true;
    if (cartFooterEl) cartFooterEl.style.display = 'block';
    if (!cartItemsEl) return;

    cartItemsEl.innerHTML = entries.map(([id, qty]) => {
      const p = productById(id);
      if (!p) return '';
      return `
        <div class="cart-item" data-id="${id}">
          <img src="${p.img}" alt="${p.name}">
          <div class="cart-item-info">
            <div class="cart-item-name">${p.name}</div>
            <div class="cart-item-price">${money(p.price)} each</div>
            <div class="cart-item-controls">
              <div class="qty-stepper qty-stepper-sm">
                <button type="button" class="qty-btn cart-qty-minus" data-id="${id}" aria-label="Decrease quantity">−</button>
                <span>${qty}</span>
                <button type="button" class="qty-btn cart-qty-plus" data-id="${id}" aria-label="Increase quantity">+</button>
              </div>
              <button type="button" class="cart-remove" data-id="${id}" aria-label="Remove ${p.name}">Remove</button>
            </div>
          </div>
          <div class="cart-item-total">${money(p.price * qty)}</div>
        </div>`;
    }).join('');

    cartItemsEl.querySelectorAll('.cart-qty-plus').forEach(btn => {
      btn.addEventListener('click', () => setCartQty(btn.dataset.id, (cart[btn.dataset.id] || 0) + 1));
    });
    cartItemsEl.querySelectorAll('.cart-qty-minus').forEach(btn => {
      btn.addEventListener('click', () => setCartQty(btn.dataset.id, (cart[btn.dataset.id] || 0) - 1));
    });
    cartItemsEl.querySelectorAll('.cart-remove').forEach(btn => {
      btn.addEventListener('click', () => removeFromCart(btn.dataset.id));
    });

    if (cartSubtotalEl) cartSubtotalEl.textContent = money(cartSubtotal());
  }

  function openCart() {
    renderCartDrawer();
    if (cartDrawer) cartDrawer.classList.add('open');
    if (cartBackdrop) cartBackdrop.classList.add('show');
    document.body.classList.add('no-scroll');
  }
  function closeCart() {
    if (cartDrawer) cartDrawer.classList.remove('open');
    if (cartBackdrop) cartBackdrop.classList.remove('show');
    document.body.classList.remove('no-scroll');
  }

  const cartBtn = byId('cart-btn');
  const cartCloseBtn = byId('cart-close');
  if (cartBtn) cartBtn.addEventListener('click', openCart);
  if (cartCloseBtn) cartCloseBtn.addEventListener('click', closeCart);
  if (cartBackdrop) cartBackdrop.addEventListener('click', closeCart);

  /* ================= PRODUCT DETAIL MODAL ================= */
  const productBackdrop = byId('product-modal-backdrop');
  const productImg = byId('product-modal-img');
  const productTitle = byId('product-modal-title');
  const productPrice = byId('product-modal-price');
  const productDesc = byId('product-modal-desc');
  const productQtyEl = byId('product-modal-qty');
  const productTotalEl = byId('product-modal-total');
  const productAddBtn = byId('product-modal-add');

  let modalProduct = null;
  let modalQty = 1;

  function openProductModal(id) {
    const p = productById(id);
    if (!p || !productBackdrop) return;
    modalProduct = p;
    modalQty = 1;
    setPhoto(productImg, p.img);
    if (productImg) productImg.alt = p.name;
    if (productTitle) productTitle.textContent = p.name;
    if (productPrice) productPrice.textContent = money(p.price);
    if (productDesc) {
      productDesc.textContent = p.desc || '';
      productDesc.style.display = p.desc ? '' : 'none';
    }
    updateModalQty();
    productBackdrop.classList.add('show');
    document.body.classList.add('no-scroll');
  }
  function closeProductModal() {
    if (productBackdrop) productBackdrop.classList.remove('show');
    document.body.classList.remove('no-scroll');
  }
  function updateModalQty() {
    if (productQtyEl) productQtyEl.textContent = modalQty;
    if (productTotalEl) productTotalEl.textContent = money(modalProduct ? modalProduct.price * modalQty : 0);
  }

  const modalMinus = byId('product-modal-minus');
  const modalPlus = byId('product-modal-plus');
  const modalClose = byId('product-modal-close');
  if (modalMinus) modalMinus.addEventListener('click', () => {
    if (modalQty > 1) { modalQty--; updateModalQty(); }
  });
  if (modalPlus) modalPlus.addEventListener('click', () => {
    if (modalQty < 99) { modalQty++; updateModalQty(); }
  });
  if (productAddBtn) productAddBtn.addEventListener('click', () => {
    if (!modalProduct) return;
    addToCart(modalProduct.id, modalQty);
    showToast(`${modalProduct.name} ×${modalQty} added to cart`);
    closeProductModal();
  });
  if (modalClose) modalClose.addEventListener('click', closeProductModal);
  if (productBackdrop) productBackdrop.addEventListener('click', (e) => {
    if (e.target === productBackdrop) closeProductModal();
  });

  /* ================= CHECKOUT ================= */
  const checkoutBackdrop = byId('checkout-backdrop');
  const checkoutView = byId('checkout-view');
  const confirmationView = byId('confirmation-view');
  const checkoutForm = byId('checkout-form');
  const summaryItemsEl = byId('summary-items');
  const summarySubtotalEl = byId('summary-subtotal');
  const summaryDeliveryEl = byId('summary-delivery');
  const summaryTotalEl = byId('summary-total');
  const deliveryFieldsEl = byId('delivery-fields');

  function isDelivery() {
    const radio = byId('fulfillment-delivery');
    return !!(radio && radio.checked);
  }

  function renderSummary() {
    const entries = Object.entries(cart);
    if (summaryItemsEl) {
      summaryItemsEl.innerHTML = entries.map(([id, qty]) => {
        const p = productById(id);
        if (!p) return '';
        return `<div class="summary-item"><span>${qty} × ${p.name}</span><span>${money(p.price * qty)}</span></div>`;
      }).join('');
    }

    const subtotal = cartSubtotal();
    const delivery = isDelivery() ? DELIVERY_FEE : 0;
    if (summarySubtotalEl) summarySubtotalEl.textContent = money(subtotal);
    if (summaryDeliveryEl) summaryDeliveryEl.textContent = delivery > 0 ? money(delivery) : 'Free';
    if (summaryTotalEl) summaryTotalEl.textContent = money(subtotal + delivery);
  }

  function openCheckout() {
    if (cartCount() === 0) {
      showToast('Your cart is empty');
      return;
    }
    closeCart();
    if (checkoutView) checkoutView.style.display = 'block';
    if (confirmationView) confirmationView.style.display = 'none';
    renderSummary();
    if (checkoutBackdrop) checkoutBackdrop.classList.add('show');
    document.body.classList.add('no-scroll');
  }
  function closeCheckout() {
    if (checkoutBackdrop) checkoutBackdrop.classList.remove('show');
    document.body.classList.remove('no-scroll');
  }

  const checkoutBtn = byId('checkout-btn');
  const checkoutCloseBtn = byId('checkout-close');
  if (checkoutBtn) checkoutBtn.addEventListener('click', openCheckout);
  if (checkoutCloseBtn) checkoutCloseBtn.addEventListener('click', closeCheckout);
  if (checkoutBackdrop) checkoutBackdrop.addEventListener('click', (e) => {
    if (e.target === checkoutBackdrop) closeCheckout();
  });

  document.querySelectorAll('input[name="fulfillment"]').forEach(radio => {
    radio.addEventListener('change', () => {
      if (deliveryFieldsEl) deliveryFieldsEl.style.display = isDelivery() ? 'block' : 'none';
      renderSummary();
    });
  });

  /* ---------- Validation ---------- */
  function setError(fieldId, message) {
    const errEl = byId(`err-${fieldId}`);
    const inputEl = byId(`cf-${fieldId}`);
    if (errEl) errEl.textContent = message || '';
    if (inputEl) inputEl.classList.toggle('invalid', !!message);
  }

  function validateCheckout() {
    let valid = true;
    const get = (id) => {
      const el = byId(`cf-${id}`);
      return el ? el.value.trim() : '';
    };

    // Name
    const name = get('name');
    if (name.length < 2) { setError('name', 'Enter your full name.'); valid = false; }
    else setError('name', '');

    // Email
    const email = get('email');
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (!emailOk) { setError('email', 'Enter a valid email address.'); valid = false; }
    else setError('email', '');

    // Phone
    const phone = get('phone');
    const phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length < 7) { setError('phone', 'Enter a valid phone number.'); valid = false; }
    else setError('phone', '');

    // Delivery-only fields
    if (isDelivery()) {
      const address = get('address');
      if (address.length < 4) { setError('address', 'Enter your street address.'); valid = false; }
      else setError('address', '');

      const city = get('city');
      if (city.length < 2) { setError('city', 'Enter your city.'); valid = false; }
      else setError('city', '');

      const zip = get('zip');
      if (zip.length < 3) { setError('zip', 'Enter a valid postal code.'); valid = false; }
      else setError('zip', '');
    } else {
      setError('address', ''); setError('city', ''); setError('zip', '');
    }

    // Card number — 13 to 19 digits (Luhn-free basic length check)
    const cardDigits = get('card').replace(/\D/g, '');
    if (cardDigits.length < 13 || cardDigits.length > 19) {
      setError('card', 'Enter a valid card number.'); valid = false;
    } else setError('card', '');

    // Expiry MM/YY, must not be in the past
    const expiry = get('expiry');
    const expiryMatch = /^(\d{2})\/(\d{2})$/.exec(expiry);
    if (!expiryMatch) {
      setError('expiry', 'Use MM/YY format.'); valid = false;
    } else {
      const month = parseInt(expiryMatch[1], 10);
      const year = 2000 + parseInt(expiryMatch[2], 10);
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;
      if (month < 1 || month > 12) {
        setError('expiry', 'Enter a valid month.'); valid = false;
      } else if (year < currentYear || (year === currentYear && month < currentMonth)) {
        setError('expiry', 'Card has expired.'); valid = false;
      } else {
        setError('expiry', '');
      }
    }

    // CVC — 3 or 4 digits
    const cvc = get('cvc');
    if (!/^\d{3,4}$/.test(cvc)) {
      setError('cvc', 'Enter a valid CVC.'); valid = false;
    } else setError('cvc', '');

    return valid;
  }

  // Auto-format card number and expiry as the user types
  const cardInput = byId('cf-card');
  if (cardInput) cardInput.addEventListener('input', () => {
    let digits = cardInput.value.replace(/\D/g, '').slice(0, 19);
    cardInput.value = digits.replace(/(.{4})/g, '$1 ').trim();
  });
  const expiryInput = byId('cf-expiry');
  if (expiryInput) expiryInput.addEventListener('input', () => {
    let digits = expiryInput.value.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) digits = digits.slice(0, 2) + '/' + digits.slice(2);
    expiryInput.value = digits;
  });
  const cvcInput = byId('cf-cvc');
  if (cvcInput) cvcInput.addEventListener('input', () => {
    cvcInput.value = cvcInput.value.replace(/\D/g, '').slice(0, 4);
  });
  const phoneInput = byId('cf-phone');
  if (phoneInput) phoneInput.addEventListener('blur', () => {
    const digits = phoneInput.value.replace(/\D/g, '');
    if (digits.length === 10) {
      phoneInput.value = `(${digits.slice(0,3)}) ${digits.slice(3,6)}-${digits.slice(6)}`;
    }
  });

  const placeOrderBtn = byId('place-order-btn');
  if (placeOrderBtn) placeOrderBtn.addEventListener('click', () => {
    if (!validateCheckout()) {
      showToast('Please fix the highlighted fields');
      const firstInvalid = checkoutForm ? checkoutForm.querySelector('.invalid') : null;
      if (firstInvalid) firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    placeOrder();
  });

  function placeOrder() {
    const orderNumber = 'MF-' + Math.floor(100000 + Math.random() * 900000);
    const mode = isDelivery() ? 'delivered to your address' : 'ready for pickup at Mill Lane Bakehouse';
    const eta = isDelivery() ? '45–60 minutes' : '20–25 minutes';

    const confirmText = byId('confirm-text');
    if (confirmText) {
      confirmText.textContent =
        `Order #${orderNumber} confirmed. It will be ${mode} in about ${eta}. A confirmation has been sent to your email.`;
    }

    if (checkoutView) checkoutView.style.display = 'none';
    if (confirmationView) confirmationView.style.display = 'block';

    cart = {};
    updateCartUI();
    if (checkoutForm) checkoutForm.reset();
    if (deliveryFieldsEl) deliveryFieldsEl.style.display = 'none';
    ['name','email','phone','address','city','zip','card','expiry','cvc'].forEach(f => setError(f, ''));
  }

  const confirmCloseBtn = byId('confirm-close-btn');
  if (confirmCloseBtn) confirmCloseBtn.addEventListener('click', closeCheckout);

  /* ================= Global Escape / scroll lock ================= */
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeProductModal();
    closeCart();
    closeCheckout();
    const ham = byId('hamburger');
    const nav = byId('mobile-nav');
    const sf = byId('search-form');
    if (ham) ham.classList.remove('active');
    if (nav) nav.classList.remove('open');
    if (sf) sf.classList.remove('open');
  });

  /* ================= Header scroll state ================= */
  const header = bySel('header');
  const topBtn = byId('top-btn');

  /* ---------- Mobile menu ---------- */
  const hamburger = byId('hamburger');
  const mobileNav = byId('mobile-nav');
  if (hamburger && mobileNav) hamburger.addEventListener('click', () => {
    hamburger.classList.toggle('active');
    mobileNav.classList.toggle('open');
  });

  /* ---------- Smooth scroll + active nav link ---------- */
  const navLinks = Array.from(document.querySelectorAll('.nav-link[data-target]'));
  const allScrollLinks = Array.from(document.querySelectorAll('[data-target]'));
  const sections = navLinks
    .map(link => byId(link.dataset.target))
    .filter(Boolean);

  allScrollLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const target = byId(link.dataset.target);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (hamburger) hamburger.classList.remove('active');
      if (mobileNav) mobileNav.classList.remove('open');
    });
  });

  function updateActiveNav() {
    let current = null;
    for (const sec of sections) {
      const rect = sec.getBoundingClientRect();
      if (rect.top <= 120) current = sec.id;
    }
    navLinks.forEach(link => link.classList.toggle('active', link.dataset.target === current));
  }

  const onScroll = () => {
    const scrolled = window.scrollY > 10;
    if (header) header.classList.toggle('scrolled', scrolled);
    if (topBtn) topBtn.classList.toggle('show', window.scrollY > 500);
    updateActiveNav();
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (topBtn) topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  const brandEl = bySel('.brand');
  if (brandEl) brandEl.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* ---------- Search toggle ---------- */
  const searchToggle = byId('search-toggle');
  const searchForm = byId('search-form');
  const searchInput = byId('search-input');

  if (searchToggle && searchForm && searchInput) {
    searchToggle.addEventListener('click', () => {
      const isOpen = searchForm.classList.toggle('open');
      if (isOpen) searchInput.focus();
    });

    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = searchInput.value.trim();
      if (!q) return;
      highlightMatches(q);
      searchInput.value = '';
    });
  }

  function highlightMatches(query) {
    if (!showingAll) { showingAll = true; renderGrid(); }
    const cards = document.querySelectorAll('.card');
    let found = 0;
    let firstMatch = null;
    cards.forEach(card => {
      const nameEl = card.querySelector('.name');
      if (!nameEl) return;
      const name = nameEl.textContent.toLowerCase();
      const match = name.includes(query.toLowerCase());
      card.style.outline = match ? '2px solid var(--accent)' : 'none';
      card.style.outlineOffset = '4px';
      if (match) {
        found++;
        if (!firstMatch) firstMatch = card;
      }
    });
    if (firstMatch) firstMatch.scrollIntoView({ behavior: 'smooth', block: 'center' });
    showToast(found ? `Found "${query}" in the menu` : `No items match "${query}"`);
    setTimeout(() => cards.forEach(c => { c.style.outline = 'none'; }), 2200);
  }

  const shopNowBtn = byId('shop-now');
  if (shopNowBtn) shopNowBtn.addEventListener('click', () => {
    const menuSec = byId('menu');
    if (menuSec) menuSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  /* ---------- Toast ---------- */
  const toast = byId('toast');
  let toastTimer;
  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
  }

  /* ---------- Newsletter signup ---------- */
  const newsletterForm = byId('newsletter-form');
  if (newsletterForm) {
    newsletterForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const emailInput = byId('newsletter-email');
      const email = emailInput ? emailInput.value.trim() : '';
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      if (!emailOk) { showToast('Enter a valid email address'); return; }
      showToast(`Subscribed ${email} to the weekly newsletter`);
      newsletterForm.reset();
    });
  }

  /* ---------- Replaceable icons + favicon (images/ folder) ---------- */
  applyAssets(document);
  installFavicon();
});
