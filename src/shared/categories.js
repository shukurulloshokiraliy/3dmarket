export const CATEGORIES = [
  { id: 'drinks', name: 'Ichimliklar', color: '#2b8cff', emoji: '🥤' },
  { id: 'meat', name: "Go'sht va baliq", color: '#d6403a', emoji: '🥩' },
  { id: 'produce', name: 'Meva-sabzavot', color: '#3da35d', emoji: '🍎' },
  { id: 'dairy', name: 'Sut mahsulotlari', color: '#4aa3df', emoji: '🥛' },
  { id: 'bakery', name: 'Non va pishiriq', color: '#d9902f', emoji: '🥖' },
  { id: 'grocery', name: 'Oziq-ovqat', color: '#c9772b', emoji: '🍚' },
  { id: 'snacks', name: 'Shirinlik va snek', color: '#b04fd1', emoji: '🍫' },
  { id: 'frozen', name: 'Muzlatilgan', color: '#2cb5c0', emoji: '🍦' },
  { id: 'household', name: "Uy-ro'zg'or", color: '#4d6fd6', emoji: '🧼' },
];
export const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
