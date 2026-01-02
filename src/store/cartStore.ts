import { create } from "zustand";

export type CartItem = {
  id: number;
  title: string;
  price: number;
  quantity: number;
  image?: string;
  category?: string;
};

type CartState = {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  updateQuantity: (id: number, quantity: number) => void;
  removeItem: (id: number) => void;
  clearCart: () => void;
};

export const useCartStore = create<CartState>((set) => ({
  items: [],
  addItem: (item, quantity = 1) =>
    set((state) => {
      const existing = state.items.find((entry) => entry.id === item.id);
      if (existing) {
        return {
          items: state.items.map((entry) =>
            entry.id === item.id ? { ...entry, quantity: entry.quantity + quantity } : entry
          )
        };
      }
      return {
        items: [...state.items, { ...item, quantity }]
      };
    }),
  updateQuantity: (id, quantity) =>
    set((state) => ({
      items: state.items
        .map((entry) => (entry.id === id ? { ...entry, quantity: Math.max(0, quantity) } : entry))
        .filter((entry) => entry.quantity > 0)
    })),
  removeItem: (id) =>
    set((state) => ({
      items: state.items.filter((entry) => entry.id !== id)
    })),
  clearCart: () => set({ items: [] })
}));
