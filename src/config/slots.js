// Roz ke live slots. Time badalna ho to sirf yahan `hour` badlein (24-hour, India time).
export const SLOT_MINUTES = 60;
export const SHOPS_PER_SLOT = 6;
export const BOOKING_DAYS_AHEAD = 14;

export const SLOTS = [
  {
    key: 'morning', label: 'Morning Live', hour: 8, title: 'Grocery Live',
    subtitle: 'Groceries • Spices • Household Essentials', delivery: 'Delivery Today Evening',
  },
  {
    key: 'afternoon', label: 'Afternoon Live', hour: 13, title: 'Kitchen Live',
    subtitle: 'Cookware • Kadhai • Kitchen Essentials', delivery: 'Delivery Today Night',
  },
  {
    key: 'night', label: 'Night Live', hour: 21, title: 'LOOTO Mela',
    subtitle: 'Festive • Bedsheets • Home & More', delivery: 'Delivery Tomorrow Morning',
  },
];
export const SLOT_KEYS = SLOTS.map((s) => s.key);
