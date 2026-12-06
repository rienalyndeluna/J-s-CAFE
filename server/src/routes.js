import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { supabase } from './supabase.js';
import {
  asCafeTable, asEmployee, asOrder, asProduct, asShift, asStockMovement, unwrap,
} from './database.js';
import { requireAuth } from './auth.js';

const router = Router();

function handleRpcError(error, response) {
  if (error.code === 'P0001') {
    response.status(409).json({ message: error.message });
    return true;
  }
  if (['22023', '22P02'].includes(error.code)) {
    response.status(400).json({ message: error.message });
    return true;
  }
  return false;
}

router.get('/health', async (request, response, next) => {
  try {
    unwrap(await supabase.from('products').select('id').limit(1));
    return response.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    return next(error);
  }
});

router.post('/auth/login', async (request, response, next) => {
  try {
    const email = String(request.body.email || '').trim().toLowerCase();
    const password = String(request.body.password || '');
    if (!email || !password) return response.status(400).json({ message: 'Email and password are required.' });
    const user = unwrap(await supabase.from('users')
      .select('id,name,email,password_hash,role')
      .eq('email', email)
      .maybeSingle());
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return response.status(401).json({ message: 'Email or password is incorrect.' });
    }
    const token = jwt.sign({ id: user.id, role: user.role, name: user.name }, process.env.JWT_SECRET, { expiresIn: '12h' });
    return response.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    return next(error);
  }
});

router.use(requireAuth);

router.get('/products', async (request, response, next) => {
  try {
    const rows = unwrap(await supabase.from('products').select('*').eq('active', true).order('name'));
    return response.json(rows.map(asProduct));
  } catch (error) { return next(error); }
});

router.post('/products', async (request, response, next) => {
  try {
    const { name, category, price, stock, unit, lowStockAt } = request.body;
    if (!String(name || '').trim() || !String(category || '').trim()
      || !Number.isFinite(Number(price)) || Number(price) < 0
      || !Number.isInteger(Number(stock)) || Number(stock) < 0
      || (lowStockAt !== undefined && (!Number.isInteger(Number(lowStockAt)) || Number(lowStockAt) < 0))) {
      return response.status(400).json({ message: 'Provide a name, category, valid price, and whole-number stock quantity.' });
    }
    const row = unwrap(await supabase.from('products').insert({
      name: name.trim(),
      category: category.trim(),
      price: Number(price),
      stock: Number(stock),
      unit: String(unit || 'pcs').trim(),
      low_stock_at: Number(lowStockAt) || 0,
    }).select('*').single());
    return response.status(201).json(asProduct(row));
  } catch (error) { return next(error); }
});

router.get('/tables', async (request, response, next) => {
  try {
    const rows = unwrap(await supabase.from('cafe_tables').select('*').order('name'));
    return response.json(rows.map(asCafeTable));
  } catch (error) { return next(error); }
});

router.patch('/tables/:id', async (request, response, next) => {
  try {
    const { status } = request.body;
    if (!['Available', 'Occupied', 'Reserved'].includes(status)) {
      return response.status(400).json({ message: 'Choose a valid table status.' });
    }
    const row = unwrap(await supabase.from('cafe_tables')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', request.params.id)
      .select('*')
      .maybeSingle());
    if (!row) return response.status(404).json({ message: 'Table not found.' });
    return response.json(asCafeTable(row));
  } catch (error) { return next(error); }
});

router.get('/orders', async (request, response, next) => {
  try {
    const rows = unwrap(await supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(200));
    return response.json(rows.map(asOrder));
  } catch (error) { return next(error); }
});

router.post('/orders', async (request, response, next) => {
  try {
    const { customer = 'Walk-in', items } = request.body;
    const requestedTable = String(request.body.table || 'Takeout');
    const orderType = request.body.orderType
      || (requestedTable === 'Delivery' ? 'Delivery' : requestedTable === 'Takeout' ? 'Takeout' : 'Dine-in');
    const table = requestedTable;
    const delivery = request.body.delivery && typeof request.body.delivery === 'object' ? request.body.delivery : {};
    if (!Array.isArray(items) || items.length === 0) {
      return response.status(400).json({ message: 'Add at least one item to the order.' });
    }
    if (!['Dine-in', 'Takeout', 'Delivery'].includes(orderType)) {
      return response.status(400).json({ message: 'Choose a valid order type.' });
    }
    if (orderType === 'Delivery' && !String(delivery.address || '').trim()) {
      return response.status(400).json({ message: 'A delivery address is required for delivery orders.' });
    }
    const deliveryFee = Number(delivery.fee || 0);
    if (!Number.isFinite(deliveryFee) || deliveryFee < 0) {
      return response.status(400).json({ message: 'Delivery fee must be a positive number.' });
    }
    const orderItems = items.map((item) => ({
      product: String(item.product || ''),
      quantity: Number(item.quantity),
    }));
    if (orderItems.some((item) => !item.product || !Number.isInteger(item.quantity) || item.quantity < 1)) {
      return response.status(400).json({ message: 'Each order item needs a valid product and whole-number quantity.' });
    }
    const row = unwrap(await supabase.rpc('create_order', {
      p_customer: String(customer),
      p_table: String(table),
      p_items: orderItems,
      p_order_type: orderType,
      p_delivery_address: delivery.address ? String(delivery.address) : null,
      p_delivery_phone: delivery.phone ? String(delivery.phone) : null,
      p_delivery_rider: delivery.rider ? String(delivery.rider) : null,
      p_delivery_fee: deliveryFee,
      p_delivery_notes: delivery.notes ? String(delivery.notes) : '',
    }));
    return response.status(201).json(asOrder(row));
  } catch (error) {
    if (handleRpcError(error, response)) return;
    return next(error);
  }
});

router.patch('/orders/:id', async (request, response, next) => {
  try {
    const updates = {};
    if (request.body.status !== undefined) {
      if (!['Pending', 'Served', 'Cancelled'].includes(request.body.status)) {
        return response.status(400).json({ message: 'Choose a valid order status.' });
      }
      updates.status = request.body.status;
    }
    if (request.body.paymentStatus !== undefined) {
      if (!['Unpaid', 'Paid'].includes(request.body.paymentStatus)) {
        return response.status(400).json({ message: 'Choose a valid payment status.' });
      }
      updates.payment_status = request.body.paymentStatus;
    }
    if (request.body.paymentMethod !== undefined) {
      if (!['Cash', 'Card', 'E-wallet', 'Other'].includes(request.body.paymentMethod)) {
        return response.status(400).json({ message: 'Choose a valid payment method.' });
      }
      updates.payment_method = request.body.paymentMethod;
    }
    if (request.body.deliveryStatus !== undefined) {
      if (!['Preparing', 'On the way', 'Delivered', 'Failed', 'Cancelled'].includes(request.body.deliveryStatus)) {
        return response.status(400).json({ message: 'Choose a valid delivery status.' });
      }
      updates.delivery_status = request.body.deliveryStatus;
    }
    if (request.body.deliveryRider !== undefined) updates.delivery_rider = String(request.body.deliveryRider);
    if (request.body.deliveryNotes !== undefined) updates.delivery_notes = String(request.body.deliveryNotes);
    if (!Object.keys(updates).length) return response.status(400).json({ message: 'Provide at least one order update.' });
    updates.updated_at = new Date().toISOString();
    const row = unwrap(await supabase.from('orders')
      .update(updates)
      .eq('id', request.params.id)
      .select('*')
      .maybeSingle());
    if (!row) return response.status(404).json({ message: 'Order not found.' });
    if (row.order_type === 'Dine-in' && row.table !== 'Takeout'
      && (updates.status === 'Cancelled' || updates.status === 'Served' || updates.payment_status === 'Paid')) {
      await supabase.from('cafe_tables')
        .update({ status: 'Available', updated_at: new Date().toISOString() })
        .eq('name', row.table)
        .eq('status', 'Occupied');
    }
    return response.json(asOrder(row));
  } catch (error) { return next(error); }
});

router.get('/stock', async (request, response, next) => {
  try {
    const rows = unwrap(await supabase.from('stock_movements')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300));
    return response.json(rows.map(asStockMovement));
  } catch (error) { return next(error); }
});

router.post('/stock', async (request, response, next) => {
  try {
    const { product: productId, type = 'Stock-in', quantity, note = '' } = request.body;
    const amount = Number(quantity);
    if (!productId || !Number.isInteger(amount) || amount < 1 || !['Stock-in', 'Adjustment'].includes(type)) {
      return response.status(400).json({ message: 'Provide a valid product, movement type, and positive whole-number quantity.' });
    }
    const result = unwrap(await supabase.rpc('record_stock_movement', {
      p_product_id: String(productId),
      p_type: type,
      p_quantity: amount,
      p_note: String(note),
    }));
    return response.status(201).json({
      product: result.product,
      movement: asStockMovement(result.movement),
    });
  } catch (error) {
    if (handleRpcError(error, response)) return;
    return next(error);
  }
});

router.get('/employees', async (request, response, next) => {
  try {
    const rows = unwrap(await supabase.from('employees').select('*').order('name'));
    return response.json(rows.map(asEmployee));
  } catch (error) { return next(error); }
});

router.post('/employees', async (request, response, next) => {
  try {
    const { name, email, role = 'Cashier' } = request.body;
    if (!String(name || '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ''))) {
      return response.status(400).json({ message: 'Provide an employee name and valid email address.' });
    }
    if (!['Cashier', 'Barista', 'Manager', 'Admin'].includes(role)) {
      return response.status(400).json({ message: 'Choose a valid employee role.' });
    }
    const row = unwrap(await supabase.from('employees').insert({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      role,
    }).select('*').single());
    return response.status(201).json(asEmployee(row));
  } catch (error) { return next(error); }
});

router.get('/shifts', async (request, response, next) => {
  try {
    // Auto-flag past schedules that were never completed as missed shift records.
    const manilaToday = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    const { error: missedError } = await supabase.from('shifts')
      .update({ status: 'Missed', updated_at: new Date().toISOString() })
      .eq('status', 'Scheduled')
      .lt('shift_date', manilaToday);
    if (missedError) throw missedError;
    let query = supabase.from('shifts').select('*').order('shift_date').order('start_time').limit(1000);
    if (request.query.from !== undefined) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(request.query.from)) {
        return response.status(400).json({ message: 'Provide a valid start date.' });
      }
      query = query.gte('shift_date', request.query.from);
    }
    if (request.query.to !== undefined) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(request.query.to)) {
        return response.status(400).json({ message: 'Provide a valid end date.' });
      }
      query = query.lte('shift_date', request.query.to);
    }
    const rows = unwrap(await query);
    return response.json(rows.map(asShift));
  } catch (error) { return next(error); }
});

router.post('/shifts', async (request, response, next) => {
  try {
    const { employee, date, shiftType = 'Day', startTime, endTime, note = '' } = request.body;
    const [defaultStart, defaultEnd] = shiftType === 'Night' ? ['14:00', '22:00'] : ['06:00', '14:00'];
    if (!employee || !/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))
      || !['Day', 'Night'].includes(shiftType)
      || (startTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(startTime)))
      || (endTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(endTime)))) {
      return response.status(400).json({ message: 'Provide an employee, date, shift, and valid start/end times.' });
    }
    const row = unwrap(await supabase.from('shifts').insert({
      employee_id: String(employee),
      shift_date: date,
      shift_type: shiftType,
      start_time: startTime || defaultStart,
      end_time: endTime || defaultEnd,
      note: String(note),
    }).select('*').single());
    return response.status(201).json(asShift(row));
  } catch (error) { return next(error); }
});

router.patch('/shifts/:id', async (request, response, next) => {
  try {
    const { status } = request.body;
    if (!['Scheduled', 'Completed', 'Missed', 'Cancelled'].includes(status)) {
      return response.status(400).json({ message: 'Choose a valid shift status.' });
    }
    const row = unwrap(await supabase.from('shifts')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', request.params.id)
      .select('*')
      .maybeSingle());
    if (!row) return response.status(404).json({ message: 'Shift not found.' });
    return response.json(asShift(row));
  } catch (error) { return next(error); }
});

router.delete('/shifts/:id', async (request, response, next) => {
  try {
    const { error } = await supabase.from('shifts').delete().eq('id', request.params.id);
    if (error) throw error;
    return response.status(204).end();
  } catch (error) { return next(error); }
});

export default router;
