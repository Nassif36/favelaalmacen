import { SETTINGS } from './config.js';
import { getPublicProducts, validateCatalog } from './lib/catalog.js';
import { createCart, MAX_QUANTITY } from './lib/cart.js';
import { escapeHtml, formatMoney, formatQuantity, normalizeText, slugify } from './lib/format.js';
import { buildOrderMessage, buildWhatsAppUrl } from './lib/whatsapp.js';
import { normalizePickupDetails } from './lib/pickup.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const PLACEHOLDER = 'assets/img/placeholder.svg';
const PAGE_SIZE = 240;
const collator = new Intl.Collator('es-AR', { sensitivity: 'base', numeric: true });

const els = {
  search: $('#search'),
  categories: $('[data-categories]'),
  categoryMenu: $('[data-category-menu]'),
  currentCategory: $('[data-current-category]'),
  grid: $('[data-grid]'),
  loading: $('[data-loading]'),
  error: $('[data-error]'),
  empty: $('[data-empty]'),
  resultCount: $('[data-result-count]'),
  showMore: $('[data-show-more]'),
  pickupDialog: $('[data-pickup-dialog]'),
  pickupForm: $('[data-pickup-form]'),
  pickupError: $('[data-pickup-error]'),
  pickupSummary: $('[data-pickup-summary]'),
  dialog: $('[data-cart-dialog]'),
  cartList: $('[data-cart-list]'),
  cartEmpty: $('[data-cart-empty]'),
  cartCount: $('[data-cart-count]'),
  cartEstimate: $('[data-cart-estimate]'),
  estimateLabel: $('[data-estimate-label]'),
  estimateValue: $('[data-estimate-value]'),
  sendOrder: $('[data-send-order]'),
  copyOrder: $('[data-copy-order]'),
  contactWarning: $('[data-contact-warning]'),
  clearCart: $('[data-clear-cart]'),
  fab: $('.cart-fab'),
  fabCount: $('[data-fab-count]'),
  toast: $('[data-toast]'),
  manualCopy: $('[data-manual-copy]'),
  copyText: $('[data-copy-text]')
};

const state = {
  products: [],
  byId: new Map(),
  categories: [],
  category: 'todos',
  query: '',
  limit: PAGE_SIZE,
  loaded: false,
  pickup: null
};
const compactCategories = window.matchMedia('(max-width: 900px)');

let toastTimer;
function toast(message) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.hidden = true; }, 3500);
}

let storage = null;
try {
  storage = window.localStorage;
} catch (error) {
  console.warn('El almacenamiento local no está disponible.', error);
  toast('No se puede guardar la consulta en este navegador.');
}
if (storage) {
  try {
    if (storage.getItem(SETTINGS.cartStorageKey) === null) {
      const legacyCart = storage.getItem(SETTINGS.legacyCartStorageKey);
      if (legacyCart !== null) storage.setItem(SETTINGS.cartStorageKey, legacyCart);
    }
  } catch (error) {
    console.warn('No se pudo migrar la consulta guardada.', error);
    toast('No se pudo migrar la consulta guardada.');
  }
}

const cart = createCart({
  storage,
  key: SETTINGS.cartStorageKey,
  onError: (message, error) => { console.warn(message, error); toast(message); }
});

function setupContact() {
  try {
    const url = buildWhatsAppUrl(SETTINGS.whatsappNumber, '¡Hola! Quiero hacer una consulta.');
    $$('[data-whatsapp-contact]').forEach((link) => { link.href = url; link.hidden = false; });
    els.contactWarning.hidden = true;
    return true;
  } catch (error) {
    console.warn('WhatsApp no configurado:', error.message);
    els.contactWarning.hidden = false;
    return false;
  }
}
const hasWhatsApp = setupContact();

function orderMessage() {
  return buildOrderMessage(cart.items, state.byId, SETTINGS.businessName, state.pickup);
}

function openPickupDetails() {
  els.pickupError.hidden = true;
  for (const key of ['name', 'dock', 'river']) {
    els.pickupForm.elements.namedItem(key).value = state.pickup?.[key] || '';
  }
  els.pickupDialog.showModal();
}

function buildCategories(products) {
  const counts = new Map();
  products.forEach((product) => counts.set(product.category, (counts.get(product.category) ?? 0) + 1));
  return [...counts].map(([name, count]) => ({ name, count, slug: slugify(name) }))
    .sort((a, b) => collator.compare(a.name, b.name));
}

function categoryTone(name) {
  const index = state.categories.findIndex((category) => category.name === name);
  return index < 0 ? 0 : index % 6;
}

function renderCategories() {
  const categories = [{ name: 'Todos los productos', slug: 'todos', count: state.products.length }, ...state.categories];
  els.categories.innerHTML = categories.map((category, index) => `
    <button class="category-option ${index === 0 ? 'tone-all' : `tone-${categoryTone(category.name)}`}" type="button"
      data-category="${escapeHtml(category.slug)}" aria-pressed="${category.slug === state.category}">
      <span class="category-marker" aria-hidden="true"></span><span class="category-option-name">${escapeHtml(category.name)}</span><span class="category-option-count">${category.count}</span>
    </button>`).join('');
  els.currentCategory.textContent = categories.find((category) => category.slug === state.category)?.name || 'Todos los productos';
}

function filteredProducts() {
  const tokens = normalizeText(state.query).split(' ').filter(Boolean);
  return state.products.filter((product) =>
    (state.category === 'todos' || product.categorySlug === state.category) &&
    tokens.every((token) => product.searchText.includes(token)));
}

function actionsHtml(product) {
  const item = cart.get(product.id);
  if (!item) {
    const label = product.price === null ? 'Consultar' : 'Agregar';
    return `<button class="add-button" type="button" data-add="${escapeHtml(product.id)}" aria-label="Agregar ${escapeHtml(product.name)} a mi consulta">${label} <span aria-hidden="true">+</span></button>`;
  }
  return `<div class="stepper" role="group" aria-label="Cantidad de ${escapeHtml(product.name)}">
    <button class="step" type="button" data-dec="${escapeHtml(product.id)}" aria-label="Quitar una unidad de ${escapeHtml(product.name)}">−</button>
    <span class="step-value">${item.quantity} un.</span>
    <button class="step" type="button" data-inc="${escapeHtml(product.id)}" aria-label="Agregar una unidad de ${escapeHtml(product.name)}" ${item.quantity >= MAX_QUANTITY ? 'disabled' : ''}>+</button>
  </div>`;
}

function productHtml(product) {
  const price = product.price === null
    ? 'Precio a consultar'
    : `${formatMoney(product.price)} <span>/ unidad · estimado</span>`;
  const gallery = product.imageRightsApproved === false ? [] : product.imageGallery || [];
  return `<li class="product-card" data-product="${escapeHtml(product.id)}">
    <div class="product-main">
      <div class="product-image"><img src="${escapeHtml(product.imageRightsApproved === false ? PLACEHOLDER : product.image || PLACEHOLDER)}" alt="" loading="lazy" referrerpolicy="no-referrer" width="100" height="100">
        ${product.credit?.illustrative ? '<span class="illustrative">Foto ilustrativa</span>' : ''}
      </div>
      <div class="product-copy">
        <p class="product-category">${escapeHtml(product.category)}</p>
        <h4 class="product-name">${escapeHtml(product.name)}</h4>
        ${product.brand ? `<p class="product-brand">${escapeHtml(product.brand)}</p>` : ''}
        <p class="product-price">${price}</p>
      </div>
    </div>
    ${gallery.length ? `<details class="product-gallery"><summary>Ver ${gallery.length} foto${gallery.length === 1 ? '' : 's'} más</summary><div>${gallery.map((image) => `<img src="${escapeHtml(image)}" alt="" loading="lazy" referrerpolicy="no-referrer" width="100" height="100">`).join('')}</div></details>` : ''}
    <div class="product-bottom"><div class="product-actions" data-actions="${escapeHtml(product.id)}">${actionsHtml(product)}</div></div>
  </li>`;
}

function renderGrid() {
  const filtered = filteredProducts();
  const visible = filtered.slice(0, state.limit);
  const matchingCounts = new Map();
  filtered.forEach((product) => matchingCounts.set(product.category, (matchingCounts.get(product.category) ?? 0) + 1));
  const groups = new Map();
  visible.forEach((product) => {
    if (!groups.has(product.category)) groups.set(product.category, []);
    groups.get(product.category).push(product);
  });
  els.grid.innerHTML = [...groups].map(([category, products]) => `
    <section class="category-group tone-${categoryTone(category)}">
      <div class="category-heading"><h3>${escapeHtml(category)}</h3><span>${matchingCounts.get(category)}</span></div>
      <ul class="product-list" role="list">${products.map(productHtml).join('')}</ul>
    </section>`).join('');
  els.empty.hidden = filtered.length !== 0;
  els.showMore.hidden = visible.length >= filtered.length;
  els.resultCount.textContent = filtered.length
    ? `Mostrando ${visible.length} de ${filtered.length} producto${filtered.length === 1 ? '' : 's'}`
    : 'Sin resultados';
}

function refreshActions() {
  $$('[data-actions]', els.grid).forEach((element) => {
    const product = state.byId.get(element.dataset.actions);
    if (product) element.innerHTML = actionsHtml(product);
  });
}

function syncUrl() {
  const params = new URLSearchParams();
  if (state.category !== 'todos') params.set('categoria', state.category);
  if (state.query) params.set('q', state.query);
  const query = params.toString();
  history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash}`);
}

function setCategory(slug) {
  state.category = state.categories.some((category) => category.slug === slug) ? slug : 'todos';
  state.limit = PAGE_SIZE;
  renderCategories();
  renderGrid();
  syncUrl();
}

function cartItemHtml(item) {
  const product = state.byId.get(item.id);
  const price = product.price === null ? 'Precio a consultar' : `${formatMoney(product.price)} / unidad · estimado`;
  return `<li class="cart-item">
    <div><p class="cart-item-name">${escapeHtml(product.name)}</p><p class="cart-item-price">${price}</p></div>
    <button class="cart-remove" type="button" data-remove="${escapeHtml(product.id)}" aria-label="Quitar ${escapeHtml(product.name)}">Quitar</button>
    <div class="stepper" role="group" aria-label="Cantidad de ${escapeHtml(product.name)}">
      <button class="step" type="button" data-dec="${escapeHtml(product.id)}" aria-label="Quitar una unidad de ${escapeHtml(product.name)}">−</button>
      <label><span class="visually-hidden">Unidades de ${escapeHtml(product.name)}</span><input class="qty-input" inputmode="numeric" type="text" data-qty="${escapeHtml(product.id)}" value="${item.quantity}"></label>
      <button class="step" type="button" data-inc="${escapeHtml(product.id)}" aria-label="Agregar una unidad de ${escapeHtml(product.name)}" ${item.quantity >= MAX_QUANTITY ? 'disabled' : ''}>+</button>
    </div>
    <strong class="cart-item-subtotal">${product.price === null ? 'A confirmar' : formatMoney(product.price * item.quantity)}</strong>
  </li>`;
}

function renderCart() {
  if (!state.loaded) return;
  const active = document.activeElement;
  const focusAttribute = active && els.cartList.contains(active)
    ? ['data-inc', 'data-dec', 'data-qty', 'data-remove'].find((name) => active.hasAttribute(name))
    : null;
  const focusId = focusAttribute ? active.getAttribute(focusAttribute) : null;
  const items = cart.items;
  const empty = !items.length;
  els.cartEmpty.hidden = !empty;
  els.cartList.innerHTML = items.map(cartItemHtml).join('');
  if (focusAttribute) {
    const match = $$(`[${focusAttribute}]`, els.cartList).find((element) => element.getAttribute(focusAttribute) === focusId);
    if (match && !match.disabled) match.focus();
    else if (els.dialog.open) $('[data-close-cart]', els.dialog).focus();
  }
  els.cartCount.hidden = empty;
  els.cartCount.textContent = String(cart.totalUnits);
  els.fab.hidden = empty;
  els.fabCount.textContent = formatQuantity(cart.totalUnits);
  els.clearCart.hidden = empty;
  els.copyOrder.disabled = empty || !state.pickup;
  if (empty) els.manualCopy.hidden = true;

  const missingPrices = items.some((item) => state.byId.get(item.id).price === null);
  const pricedItems = items.filter((item) => state.byId.get(item.id).price !== null);
  const subtotal = pricedItems.reduce((sum, item) => sum + state.byId.get(item.id).price * item.quantity, 0);
  els.cartEstimate.hidden = empty;
  els.estimateLabel.textContent = missingPrices && pricedItems.length ? 'Subtotal parcial estimado' : 'Subtotal estimado';
  els.estimateValue.textContent = missingPrices && !pricedItems.length ? 'A confirmar' : formatMoney(subtotal);
  if (missingPrices && !pricedItems.length) els.estimateLabel.textContent = 'Precio final';

  if (empty || !hasWhatsApp || !state.pickup) {
    els.sendOrder.removeAttribute('href');
    els.sendOrder.setAttribute('aria-disabled', 'true');
  } else {
    els.sendOrder.href = buildWhatsAppUrl(SETTINGS.whatsappNumber, orderMessage());
    els.sendOrder.setAttribute('aria-disabled', 'false');
  }
  if (!els.manualCopy.hidden && !empty && state.pickup) els.copyText.value = orderMessage();
}

function updateCart() {
  renderCart();
  refreshActions();
}

function showLimit(limit) {
  toast(`Podés consultar hasta ${formatQuantity(limit)} por producto.`);
}

function changeQuantity(id, amount) {
  const product = state.byId.get(id);
  const item = cart.get(id);
  if (!product || !item) return;
  const result = cart.setQuantity(product, item.quantity + amount);
  if (result.limited) showLimit(result.limit);
}

function commitQuantity(input) {
  const product = state.byId.get(input.dataset.qty);
  const item = product && cart.get(product.id);
  if (!item) return;
  const raw = input.value.trim();
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
    toast('Ingresá una cantidad entera de unidades.');
    input.value = String(item.quantity);
    return;
  }
  const result = cart.setQuantity(product, Number(raw));
  if (result.limited) showLimit(result.limit);
  if (document.contains(input)) input.value = String(result.quantity);
}

function bindEvents() {
  els.pickupDialog.addEventListener('cancel', (event) => {
    if (!state.pickup) event.preventDefault();
  });
  els.pickupForm.addEventListener('submit', (event) => {
    event.preventDefault();
    try {
      state.pickup = normalizePickupDetails(Object.fromEntries(new FormData(els.pickupForm)));
    } catch (error) {
      els.pickupError.textContent = error.message;
      els.pickupError.hidden = false;
      return;
    }
    els.pickupSummary.textContent = `${state.pickup.name} · Muelle: ${state.pickup.dock} · Río: ${state.pickup.river}`;
    els.pickupDialog.close();
    renderCart();
  });
  $('[data-edit-pickup]').addEventListener('click', openPickupDetails);
  els.categoryMenu.open = !compactCategories.matches;
  compactCategories.addEventListener('change', (event) => { els.categoryMenu.open = !event.matches; });
  els.categories.addEventListener('click', (event) => {
    const button = event.target.closest('[data-category]');
    if (button) {
      setCategory(button.dataset.category);
      if (compactCategories.matches) {
        els.categoryMenu.open = false;
        $('summary', els.categoryMenu).focus({ preventScroll: true });
      } else {
        $('[data-category][aria-pressed="true"]', els.categories)?.focus({ preventScroll: true });
      }
    }
  });
  els.search.addEventListener('input', () => {
    state.query = els.search.value.trim();
    state.limit = PAGE_SIZE;
    renderGrid();
    syncUrl();
  });
  $('[data-clear-search]').addEventListener('click', () => {
    els.search.value = '';
    state.query = '';
    setCategory('todos');
    els.search.focus();
  });
  els.showMore.addEventListener('click', () => { state.limit += PAGE_SIZE; renderGrid(); });
  $('[data-retry]').addEventListener('click', () => location.reload());

  els.grid.addEventListener('click', (event) => {
    const add = event.target.closest('[data-add]');
    const inc = event.target.closest('[data-inc]');
    const dec = event.target.closest('[data-dec]');
    if (add) {
      const product = state.byId.get(add.dataset.add);
      if (!product) return;
      const result = cart.add(product);
      if (result.limited) showLimit(result.limit);
      else toast('Producto agregado a tu consulta.');
      const actions = $$('[data-actions]', els.grid).find((element) => element.dataset.actions === product.id);
      $('[data-inc]', actions)?.focus();
    } else if (inc || dec) {
      const id = (inc || dec).dataset[inc ? 'inc' : 'dec'];
      changeQuantity(id, inc ? 1 : -1);
      const actions = $$('[data-actions]', els.grid).find((element) => element.dataset.actions === id);
      const preferred = actions?.querySelector(inc ? '[data-inc]:not(:disabled)' : '[data-dec]');
      (preferred || actions?.querySelector('[data-add]') || actions?.querySelector('[data-dec]'))?.focus();
    }
  });
  els.grid.addEventListener('error', (event) => {
    if (event.target instanceof HTMLImageElement && event.target.getAttribute('src') !== PLACEHOLDER) {
      console.warn('No se pudo cargar una imagen de producto.', event.target.getAttribute('src'));
      event.target.src = PLACEHOLDER;
    }
  }, true);

  $$('[data-open-cart]').forEach((button) => button.addEventListener('click', () => {
    if (!els.dialog.open) els.dialog.showModal();
  }));
  $$('[data-close-cart]').forEach((button) => button.addEventListener('click', () => els.dialog.close()));
  els.dialog.addEventListener('click', (event) => { if (event.target === els.dialog) els.dialog.close(); });
  els.cartList.addEventListener('click', (event) => {
    const inc = event.target.closest('[data-inc]');
    const dec = event.target.closest('[data-dec]');
    const remove = event.target.closest('[data-remove]');
    if (inc) changeQuantity(inc.dataset.inc, 1);
    else if (dec) changeQuantity(dec.dataset.dec, -1);
    else if (remove) cart.remove(remove.dataset.remove);
  });
  els.cartList.addEventListener('change', (event) => { if (event.target.matches('[data-qty]')) commitQuantity(event.target); });
  els.cartList.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target.matches('[data-qty]')) { event.preventDefault(); event.target.blur(); }
  });
  els.clearCart.addEventListener('click', () => {
    if (!cart.isEmpty() && window.confirm('¿Vaciar toda la consulta?')) cart.clear();
  });
  els.copyOrder.addEventListener('click', async () => {
    if (cart.isEmpty() || !state.pickup) return;
    const message = orderMessage();
    try {
      if (!navigator.clipboard?.writeText) throw new Error('El portapapeles no está disponible.');
      await navigator.clipboard.writeText(message);
      els.manualCopy.hidden = true;
      toast('Consulta copiada.');
    } catch (error) {
      console.warn('No se pudo copiar automáticamente.', error);
      els.copyText.value = message;
      els.manualCopy.hidden = false;
      els.copyText.focus();
      els.copyText.select();
      toast('Seleccioná y copiá el texto de tu consulta.');
    }
  });
  window.addEventListener('storage', (event) => {
    if (event.key === SETTINGS.cartStorageKey && state.loaded) {
      const result = cart.reload(state.products);
      if (result.removed) toast('Se quitaron de la consulta productos que ya no están en el catálogo.');
    }
  });
}

async function init() {
  bindEvents();
  openPickupDetails();
  cart.subscribe(updateCart);
  const params = new URLSearchParams(location.search);
  state.query = params.get('q') || '';
  els.search.value = state.query;
  try {
    const response = await fetch('data/catalog.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const catalog = validateCatalog(await response.json());
    state.products = getPublicProducts(catalog).map((product) => ({
      ...product,
      categorySlug: slugify(product.category),
      searchText: normalizeText(`${product.name} ${product.brand} ${product.category}`)
    })).sort((a, b) => collator.compare(a.category, b.category) || collator.compare(a.name, b.name));
    state.byId = new Map(state.products.map((product) => [product.id, product]));
    state.categories = buildCategories(state.products);
    state.category = state.categories.some((category) => category.slug === params.get('categoria')) ? params.get('categoria') : 'todos';
    state.loaded = true;
    const result = cart.syncWithCatalog(state.products);
    if (result.removed) toast('Se quitaron de la consulta productos que ya no están en el catálogo.');

    $('[data-product-total]').textContent = String(state.products.length);
    $$('[data-open-cart]').forEach((button) => { button.disabled = false; });
    els.loading.hidden = true;
    renderCategories();
    renderGrid();
    renderCart();
  } catch (error) {
    console.error('No se pudo cargar el catálogo.', error);
    els.loading.hidden = true;
    els.error.hidden = false;
  }
}

init();
