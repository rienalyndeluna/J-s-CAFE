export function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

function baseFields(row) {
  return {
    _id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function asProduct(row) {
  return {
    ...baseFields(row),
    name: row.name,
    category: row.category,
    price: Number(row.price),
    stock: row.stock,
    unit: row.unit,
    lowStockAt: row.low_stock_at,
    active: row.active,
  };
}

export function asCafeTable(row) {
  return {
    ...baseFields(row),
    name: row.name,
    area: row.area,
    seats: row.seats,
    seating: row.seating,
    status: row.status,
  };
}

export function asOrder(row) {
  return {
    ...baseFields(row),
    customer: row.customer,
    table: row.table,
    items: row.items || [],
    total: Number(row.total),
    status: row.status,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    orderType: row.order_type || 'Dine-in',
    deliveryAddress: row.delivery_address || '',
    deliveryPhone: row.delivery_phone || '',
    deliveryRider: row.delivery_rider || '',
    deliveryFee: Number(row.delivery_fee || 0),
    deliveryNotes: row.delivery_notes || '',
    deliveryStatus: row.delivery_status || null,
    orderDate: row.order_date,
    dailyNumber: row.daily_number,
    displayId: row.daily_number ? `ID No.${row.daily_number}` : `#${row.id}`,
  };
}

export function asShift(row) {
  return {
    ...baseFields(row),
    employee: row.employee_id,
    date: row.shift_date,
    shiftType: row.shift_type,
    startTime: row.start_time,
    endTime: row.end_time,
    status: row.status,
    note: row.note,
  };
}

export function asStockMovement(row) {
  return {
    ...baseFields(row),
    product: row.product_id,
    item: row.item,
    type: row.type,
    quantity: row.quantity,
    note: row.note,
    date: row.created_at,
  };
}

export function asEmployee(row) {
  return {
    ...baseFields(row),
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status,
  };
}
