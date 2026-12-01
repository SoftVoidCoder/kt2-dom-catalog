const API = 'https://dummyjson.com/products';
const PAGE_SIZE = 10;
const LS_FAVORITES = 'favorites';
const LS_ADDED = 'addedProducts';

const state = {
  items: [],        // товары, которые сейчас в списке
  skip: 0,
  total: 0,
  mode: 'all',      // all | search | category
  lastAction: null, // что повторить по кнопке «Повторить»
};

const els = {
  search: document.getElementById('search'),
  searchForm: document.getElementById('search-form'),
  category: document.getElementById('category'),
  sort: document.getElementById('sort'),
  onlyFav: document.getElementById('only-fav'),
  reset: document.getElementById('reset'),
  status: document.getElementById('status'),
  list: document.getElementById('list'),
  loadMore: document.getElementById('load-more'),
  modal: document.getElementById('modal'),
  modalBody: document.getElementById('modal-body'),
  modalClose: document.getElementById('modal-close'),
  addForm: document.getElementById('add-form'),
  addCategory: document.getElementById('add-category'),
  addSubmit: document.getElementById('add-submit'),
  addStatus: document.getElementById('add-status'),
};

/* ---------- API ---------- */

async function request(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error('Ошибка сервера: ' + response.status);
  }
  return response;
}

async function fetchProducts(skip) {
  const res = await request(`${API}?limit=${PAGE_SIZE}&skip=${skip}`);
  return res.json();
}

async function fetchCategories() {
  const res = await request(`${API}/category-list`);
  return res.json();
}

async function searchProducts(query) {
  const res = await request(`${API}/search?q=${encodeURIComponent(query)}`);
  return res.json();
}

async function fetchByCategory(category) {
  const res = await request(`${API}/category/${encodeURIComponent(category)}`);
  return res.json();
}

async function fetchProduct(id) {
  const res = await request(`${API}/${id}`);
  return res.json();
}

async function addProduct(product) {
  const res = await request(`${API}/add`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(product),
  });
  if (res.status !== 201) {
    throw new Error('Ожидался статус 201, пришёл ' + res.status);
  }
  return res.json();
}

/* ---------- localStorage ---------- */

function readStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || [];
  } catch {
    return [];
  }
}

function writeStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getFavorites() {
  return readStorage(LS_FAVORITES);
}

function isFavorite(id) {
  return getFavorites().some((p) => p.id === id);
}

function toggleFavorite(product) {
  let favorites = getFavorites();
  if (favorites.some((p) => p.id === product.id)) {
    favorites = favorites.filter((p) => p.id !== product.id);
  } else {
    favorites.push(product);
  }
  writeStorage(LS_FAVORITES, favorites);
}

function getAddedProducts() {
  return readStorage(LS_ADDED);
}

function saveAddedProduct(product) {
  const added = getAddedProducts();
  added.unshift(product);
  writeStorage(LS_ADDED, added);
}

/* ---------- отрисовка ---------- */

function setStatus(text, withRetry) {
  els.status.textContent = text;
  if (withRetry) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Повторить';
    btn.addEventListener('click', () => state.lastAction && state.lastAction());
    els.status.append(' ', btn);
  }
}

function sortItems(items) {
  const [field, dir] = els.sort.value.split('-');
  if (!field) return items;
  const value = (p) => (typeof p[field] === 'number' ? p[field] : -Infinity);
  return [...items].sort((a, b) => (dir === 'asc' ? value(a) - value(b) : value(b) - value(a)));
}

function createCard(product) {
  const card = document.createElement('div');
  card.className = 'card';
  card.dataset.id = product.id;

  if (product.thumbnail) {
    const img = document.createElement('img');
    img.src = product.thumbnail;
    img.alt = product.title;
    card.append(img);
  }

  const title = document.createElement('h3');
  title.textContent = product.title;

  const category = document.createElement('p');
  category.textContent = 'Категория: ' + product.category;

  const price = document.createElement('p');
  price.textContent = 'Цена: $' + product.price;

  const rating = document.createElement('p');
  rating.textContent = 'Рейтинг: ' + (product.rating ?? '—');

  const favBtn = document.createElement('button');
  favBtn.type = 'button';
  favBtn.className = 'fav-btn';
  favBtn.dataset.fav = product.id;
  const fav = isFavorite(product.id);
  favBtn.classList.toggle('active', fav);
  favBtn.textContent = fav ? 'В избранном' : 'В избранное';

  card.append(title, category, price, rating, favBtn);
  return card;
}

function renderList() {
  const source = els.onlyFav.checked ? getFavorites() : state.items;
  const items = sortItems(source);

  els.list.replaceChildren(...items.map(createCard));

  if (items.length === 0) {
    setStatus('Ничего не найдено');
  } else if (els.status.textContent === 'Ничего не найдено') {
    setStatus('');
  }

  const hasMore = state.mode === 'all' && state.skip < state.total;
  els.loadMore.hidden = !hasMore || els.onlyFav.checked;
}

function fillCategories(categories) {
  for (const select of [els.category, els.addCategory]) {
    for (const cat of categories) {
      const option = document.createElement('option');
      option.value = cat;
      option.textContent = cat;
      select.append(option);
    }
  }
}

function renderModal(product) {
  els.modalBody.replaceChildren();

  const title = document.createElement('h2');
  title.textContent = product.title;

  const rows = [
    ['Описание', product.description || '—'],
    ['Бренд', product.brand || '—'],
    ['Остаток', product.stock ?? '—'],
    ['Цена', '$' + product.price],
    ['Рейтинг', product.rating ?? '—'],
  ];

  els.modalBody.append(title);
  for (const [label, value] of rows) {
    const p = document.createElement('p');
    const b = document.createElement('b');
    b.textContent = label + ': ';
    p.append(b, String(value));
    els.modalBody.append(p);
  }
}

/* ---------- загрузка данных ---------- */

async function loadFirstPage() {
  state.mode = 'all';
  state.skip = 0;
  state.lastAction = loadFirstPage;
  setStatus('Загрузка...');
  els.loadMore.hidden = true;
  try {
    const data = await fetchProducts(0);
    state.items = [...getAddedProducts(), ...data.products];
    state.skip = data.products.length;
    state.total = data.total;
    setStatus('');
    renderList();
  } catch (err) {
    setStatus('Не удалось загрузить товары. ' + err.message, true);
  }
}

async function loadMore() {
  state.lastAction = loadMore;
  setStatus('Загрузка...');
  els.loadMore.disabled = true;
  try {
    const data = await fetchProducts(state.skip);
    state.items = [...state.items, ...data.products];
    state.skip += data.products.length;
    state.total = data.total;
    setStatus('');
    renderList();
  } catch (err) {
    setStatus('Не удалось загрузить товары. ' + err.message, true);
  } finally {
    els.loadMore.disabled = false;
  }
}

async function loadCategories() {
  try {
    const categories = await fetchCategories();
    fillCategories(categories);
  } catch (err) {
    state.lastAction = loadCategories;
    setStatus('Не удалось загрузить категории. ' + err.message, true);
  }
}

async function runSearch(query) {
  if (!query) {
    loadFirstPage();
    return;
  }
  state.mode = 'search';
  state.lastAction = () => runSearch(query);
  setStatus('Загрузка...');
  try {
    const data = await searchProducts(query);
    state.items = data.products;
    setStatus('');
    renderList();
  } catch (err) {
    setStatus('Ошибка поиска. ' + err.message, true);
  }
}

async function runCategory(category) {
  if (!category) {
    loadFirstPage();
    return;
  }
  state.mode = 'category';
  state.lastAction = () => runCategory(category);
  setStatus('Загрузка...');
  try {
    const data = await fetchByCategory(category);
    state.items = data.products;
    setStatus('');
    renderList();
  } catch (err) {
    setStatus('Ошибка загрузки категории. ' + err.message, true);
  }
}

/* ---------- модалка ---------- */

function findLocalProduct(id) {
  return [...getAddedProducts(), ...getFavorites(), ...state.items].find((p) => p.id === id);
}

async function openModal(id) {
  els.modal.hidden = false;
  const local = getAddedProducts().find((p) => p.id === id);
  if (local) {
    // локальных товаров на сервере нет, GET /products/{id} вернёт 404
    renderModal(local);
    return;
  }
  els.modalBody.textContent = 'Загрузка...';
  try {
    const product = await fetchProduct(id);
    renderModal(product);
  } catch (err) {
    els.modalBody.textContent = 'Не удалось загрузить товар. ' + err.message;
  }
}

function closeModal() {
  els.modal.hidden = true;
  els.modalBody.replaceChildren();
}

/* ---------- форма добавления ---------- */

function validate(data) {
  const errors = {};
  if (data.title.trim().length < 3) errors.title = 'Название должно быть не короче 3 символов';
  if (!(Number(data.price) > 0)) errors.price = 'Цена должна быть больше 0';
  if (data.description.trim().length < 10) errors.description = 'Описание должно быть не короче 10 символов';
  return errors;
}

function showErrors(errors) {
  for (const box of els.addForm.querySelectorAll('[data-error]')) {
    box.textContent = errors[box.dataset.error] || '';
  }
}

async function handleAdd(event) {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(els.addForm));
  const errors = validate(data);
  showErrors(errors);
  if (Object.keys(errors).length) return;

  els.addSubmit.disabled = true;
  els.addStatus.textContent = 'Отправка...';
  try {
    const created = await addProduct({
      title: data.title.trim(),
      price: Number(data.price),
      category: data.category,
      description: data.description.trim(),
    });
    // DummyJSON всем новым товарам даёт один и тот же id, поэтому свой
    const product = { ...created, id: Date.now() };
    saveAddedProduct(product);
    state.items = [product, ...state.items];
    renderList();
    els.addForm.reset();
    els.addStatus.textContent = 'Товар добавлен (ответ сервера 201)';
  } catch (err) {
    els.addStatus.textContent = 'Не удалось добавить товар. ' + err.message;
  } finally {
    els.addSubmit.disabled = false;
  }
}

/* ---------- события ---------- */

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

function handleListClick(event) {
  const favBtn = event.target.closest('[data-fav]');
  if (favBtn) {
    const id = Number(favBtn.dataset.fav);
    const product = findLocalProduct(id);
    if (product) toggleFavorite(product);
    renderList();
    return;
  }
  const card = event.target.closest('.card');
  if (card) openModal(Number(card.dataset.id));
}

function resetFilters() {
  els.search.value = '';
  els.category.value = '';
  els.sort.value = '';
  els.onlyFav.checked = false;
  loadFirstPage();
}

function bindEvents() {
  const debouncedSearch = debounce((q) => runSearch(q), 400);

  els.search.addEventListener('input', () => {
    els.category.value = '';
    debouncedSearch(els.search.value.trim());
  });
  els.searchForm.addEventListener('submit', (e) => e.preventDefault());

  els.category.addEventListener('change', () => {
    els.search.value = '';
    runCategory(els.category.value);
  });

  els.sort.addEventListener('change', renderList);
  els.onlyFav.addEventListener('change', renderList);
  els.reset.addEventListener('click', resetFilters);
  els.loadMore.addEventListener('click', loadMore);

  // один обработчик на весь список (делегирование)
  els.list.addEventListener('click', handleListClick);

  els.modalClose.addEventListener('click', closeModal);
  els.modal.addEventListener('click', (e) => {
    if (e.target === els.modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.modal.hidden) closeModal();
  });

  els.addForm.addEventListener('submit', handleAdd);
}

async function init() {
  setStatus('');
  await Promise.all([loadCategories(), loadFirstPage()]);
}

bindEvents();
init();
