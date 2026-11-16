import { useContext } from "react";
import { CartContext } from "../context/CartContext.jsx";

// Same pattern as useAuth: fails loudly if <CartProvider> is missing.
export function useCart() {
  const context = useContext(CartContext);
  if (context === null) {
    throw new Error("useCart must be used inside a CartProvider");
  }
  return context;
}