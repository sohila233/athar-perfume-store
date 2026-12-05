const $ = id => document.getElementById(id);
let token = localStorage.getItem('token');
let user = JSON.parse(localStorage.getItem('user') || 'null');
let cart = JSON.parse(localStorage.getItem('cart') || '[]');
const catalog = {}; // id -> product (filled whenever products are shown)

const OCCASION = {
  daily: 'Everyday wear', work: 'Work / office', outing: 'Going out',
  party: 'Party / events', romantic: 'Date night'
};

function esc(s) {
  const d = document.createElement('div');
  d.textContent = s ?? '';
  return d.innerHTML;
}
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').classList.add('show');
  setTimeout(() => $('toast').classList.remove('show'), 2500);
}
async function api(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

// ---------- Navigation ----------
function show(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
  $('page-' + name).classList.remove('hidden');
  if (name === 'shop') loadProducts();
  if (name === 'cart') renderCart();
  if (name === 'orders') loadOrders();
}
function updateNav() {
  const logged = !!user;
  $('navLogin').classList.toggle('hidden', logged);
  $('navLogout').classList.toggle('hidden', !logged);
  $('navOrders').classList.toggle('hidden', !logged);
  $('navAdmin').classList.toggle('hidden', !(logged && user.role === 'admin'));
  $('cartCount').textContent = cart.reduce((n, i) => n + i.quantity, 0);
}

// ---------- Products ----------
function productCard(p, badge = '') {
  catalog[p.id] = p;
  const isAdmin = user && user.role === 'admin';
  return `<div class="card">
    ${badge ? `<div class="badge">${badge}</div>` : ''}
    ${p.image ? `<img src="/images/${esc(p.image)}" alt="${esc(p.name)}">` : '<div class="bottle">🧴</div>'}
    <h3>${esc(p.name)}</h3>
    <small>${esc(p.brand)}</small>
    <div><span class="tag">${esc(p.gender)}</span><span class="tag">${esc(p.family)}</span><span class="tag">${esc(p.season)}</span></div>
    <p>${esc(p.description)}</p>
    <div class="best">🎯 Best for: ${esc(OCCASION[p.occasion] || p.occasion)}</div>
    <div class="price">${p.price} EGP</div>
    <small>${p.stock > 0 ? 'In stock: ' + p.stock : 'Out of stock'}</small>
    <button ${p.stock <= 0 ? 'disabled' : ''} onclick="addToCart(${p.id})">Add to cart</button>
    ${isAdmin ? `<button class="danger" onclick="deleteProduct(${p.id})">Delete</button>` : ''}
  </div>`;
}

function renderSections(list) {
  const groups = [['women', "Women's Collection"], ['men', "Men's Collection"], ['kids', "Kids' Collection"], ['unisex', 'Unisex']];
  const seasons = [['summer', '☀️ Summer'], ['winter', '❄️ Winter'], ['all', 'All seasons']];
  const html = groups.map(([g, title]) => {
    const items = list.filter(p => p.gender === g);
    if (!items.length) return '';
    const inner = seasons.map(([s, seasonTitle]) => {
      const part = items.filter(p => p.season === s);
      return part.length
        ? `<h3 class="season-title">${seasonTitle}</h3><div class="grid">${part.map(p => productCard(p)).join('')}</div>`
        : '';
    }).join('');
    return `<h2 class="section-title">${title}</h2>${inner}`;
  }).join('');
  $('productList').innerHTML = html || '<p>No perfumes found. Try another name.</p>';
}

async function loadProducts() {
  const q = new URLSearchParams();
  [['search', 'search'], ['gender', 'fGender'], ['family', 'fFamily'], ['season', 'fSeason']].forEach(([key, id]) => {
    const value = $(id).value.trim();
    if (value) q.set(key, value);
  });
  renderSections(await api('/api/products?' + q));
}

async function recommend() {
  const gender = $('qGender').value, season = $('qSeason').value, occasion = $('qOccasion').value;
  const list = await api('/api/recommend?' + new URLSearchParams({ gender, season, occasion }));
  if (!list.length) { $('quizResult').innerHTML = '<p>No perfumes found.</p>'; return; }
  const cards = list.map(p => {
    const both = p.season === season && p.occasion === occasion;
    const one = p.season === season || p.occasion === occasion;
    return productCard(p, both ? '★ Best match' : one ? 'Good match' : '');
  }).join('');
  $('quizResult').innerHTML = `<p class="hint">Showing all ${list.length} perfumes, best matches first.</p><div class="grid">${cards}</div>`;
}

// ---------- Cart ----------
function saveCart() { localStorage.setItem('cart', JSON.stringify(cart)); updateNav(); }
function addToCart(id) {
  const p = catalog[id];
  if (!p) return;
  const item = cart.find(i => i.id === id);
  if (item) { if (item.quantity < p.stock) item.quantity++; else return toast('No more stock'); }
  else cart.push({ id, name: p.name, price: p.price, quantity: 1 });
  saveCart();
  toast('Added to cart');
}
function changeQty(id, d) {
  const item = cart.find(i => i.id === id);
  item.quantity += d;
  if (item.quantity <= 0) cart = cart.filter(i => i.id !== id);
  saveCart();
  renderCart();
}
function renderCart() {
  if (!cart.length) {
    $('cartItems').innerHTML = '<p>Your cart is empty.</p>';
    $('checkoutBox').classList.add('hidden');
    return;
  }
  $('cartItems').innerHTML = cart.map(i => `<div class="row">
    <span>${esc(i.name)}</span><span>${i.price} EGP</span>
    <span><button onclick="changeQty(${i.id},-1)">-</button> ${i.quantity} <button onclick="changeQty(${i.id},1)">+</button></span>
  </div>`).join('');
  $('cartTotal').textContent = cart.reduce((s, i) => s + i.price * i.quantity, 0);
  $('checkoutBox').classList.remove('hidden');
}
async function checkout() {
  if (!user) { toast('Please login first'); return show('auth'); }
  try {
    const r = await api('/api/orders', 'POST', { items: cart.map(i => ({ id: i.id, quantity: i.quantity })), address: $('address').value });
    cart = [];
    saveCart();
    toast(`Order #${r.orderId} placed! Total ${r.total} EGP`);
    show('orders');
  } catch (e) { toast(e.message); }
}
async function loadOrders() {
  try {
    const orders = await api('/api/orders');
    $('orderList').innerHTML = orders.length ? orders.map(o => `<div class="row" style="flex-direction:column;align-items:flex-start">
      <b>Order #${o.id} - ${esc(o.created_at)} - ${o.total} EGP</b>
      <small>Address: ${esc(o.address)}</small>
      <small>${o.items.map(i => esc(i.name) + ' x' + i.quantity).join(', ')}</small>
    </div>`).join('') : '<p>No orders yet.</p>';
  } catch (e) { toast(e.message); show('auth'); }
}

// ---------- Auth ----------
async function login() {
  try {
    const r = await api('/api/login', 'POST', { email: $('lEmail').value, password: $('lPass').value });
    token = r.token; user = r.user;
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    updateNav();
    toast('Welcome ' + user.name);
    show('shop');
  } catch (e) { toast(e.message); }
}
async function register() {
  try {
    const r = await api('/api/register', 'POST', { name: $('rName').value, email: $('rEmail').value, password: $('rPass').value });
    toast(r.message);
  } catch (e) { toast(e.message); }
}
async function logout() {
  try { await api('/api/logout', 'POST'); } catch (e) {}
  token = null; user = null;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  updateNav();
  show('shop');
}

// ---------- Admin ----------
async function addProduct() {
  try {
    const r = await api('/api/products', 'POST', {
      name: $('aName').value, brand: $('aBrand').value, price: parseFloat($('aPrice').value),
      stock: parseInt($('aStock').value) || 0, gender: $('aGender').value, family: $('aFamily').value,
      season: $('aSeason').value, occasion: $('aOccasion').value, description: $('aDesc').value
    });
    toast(r.message);
    show('shop');
  } catch (e) { toast(e.message); }
}
async function deleteProduct(id) {
  if (!confirm('Delete this product?')) return;
  try { toast((await api('/api/products/' + id, 'DELETE')).message); loadProducts(); }
  catch (e) { toast(e.message); }
}

// ---------- Start ----------
let searchTimer;
$('search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(loadProducts, 250); });
['fGender', 'fFamily', 'fSeason'].forEach(id => $(id).addEventListener('change', loadProducts));
updateNav();
show('shop');
