import { createContext, useContext } from 'react';

export type Lang = 'uz' | 'ru';

const uz = {
  shop: "Do'kon «Mahalla»",
  demo: 'Demo',
  preparing: "Demo do'kon tayyorlanmoqda: 30 kunlik savdo…",
  tabs: { till: 'Kassa', stock: 'Ombor', nasiya: 'Nasiya', reports: 'Hisobot', settings: 'Sozlamalar' },
  online: 'Onlayn', offline: 'Oflayn — hammasi saqlanadi',
  searchPh: "Nomi yoki shtrix-kod… (skaner shu yerga yozadi)",
  scan: 'Kamera', scanTitle: "Shtrix-kodni kameraga ko'rsating", close: 'Yopish',
  noCamera: 'Kamera ochilmadi. Brauzerga ruxsat bering yoki kodni qo\'lda kiriting.',
  notFound: 'Bunday kod topilmadi', added: "qo'shildi",
  emptyCart: "Chek bo'sh. Mahsulotni skanerlang yoki tanlang.",
  inStock: 'qoldiq', short: 'yetmaydi',
  subtotal: 'Jami', discount: 'Chegirma', total: "To'lov",
  cash: 'Naqd', card: 'Karta', nasiya: 'Nasiya',
  tendered: 'Berilgan pul', change: 'Qaytim', customer: 'Mijoz', pickCustomer: 'Mijozni tanlang',
  pay: "To'lash", clear: 'Tozalash',
  errors: {
    empty: "Chek bo'sh", missing: "Mahsulot o'chirilgan", short: 'Omborda yetarli emas',
    noCustomer: 'Nasiya uchun mijozni tanlang', cashShort: 'Berilgan pul yetmaydi',
  },
  receipt: 'Chek', receiptNo: 'Chek №', thanks: 'Xaridingiz uchun rahmat!', print: 'Chop etish', newSale: 'Yangi savdo',
  conceptNote: "Konsept loyiha. Haqiqiy do'kon emas.",
  product: 'Mahsulot', barcode: 'Shtrix-kod', stock: 'Qoldiq', min: 'Min.', price: 'Narx', cost: 'Tannarx', margin: 'Ustama',
  onlyLow: 'Faqat kam qolganlar', receive: 'Kirim', receiveTitle: 'Tovar kirimi', qty: 'Miqdor', unitCost: 'Bir birlik narxi',
  save: 'Saqlash', cancel: 'Bekor qilish', newProduct: 'Yangi mahsulot', nameUz: "Nomi (o'zbekcha)", nameRu: 'Nomi (ruscha)',
  unit: 'Birlik', units: { pcs: 'dona', kg: 'kg', l: 'l' }, genBarcode: "Ichki kod yaratish",
  debtors: 'Qarzdorlar', owes: 'Qarzi', oldest: 'Eng eski qarz', daysAgo: 'kun oldin', today: 'bugun',
  lastPaid: "Oxirgi to'lov", never: "hali yo'q", takePayment: "To'lov qabul qilish", amount: 'Summa', history: 'Tarix',
  bought: 'Xarid', paid: "To'lov", totalDebt: 'Jami nasiya', noDebt: "Qarz yo'q",
  revenueToday: 'Bugungi tushum', profitToday: 'Bugungi foyda', receipts: 'Cheklar', avgCheck: "O'rtacha chek",
  last14: "So'nggi 14 kun", asTable: "Jadval ko'rinishida", revenue: 'Tushum', profit: 'Foyda', methods: "To'lov turlari (30 kun)",
  top: 'Eng ko\'p sotilganlar (30 kun)', lowStock: 'Tugab qolayotganlar', daysLeft: 'kunga yetadi', noSales: 'sotilmayapti',
  allGood: "Hammasi yetarli",
  backup: 'Zaxira nusxa', exportBtn: 'Faylga saqlash', importBtn: 'Fayldan tiklash', reset: "Demo ma'lumotlarni qaytadan yaratish",
  resetConfirm: "Barcha ma'lumotlar o'chib, demo do'kon qaytadan yaratiladi. Davom etasizmi?",
  importDone: 'Tiklandi', importFail: "Bu fayl Savdo zaxira nusxasi emas",
  about: "Savdo — kichik do'kon uchun kassa, ombor va nasiya. Internet bo'lmasa ham ishlaydi: ma'lumotlar shu qurilmada saqlanadi.",
  install: "Telefonga o'rnatish: brauzer menyusida «Bosh ekranga qo'shish».",
  som: "so'm",
};

type Dict = typeof uz;

const ru: Dict = {
  shop: 'Магазин «Махалля»',
  demo: 'Демо',
  preparing: 'Готовим демо-магазин: продажи за 30 дней…',
  tabs: { till: 'Касса', stock: 'Склад', nasiya: 'Насия', reports: 'Отчёты', settings: 'Настройки' },
  online: 'Онлайн', offline: 'Офлайн — всё сохраняется',
  searchPh: 'Название или штрихкод… (сканер печатает сюда)',
  scan: 'Камера', scanTitle: 'Наведите камеру на штрихкод', close: 'Закрыть',
  noCamera: 'Камера не открылась. Разрешите доступ в браузере или введите код вручную.',
  notFound: 'Такой код не найден', added: 'добавлен',
  emptyCart: 'Чек пуст. Отсканируйте или выберите товар.',
  inStock: 'остаток', short: 'не хватает',
  subtotal: 'Сумма', discount: 'Скидка', total: 'К оплате',
  cash: 'Наличные', card: 'Карта', nasiya: 'Насия',
  tendered: 'Дали', change: 'Сдача', customer: 'Покупатель', pickCustomer: 'Выберите покупателя',
  pay: 'Оплатить', clear: 'Очистить',
  errors: {
    empty: 'Чек пуст', missing: 'Товар удалён', short: 'На складе не хватает',
    noCustomer: 'Для насии выберите покупателя', cashShort: 'Денег дали меньше суммы',
  },
  receipt: 'Чек', receiptNo: 'Чек №', thanks: 'Спасибо за покупку!', print: 'Печать', newSale: 'Новая продажа',
  conceptNote: 'Концепт. Не настоящий магазин.',
  product: 'Товар', barcode: 'Штрихкод', stock: 'Остаток', min: 'Мин.', price: 'Цена', cost: 'Себест.', margin: 'Наценка',
  onlyLow: 'Только заканчивающиеся', receive: 'Приход', receiveTitle: 'Приход товара', qty: 'Количество', unitCost: 'Цена закупки за единицу',
  save: 'Сохранить', cancel: 'Отмена', newProduct: 'Новый товар', nameUz: 'Название (узб.)', nameRu: 'Название (рус.)',
  unit: 'Ед.', units: { pcs: 'шт', kg: 'кг', l: 'л' }, genBarcode: 'Создать внутренний код',
  debtors: 'Должники', owes: 'Долг', oldest: 'Самый старый долг', daysAgo: 'дн. назад', today: 'сегодня',
  lastPaid: 'Последняя оплата', never: 'ещё не было', takePayment: 'Принять оплату', amount: 'Сумма', history: 'История',
  bought: 'Покупка', paid: 'Оплата', totalDebt: 'Всего в насию', noDebt: 'Долга нет',
  revenueToday: 'Выручка сегодня', profitToday: 'Прибыль сегодня', receipts: 'Чеков', avgCheck: 'Средний чек',
  last14: 'Последние 14 дней', asTable: 'Показать таблицей', revenue: 'Выручка', profit: 'Прибыль', methods: 'Способы оплаты (30 дней)',
  top: 'Топ продаж (30 дней)', lowStock: 'Заканчиваются', daysLeft: 'дн. хватит', noSales: 'не продаётся',
  allGood: 'Всего хватает',
  backup: 'Резервная копия', exportBtn: 'Сохранить в файл', importBtn: 'Восстановить из файла', reset: 'Пересоздать демо-данные',
  resetConfirm: 'Все данные удалятся, демо-магазин создастся заново. Продолжить?',
  importDone: 'Восстановлено', importFail: 'Это не резервная копия Savdo',
  about: 'Savdo — касса, склад и насия для небольшого магазина. Работает без интернета: данные хранятся на этом устройстве.',
  install: 'Установить на телефон: в меню браузера «Добавить на главный экран».',
  som: 'сум',
};

export const dictionaries: Record<Lang, Dict> = { uz, ru };
export type T = Dict;

export const LangContext = createContext<{ lang: Lang; t: Dict; setLang: (l: Lang) => void }>({
  lang: 'uz', t: uz, setLang: () => {},
});
export const useT = () => useContext(LangContext);
