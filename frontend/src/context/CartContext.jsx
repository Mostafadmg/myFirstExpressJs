import { createContext, useState, useEffect, useCallback } from "react";
import { getCart, addToCart, updateCartItem, removeFromCart } from "../api/cartApi.js";
import { useAuth } from "../hooks/useAuth.js";

// One shared copy of the cart so the navbar badge, the listing page and the
// cart page always agree. The server stays the source of truth: every change
// is sent to the API first, then the cart is re-read from it.
export const CartContext = createContext(null);

const EMPTY_CART = { items: [], total: 0 };

export function CartProvider({ children }) {
  const { currentUser } = useAuth();
  const userId = currentUser?.id;
  const [cart, setCart] = useState(EMPTY_CART);

  const refreshCart = useCallback(async () => {
    try {
      setCart(await getCart());
    } catch {
      setCart(EMPTY_CART);
    }
  }, []);

  // Load the cart when someone logs in, empty it when they log out.
  useEffect(() => {
    if (userId) refreshCart();
    else setCart(EMPTY_CART);
  }, [userId, refreshCart]);

  // Total number of units in the basket (3 shoes + 2 lamps = 5).
  const itemCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);

  function getQuantity(listingId) {
    const line = cart.items.find((item) => item.listingId === listingId);
    return line ? line.quantity : 0;
  }

  // Adds one more of this listing (POST /cart/items upserts on the server).
  async function addItem(listingId) {
    await addToCart(listingId, 1);
    await refreshCart();
  }

  // Sets an exact quantity. Zero or less removes the line.
  async function setQuantity(listingId, quantity) {
    if (quantity < 1) await removeFromCart(listingId);
    else await updateCartItem(listingId, quantity);
    await refreshCart();
  }

  async function removeItem(listingId) {
    await removeFromCart(listingId);
    await refreshCart();
  }

  const value = { cart, itemCount, getQuantity, addItem, setQuantity, removeItem, refreshCart };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}