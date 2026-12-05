const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const db = new DatabaseSync(path.join(__dirname, 'athar.db'));
db.exec('PRAGMA foreign_keys = ON');
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
// Add newer columns to databases created by older versions of the project
const productCols = db.prepare('PRAGMA table_info(products)').all().map(c => c.name);
for (const col of ['image', 'aliases']) {
  if (!productCols.includes(col)) db.exec(`ALTER TABLE products ADD COLUMN ${col} TEXT`);
}

// Makes searching forgiving: ignores case, accents, apostrophes and Arabic diacritics
function normalize(s) {
  return String(s || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ').trim();
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Password helpers ----------
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return salt + ':' + crypto.scryptSync(password, salt, 64).toString('hex');
}
function checkPassword(password, stored) {
  return hashPassword(password, stored.split(':')[0]) === stored;
}

// ---------- Seed data (first run only) ----------
if (db.prepare('SELECT COUNT(*) c FROM users').get().c === 0) {
  const ins = db.prepare('INSERT INTO users (name,email,password,role) VALUES (?,?,?,?)');
  ins.run('Admin', 'admin@store.com', hashPassword('Admin123'), 'admin');
  ins.run('Test User', 'user@store.com', hashPassword('User123'), 'customer');
}
// Products are (re)loaded when the store data version changes
const dataVersion = db.prepare('PRAGMA user_version').get().user_version;
if (dataVersion < 4) {
  db.exec('DELETE FROM order_items; DELETE FROM orders; DELETE FROM products;');
  const ins = db.prepare(`INSERT INTO products
    (name,brand,price,gender,family,season,occasion,description,stock,image,aliases)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  const data = [
    // name, brand, price, gender, family, season, occasion, description, stock, image, aliases (extra search words)
    // ---------------- Women ----------------
    ['Diamond Collection (Set of 3)', 'IBRAQ', 1450, 'women', 'floral', 'winter', 'romantic',
      'Gift set with three perfumes: Pink Diamond Sakura, Purple Heart Diamond and Balas Rose.', 12,
      'ibraq-diamond-collection.jpg', 'Pink Diamond Sakura Balas Rose Purple Heart Diamond ابراق إبراق مجموعة بوكس هدية'],
    ["Miss Dior Rose N'Roses", 'Dior', 4500, 'women', 'floral', 'summer', 'daily',
      'A fresh, light rose bouquet. Joyful and easy to wear. Eau de toilette.', 8,
      'miss-dior-rose-n-roses.jpg', 'ميس ديور ديور رورز'],
    ['Libre', 'Yves Saint Laurent', 4800, 'women', 'floral', 'winter', 'outing',
      'Lavender and orange blossom on a warm vanilla base. Bold and confident. Eau de parfum.', 10,
      'ysl-libre.jpg', 'YSL ليبري ايف سان لوران'],
    ['Yara', 'Lattafa', 1200, 'women', 'fruity', 'summer', 'outing',
      'Soft, sweet and creamy with vanilla and tropical fruit. Eau de parfum 100ml.', 20,
      'lattafa-yara.jpg', 'يارا لطافة'],
    ['Ameerat Al Arab', 'Lattafa', 1100, 'women', 'oriental', 'winter', 'party',
      'Rich, sweet and warm in a velvet burgundy bottle with a golden cap. Eau de parfum 100ml.', 15,
      'ameerat-al-arab.jpg', 'أميرة العرب اميرة العرب لطافة'],
    ['Flora Gorgeous Gardenia', 'Gucci', 4400, 'women', 'floral', 'summer', 'work',
      'Gardenia, pear and brown sugar. Fresh and feminine. Eau de parfum 100ml.', 8,
      'gucci-flora-gorgeous-gardenia.jpg', 'Gucci Flora Gardenia جوتشي فلورا'],
    ['Musk Sukkar', 'IBRAQ', 950, 'women', 'musk', 'summer', 'daily',
      'Soft, sweet and clean musk in a frosted pink bottle.', 18,
      'ibraq-musk-sukkar.jpg', 'مسك سكر ابراق إبراق'],
    ['Purple Heart Diamond', 'IBRAQ', 1350, 'women', 'oriental', 'winter', 'romantic',
      'Deep and elegant in a textured burgundy bottle. Eau de parfum 150ml.', 12,
      'ibraq-purple-heart-diamond.jpg', 'ابراق إبراق بيربل هارت دايموند'],
    // ---------------- Men ----------------
    ['Light Blue Eau Intense', 'Dolce & Gabbana', 4200, 'men', 'fresh', 'summer', 'daily',
      'Fresh Mediterranean citrus with an intense aquatic feel. 100ml.', 10,
      'light-blue-eau-intense.jpg', 'Light Blue Pour Homme D&G دولتشي اند غابانا لايت بلو'],
    ['Uomo Born in Roma', 'Valentino', 4600, 'men', 'woody', 'winter', 'outing',
      'Bold and modern with a woody, spicy character. 100ml.', 9,
      'valentino-born-in-roma.jpg', 'Valentino Uomo فالنتينو بورن ان روما'],
    ['Stronger With You Intensely', 'Emporio Armani', 3400, 'men', 'oriental', 'winter', 'romantic',
      'Warm, sweet and spicy with amber and vanilla. 50ml.', 11,
      'stronger-with-you-intensely.jpg', 'Giorgio Armani ارماني أرماني ستروجر ويذ يو'],
    ['Eros', 'Versace', 3600, 'men', 'fresh', 'summer', 'party',
      'Mint, green apple and lemon over vanilla and tonka. Fresh, bold and energetic. Eau de toilette 100ml.', 10,
      'versace-eros.jpg', 'Versace Eros ايروس إيروس فيرساتشي'],
    ['Acqua di Giò', 'Giorgio Armani', 3800, 'men', 'fresh', 'summer', 'work',
      'A clean marine freshness with citrus. A classic for every day. Eau de toilette 100ml.', 12,
      'acqua-di-gio.jpg', 'Acqua di Gio Armani اكوا دي جيو أرماني'],
    ['His Confession', 'Lattafa', 1300, 'men', 'oriental', 'winter', 'party',
      'Bold, dark and luxurious. A statement bottle topped with a sculpted bust. Eau de parfum 100ml.', 9,
      'his-confession.jpg', 'هيز كونفيشن لطافة'],
    ["Bade'e Al Oud Sublime", 'Lattafa', 1250, 'men', 'oriental', 'winter', 'outing',
      'A warm, rich oud character in a striking red and gold box.', 10,
      'badee-al-oud-sublime.jpg', 'Badee Al Oud Bade e Al Oud بديع العود سبلايم لطافة'],
    // ---------------- Kids ----------------
    ['Baby Boy', 'Zara', 700, 'kids', 'fresh', 'summer', 'daily',
      'Soft and gentle eau de cologne made for little ones. 60ml.', 14,
      'zara-baby-boy.jpg', 'Zara Baby زارا بيبي بوي اطفال'],
    ['Hello Kitty', 'Zara', 650, 'kids', 'fruity', 'winter', 'outing',
      'Playful Hello Kitty bottle with a sweet, light scent. Eau de toilette 50ml.', 14,
      'zara-hello-kitty.jpg', 'Zara Kitty زارا هيلو كيتي اطفال']
  ];
  data.forEach(p => ins.run(...p));
  db.exec('PRAGMA user_version = 4');
}

// ---------- Sessions ----------
const sessions = new Map();
function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const user = sessions.get(token);
  if (!user) return res.status(401).json({ error: 'Please login first' });
  req.user = user;
  next();
}
function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admins only' });
  next();
}

// ---------- Auth routes ----------
app.post('/api/register', (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || password.length < 6)
    return res.status(400).json({ error: 'Name, email and a password (6+ chars) are required' });
  try {
    db.prepare('INSERT INTO users (name,email,password) VALUES (?,?,?)')
      .run(name, email.toLowerCase(), hashPassword(password));
    res.json({ message: 'Account created, you can login now' });
  } catch (e) {
    res.status(400).json({ error: 'Email already registered' });
  }
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  const u = db.prepare('SELECT * FROM users WHERE email=?').get((email || '').toLowerCase());
  if (!u || !checkPassword(password || '', u.password))
    return res.status(401).json({ error: 'Wrong email or password' });
  const token = crypto.randomBytes(24).toString('hex');
  const user = { id: u.id, name: u.name, email: u.email, role: u.role };
  sessions.set(token, user);
  res.json({ token, user });
});

app.post('/api/logout', auth, (req, res) => {
  sessions.delete((req.headers.authorization || '').replace('Bearer ', ''));
  res.json({ message: 'Logged out' });
});

// ---------- Products ----------
app.get('/api/products', (req, res) => {
  const { search, gender, family, season } = req.query;
  let sql = 'SELECT * FROM products WHERE 1=1';
  const params = [];
  if (gender) { sql += ' AND gender=?'; params.push(gender); }
  if (family) { sql += ' AND family=?'; params.push(family); }
  if (season) { sql += ' AND season=?'; params.push(season); }
  let list = db.prepare(sql + ' ORDER BY id').all(...params);
  // Search by any perfume name, brand or alias (English or Arabic)
  const words = normalize(search).split(' ').filter(Boolean);
  if (words.length) {
    list = list.filter(p => {
      const text = normalize([p.name, p.brand, p.aliases].join(' '));
      return words.every(w => text.includes(w));
    });
  }
  res.json(list);
});

// Smart recommendation: returns ALL perfumes for the chosen gender, best matches first
app.get('/api/recommend', (req, res) => {
  const { gender, season, occasion } = req.query;
  const all = db.prepare('SELECT * FROM products').all();
  const result = all
    .filter(p => p.gender === gender || p.gender === 'unisex')
    .map(p => ({
      ...p,
      score: (p.season === season ? 2 : p.season === 'all' ? 1 : 0) + (p.occasion === occasion ? 3 : 0)
    }))
    .sort((a, b) => b.score - a.score || a.id - b.id);
  res.json(result);
});

app.post('/api/products', auth, adminOnly, (req, res) => {
  const { name, brand, price, gender, family, season, occasion, description, stock, image } = req.body;
  if (!name || !brand || !(price > 0)) return res.status(400).json({ error: 'Name, brand and price are required' });
  db.prepare(`INSERT INTO products (name,brand,price,gender,family,season,occasion,description,stock,image)
              VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(name, brand, price, gender, family, season, occasion, description || '', stock || 0, image || null);
  res.json({ message: 'Product added' });
});

app.delete('/api/products/:id', auth, adminOnly, (req, res) => {
  try {
    db.prepare('DELETE FROM products WHERE id=?').run(req.params.id);
    res.json({ message: 'Product deleted' });
  } catch (e) {
    res.status(400).json({ error: 'Cannot delete a product that is in an order' });
  }
});

// ---------- Orders ----------
app.post('/api/orders', auth, (req, res) => {
  const { items, address } = req.body;
  if (!Array.isArray(items) || !items.length || !address)
    return res.status(400).json({ error: 'Cart and address are required' });
  try {
    const place = () => {
      let total = 0;
      const lines = items.map(i => {
        const p = db.prepare('SELECT * FROM products WHERE id=?').get(i.id);
        const q = parseInt(i.quantity);
        if (!p || !(q > 0)) throw new Error('Invalid item in cart');
        if (p.stock < q) throw new Error('Not enough stock for ' + p.name);
        total += p.price * q;
        return { p, q };
      });
      const o = db.prepare('INSERT INTO orders (user_id,total,address) VALUES (?,?,?)')
        .run(req.user.id, total, address);
      for (const { p, q } of lines) {
        db.prepare('INSERT INTO order_items (order_id,product_id,quantity,price) VALUES (?,?,?,?)')
          .run(Number(o.lastInsertRowid), p.id, q, p.price);
        db.prepare('UPDATE products SET stock = stock - ? WHERE id=?').run(q, p.id);
      }
      return { orderId: Number(o.lastInsertRowid), total };
    };
    db.exec('BEGIN');
    let result;
    try { result = place(); db.exec('COMMIT'); }
    catch (err) { db.exec('ROLLBACK'); throw err; }
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.get('/api/orders', auth, (req, res) => {
  const orders = db.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC').all(req.user.id);
  const stmt = db.prepare(`SELECT p.name, oi.quantity, oi.price FROM order_items oi
                           JOIN products p ON p.id = oi.product_id WHERE oi.order_id=?`);
  orders.forEach(o => (o.items = stmt.all(o.id)));
  res.json(orders);
});

const PORT = 3000;
app.listen(PORT, () => console.log(`Store running at http://localhost:${PORT}`));
