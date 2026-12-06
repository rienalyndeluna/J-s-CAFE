import bcrypt from 'bcryptjs';
import { supabase } from './supabase.js';
import { unwrap } from './database.js';

const menuProducts = [
  { name: 'Sweet Style Spaghetti', category: 'Pasta', price: 129 },
  { name: 'Creamy Carbonara', category: 'Pasta', price: 139 },
  ...['Salted', 'Cheese', 'Barbeque', 'Sour Cream'].flatMap((flavor) => [
    { name: `${flavor} Fries (Solo)`, category: 'French Fries', price: 99 },
    { name: `${flavor} Fries (Sharing)`, category: 'French Fries', price: 169 },
  ]),
  { name: 'Blueberry Basque Burnt Cheesecake (Slice)', category: 'Basque Burnt Cheesecakes', price: 165 },
  { name: 'Blueberry Basque Burnt Cheesecake (Bento)', category: 'Basque Burnt Cheesecakes', price: 260 },
  { name: 'Biscoff Basque Burnt Cheesecake (Slice)', category: 'Basque Burnt Cheesecakes', price: 170 },
  { name: 'Biscoff Basque Burnt Cheesecake (Bento)', category: 'Basque Burnt Cheesecakes', price: 270 },
  { name: 'Original Glazed', category: 'Donuts', price: 59 },
  { name: 'Flavored Donuts', category: 'Donuts', price: 69 },
  ...[
    'Hungarian Sausage',
    'Lumpiang Shanghai',
    'Hash Brown',
    'Onion Rings',
    'Breaded Jalapeno',
    'Mozzarella Stick',
    "Chicken Poppin' Bites",
    'Chicken Nuggets',
  ].map((name) => ({ name, category: '99-ers Snacks', price: 99 })),
  ...[
    'Onion Rings with Fries',
    'Chicken Nuggets with Fries',
    "Chicken Poppin' with Fries",
  ].map((name) => ({ name, category: 'Combo Snacks', price: 159 })),
  ...[
    'Avocado',
    'Matcha',
    'Java Chip',
    'Dark Chocolate',
    'Milk Chocolate',
    'Salted Caramel',
    'Cheesy Mango',
    'Cookies & Cream',
    'Blueberry',
    'Cheesecake',
    'Red Velvet',
    'Strawberry',
  ].flatMap((flavor) => [
    { name: `${flavor} Frappe (Tall)`, category: 'Frappe', price: 79 },
    { name: `${flavor} Frappe (Grande)`, category: 'Frappe', price: 129 },
    { name: `${flavor} Frappe (Venti)`, category: 'Frappe', price: 149 },
  ]),
  ...[
    ['Hot Americano', 79, 119, 129],
    ['Hot Spanish Latte', 89, 129, 149],
    ['Hot Salted Caramel', 89, 129, 149],
    ['Hot Caramel Macchiato', 89, 129, 149],
    ['Hot Cafe Mocha', 89, 129, 149],
    ['Hot Hazelnut', 89, 129, 149],
    ['Hot Vanilla Latte', 89, 129, 149],
    ['Hot Cappuccino', 89, 129, 149],
    ['Hot Cafe Latte', 89, 129, 149],
    ['Hot Caramel Latte', 89, 129, 149],
    ['Hot Sea Salt Latte', 89, 129, 149],
  ].flatMap(([name, tall, grande, venti]) => [
    { name: `${name} (Tall)`, category: 'Hot Coffee', price: tall },
    { name: `${name} (Grande)`, category: 'Hot Coffee', price: grande },
    { name: `${name} (Venti)`, category: 'Hot Coffee', price: venti },
  ]),
  ...[
    'Iced Spanish Latte',
    'Iced Salted Caramel',
    'Iced Caramel Macchiato',
    'Iced Salted Caramel Mocha',
    'Iced Cafe Mocha',
    'Iced Hazelnut Latte',
    'Iced Vanilla Latte',
    'Iced Cappuccino',
    'Iced Cafe Latte',
    'Iced Nutella Latte',
    'Iced Sea Salt Latte',
  ].flatMap((name) => [
    { name: `${name} (Grande)`, category: 'Iced Coffee', price: 129 },
    { name: `${name} (Venti)`, category: 'Iced Coffee', price: 149 },
  ]),
  { name: 'Iced Americano (Grande)', category: 'Iced Coffee', price: 119 },
  { name: 'Iced Americano (Venti)', category: 'Iced Coffee', price: 129 },
  ...[
    'Frozen Biscoff Latte',
    'Frozen Oreo Latte',
    'Frozen Red Velvet Latte',
    'Ube Matcha Latte',
    'Ube Caramel Latte',
  ].flatMap((name) => [
    { name: `${name} (Grande)`, category: 'Signature Coffee Frappe', price: 139 },
    { name: `${name} (Venti)`, category: 'Signature Coffee Frappe', price: 159 },
  ]),
  ...['Mango', 'Avocado', 'Watermelon'].map((flavor) => ({
    name: `${flavor} Shake (Venti)`,
    category: 'Real Fruit Shakes',
    price: 149,
  })),
  ...['Hot Chocolate', 'Hot Lemonade', 'Iced Chocolate', 'Iced Lemonade', 'Iced Lemon Tea'].map((name) => ({
    name,
    category: 'Non-Coffee Drinks',
    price: 129,
  })),
];

const tables = [
  { name: 'Inside Table 1', seats: 3, seating: '3 chairs' },
  { name: 'Inside Table 2', seats: 3, seating: '3 chairs' },
  { name: 'Inside Table 3', seats: 7, seating: '1 sofa (3 persons) + 4 chairs' },
  { name: 'Inside Table 4', seats: 7, seating: '1 sofa (3 persons) + 4 chairs' },
];

const legacyProductNames = [
  'Cafe Latte',
  'Cappuccino',
  'Butter Croissant',
  'Espresso',
  'Iced Matcha',
  'Blueberry Muffin',
];
const legacyEmployeeEmails = ['ana@jscafe.local', 'carlo@jscafe.local', 'dan@jscafe.local'];
const drinkCategories = new Set([
  'Frappe',
  'Hot Coffee',
  'Iced Coffee',
  'Signature Coffee Frappe',
  'Real Fruit Shakes',
  'Non-Coffee Drinks',
]);

async function syncByName(tableName, row) {
  const existing = unwrap(await supabase.from(tableName)
    .select('id')
    .eq('name', row.name)
    .limit(1)
    .maybeSingle());
  if (existing) {
    unwrap(await supabase.from(tableName).update(row).eq('id', existing.id));
  } else {
    unwrap(await supabase.from(tableName).insert(row));
  }
}

try {
  unwrap(await supabase.from('products').delete().in('name', legacyProductNames));
  for (const product of menuProducts) {
    await syncByName('products', {
      ...product,
      unit: drinkCategories.has(product.category) ? 'cups' : 'pcs',
      low_stock_at: 10,
      active: true,
    });
  }

  const existingTables = unwrap(await supabase.from('cafe_tables').select('id,name'));
  const legacyTableIds = existingTables
    .filter((table) => /^Table [1-9]$/.test(table.name))
    .map((table) => table.id);
  if (legacyTableIds.length) {
    unwrap(await supabase.from('cafe_tables').delete().in('id', legacyTableIds));
  }
  for (const table of tables) {
    await syncByName('cafe_tables', { ...table, area: 'Inside' });
  }

  unwrap(await supabase.from('employees').delete().in('email', legacyEmployeeEmails));
  const email = (process.env.ADMIN_EMAIL || 'admin@jscafe.local').toLowerCase();
  const existingUser = unwrap(await supabase.from('users').select('id').eq('email', email).maybeSingle());
  if (!existingUser) {
    unwrap(await supabase.from('users').insert({
      name: process.env.ADMIN_NAME || 'Admin',
      email,
      password_hash: await bcrypt.hash(process.env.ADMIN_PASSWORD || 'ChangeMe123!', 12),
      role: 'Admin',
    }));
  }
  console.log(`Seed complete. Synchronized ${menuProducts.length} menu items and ${tables.length} inside tables. Admin login: ${email}`);
} catch (error) {
  console.error(`Seed failed: ${error.message}`);
  process.exitCode = 1;
}
