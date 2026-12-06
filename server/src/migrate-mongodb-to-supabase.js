import './env.js';
import mongoose from 'mongoose';
import { CafeTable, Employee, Order, Product, StockMovement, User } from './models.js';
import { supabase } from './supabase.js';
import { unwrap } from './database.js';

function timestamps(row) {
  const now = new Date().toISOString();
  return {
    created_at: row.createdAt?.toISOString?.() || now,
    updated_at: row.updatedAt?.toISOString?.() || now,
  };
}

const migrations = [
  ['products', Product, (row) => ({
    id: String(row._id),
    name: row.name,
    category: row.category,
    price: row.price,
    stock: row.stock,
    unit: row.unit,
    low_stock_at: row.lowStockAt,
    active: row.active,
    ...timestamps(row),
  })],
  ['cafe_tables', CafeTable, (row) => ({
    id: String(row._id),
    name: row.name,
    area: row.area,
    seats: row.seats,
    seating: row.seating,
    status: row.status,
    ...timestamps(row),
  })],
  ['orders', Order, (row) => ({
    id: String(row._id),
    customer: row.customer,
    table: row.table,
    items: row.items.map((item) => ({
      product: item.product ? String(item.product) : null,
      name: item.name,
      quantity: item.quantity,
      price: item.price,
    })),
    total: row.total,
    status: row.status,
    payment_status: row.paymentStatus,
    payment_method: row.paymentMethod || null,
    ...timestamps(row),
  })],
  ['stock_movements', StockMovement, (row) => ({
    id: String(row._id),
    product_id: String(row.product),
    item: row.item,
    type: row.type,
    quantity: row.quantity,
    note: row.note,
    ...timestamps(row),
  })],
  ['employees', Employee, (row) => ({
    id: String(row._id),
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status,
    ...timestamps(row),
  })],
  ['users', User, (row) => ({
    id: String(row._id),
    name: row.name,
    email: row.email,
    password_hash: row.passwordHash,
    role: row.role,
    ...timestamps(row),
  })],
];

async function migrateCollection(table, Model, mapRow) {
  const sourceRows = await Model.find().lean();
  const rows = sourceRows.map(mapRow);
  for (let index = 0; index < rows.length; index += 250) {
    unwrap(await supabase.from(table).upsert(rows.slice(index, index + 250), { onConflict: 'id' }));
  }
  console.log(`${table}: migrated ${rows.length} record(s).`);
}

try {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/jscafe';
  await mongoose.connect(mongoUri);
  for (const migration of migrations) await migrateCollection(...migration);
  console.log('Migration complete. MongoDB data was retained.');
} catch (error) {
  console.error(`Migration failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
