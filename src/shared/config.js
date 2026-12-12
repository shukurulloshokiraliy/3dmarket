const env = import.meta.env;

export const CONFIG = {
  storeName: env.VITE_STORE_NAME || 'Market3D',
  brandColor: env.VITE_BRAND_COLOR || '#16a34a',
  currency: "so'm",
  freeDeliveryFrom: Number(env.VITE_FREE_DELIVERY_FROM || 150000),
  deliveryFee: Number(env.VITE_DELIVERY_FEE || 15000),
  supabaseUrl: env.VITE_SUPABASE_URL || '',
  supabaseKey: env.VITE_SUPABASE_ANON_KEY || '',
};

/** Supabase kalitlari yo'q bo'lsa — demo rejim (localStorage, ikkala ilova bir origin'da) */
export const DEMO = !CONFIG.supabaseUrl || !CONFIG.supabaseKey;
