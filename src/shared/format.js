export const money = (n) =>
  String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + " so'm";

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  }));

export const orderCode = () => 'M3D-' + String(Math.floor(100000 + Math.random() * 900000));

export const fmtDate = (iso) => {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export const STATUS = {
  new: { label: 'Yangi', color: '#2563eb' },
  preparing: { label: 'Tayyorlanmoqda', color: '#d97706' },
  delivering: { label: "Yo'lda", color: '#7c3aed' },
  done: { label: 'Yakunlandi', color: '#16a34a' },
  cancelled: { label: 'Bekor qilindi', color: '#dc2626' },
};
export const STATUS_FLOW = ['new', 'preparing', 'delivering', 'done'];

export const PAYMENTS = { card: 'Karta', click: 'Click', payme: 'Payme', cash: 'Naqd' };
