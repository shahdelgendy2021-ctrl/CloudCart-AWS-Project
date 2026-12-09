import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signIn, signUp, signOut, getCurrentUser, confirmSignUp, resendSignUpCode, fetchAuthSession } from 'aws-amplify/auth';
import { ShoppingBag, Search, UserRound, LogOut, PackageCheck, Plus, Minus, X, Menu, ShieldCheck, Truck, RefreshCw, PackagePlus } from 'lucide-react';
import { api, apiConfigured, type Order, type Product } from './api';

type CartItem = { product: Product; quantity: number };
type AuthMode = 'login' | 'signup' | 'confirm';

const IMAGES = [
  'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=900',
  'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=900',
  'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=900',
  'https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=900',
];
const fallback: Product[] = [
  { productId: 'demo-1', name: 'Everyday Backpack', category: 'Accessories', price: 850, description: 'A practical companion for every day.', imageUrl: IMAGES[0] },
  { productId: 'demo-2', name: 'Classic Sneakers', category: 'Shoes', price: 1250, description: 'Comfort meets everyday style.', imageUrl: IMAGES[1] },
  { productId: 'demo-3', name: 'Minimal Watch', category: 'Accessories', price: 1750, description: 'A timeless minimal design.', imageUrl: IMAGES[2] },
  { productId: 'demo-4', name: 'Cotton Hoodie', category: 'Clothing', price: 990, description: 'Soft cotton, relaxed fit.', imageUrl: IMAGES[3] },
];
const CART_KEY = 'cloudcart.cart.v1';
const MAX_QTY = 10;
const money = (n: number) => `EGP ${n.toLocaleString('en-EG', { maximumFractionDigits: 2 })}`;
const imageFor = (p: Product, i = 0) => p.imageUrl || IMAGES[i % IMAGES.length];
const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');
const isPending = (o: Order) => o.status === 'QUEUED' || o.status === 'PROCESSING';

function loadCart(): CartItem[] {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter((i) => i?.product?.productId && Number.isInteger(i.quantity)) : [];
  } catch {
    return [];
  }
}

async function readIdentity() {
  const current = await getCurrentUser();
  const session = await fetchAuthSession();
  const groups = session.tokens?.idToken?.payload['cognito:groups'];
  return {
    name: current.signInDetails?.loginId || String(session.tokens?.idToken?.payload.email || 'there'),
    admin: Array.isArray(groups) && groups.includes('Admins'),
  };
}

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [demoMode, setDemoMode] = useState(false);
  const [cart, setCart] = useState<CartItem[]>(loadCart);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');

  const [user, setUser] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [authMessage, setAuthMessage] = useState('');

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [payment, setPayment] = useState<'approved' | 'declined'>('approved');
  const pollTimer = useRef<number>();

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const d = await api.products();
      setDemoMode(!d.products.length);
      setProducts(d.products.length ? d.products : fallback);
    } catch {
      setDemoMode(true);
      setProducts(fallback);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
    readIdentity()
      .then((id) => { setUser(id.name); setIsAdmin(id.admin); })
      .catch(() => setUser(null));
  }, [loadProducts]);

  useEffect(() => { localStorage.setItem(CART_KEY, JSON.stringify(cart)); }, [cart]);

  // Escape closes whichever overlay is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setCartOpen(false); setAuthOpen(false); setOrdersOpen(false); setAdminOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const categories = useMemo(() => ['All', ...Array.from(new Set(products.map((p) => p.category)))], [products]);
  const visible = useMemo(
    () => products.filter((p) => (category === 'All' || p.category === category) && `${p.name} ${p.category} ${p.description || ''}`.toLowerCase().includes(query.trim().toLowerCase())),
    [products, category, query],
  );
  const total = cart.reduce((sum, i) => sum + i.product.price * i.quantity, 0);
  const itemCount = cart.reduce((n, i) => n + i.quantity, 0);

  const add = (p: Product) => {
    setCart((old) => {
      const found = old.find((i) => i.product.productId === p.productId);
      return found
        ? old.map((i) => (i.product.productId === p.productId ? { ...i, quantity: Math.min(MAX_QTY, i.quantity + 1) } : i))
        : [...old, { product: p, quantity: 1 }];
    });
    setMessage(`${p.name} added to your bag.`);
  };
  const change = (id: string, delta: number) =>
    setCart((old) => old.map((i) => (i.product.productId === id ? { ...i, quantity: Math.min(MAX_QTY, i.quantity + delta) } : i)).filter((i) => i.quantity > 0));

  function openAuth(mode: AuthMode = 'login') {
    setAuthMode(mode);
    setAuthMessage('');
    setAuthOpen(true);
  }

  async function authAction() {
    setBusy(true);
    setAuthMessage('');
    try {
      if (authMode === 'signup') {
        await signUp({ username: email, password, options: { userAttributes: { email } } });
        setAuthMode('confirm');
        setAuthMessage('Check your email for the confirmation code.');
      } else if (authMode === 'confirm') {
        await confirmSignUp({ username: email, confirmationCode: code.trim() });
        setAuthMode('login');
        setCode('');
        setAuthMessage('Account confirmed. Please sign in.');
      } else {
        const result = await signIn({ username: email, password });
        if (result.nextStep.signInStep === 'CONFIRM_SIGN_UP') {
          await resendSignUpCode({ username: email });
          setAuthMode('confirm');
          setAuthMessage('Please verify your email first. We sent you a new code.');
          return;
        }
        if (!result.isSignedIn) throw new Error(`Additional sign-in step required: ${result.nextStep.signInStep}`);
        const id = await readIdentity();
        setUser(id.name);
        setIsAdmin(id.admin);
        setAuthOpen(false);
        setPassword('');
        setMessage(`Welcome back, ${id.name.split('@')[0]}.`);
      }
    } catch (e) {
      setAuthMessage(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    try {
      await resendSignUpCode({ username: email });
      setAuthMessage('A new code is on its way.');
    } catch (e) {
      setAuthMessage(errorMessage(e));
    }
  }

  const refreshOrders = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const d = await api.orders();
      setOrders(d.orders);
      return d.orders;
    } catch (e) {
      setMessage(errorMessage(e));
      return [];
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  // While any order is still being processed by the SQS worker, poll for status changes.
  const pollOrders = useCallback((attempt = 0) => {
    window.clearTimeout(pollTimer.current);
    pollTimer.current = window.setTimeout(async () => {
      const latest = await refreshOrders();
      if (latest.some(isPending) && attempt < 15) pollOrders(attempt + 1);
    }, 2000);
  }, [refreshOrders]);
  useEffect(() => () => window.clearTimeout(pollTimer.current), []);

  async function showOrders() {
    if (!user) return openAuth();
    setMobileMenu(false);
    setOrdersOpen(true);
    const latest = await refreshOrders();
    if (latest.some(isPending)) pollOrders();
  }

  async function checkout() {
    if (!user) return openAuth();
    if (cart.some((i) => i.product.productId.startsWith('demo-'))) {
      setMessage('The demo catalogue is shown because the API is not configured or seeded. Deploy and seed AWS products before checkout.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = await api.createOrder(
        cart.map((i) => ({ productId: i.product.productId, quantity: i.quantity })),
        payment === 'approved' ? 'SANDBOX_APPROVED' : 'SANDBOX_DECLINED',
      );
      setMessage(`Order #${result.order.orderId.slice(0, 8)} placed (sandbox payment approved). It is now being processed.`);
      setCart([]);
      setCartOpen(false);
      setOrders((old) => [result.order, ...old.filter((o) => o.orderId !== result.order.orderId)]);
      setOrdersOpen(true);
      pollOrders();
    } catch (e) {
      setMessage(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await signOut();
    window.clearTimeout(pollTimer.current);
    setUser(null);
    setIsAdmin(false);
    setOrders([]);
    setMessage('You have been signed out.');
  }

  return (
    <div className="app">
      <div className="announcement">Free shipping on orders over EGP 2,000 <span>·</span> Secure sandbox checkout</div>
      <header className="header">
        <button className="icon-btn mobile-only" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Menu"><Menu /></button>
        <a className="logo" href="#top">cloud<span>cart.</span></a>
        <nav className={mobileMenu ? 'nav open' : 'nav'}>
          <a href="#shop" onClick={() => setMobileMenu(false)}>Shop</a>
          <a href="#benefits" onClick={() => setMobileMenu(false)}>Why CloudCart</a>
          {user && <button className="nav-link" onClick={showOrders}>My orders</button>}
          {isAdmin && <button className="nav-link" onClick={() => { setMobileMenu(false); setAdminOpen(true); }}>Add product</button>}
        </nav>
        <div className="header-actions">
          {user ? (
            <>
              <span className="welcome">Hi, {user.split('@')[0]}{isAdmin && <em className="admin-badge">Admin</em>}</span>
              <button className="icon-btn" onClick={logout} title="Sign out" aria-label="Sign out"><LogOut /></button>
            </>
          ) : (
            <button className="icon-btn" onClick={() => openAuth()} title="Sign in" aria-label="Sign in"><UserRound /></button>
          )}
          <button className="cart-button" onClick={() => setCartOpen(true)} aria-label={`Cart, ${itemCount} items`}>
            <ShoppingBag size={18} /> <span>Cart</span><b>{itemCount}</b>
          </button>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><span /> THE EVERYDAY EDIT</div>
            <h1>Good things.<br /><em>Better finds.</em></h1>
            <p>Thoughtful essentials for wherever life takes you. Discover pieces you’ll reach for, day after day.</p>
            <a className="primary-btn" href="#shop">Explore the collection <span>↗</span></a>
            <div className="hero-note"><ShieldCheck size={16} /> Secure shopping experience</div>
          </div>
          <div className="hero-image">
            <img src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1400" alt="Modern curated fashion store" />
            <div className="image-tag">THE NEW SEASON <b>01 / 04</b></div>
          </div>
        </section>

        <section className="benefits" id="benefits">
          <div><Truck /><span><b>Easy delivery</b><small>Convenient order tracking</small></span></div>
          <div><ShieldCheck /><span><b>Secure by design</b><small>Protected sign-in &amp; HTTPS</small></span></div>
          <div><PackageCheck /><span><b>Order updates</b><small>Queue-powered processing</small></span></div>
        </section>

        <section className="shop-section" id="shop">
          <div className="section-heading">
            <div><div className="eyebrow">CURATED FOR YOU</div><h2>Find your <em>everyday.</em></h2></div>
            <div className="search-box"><Search size={17} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products" aria-label="Search products" /></div>
          </div>
          {demoMode && !loading && (
            <p className="demo-banner">
              {apiConfigured ? 'The store catalogue is empty — showing demo products. Seed DynamoDB to enable checkout.' : 'Demo mode: the API is not configured, so sample products are shown and checkout is disabled.'}
            </p>
          )}
          <div className="filters">
            {categories.map((c) => <button key={c} className={category === c ? 'filter active' : 'filter'} onClick={() => setCategory(c)}>{c}</button>)}
          </div>
          {loading ? <p className="empty">Loading the collection…</p> : (
            <div className="product-grid">
              {visible.map((p, i) => (
                <article className="product-card" key={p.productId}>
                  <div className="product-image">
                    <img src={imageFor(p, i)} alt={p.name} loading="lazy" />
                    <button className="quick-add" onClick={() => add(p)}><Plus size={17} /> Add to bag</button>
                  </div>
                  <div className="product-meta"><span>{p.category}</span><b>{money(p.price)}</b></div>
                  <h3>{p.name}</h3>
                  <p>{p.description || 'A considered pick for your everyday edit.'}</p>
                </article>
              ))}
            </div>
          )}
          {!loading && visible.length === 0 && <p className="empty">No products match your search.</p>}
        </section>

        <section className="newsletter">
          <div><div className="eyebrow">A LITTLE GOOD NEWS</div><h2>Make room for <em>better.</em></h2><p>Thoughtful finds, fresh arrivals, and the occasional note from us.</p></div>
          <span className="newsletter-mark">cc.</span>
        </section>
      </main>

      <footer>
        <a className="logo" href="#top">cloud<span>cart.</span></a>
        <p>© 2026 CloudCart · SET 472 Cloud Computing Project</p>
        <small>Payment sandbox only — no real payment is processed.</small>
      </footer>

      {message && <div className="toast" role="status">{message}<button onClick={() => setMessage('')} aria-label="Dismiss"><X size={16} /></button></div>}

      {cartOpen && (
        <div className="overlay" onClick={() => setCartOpen(false)}>
          <aside className="drawer" onClick={(e) => e.stopPropagation()} aria-label="Shopping bag">
            <div className="drawer-head"><h2>Your bag <span>({itemCount})</span></h2><button className="icon-btn" onClick={() => setCartOpen(false)} aria-label="Close"><X /></button></div>
            {cart.length === 0 ? <p className="empty">Your bag is waiting for something good.</p> : (
              <>
                <div className="cart-lines">
                  {cart.map((i, idx) => (
                    <div className="cart-line" key={i.product.productId}>
                      <img src={imageFor(i.product, idx)} alt="" />
                      <div className="line-info">
                        <b>{i.product.name}</b>
                        <small>{money(i.product.price)}</small>
                        <div className="quantity">
                          <button onClick={() => change(i.product.productId, -1)} aria-label="Decrease"><Minus size={13} /></button>
                          {i.quantity}
                          <button onClick={() => change(i.product.productId, 1)} disabled={i.quantity >= MAX_QTY} aria-label="Increase"><Plus size={13} /></button>
                        </div>
                      </div>
                      <b>{money(i.product.price * i.quantity)}</b>
                    </div>
                  ))}
                </div>
                <div className="checkout">
                  <div className="total"><span>Subtotal</span><b>{money(total)}</b></div>
                  <label className="sandbox-label">Payment sandbox outcome
                    <select value={payment} onChange={(e) => setPayment(e.target.value as 'approved' | 'declined')}>
                      <option value="approved">Simulate approved</option>
                      <option value="declined">Simulate declined</option>
                    </select>
                  </label>
                  <small className="sandbox-note">Test simulation only. Never enter card details. Final prices are verified by the server.</small>
                  <button className="primary-btn full" disabled={busy} onClick={checkout}>{busy ? 'Processing…' : user ? 'Place order' : 'Sign in to checkout'}</button>
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {authOpen && (
        <div className="overlay" onClick={() => setAuthOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <button className="icon-btn close" onClick={() => setAuthOpen(false)} aria-label="Close"><X /></button>
            <div className="eyebrow">WELCOME TO CLOUDCART</div>
            <h2>{authMode === 'signup' ? 'Create your account' : authMode === 'confirm' ? 'Verify your email' : 'Good to see you.'}</h2>
            <p>{authMode === 'confirm' ? `Enter the code sent to ${email || 'your email'}.` : 'Sign in or create an account to place orders and track deliveries.'}</p>
            <form onSubmit={(e) => { e.preventDefault(); authAction(); }}>
              {authMode !== 'confirm' && <label>Email<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>}
              {authMode !== 'confirm' && (
                <label>Password
                  <input type="password" required minLength={10} autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 10 characters" />
                  {authMode === 'signup' && <small className="hint">Use upper and lower case letters, a number and a symbol.</small>}
                </label>
              )}
              {authMode === 'confirm' && <label>Confirmation code<input required inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} /></label>}
              <button className="primary-btn full" disabled={busy}>{busy ? 'Please wait…' : authMode === 'signup' ? 'Create account' : authMode === 'confirm' ? 'Confirm email' : 'Sign in'}</button>
            </form>
            {authMessage && <p className="form-message">{authMessage}</p>}
            {authMode === 'confirm' ? (
              <button className="switch-auth" onClick={resendCode}>Didn’t get it? Resend code</button>
            ) : (
              <button className="switch-auth" onClick={() => { setAuthMessage(''); setAuthMode(authMode === 'login' ? 'signup' : 'login'); }}>
                {authMode === 'login' ? 'New here? Create an account' : 'Already registered? Sign in'}
              </button>
            )}
          </div>
        </div>
      )}

      {ordersOpen && (
        <div className="overlay" onClick={() => setOrdersOpen(false)}>
          <div className="modal orders-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <button className="icon-btn close" onClick={() => setOrdersOpen(false)} aria-label="Close"><X /></button>
            <div className="eyebrow">YOUR CLOUDCART</div>
            <div className="orders-head">
              <h2>Order history</h2>
              <button className="icon-btn" onClick={() => refreshOrders()} disabled={ordersLoading} title="Refresh" aria-label="Refresh orders"><RefreshCw size={18} className={ordersLoading ? 'spin' : ''} /></button>
            </div>
            {orders.length ? orders.map((o) => (
              <div className="order-row" key={o.orderId}>
                <div>
                  <b>#{o.orderId.slice(0, 8)}</b>
                  <small>{new Date(o.createdAt).toLocaleString()}</small>
                  <small>{o.items?.map((it) => `${it.quantity} × ${it.name}`).join(', ')}</small>
                </div>
                <span className={`status status-${o.status.toLowerCase()}`}>{o.status}</span>
                <b>{money(o.total)}</b>
              </div>
            )) : <p className="empty">{ordersLoading ? 'Loading your orders…' : 'No orders yet. Your next favourite find is waiting.'}</p>}
          </div>
        </div>
      )}

      {adminOpen && (
        <AdminProductForm
          onClose={() => setAdminOpen(false)}
          onCreated={(p) => {
            setProducts((old) => [p, ...old.filter((x) => !x.productId.startsWith('demo-'))]);
            setDemoMode(false);
            setMessage(`${p.name} is now live in the store.`);
          }}
        />
      )}
    </div>
  );
}

function AdminProductForm({ onClose, onCreated }: { onClose: () => void; onCreated: (p: Product) => void }) {
  const [form, setForm] = useState({ name: '', category: '', price: '', description: '', imageUrl: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { product } = await api.createProduct({
        name: form.name.trim(),
        category: form.category.trim() || 'General',
        price: Number(form.price),
        description: form.description.trim(),
        imageUrl: form.imageUrl.trim(),
      });
      onCreated(product);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn close" onClick={onClose} aria-label="Close"><X /></button>
        <div className="eyebrow"><PackagePlus size={14} /> STORE ADMIN</div>
        <h2>Add a product</h2>
        <p>Only members of the Cognito <b>Admins</b> group can do this. The API enforces it too.</p>
        <form onSubmit={submit}>
          <label>Name<input required minLength={2} maxLength={100} value={form.name} onChange={set('name')} /></label>
          <label>Category<input maxLength={40} value={form.category} onChange={set('category')} placeholder="General" /></label>
          <label>Price (EGP)<input required type="number" min="0.01" max="1000000" step="0.01" value={form.price} onChange={set('price')} /></label>
          <label>Description<textarea maxLength={500} rows={3} value={form.description} onChange={set('description')} /></label>
          <label>Image URL<input type="url" pattern="https://.*" value={form.imageUrl} onChange={set('imageUrl')} placeholder="https://…" /></label>
          <button className="primary-btn full" disabled={busy}>{busy ? 'Saving…' : 'Publish product'}</button>
        </form>
        {error && <p className="form-message">{error}</p>}
      </div>
    </div>
  );
}
