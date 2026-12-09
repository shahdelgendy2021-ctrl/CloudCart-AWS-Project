import { fetchAuthSession } from 'aws-amplify/auth';
const API = import.meta.env.VITE_API_BASE_URL as string;
async function request(path: string, init: RequestInit = {}) {
  if (!API) throw new Error('API URL is not configured. Set frontend environment variables.');
  let token: string | undefined;
  try { token = (await fetchAuthSession()).tokens?.idToken?.toString(); } catch { /* public endpoint */ }
  const response = await fetch(`${API}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}), ...init.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status})`);
  return data;
}
export const api = {
  products: () => request('/products'),
  createOrder: (items: { productId: string; quantity: number }[], paymentResult: string) => request('/orders', { method: 'POST', body: JSON.stringify({ items, paymentResult }) }),
  orders: () => request('/orders'),
};
