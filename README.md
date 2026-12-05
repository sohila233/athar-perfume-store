# أثَــر - Smart Online Perfume Store

## Tech
HTML, CSS, JavaScript (Front-End) | Node.js + Express (Back-End) | SQLite (built into Node.js, version 22.13 or newer)

## How to run
1. Install Node.js (https://nodejs.org), version 22.13 or newer (check with: node -v).
2. Open a terminal inside this folder.
3. Run: `npm install`
4. Run: `node Server.js`
5. Open the browser at: http://localhost:3000

The database file `athar.db` is created automatically on the first run from `schema.sql`,
and is filled with sample perfumes and the test accounts below.

## Test accounts
| Role     | Email           | Password |
|----------|-----------------|----------|
| Admin    | admin@store.com | Admin123 |
| Customer | user@store.com  | User123  |

## Features
- Browse, search and filter perfumes (data comes from the database)
- Search by any perfume name or brand (English or Arabic)
- Perfumes split into Women / Men / Kids, and Summer / Winter
- Smart Perfume Finder: lists every perfume, best matches first, with what each one is best for (everyday, work, going out, party, date night)
- Register / Login (passwords are hashed)
- Cart, checkout and order history
- Admin can add and delete products

## Project structure
- Server.js: Back-End (API + database logic)
- schema.sql: database tables
- public/index.html, style.css, script.js: Front-End
