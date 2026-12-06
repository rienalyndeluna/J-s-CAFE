import mongoose from 'mongoose';

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  category: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0 },
  stock: { type: Number, required: true, min: 0, default: 0 },
  unit: { type: String, required: true, trim: true, default: 'pcs' },
  lowStockAt: { type: Number, min: 0, default: 10 },
  active: { type: Boolean, default: true },
}, { timestamps: true });

const tableSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, unique: true },
  area: { type: String, trim: true, default: 'Inside' },
  seats: { type: Number, min: 1, default: 4 },
  seating: { type: String, trim: true, default: '' },
  status: { type: String, enum: ['Available', 'Occupied', 'Reserved'], default: 'Available' },
}, { timestamps: true });

const orderSchema = new mongoose.Schema({
  customer: { type: String, required: true, trim: true, default: 'Walk-in' },
  table: { type: String, required: true, trim: true, default: 'Takeout' },
  items: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 },
  }],
  total: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['Pending', 'Served', 'Cancelled'], default: 'Pending' },
  paymentStatus: { type: String, enum: ['Unpaid', 'Paid'], default: 'Unpaid' },
  paymentMethod: { type: String, enum: ['Cash', 'Card', 'E-wallet', 'Other'] },
}, { timestamps: true });

const stockMovementSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  item: { type: String, required: true },
  type: { type: String, enum: ['Stock-in', 'Deduction', 'Adjustment'], required: true },
  quantity: { type: Number, required: true, min: 1 },
  note: { type: String, trim: true, default: '' },
}, { timestamps: true });

const employeeSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true },
  role: { type: String, enum: ['Cashier', 'Barista', 'Manager', 'Admin'], default: 'Cashier' },
  status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
}, { timestamps: true });

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['Admin', 'Manager', 'Cashier'], default: 'Admin' },
}, { timestamps: true });

export const Product = mongoose.model('Product', productSchema);
export const CafeTable = mongoose.model('CafeTable', tableSchema);
export const Order = mongoose.model('Order', orderSchema);
export const StockMovement = mongoose.model('StockMovement', stockMovementSchema);
export const Employee = mongoose.model('Employee', employeeSchema);
export const User = mongoose.model('User', userSchema);
