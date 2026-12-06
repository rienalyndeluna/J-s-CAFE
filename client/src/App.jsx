import { lazy, Suspense, useEffect, useState } from 'react';
import {
  Activity, ArrowDownToLine, ArrowLeft, ArrowRight, Bell, Boxes, ChartNoAxesCombined,
  CalendarDays, Check, ChefHat, ChevronDown, CircleDollarSign, Coffee, CreditCard, LayoutDashboard,
  LogOut, Menu as MenuIcon, Minus, Plus, Search, ShoppingBag, ShoppingCart, SlidersHorizontal,
  Sparkles, Table2, Truck, Users, X,
} from 'lucide-react';
import { apiRequest, setToken } from './api.js';

const SalesChart = lazy(() => import('./SalesChart.jsx'));

const navigation = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Tables', icon: Table2 },
  { label: 'New Order', icon: ShoppingCart },
  { label: 'Orders', icon: ShoppingBag },
  { label: 'Deliveries', icon: Truck },
  { label: 'Menu', icon: Coffee },
  { label: 'Inventory', icon: Boxes },
  { label: 'Stock Log', icon: Activity },
  { label: 'Reports', icon: ChartNoAxesCombined },
  { label: 'Employees', icon: Users },
];

const money = (amount) => `₱${Number(amount || 0).toLocaleString('en-PH')}`;
const statusClass = (status) => `status-pill status-${String(status || '').toLowerCase().replace(/\s+/g, '-')}`;
const weeklySales = (orders) => {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    return { date, day: date.toLocaleDateString('en-US', { weekday: 'short' }), sales: 0 };
  });
  orders.forEach((order) => {
    if (order.paymentStatus !== 'Paid' || order.status === 'Cancelled') return;
    const date = new Date(order.createdAt);
    const day = days.find((entry) => entry.date.toDateString() === date.toDateString());
    if (day) day.sales += Number(order.total) || 0;
  });
  return days;
};
const monthlySales = (orders) => {
  const now = new Date();
  const days = Array.from({ length: now.getDate() }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), index + 1);
    return { date, day: String(index + 1), sales: 0 };
  });
  orders.forEach((order) => {
    if (order.paymentStatus !== 'Paid' || order.status === 'Cancelled') return;
    const date = new Date(order.createdAt);
    const day = days.find((entry) => entry.date.toDateString() === date.toDateString());
    if (day) day.sales += Number(order.total) || 0;
  });
  return days;
};

function App() {
  const [user, setUser] = useState(() => {
    if (sessionStorage.getItem('jscafe-demo') === 'true') {
      localStorage.removeItem('jscafe-user');
      sessionStorage.removeItem('jscafe-demo');
    }
    try { return JSON.parse(localStorage.getItem('jscafe-user') || 'null'); } catch { return null; }
  });
  const [view, setView] = useState('Dashboard');
  const [products, setProducts] = useState([]);
  const [tables, setTables] = useState([]);
  const [orders, setOrders] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [stockLog, setStockLog] = useState([]);
  const [apiError, setApiError] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState('');
  const [notificationOpen, setNotificationOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      apiRequest('/products'),
      apiRequest('/tables'),
      apiRequest('/orders'),
      apiRequest('/employees'),
      apiRequest('/stock'),
      apiRequest('/shifts'),
    ]).then(([p, t, o, e, s, sh]) => {
      if (!active) return;
      setProducts(p);
      setTables(t);
      setOrders(o);
      setEmployees(e);
      setStockLog(s);
      setShifts(sh);
      setApiError('');
    }).catch((error) => {
      if (active) setApiError(error.message);
    });
    return () => { active = false; };
  }, [user]);

  const lowStock = products.filter((product) => product.stock <= product.lowStockAt);
  const todaySales = orders.filter((order) => order.paymentStatus === 'Paid' && order.status !== 'Cancelled'
    && new Date(order.createdAt).toDateString() === new Date().toDateString())
    .reduce((sum, order) => sum + order.total, 0);

  async function login(email, password) {
    try {
      const result = await apiRequest('/auth/login', { method: 'POST', body: { email, password } });
      setToken(result.token);
      localStorage.setItem('jscafe-user', JSON.stringify(result.user));
      sessionStorage.removeItem('jscafe-demo');
      setUser(result.user);
      setApiError('');
    } catch (error) {
      throw new Error(error.message === 'Failed to fetch'
        ? 'Could not reach the API. Start the server and make sure MongoDB is connected.'
        : error.message);
    }
  }

  function logout() {
    setUser(null);
    setToken(null);
    localStorage.removeItem('jscafe-user');
    sessionStorage.removeItem('jscafe-demo');
    setView('Dashboard');
  }

  async function persist(path, method, body) {
    try {
      const result = await apiRequest(path, { method, body });
      setApiError('');
      return result;
    } catch (error) {
      setApiError(error.message);
      return null;
    }
  }

  async function placeOrder(cart, customer, table, delivery) {
    const items = Object.entries(cart).map(([id, quantity]) => {
      const product = products.find((entry) => entry._id === id);
      return { product: id, name: product.name, quantity, price: product.price };
    });
    const isDelivery = table === 'Delivery';
    const payload = {
      customer,
      table: isDelivery ? 'Delivery' : table === 'Takeout' ? 'Takeout' : table,
      orderType: isDelivery ? 'Delivery' : table === 'Takeout' ? 'Takeout' : 'Dine-in',
      delivery: isDelivery ? delivery : undefined,
      items,
    };
    const created = await persist('/orders', 'POST', payload);
    if (created) setOrders((current) => [created, ...current]);
    if (created?.orderType === 'Dine-in') {
      // Mirror the server-side auto-occupy so the Tables page updates instantly.
      setTables((current) => current.map((item) => item.name === created.table ? { ...item, status: 'Occupied' } : item));
    }
    if (created) {
      setSelectedOrder(created);
      setView('Orders');
    }
    return Boolean(created);
  }

  async function updateOrder(order, updates) {
    const result = await persist(`/orders/${order._id}`, 'PATCH', updates);
    if (result) setOrders((current) => current.map((item) => item._id === order._id ? result : item));
    if (result) setSelectedOrder((current) => current ? { ...current, ...updates } : current);
    if (result?.orderType === 'Dine-in' && (updates.status === 'Cancelled' || updates.paymentStatus === 'Paid')) {
      // The server frees the table; mirror it locally.
      setTables((current) => current.map((item) => item.name === result.table && item.status === 'Occupied' ? { ...item, status: 'Available' } : item));
    }
  }

  async function addProduct(product) {
    const created = await persist('/products', 'POST', product);
    if (created) setProducts((current) => [created, ...current]);
    if (created) setModal('');
  }

  async function addEmployee(employee) {
    const created = await persist('/employees', 'POST', employee);
    if (created) setEmployees((current) => [created, ...current]);
    if (created) setModal('');
  }

  async function addShift(shift) {
    const created = await persist('/shifts', 'POST', shift);
    if (created) setShifts((current) => [...current, created].sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`)));
    if (created) setModal('');
  }

  async function updateShift(shift, status) {
    const updated = await persist(`/shifts/${shift._id}`, 'PATCH', { status });
    if (updated) setShifts((current) => current.map((item) => item._id === shift._id ? updated : item));
  }

  async function receiveStock(product, quantity) {
    const result = await persist('/stock', 'POST', { product: product._id, type: 'Stock-in', quantity, note: 'Stock replenishment' });
    if (result) {
      setProducts((current) => current.map((item) => item._id === product._id ? { ...item, stock: result.product.stock } : item));
      setStockLog((current) => [result.movement, ...current]);
    }
  }

  if (!user) return <Login onLogin={login} />;

  const activeSection = view === 'Payment' || view === 'Order detail' ? 'Orders' : view;
  const content = view === 'Dashboard'
    ? <Dashboard user={user} orders={orders} products={products} lowStock={lowStock} todaySales={todaySales} onNavigate={setView} onSelectOrder={(order) => { setSelectedOrder(order); setView('Order detail'); }} />
    : view === 'Tables'
      ? <Tables tables={tables} onUpdate={async (table, status) => {
      const result = await persist(`/tables/${table._id}`, 'PATCH', { status });
        if (result) setTables((current) => current.map((item) => item._id === table._id ? result : item));
      }} />
      : view === 'New Order'
        ? <NewOrder products={products} tables={tables} onPlace={placeOrder} />
        : view === 'Orders'
          ? <Orders orders={orders} search={search} onSearch={setSearch} onNew={() => setView('New Order')} onSelect={(order) => { setSelectedOrder(order); setView('Order detail'); }} />
          : view === 'Order detail'
            ? <OrderDetail order={selectedOrder} onBack={() => setView('Orders')} onStatus={updateOrder} onPay={() => setView('Payment')} />
            : view === 'Payment'
              ? <Payment order={selectedOrder} onBack={() => setView('Order detail')} onConfirm={(method) => { updateOrder(selectedOrder, { paymentStatus: 'Paid', paymentMethod: method, status: 'Served' }); setView('Orders'); }} />
              : view === 'Menu'
                ? <MenuPage products={products} onAdd={() => setModal('product')} />
                : view === 'Inventory'
                  ? <Inventory products={products} lowStock={lowStock} onAdd={() => setModal('product')} onReceive={receiveStock} />
                  : view === 'Stock Log'
                    ? <StockLog stockLog={stockLog} />
                    : view === 'Reports'
                      ? <Reports orders={orders} products={products} />
                      : view === 'Deliveries'
                        ? <Deliveries orders={orders} onSelect={(order) => { setSelectedOrder(order); setView('Order detail'); }} onStatus={updateOrder} />
                        : <Employees employees={employees} shifts={shifts} onAdd={() => setModal('employee')} onAddShift={() => setModal('shift')} onShiftStatus={updateShift} />;

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[238px] flex-col bg-[#171715] text-white lg:flex">
        <div className="flex h-[76px] items-center gap-3 border-b border-white/10 px-6">
          <div className="grid h-9 w-9 place-items-center rounded-full border border-accent/70 text-accent"><Coffee size={18} /></div>
          <div><p className="font-serif text-[15px] font-bold tracking-wide">J&apos;s Cafe</p><p className="text-[10px] tracking-[.2em] text-white/45">INVENTORY SYSTEM</p></div>
        </div>
        <div className="px-4 pt-7 text-[10px] font-bold uppercase tracking-[.18em] text-white/35">Workspace</div>
        <nav className="mt-3 flex-1 space-y-1 px-3">
          {navigation.map(({ label, icon: Icon }) => (
            <button key={label} onClick={() => { setView(label); setSelectedOrder(null); }} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] transition ${activeSection === label ? 'bg-white/10 font-semibold text-white' : 'text-white/60 hover:bg-white/5 hover:text-white'}`}>
              <Icon size={16} strokeWidth={1.8} /><span>{label}</span>
              {label === 'Inventory' && lowStock.length > 0 && <span className="ml-auto rounded-full bg-[#d68c3e] px-1.5 py-0.5 text-[10px] font-bold text-black">{lowStock.length}</span>}
            </button>
          ))}
        </nav>
        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-3 rounded-xl bg-white/[.06] p-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-[#e8a65b] text-xs font-bold text-[#271b0f]">{user.name?.split(' ').map((part) => part[0]).join('').slice(0, 2)}</div>
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{user.name}</p><p className="text-[10px] text-white/45">{user.role || 'Administrator'}</p></div>
            <button onClick={logout} title="Sign out" className="text-white/50 hover:text-white"><LogOut size={15} /></button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-[238px]">
        <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-[#eae8e3] bg-white/90 px-5 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-lg bg-[#f7f0e6] text-[#a8733d] lg:hidden"><Coffee size={18} /></div>
            <div><p className="text-sm font-bold text-[#26251f]">{view === 'Order detail' ? `Order ${selectedOrder?.displayId || ''}` : view === 'Payment' ? `Payment · ${selectedOrder?.displayId || 'Order'}` : view}</p><p className="hidden text-[11px] text-[#96938c] sm:block">J&apos;s Cafe <span className="px-1">/</span> {view}</p></div>
          </div>
          <div className="flex items-center gap-3 sm:gap-5">
            <div className="hidden text-right sm:block"><p className="text-xs font-semibold">{user.name}</p><p className="text-[10px] text-[#98958e]">{user.role || 'Administrator'}</p></div>
            <div className="relative">
              <button onClick={() => setNotificationOpen((current) => !current)} className="relative grid h-9 w-9 place-items-center rounded-full border border-[#eeece8] text-[#68665f] hover:bg-[#f7f6f3]"><Bell size={16} />{lowStock.length > 0 && <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-[#db704d] ring-2 ring-white" />}</button>
              {notificationOpen && <div className="absolute right-0 top-12 z-30 w-64 rounded-xl border border-[#ece9e3] bg-white p-4 shadow-xl"><p className="text-sm font-bold">Notifications</p><p className="mt-2 text-xs text-[#706e68]">{lowStock.length ? `${lowStock.length} menu items need restocking.` : 'You’re all caught up.'}</p></div>}
            </div>
            <div className="hidden h-8 w-px bg-[#ece9e3] sm:block" />
            <span className="hidden text-xs text-[#706e68] md:block">{new Date().toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
            <button onClick={logout} className="text-[#88857f] hover:text-[#282722] lg:hidden" title="Sign out"><LogOut size={17} /></button>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-4 py-6 pb-24 sm:px-7 lg:px-9 lg:py-8 lg:pb-8">
          {apiError && <div className="mb-5 flex items-start gap-2 rounded-xl border border-[#f0c9b8] bg-[#fff4ed] px-4 py-3 text-xs text-[#985333]">
            <Sparkles size={15} className="mt-0.5 shrink-0" />
            <p>API / database issue: {apiError}</p>
            <button className="ml-auto font-bold underline" onClick={() => setApiError('')}>Dismiss</button>
          </div>}
          {content}
        </main>
      </div>

      <div aria-label="Mobile navigation" className="fixed bottom-0 left-0 right-0 z-30 flex overflow-x-auto border-t border-[#e7e5df] bg-white px-1 py-1.5 lg:hidden">
        {navigation.map(({ label, icon: Icon }) => <button key={label} onClick={() => { setView(label); setSelectedOrder(null); }} className={`flex min-w-[68px] flex-none flex-col items-center gap-1 py-1 text-[9px] ${activeSection === label ? 'text-[#a8733d]' : 'text-[#89867f]'}`}><Icon size={17} />{label}</button>)}
      </div>

      {modal === 'product' && <Modal title="Add menu item" onClose={() => setModal('')}><ProductForm onSubmit={addProduct} /></Modal>}
      {modal === 'employee' && <Modal title="Add employee" onClose={() => setModal('')}><EmployeeForm onSubmit={addEmployee} /></Modal>}
      {modal === 'shift' && <Modal title="Schedule employee shift" onClose={() => setModal('')}><ShiftForm employees={employees} onSubmit={addShift} /></Modal>}
    </div>
  );
}

function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError('');
    try { await onLogin(email.trim(), password); } catch (loginError) { setError(loginError.message); }
    finally { setBusy(false); }
  }
  return <div className="grid min-h-screen place-items-center bg-[#171715] px-4 py-10">
    <div className="w-full max-w-[410px] rounded-2xl bg-[#fbfaf8] p-8 shadow-2xl sm:p-10">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-[#d6b890] bg-[#171715] text-[#efc58f]"><Coffee size={28} /></div>
      <div className="mt-5 text-center"><h1 className="font-serif text-2xl font-bold text-[#24231f]">J&apos;s Cafe</h1><p className="mt-1 text-xs text-[#8b8880]">Inventory Management System</p><p className="mt-1 text-[11px] text-[#aaa69d]">Sign in to your workspace</p></div>
      <form className="mt-8 space-y-4" onSubmit={submit}>
        <label className="block text-xs font-semibold text-[#55534d]">Email or username<input className="field mt-1.5" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Enter your email" required /></label>
        <label className="block text-xs font-semibold text-[#55534d]">Password<input className="field mt-1.5" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required /></label>
        {error && <p role="alert" className="rounded-lg bg-[#fff0ec] px-3 py-2 text-xs text-[#b34e3a]">{error}</p>}
        <button className="primary-button w-full py-3 text-sm" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  </div>;
}

function PageTitle({ eyebrow, title, description, action }) {
  return <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div>{eyebrow && <p className="text-[10px] font-bold uppercase tracking-[.17em] text-[#b07b43]">{eyebrow}</p>}<h1 className="mt-1 text-2xl font-bold tracking-tight text-[#25241f]">{title}</h1>{description && <p className="mt-1 text-sm text-[#8c8982]">{description}</p>}</div>{action}</div>;
}

function StatCard({ title, value, note, icon: Icon, tone }) {
  return <div className="surface p-5"><div className="flex items-start justify-between"><p className="text-xs font-semibold text-[#77746d]">{title}</p><span className={`grid h-9 w-9 place-items-center rounded-xl ${tone}`}><Icon size={17} /></span></div><p className="mt-4 text-2xl font-bold tracking-tight text-[#25241f]">{value}</p><p className="mt-1 text-[11px] text-[#9c9991]">{note}</p></div>;
}

function Dashboard({ user, orders, products, lowStock, todaySales, onNavigate, onSelectOrder }) {
  const paidOrders = orders.filter((order) => order.paymentStatus === 'Paid').length;
  const activeOrders = orders.filter((order) => !['Served', 'Cancelled'].includes(order.status)).length;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const sales = weeklySales(orders);
  const monthSales = monthlySales(orders);
  return <>
    <PageTitle eyebrow={`${new Date().toLocaleDateString('en-US', { weekday: 'long' })}, welcome back`} title={`${greeting}, ${user.name.split(' ')[0]}`} description="Here’s what’s happening at your cafe today." action={<button onClick={() => onNavigate('New Order')} className="primary-button flex items-center justify-center gap-2"><Plus size={16} />Create order</button>} />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard title="Today's sales" value={money(todaySales)} note="Paid orders today" icon={CircleDollarSign} tone="bg-[#f8eee0] text-[#ad7540]" />
      <StatCard title="Total orders" value={orders.length} note={`${activeOrders} orders in progress`} icon={ShoppingBag} tone="bg-[#eaf0fb] text-[#5674ac]" />
      <StatCard title="Paid orders" value={paidOrders} note="Completed transactions" icon={CreditCard} tone="bg-[#e8f4ed] text-[#428761]" />
      <StatCard title="Low stock items" value={lowStock.length} note={lowStock.length ? `${lowStock.map((item) => item.name).slice(0, 2).join(', ')}${lowStock.length > 2 ? '…' : ''}` : 'All items stocked'} icon={Boxes} tone="bg-[#fbefec] text-[#b86950]" />
    </div>
    <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
      <section className="surface p-5 sm:p-6">
        <div className="flex items-start justify-between"><div><h2 className="text-sm font-bold">Sales overview</h2><p className="mt-1 text-xs text-[#96938d]">Daily sales performance · This week</p></div><span className="rounded-lg bg-[#f7f5f1] px-2.5 py-1.5 text-[10px] font-semibold text-[#77736c]">This week <ChevronDown size={12} className="ml-1 inline" /></span></div>
        <div className="mt-5 h-[245px] w-full">
          <Suspense fallback={<div className="grid h-full place-items-center text-xs text-[#96938d]">Loading sales chart…</div>}><SalesChart data={sales} /></Suspense>
        </div>
        <div className="mt-5 border-t border-[#f1efeb] pt-4"><h3 className="text-xs font-bold">Monthly sales</h3><p className="mt-1 text-[10px] text-[#96938d]">Paid sales by day · {new Date().toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })}</p><div className="mt-3 h-[180px] w-full"><Suspense fallback={<div className="grid h-full place-items-center text-xs text-[#96938d]">Loading sales chart…</div>}><SalesChart data={monthSales} report /></Suspense></div></div>
        <div className="mt-4 border-t border-[#f1efeb] pt-4"><div className="flex items-center justify-between"><p className="text-xs font-bold">Best sellers</p><button onClick={() => onNavigate('Menu')} className="text-[11px] font-semibold text-[#a8733d]">View menu <ArrowRight size={12} className="ml-1 inline" /></button></div><div className="mt-3 flex flex-wrap gap-2">{products.slice(0, 4).map((product, index) => <div key={product._id} className="flex min-w-[145px] flex-1 items-center gap-2 rounded-lg bg-[#faf9f7] p-2.5"><span className="grid h-8 w-8 place-items-center rounded-lg bg-[#f4ebdf] text-[#a8733d]"><Coffee size={15} /></span><div className="min-w-0"><p className="truncate text-[11px] font-semibold">{product.name}</p><p className="text-[10px] text-[#99968f]">{[28, 22, 17, 14][index]} sold</p></div></div>)}</div></div>
      </section>
      <section className="surface p-5 sm:p-6">
        <div className="flex items-center justify-between"><div><h2 className="text-sm font-bold">Recent orders</h2><p className="mt-1 text-xs text-[#96938d]">Latest customer activity</p></div><button onClick={() => onNavigate('Orders')} className="text-[11px] font-semibold text-[#a8733d]">View all <ArrowRight size={12} className="ml-1 inline" /></button></div>
        <div className="mt-4 space-y-1">
          {orders.slice(0, 5).map((order) => <button key={order._id} onClick={() => onSelectOrder(order)} className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-[#faf9f7]"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#f6f1e9] text-[#ad7540]"><ShoppingBag size={15} /></span><span className="min-w-0 flex-1"><span className="block text-xs font-semibold">{order.displayId} · {order.customer}</span><span className="mt-1 block truncate text-[10px] text-[#9a978f]">{order.table} · {order.items.map((item) => item.name).join(', ')}</span></span><span className="text-right"><span className="block text-xs font-bold">{money(order.total)}</span><span className={`${statusClass(order.status)} mt-1`}>{order.status}</span></span></button>)}
        </div>
        {orders.length === 0 && <EmptyState title="No orders yet" text="New orders will show up here." />}
      </section>
    </div>
    <div className="mt-5 grid gap-5 lg:grid-cols-2">
      <section className="surface p-5"><div className="flex items-center justify-between"><div><h2 className="text-sm font-bold">Stock attention</h2><p className="mt-1 text-xs text-[#96938d]">Items at or below their reorder point</p></div><button onClick={() => onNavigate('Inventory')} className="text-[11px] font-semibold text-[#a8733d]">Inventory <ArrowRight size={12} className="ml-1 inline" /></button></div>{lowStock.length ? <div className="mt-4 space-y-2">{lowStock.slice(0, 3).map((product) => <div key={product._id} className="flex items-center gap-3 rounded-lg bg-[#fbf8f3] px-3 py-2.5"><span className="grid h-8 w-8 place-items-center rounded-lg bg-white text-[#ab7948]"><Coffee size={15} /></span><span className="flex-1 text-xs font-semibold">{product.name}</span><span className="text-xs text-[#99968f]">{product.stock} {product.unit} left</span><span className={`${statusClass('Low')}`}>Restock</span></div>)}</div> : <p className="mt-4 text-xs text-[#8b8881]">No items need restocking right now.</p>}</section>
      <section className="surface flex items-center justify-between gap-4 overflow-hidden bg-[#22221f] p-5 text-white"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#d3a26b]">A smooth shift starts here</p><h2 className="mt-2 max-w-[240px] text-lg font-semibold">Keep the counter moving.</h2><p className="mt-1 text-xs text-white/55">Start a new order in just a few taps.</p><button onClick={() => onNavigate('New Order')} className="mt-4 rounded-lg bg-[#e8a65b] px-3.5 py-2 text-xs font-bold text-[#272016] hover:bg-[#efb874]">Start an order <ArrowRight size={13} className="ml-1 inline" /></button></div><div className="mr-2 grid h-20 w-20 shrink-0 place-items-center rounded-full border border-[#d5a467]/40 bg-[#d5a467]/10 text-[#e2b780]"><ChefHat size={36} strokeWidth={1.2} /></div></section>
    </div>
  </>;
}

function Tables({ tables, onUpdate }) {
  const [filter, setFilter] = useState('All');
  const filtered = tables.filter((table) => filter === 'All' || table.status === filter);
  return <><PageTitle eyebrow="Floor plan" title="Tables" description="Manage seating and table availability." action={<div className="flex gap-2">{['All', 'Available', 'Occupied', 'Reserved'].map((status) => <button key={status} onClick={() => setFilter(status)} className={`rounded-full px-3 py-2 text-[11px] font-semibold ${filter === status ? 'bg-[#1c1c1a] text-white' : 'bg-white text-[#77746d] ring-1 ring-[#eeece8]'}`}>{status}</button>)}</div>} />
    <div className="mb-4 flex gap-5 text-xs text-[#88857e]"><span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#55ae79]" />Available</span><span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#d9675d]" />Occupied</span><span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#dfa43f]" />Reserved</span></div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{filtered.map((table) => <div key={table._id} className="surface p-5"><div className="flex items-start justify-between"><div><p className="text-sm font-bold">{table.name}</p><p className="mt-1 text-xs text-[#98958e]">{table.area || 'Inside'} · {table.seats} seats</p><p className="mt-1 text-[11px] text-[#77746d]">{table.seating}</p></div><span className={statusClass(table.status)}>{table.status}</span></div><div className="mt-5 flex items-center justify-between border-t border-[#f1efeb] pt-3"><span className="text-[11px] text-[#99968f]">{table.status === 'Occupied' ? 'Currently serving' : table.status === 'Reserved' ? 'Reservation' : 'Ready for guests'}</span><select className="rounded-lg border border-[#eeece8] bg-white px-2 py-1.5 text-[11px] font-semibold" value={table.status} onChange={(event) => onUpdate(table, event.target.value)}><option>Available</option><option>Occupied</option><option>Reserved</option></select></div></div>)}</div>
  </>;
}

function NewOrder({ products, tables, onPlace }) {
  const [cart, setCart] = useState({});
  const [category, setCategory] = useState('All');
  const [customer, setCustomer] = useState('');
  const [table, setTable] = useState('Takeout');
  const [delivery, setDelivery] = useState({ address: '', phone: '', rider: '', fee: '0', notes: '' });
  const [busy, setBusy] = useState(false);
  const categories = ['All', ...new Set(products.map((product) => product.category))];
  const visible = products.filter((product) => product.active !== false && (category === 'All' || product.category === category));
  const entries = Object.entries(cart).filter(([, quantity]) => quantity > 0);
  const total = entries.reduce((sum, [id, quantity]) => { const product = products.find((item) => item._id === id); return sum + product.price * quantity; }, 0);
  const orderTotal = total + (table === 'Delivery' ? Number(delivery.fee) || 0 : 0);
  function change(id, delta) { setCart((current) => ({ ...current, [id]: Math.max(0, (current[id] || 0) + delta) })); }
  async function submit() { if (!entries.length) return; setBusy(true); const success = await onPlace(cart, customer || 'Walk-in', table, { ...delivery, fee: Number(delivery.fee) || 0 }); setBusy(false); if (success) setCart({}); }
  return <><PageTitle eyebrow="Counter" title="New order" description="Add items to the ticket and send it to the kitchen." />
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_350px]">
      <section><div className="mb-4 flex flex-wrap gap-2">{categories.map((item) => <button key={item} onClick={() => setCategory(item)} className={`rounded-full px-3.5 py-2 text-xs font-semibold ${item === category ? 'bg-[#1d1d1b] text-white' : 'bg-white text-[#77746d] ring-1 ring-[#eceae5]'}`}>{item}</button>)}</div><div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">{visible.map((product) => <div key={product._id} className="surface p-4"><div className="flex h-24 items-center justify-center rounded-xl bg-[#f8f4ed] text-[#b58855]"><Coffee size={31} strokeWidth={1.4} /></div><div className="mt-3 flex items-start justify-between gap-2"><div><p className="text-xs font-bold">{product.name}</p><p className="mt-1 text-[10px] text-[#9c9991]">{product.category} · {product.stock} available</p></div><p className="text-xs font-bold">{money(product.price)}</p></div><button disabled={product.stock < 1} onClick={() => change(product._id, 1)} className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#eae7e1] py-2 text-[11px] font-semibold hover:border-[#d3af83] hover:bg-[#fcf8f1] disabled:opacity-40"><Plus size={13} />Add to order {cart[product._id] ? `(${cart[product._id]})` : ''}</button></div>)}</div></section>
      <aside className="surface sticky top-[84px] p-5"><div className="flex items-center justify-between"><h2 className="text-sm font-bold">Current order</h2><span className="rounded-full bg-[#f7f5f1] px-2 py-1 text-[10px] font-semibold text-[#89867f]">{entries.reduce((sum, [, count]) => sum + count, 0)} items</span></div>
        <label className="mt-4 block text-[10px] font-bold text-[#77746d]">Order type / table<select className="field mt-1.5 text-xs" value={table} onChange={(event) => setTable(event.target.value)}><option value="Takeout">Takeout</option><option value="Delivery">Delivery</option>{tables.filter((item) => item.status === 'Available').map((item) => <option key={item._id} value={item.name}>Dine-in · {item.name}</option>)}</select></label>
        <label className="mt-3 block text-[10px] font-bold text-[#77746d]">Customer name<input className="field mt-1.5 text-xs" value={customer} onChange={(event) => setCustomer(event.target.value)} placeholder="Walk-in customer" /></label>
        {table === 'Delivery' && <div className="mt-3 space-y-2 rounded-xl bg-[#faf9f7] p-3"><p className="flex items-center gap-1.5 text-[10px] font-bold text-[#77746d]"><Truck size={13} />Delivery details</p><label className="block text-[10px] font-semibold text-[#77746d]">Address<input className="field mt-1 text-xs" value={delivery.address} onChange={(event) => setDelivery({ ...delivery, address: event.target.value })} required /></label><label className="block text-[10px] font-semibold text-[#77746d]">Phone<input className="field mt-1 text-xs" value={delivery.phone} onChange={(event) => setDelivery({ ...delivery, phone: event.target.value })} /></label><label className="block text-[10px] font-semibold text-[#77746d]">Rider<input className="field mt-1 text-xs" value={delivery.rider} onChange={(event) => setDelivery({ ...delivery, rider: event.target.value })} placeholder="Unassigned" /></label><div className="grid grid-cols-2 gap-2"><label className="block text-[10px] font-semibold text-[#77746d]">Delivery fee<input className="field mt-1 text-xs" type="number" min="0" step="0.01" value={delivery.fee} onChange={(event) => setDelivery({ ...delivery, fee: event.target.value })} /></label><label className="block text-[10px] font-semibold text-[#77746d]">Notes<input className="field mt-1 text-xs" value={delivery.notes} onChange={(event) => setDelivery({ ...delivery, notes: event.target.value })} /></label></div></div>}
        <div className="mt-4 min-h-[145px] space-y-3 border-y border-[#f0eeea] py-4">{entries.map(([id, quantity]) => { const product = products.find((item) => item._id === id); return <div key={id} className="flex items-center gap-2"><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold">{product.name}</p><p className="text-[10px] text-[#99968f]">{money(product.price)} each</p></div><button onClick={() => change(id, -1)} className="grid h-6 w-6 place-items-center rounded-md border border-[#eae7e1]"><Minus size={11} /></button><span className="w-4 text-center text-xs font-bold">{quantity}</span><button onClick={() => change(id, 1)} className="grid h-6 w-6 place-items-center rounded-md border border-[#eae7e1]"><Plus size={11} /></button><span className="w-12 text-right text-[11px] font-bold">{money(product.price * quantity)}</span></div>; })}{!entries.length && <div className="grid min-h-[105px] place-items-center text-center"><div><ShoppingCart size={21} className="mx-auto text-[#c8c4bc]" /><p className="mt-2 text-xs text-[#9c9991]">Your order is empty</p></div></div>}</div>
        <div className="flex items-center justify-between py-3"><span className="text-xs font-semibold text-[#77746d]">Total{table === 'Delivery' && <span className="ml-1 text-[10px] font-normal text-[#99968f]">(includes delivery fee)</span>}</span><span className="text-lg font-bold">{money(orderTotal)}</span></div><button disabled={!entries.length || busy} onClick={submit} className="primary-button w-full disabled:cursor-not-allowed disabled:opacity-40">{busy ? 'Placing order…' : 'Place order'} <ArrowRight size={14} className="ml-1 inline" /></button>
      </aside>
    </div>
  </>;
}

function Orders({ orders, search, onSearch, onNew, onSelect }) {
  const [filter, setFilter] = useState('All');
  const filtered = orders.filter((order) => (filter === 'All' || order.status === filter || order.paymentStatus === filter || order.deliveryStatus === filter || order.orderType === filter) && `${order.displayId} ${order.customer} ${order.table}`.toLowerCase().includes(search.toLowerCase()));
  return <><PageTitle eyebrow="Service" title="Orders" description="Track tickets, service status, and payments." action={<button onClick={onNew} className="primary-button"><Plus size={15} className="mr-1 inline" />New order</button>} />
    <section className="surface overflow-hidden"><div className="flex flex-col gap-3 border-b border-[#f0eeea] p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex flex-wrap gap-2">{['All', 'Pending', 'Served', 'Delivery', 'Paid', 'Cancelled'].map((item) => <button key={item} onClick={() => setFilter(item)} className={`rounded-full px-3 py-1.5 text-[10px] font-semibold ${filter === item ? 'bg-[#1d1d1b] text-white' : 'bg-[#f7f6f3] text-[#77746d]'}`}>{item}</button>)}</div><div className="relative w-full sm:max-w-[230px]"><Search size={14} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-[#aaa69e]" /><input aria-label="Search orders" value={search} onChange={(event) => onSearch(event.target.value)} className="field py-2 pl-9 text-xs" placeholder="Search orders…" /></div></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[800px] text-left"><thead className="bg-[#faf9f7] text-[10px] uppercase tracking-[.08em] text-[#9b9891]"><tr>{['Order', 'Customer', 'Table / type', 'Items', 'Time', 'Total', 'Status', 'Payment', 'Delivery'].map((item) => <th key={item} className="px-4 py-3 font-semibold">{item}</th>)}</tr></thead><tbody className="divide-y divide-[#f1efeb]">{filtered.map((order) => <tr key={order._id} onClick={() => onSelect(order)} className="cursor-pointer hover:bg-[#fcfbf9]"><td className="px-4 py-3 text-xs font-bold">{order.displayId}</td><td className="px-4 py-3 text-xs">{order.customer}</td><td className="px-4 py-3 text-xs text-[#77746d]">{order.table}</td><td className="px-4 py-3 text-xs text-[#77746d]">{order.items?.reduce((sum, item) => sum + item.quantity, 0)} items</td><td className="px-4 py-3 text-xs text-[#77746d]">{new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td><td className="px-4 py-3 text-xs font-bold">{money(order.total)}</td><td className="px-4 py-3"><span className={statusClass(order.status)}>{order.status}</span></td><td className="px-4 py-3"><span className={statusClass(order.paymentStatus)}>{order.paymentStatus}</span></td><td className="px-4 py-3 text-xs text-[#77746d]">{order.orderType === 'Delivery' ? order.deliveryStatus : '—'}</td></tr>)}</tbody></table></div>
      {!filtered.length && <EmptyState title="No matching orders" text="Try another filter or create a new order." />}
    </section>
  </>;
}

function Deliveries({ orders, onSelect, onStatus }) {
  const [filter, setFilter] = useState('All');
  const deliveries = orders.filter((order) => order.orderType === 'Delivery');
  const filtered = deliveries.filter((order) => filter === 'All' || (order.deliveryStatus || 'Preparing') === filter);
  return <><PageTitle eyebrow="Fulfillment" title="Deliveries" description="Track every delivery from kitchen to doorstep." />
    <div className="mb-4 flex flex-wrap gap-2">{['All', 'Preparing', 'On the way', 'Delivered', 'Failed', 'Cancelled'].map((item) => <button key={item} onClick={() => setFilter(item)} className={`rounded-full px-3 py-1.5 text-[10px] font-semibold ${filter === item ? 'bg-[#1d1d1b] text-white' : 'bg-[#f7f6f3] text-[#77746d]'}`}>{item}{item !== 'All' && ` (${deliveries.filter((order) => (order.deliveryStatus || 'Preparing') === item).length})`}</button>)}</div>
    {!filtered.length && <EmptyState title="No deliveries here" text="Delivery orders and their tracking status will show up here." />}
    <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">{filtered.map((order) => <div key={order._id} className="surface p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold">{order.displayId} · {order.customer}</p>
          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-[#96938d]"><Truck size={12} className="shrink-0" />{order.deliveryAddress || 'No address on file'}</p>
          {order.deliveryPhone && <p className="mt-1 text-[11px] text-[#96938d]">Phone: {order.deliveryPhone}</p>}
        </div>
        <span className={statusClass(order.deliveryStatus || 'Preparing')}>{order.deliveryStatus || 'Preparing'}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#77746d]">
        <span>{order.items?.reduce((sum, item) => sum + item.quantity, 0)} items</span>
        <span>Rider: {order.deliveryRider || 'Unassigned'}</span>
        <span>Fee: {money(order.deliveryFee)}</span>
        <span className="font-bold text-[#25241f]">{money(order.total)}</span>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#f1efeb] pt-3">
        <select aria-label={`Delivery status for ${order.displayId}`} className="field py-2 text-[11px]" value={order.deliveryStatus || 'Preparing'} onChange={(event) => onStatus(order, { deliveryStatus: event.target.value })}>
          {['Preparing', 'On the way', 'Delivered', 'Failed', 'Cancelled'].map((status) => <option key={status}>{status}</option>)}
        </select>
        <button onClick={() => onSelect(order)} className="rounded-lg border border-[#e8e5de] px-3 py-2 text-[11px] font-semibold hover:bg-[#faf9f7]">View order</button>
      </div>
    </div>)}</div>
  </>;
}

function OrderDetail({ order, onBack, onStatus, onPay }) {
  if (!order) return <EmptyState title="No order selected" text="Choose an order from the list to see its details." />;
  return <><button onClick={onBack} className="mb-5 flex items-center gap-2 text-xs font-semibold text-[#77746d] hover:text-[#24231f]"><ArrowLeft size={14} />Back to orders</button><PageTitle eyebrow="Order details" title={`Order ${order.displayId}`} description={`Placed ${new Date(order.createdAt).toLocaleString()}`} action={<span className={statusClass(order.status)}>{order.status}</span>} />
    <div className="grid gap-5 lg:grid-cols-[1fr_330px]"><section className="surface p-5 sm:p-6"><div className="grid gap-4 border-b border-[#f0eeea] pb-5 sm:grid-cols-3"><Info label="Customer" value={order.customer} /><Info label="Table / type" value={`${order.table} · ${order.orderType}`} /><Info label="Order status" value={order.status} /></div>{order.orderType === 'Delivery' && <div className="mt-4 grid gap-4 rounded-xl bg-[#faf9f7] p-4 sm:grid-cols-2"><Info label="Delivery address" value={order.deliveryAddress} /><Info label="Phone" value={order.deliveryPhone} /><Info label="Rider" value={order.deliveryRider || 'Unassigned'} /><Info label="Delivery fee" value={money(order.deliveryFee)} />{order.deliveryNotes && <Info label="Notes" value={order.deliveryNotes} />}</div>}<h2 className="mt-5 text-sm font-bold">Order items</h2><div className="mt-3 divide-y divide-[#f1efeb]">{order.items?.map((item, index) => <div key={`${item.name}-${index}`} className="flex items-center justify-between py-3"><div><p className="text-xs font-semibold">{item.name}</p><p className="mt-1 text-[10px] text-[#96938d]">{money(item.price)} × {item.quantity}</p></div><p className="text-xs font-bold">{money(item.price * item.quantity)}</p></div>)}</div><div className="flex justify-between border-t border-[#f0eeea] pt-4"><p className="text-xs font-bold">Total</p><p className="text-lg font-bold">{money(order.total)}</p></div></section>
      <aside className="surface h-fit p-5"><h2 className="text-sm font-bold">Order actions</h2><p className="mt-1 text-xs text-[#96938d]">Payment status: <b className="text-[#55534d]">{order.paymentStatus}</b></p>{order.orderType === 'Delivery' && <label className="mt-4 block text-xs font-semibold">Delivery status<select className="field mt-1.5" value={order.deliveryStatus || 'Preparing'} onChange={(event) => onStatus(order, { deliveryStatus: event.target.value })}>{['Preparing', 'On the way', 'Delivered', 'Failed', 'Cancelled'].map((status) => <option key={status}>{status}</option>)}</select></label>}{order.status !== 'Cancelled' && order.status !== 'Served' && <button onClick={() => onStatus(order, { status: 'Served' })} className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-[#e8e5de] py-2.5 text-xs font-semibold hover:bg-[#faf9f7]"><Check size={14} />Mark as served</button>}{order.paymentStatus !== 'Paid' && order.status !== 'Cancelled' && <button onClick={onPay} className="primary-button mt-2.5 w-full"><CreditCard size={14} className="mr-1.5 inline" />Proceed to payment</button>}{order.paymentStatus === 'Paid' && <div className="mt-4 rounded-lg bg-[#eaf6ed] p-3 text-center text-xs font-semibold text-[#368454]"><Check size={14} className="mr-1 inline" />Payment complete</div>}</aside>
    </div></>;
}

function Payment({ order, onBack, onConfirm }) {
  const [method, setMethod] = useState('Cash');
  if (!order) return <EmptyState title="No order selected" text="Choose an order to take payment." />;
  return <><button onClick={onBack} className="mb-5 flex items-center gap-2 text-xs font-semibold text-[#77746d]"><ArrowLeft size={14} />Back to order</button><PageTitle eyebrow="Checkout" title={`Payment · ${order.displayId}`} description={`Collect payment from ${order.customer}.`} />
    <div className="grid gap-5 lg:grid-cols-2"><section className="surface p-5 sm:p-6"><h2 className="text-sm font-bold">Order summary</h2><p className="mt-1 text-xs text-[#96938d]">{order.table} · {order.customer}</p><div className="mt-5 space-y-3 border-b border-[#f0eeea] pb-4">{order.items?.map((item, index) => <div key={`${item.name}-${index}`} className="flex justify-between text-xs"><span className="text-[#706d66]">{item.quantity} × {item.name}</span><span className="font-semibold">{money(item.quantity * item.price)}</span></div>)}</div><div className="mt-4 flex items-center justify-between"><span className="text-sm font-bold">Total due</span><span className="text-2xl font-bold">{money(order.total)}</span></div></section><section className="surface p-5 sm:p-6"><h2 className="text-sm font-bold">Payment method</h2><div className="mt-4 grid grid-cols-2 gap-2">{['Cash', 'Card', 'E-wallet', 'Other'].map((item) => <button key={item} onClick={() => setMethod(item)} className={`rounded-xl border p-3 text-xs font-semibold ${method === item ? 'border-[#c99a65] bg-[#fbf6ed] text-[#8c5c2e]' : 'border-[#ece9e3] text-[#77746d]'}`}>{item}</button>)}</div>{method === 'Cash' && <label className="mt-4 block text-xs font-semibold">Amount tendered<input type="number" className="field mt-1.5" placeholder={`${order.total}`} min={order.total} /></label>}<button onClick={() => onConfirm(method)} className="primary-button mt-5 w-full"><Check size={14} className="mr-1.5 inline" />Confirm payment · {money(order.total)}</button><button onClick={onBack} className="mt-2 w-full rounded-lg border border-[#e9e6df] py-2.5 text-xs font-semibold text-[#77746d]">Cancel</button></section></div></>;
}

function MenuPage({ products, onAdd }) {
  const grouped = products.reduce((result, product) => { (result[product.category] ||= []).push(product); return result; }, {});
  return <><PageTitle eyebrow="Catalog" title="Menu & categories" description="Manage the items available at your counter." action={<button onClick={onAdd} className="primary-button"><Plus size={15} className="mr-1 inline" />Add menu item</button>} />
    <div className="grid gap-5 xl:grid-cols-[260px_1fr]"><section className="surface h-fit p-4"><div className="mb-3 flex items-center justify-between"><h2 className="text-xs font-bold">Categories</h2><button onClick={onAdd} title="Add a menu item" className="grid h-7 w-7 place-items-center rounded-lg border border-[#ece9e3]"><Plus size={14} /></button></div>{Object.entries(grouped).map(([category, items]) => <div key={category} className="flex items-center justify-between border-t border-[#f1efeb] py-3"><div><p className="text-xs font-semibold">{category}</p><p className="mt-0.5 text-[10px] text-[#9c9991]">{items.length} items</p></div><span className="rounded-md bg-[#f7f5f1] px-2 py-1 text-[10px] text-[#77746d]">{items.length}</span></div>)}</section>
      <div className="space-y-5">{Object.entries(grouped).map(([category, items]) => <section key={category} className="surface p-5"><div className="mb-4 flex items-center justify-between"><div><h2 className="text-sm font-bold">{category}</h2><p className="mt-1 text-[11px] text-[#96938d]">{items.length} menu items</p></div><button onClick={onAdd} className="text-[11px] font-semibold text-[#a8733d]">Add item <Plus size={12} className="ml-1 inline" /></button></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{items.map((product) => <div key={product._id} className="flex items-center gap-3 rounded-xl border border-[#f0eeea] p-3"><div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[#f8f2e9] text-[#aa7743]"><Coffee size={19} /></div><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{product.name}</p><p className="mt-1 text-[10px] text-[#96938d]">{product.stock} {product.unit} left</p></div><p className="text-xs font-bold">{money(product.price)}</p></div>)}</div></section>)}</div>
    </div>
  </>;
}

function Inventory({ products, lowStock, onAdd, onReceive }) {
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const visibleProducts = lowStockOnly ? products.filter((product) => product.stock <= product.lowStockAt) : products;
  return <><PageTitle eyebrow="Back of house" title="Inventory" description="Monitor stock levels and replenish menu items." action={<button onClick={onAdd} className="primary-button"><Plus size={15} className="mr-1 inline" />Add item</button>} />
    {lowStock.length > 0 && <div className="mb-4 flex items-center gap-3 rounded-xl border border-[#f0d7ab] bg-[#fff8e9] p-3.5 text-xs text-[#805f2f]"><Boxes size={16} /><span className="flex-1"><b>{lowStock.length} {lowStock.length === 1 ? 'item needs' : 'items need'} restocking.</b> Review the reorder levels below.</span><button onClick={() => setLowStockOnly(true)} className="hidden text-[10px] font-semibold underline sm:block">Show low stock</button></div>}
    <section className="surface overflow-hidden"><div className="flex items-center justify-between border-b border-[#f0eeea] p-4"><div><h2 className="text-sm font-bold">Stock overview</h2><p className="mt-1 text-[11px] text-[#96938d]">{lowStockOnly ? `${visibleProducts.length} low-stock ${visibleProducts.length === 1 ? 'item' : 'items'}` : `${products.length} active products`}</p></div><button aria-pressed={lowStockOnly} onClick={() => setLowStockOnly((current) => !current)} className="flex items-center gap-1.5 rounded-lg border border-[#ece9e3] px-3 py-2 text-[10px] font-semibold text-[#77746d]"><SlidersHorizontal size={13} />{lowStockOnly ? 'Show all' : 'Low stock'}</button></div><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left"><thead className="bg-[#faf9f7] text-[10px] uppercase tracking-[.08em] text-[#9b9891]"><tr>{['Item', 'Category', 'On hand', 'Reorder at', 'Stock status', 'Action'].map((item) => <th key={item} className="px-4 py-3 font-semibold">{item}</th>)}</tr></thead><tbody className="divide-y divide-[#f1efeb]">{visibleProducts.map((product) => { const low = product.stock <= product.lowStockAt; return <tr key={product._id}><td className="px-4 py-3"><span className="text-xs font-semibold">{product.name}</span><span className="mt-0.5 block text-[10px] text-[#99968f]">{product.unit}</span></td><td className="px-4 py-3 text-xs text-[#77746d]">{product.category}</td><td className="px-4 py-3 text-xs font-bold">{product.stock}</td><td className="px-4 py-3 text-xs text-[#77746d]">{product.lowStockAt}</td><td className="px-4 py-3"><span className={statusClass(low ? 'Low' : 'Available')}>{low ? 'Low stock' : 'In stock'}</span></td><td className="px-4 py-3"><button onClick={() => { const quantity = Number(window.prompt(`How many ${product.unit} of ${product.name} are arriving?`, '10')); if (Number.isInteger(quantity) && quantity > 0) onReceive(product, quantity); }} className="rounded-lg border border-[#ece9e3] px-2.5 py-1.5 text-[10px] font-semibold hover:bg-[#faf9f7]"><Plus size={11} className="mr-1 inline" />Restock</button></td></tr>; })}{!visibleProducts.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-xs text-[#96938d]">{lowStockOnly ? 'No items need restocking.' : 'No inventory items yet.'}</td></tr>}</tbody></table></div></section>
  </>;
}

function StockLog({ stockLog }) {
  return <><PageTitle eyebrow="Inventory activity" title="Stock log" description="A record of stock additions and order deductions." action={<button onClick={() => window.print()} className="flex items-center gap-2 rounded-lg border border-[#e9e6df] bg-white px-3.5 py-2.5 text-xs font-semibold"><ArrowDownToLine size={14} />Download</button>} />
    <section className="surface overflow-hidden"><div className="border-b border-[#f0eeea] p-4"><h2 className="text-sm font-bold">Recent movements</h2><p className="mt-1 text-[11px] text-[#96938d]">{stockLog.length} recorded stock changes</p></div>{stockLog.length ? <div className="divide-y divide-[#f1efeb]">{stockLog.map((movement) => <div key={movement._id} className="flex items-center gap-3 px-4 py-3.5"><span className={`grid h-9 w-9 place-items-center rounded-full ${movement.type === 'Stock-in' ? 'bg-[#e9f5ed] text-[#40875c]' : 'bg-[#f9eee9] text-[#b86950]'}`}>{movement.type === 'Stock-in' ? <Plus size={16} /> : <Minus size={16} />}</span><div className="min-w-0 flex-1"><p className="text-xs font-semibold">{movement.item || movement.product?.name || 'Inventory item'}</p><p className="mt-1 truncate text-[10px] text-[#96938d]">{movement.note || movement.type} · {new Date(movement.date || movement.createdAt).toLocaleString()}</p></div><span className={statusClass(movement.type === 'Stock-in' ? 'Available' : 'Pending')}>{movement.type}</span><span className={`w-14 text-right text-xs font-bold ${movement.type === 'Stock-in' ? 'text-[#428761]' : 'text-[#b86950]'}`}>{movement.type === 'Stock-in' ? '+' : '−'}{movement.quantity}</span></div>)}</div> : <EmptyState title="No stock activity yet" text="Inventory movements will be listed here." />}</section>
  </>;
}

function Reports({ orders, products }) {
  const paid = orders.filter((order) => order.paymentStatus === 'Paid' && order.status !== 'Cancelled');
  const total = paid.reduce((sum, order) => sum + order.total, 0);
  const chartData = weeklySales(orders);
  const monthData = monthlySales(orders);
  return <><PageTitle eyebrow="Business insights" title="Sales report" description="A quick view of your cafe's performance." action={<button onClick={() => window.print()} className="flex items-center gap-2 rounded-lg border border-[#e9e6df] bg-white px-3.5 py-2.5 text-xs font-semibold"><ArrowDownToLine size={14} />Export report</button>} />
    <div className="grid gap-4 sm:grid-cols-3"><StatCard title="Revenue collected" value={money(total)} note="From paid orders shown" icon={CircleDollarSign} tone="bg-[#f8eee0] text-[#ad7540]" /><StatCard title="Orders received" value={orders.length} note="Across all order statuses" icon={ShoppingBag} tone="bg-[#eaf0fb] text-[#5674ac]" /><StatCard title="Menu items" value={products.length} note="Currently in catalog" icon={Coffee} tone="bg-[#e8f4ed] text-[#428761]" /></div>
    <section className="surface mt-5 p-5 sm:p-6"><div><h2 className="text-sm font-bold">Weekly sales</h2><p className="mt-1 text-xs text-[#96938d]">Revenue by day · Philippine pesos</p></div><div className="mt-5 h-[300px]"><Suspense fallback={<div className="grid h-full place-items-center text-xs text-[#96938d]">Loading sales chart…</div>}><SalesChart data={chartData} report /></Suspense></div></section>
    <section className="surface mt-5 p-5 sm:p-6"><div><h2 className="text-sm font-bold">Monthly sales</h2><p className="mt-1 text-xs text-[#96938d]">Daily revenue · {new Date().toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })}</p></div><div className="mt-5 h-[300px]"><Suspense fallback={<div className="grid h-full place-items-center text-xs text-[#96938d]">Loading sales chart…</div>}><SalesChart data={monthData} report /></Suspense></div></section>
  </>;
}

function Employees({ employees, shifts, onAdd, onAddShift, onShiftStatus }) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const offset = (month.getDay() + 6) % 7;
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const calendarDays = [...Array(offset).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const monthShifts = shifts.filter((shift) => {
    const date = new Date(`${shift.date}T12:00:00`);
    return date.getMonth() === month.getMonth() && date.getFullYear() === month.getFullYear();
  });
  return <><PageTitle eyebrow="Team management" title="Employees" description="Manage the people behind every great cup." action={<button onClick={onAdd} className="primary-button"><Plus size={15} className="mr-1 inline" />Add employee</button>} />
    <section className="surface overflow-hidden"><div className="border-b border-[#f0eeea] p-4"><h2 className="text-sm font-bold">Team members</h2><p className="mt-1 text-[11px] text-[#96938d]">{employees.length} team members</p></div><div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">{employees.map((employee) => <div key={employee._id} className="rounded-xl border border-[#f0eeea] p-4"><div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-full bg-[#f5ecdf] text-xs font-bold text-[#926a3f]">{employee.name.split(' ').map((name) => name[0]).join('').slice(0, 2)}</div><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{employee.name}</p><p className="mt-1 text-[10px] text-[#96938d]">{employee.role}</p></div><span className={statusClass(employee.status)}>{employee.status}</span></div><p className="mt-4 border-t border-[#f1efeb] pt-3 text-[11px] text-[#77746d]">{employee.email}</p></div>)}</div></section>
    <section className="surface mt-5 overflow-hidden"><div className="flex items-center justify-between border-b border-[#f0eeea] p-4"><div><h2 className="flex items-center gap-2 text-sm font-bold"><CalendarDays size={16} />Shift calendar</h2><p className="mt-1 text-[11px] text-[#96938d]">Day/night schedule and attendance record</p></div><button onClick={onAddShift} className="primary-button"><Plus size={14} className="mr-1 inline" />Schedule shift</button></div><div className="flex items-center justify-between border-b border-[#f1efeb] px-4 py-3"><button aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="rounded-lg border border-[#ece9e3] p-1.5"><ArrowLeft size={14} /></button><p className="text-xs font-bold">{month.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })}</p><button aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="rounded-lg border border-[#ece9e3] p-1.5"><ArrowRight size={14} /></button></div><div className="grid grid-cols-7 border-b border-[#f1efeb] bg-[#faf9f7] text-center text-[10px] font-semibold text-[#89867f]">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <div key={day} className="py-2">{day}</div>)}</div><div className="grid grid-cols-7">{calendarDays.map((day, index) => { const dateKey = day ? `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}` : ''; const dayShifts = monthShifts.filter((shift) => shift.date === dateKey); return <div key={`${dateKey}-${index}`} className="min-h-[105px] border-b border-r border-[#f1efeb] p-1.5 sm:p-2"><span className={`text-[10px] ${day ? 'font-semibold text-[#77746d]' : ''}`}>{day || ''}</span><div className="mt-1 space-y-1">{dayShifts.map((shift) => { const employee = employees.find((item) => item._id === shift.employee); return <div key={shift._id} className="rounded-md bg-[#f8f2e9] p-1 text-[9px] text-[#765b3c]"><p className="truncate font-bold">{employee?.name || 'Employee'} · {shift.shiftType}</p><p>{shift.startTime}–{shift.endTime}</p><select aria-label={`${employee?.name || 'Employee'} shift status`} className="mt-0.5 w-full rounded border-0 bg-white/70 p-0.5 text-[9px]" value={shift.status} onChange={(event) => onShiftStatus(shift, event.target.value)}>{['Scheduled', 'Completed', 'Missed', 'Cancelled'].map((status) => <option key={status}>{status}</option>)}</select></div>; })}</div></div>; })}</div></section>
  </>;
}

function Info({ label, value }) { return <div><p className="text-[10px] font-bold uppercase tracking-[.1em] text-[#99968f]">{label}</p><p className="mt-1.5 text-xs font-semibold">{value || '—'}</p></div>; }

function EmptyState({ title, text }) {
  return <div className="grid min-h-[190px] place-items-center p-8 text-center"><div><div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-[#f6f3ed] text-[#a8733d]"><ShoppingBag size={19} /></div><p className="mt-3 text-sm font-semibold">{title}</p><p className="mt-1 text-xs text-[#96938d]">{text}</p></div></div>;
}

function Modal({ title, onClose, children }) {
  return <div className="fixed inset-0 z-50 grid place-items-center bg-[#171715]/45 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6"><div className="mb-5 flex items-center justify-between"><h2 className="text-base font-bold">{title}</h2><button onClick={onClose} className="text-[#88857f]"><X size={18} /></button></div>{children}</div></div>;
}

function ProductForm({ onSubmit }) {
  const [form, setForm] = useState({ name: '', category: 'Coffee', price: '', stock: '', unit: 'cups', lowStockAt: '10' });
  function update(key, value) { setForm((current) => ({ ...current, [key]: value })); }
  return <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); onSubmit({ ...form, price: Number(form.price), stock: Number(form.stock), lowStockAt: Number(form.lowStockAt) }); }}>
    <label className="block text-xs font-semibold">Item name<input className="field mt-1.5" value={form.name} onChange={(event) => update('name', event.target.value)} required /></label>
    <div className="grid grid-cols-2 gap-3"><label className="block text-xs font-semibold">Category<select className="field mt-1.5" value={form.category} onChange={(event) => update('category', event.target.value)}>{['Coffee', 'Tea', 'Cold drinks', 'Pastries', 'Food', 'Other'].map((item) => <option key={item}>{item}</option>)}</select></label><label className="block text-xs font-semibold">Unit<input className="field mt-1.5" value={form.unit} onChange={(event) => update('unit', event.target.value)} required /></label></div>
    <div className="grid grid-cols-3 gap-3"><label className="block text-xs font-semibold">Price<input className="field mt-1.5" type="number" min="0" step="0.01" value={form.price} onChange={(event) => update('price', event.target.value)} required /></label><label className="block text-xs font-semibold">Stock<input className="field mt-1.5" type="number" min="0" value={form.stock} onChange={(event) => update('stock', event.target.value)} required /></label><label className="block text-xs font-semibold">Reorder at<input className="field mt-1.5" type="number" min="0" value={form.lowStockAt} onChange={(event) => update('lowStockAt', event.target.value)} required /></label></div>
    <button className="primary-button mt-2 w-full">Save menu item</button>
  </form>;
}

function EmployeeForm({ onSubmit }) {
  const [form, setForm] = useState({ name: '', email: '', role: 'Cashier' });
  return <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); onSubmit(form); }}>
    <label className="block text-xs font-semibold">Full name<input className="field mt-1.5" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
    <label className="block text-xs font-semibold">Email<input className="field mt-1.5" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></label>
    <label className="block text-xs font-semibold">Role<select className="field mt-1.5" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>{['Cashier', 'Barista', 'Manager', 'Admin'].map((role) => <option key={role}>{role}</option>)}</select></label>
    <button className="primary-button mt-2 w-full">Add employee</button>
  </form>;
}

function ShiftForm({ employees, onSubmit }) {
  const today = new Date();
  const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const [form, setForm] = useState({ employee: employees[0]?._id || '', date: localDate, shiftType: 'Day', startTime: '06:00', endTime: '14:00', note: '' });
  function update(key, value) { setForm((current) => ({ ...current, [key]: value })); }
  function setShiftType(value) {
    setForm((current) => ({ ...current, shiftType: value, startTime: value === 'Day' ? '06:00' : '14:00', endTime: value === 'Day' ? '14:00' : '22:00' }));
  }
  return <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); onSubmit(form); }}>
    <label className="block text-xs font-semibold">Employee<select className="field mt-1.5" value={form.employee} onChange={(event) => update('employee', event.target.value)} required>{employees.map((employee) => <option key={employee._id} value={employee._id}>{employee.name}</option>)}</select></label>
    <label className="block text-xs font-semibold">Date<input className="field mt-1.5" type="date" value={form.date} onChange={(event) => update('date', event.target.value)} required /></label>
    <label className="block text-xs font-semibold">Shift<select className="field mt-1.5" value={form.shiftType} onChange={(event) => setShiftType(event.target.value)}><option>Day</option><option>Night</option></select></label>
    <div className="grid grid-cols-2 gap-3"><label className="block text-xs font-semibold">Start time<input className="field mt-1.5" type="time" value={form.startTime} onChange={(event) => update('startTime', event.target.value)} required /></label><label className="block text-xs font-semibold">End time<input className="field mt-1.5" type="time" value={form.endTime} onChange={(event) => update('endTime', event.target.value)} required /></label></div>
    <label className="block text-xs font-semibold">Notes<input className="field mt-1.5" value={form.note} onChange={(event) => update('note', event.target.value)} /></label>
    <button className="primary-button mt-2 w-full" disabled={!employees.length}>Save shift</button>
  </form>;
}

export default App;
