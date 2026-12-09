import { fetchAuthSession } from 'aws-amplify/auth';

export type Product = { productId: string; name: string; category: string; price: number; description?: string; imageUrl?: string };
export type OrderItem = { productId: string; name: string; unitPrice: number; quantity: number; lineTotal: number };
export type OrderStatus = 'QUEUED' | 'PROCESSING' | 'CONFIRMED' | 'FAILED';
export type Order = { orderId: string; items: OrderItem[]; total: number; currency: string; status: OrderStatus; createdAt: string; processedAt?: string };
export type NewProduct = { name: string; category: string; price: number; description?: string; imageUrl?: string };

const API = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '');
export const apiConfigured = Boolean(API);

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API) throw new Error('API URL is not configured. Set the frontend environment variables.');
  let token: string | undefined;
  try {
    token = (await fetchAuthSession()).tokens?.idToken?.toString();
  } catch {
    /* not signed in: public endpoint */
  }
  const response = await fetch(`${API}${path}`, {
    ...init,
    // Only declare a JSON body when there is one, so public GETs stay "simple" requests (no CORS preflight).
    headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: token } : {}), ...init.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) throw new Error('Your session has expired. Please sign in again.');
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status})`);
  return data as T;
}

export const api = {
  products: () => request<{ products: Product[] }>('/products'),
  createOrder: (items: { productId: string; quantity: number }[], paymentResult: 'SANDBOX_APPROVED' | 'SANDBOX_DECLINED') =>
    request<{ order: Order }>('/orders', { method: 'POST', body: JSON.stringify({ items, paymentResult }) }),
  orders: () => request<{ orders: Order[] }>('/orders'),
  createProduct: (product: NewProduct) => request<{ product: Product }>('/admin/products', { method: 'POST', body: JSON.stringify(product) }),
};
