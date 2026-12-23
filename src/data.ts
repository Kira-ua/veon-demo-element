export const PHONE = "+380 50 315 8545";
export const TEL = "tel:+380503158545";
export const EMAIL = "element.lviv@gmail.com";
export const ADDRESS = "Львів, вулиця Кукурудзяна, 4а";
export const MAP = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ADDRESS)}`;
export const INSTAGRAM = "https://www.instagram.com/element.lviv/";
export const FACEBOOK = "https://www.facebook.com/element.lviv";
export const SOON = "Розділ у розробці";

const body = ["Що потрібно:", "Адреса об'єкта:", "Приблизні розміри:", "Телефон для зв'язку:"].join("\r\n");
export const mail = (subject: string) =>
  `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

export const NAV = [
  ["Вироби", "#vyroby"],
  ["Роботи", "#roboty"],
  ["Як замовити", "#zamovlennia"],
  ["Відгуки", "#vidhuky"],
  ["Контакти", "#kontakty"],
] as const;
export const PRODUCTS = ["Ворота", "Паркани", "Накриття", "Решітки для вікон", "Перила", "Сходи", "Кухні", "Меблі"];
