import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getCart, updateCartItem, removeFromCart } from "../../api/cartApi.js";
import { useCart } from "../../hooks/useCart.js";
import { LoadingSpinner } from "../../components/common/LoadingSpinner.jsx";
import { ErrorMessage } from "../../components/common/ErrorMessage.jsx";
import { EmptyState } from "../../components/common/EmptyState.jsx";
import { formatCurrency } from "../../utils/formatters.js";

export function CartPage() {
  const navigate = useNavigate();
  const { refreshCart } = useCart(); // keeps the navbar badge in step with this page
  const [cart, setCart] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);

  useEffect(() => {
    loadCart();
  }, []);

  // Only the very first load shows the spinner (status starts as "loading").
  // Later reloads swap the data in quietly, so the page doesn't flash.
  function loadCart() {
    getCart()
      .then((data) => {
        setCart(data);
        setStatus("success");
      })
      .catch((err) => {
        setError(err);
        setStatus("error");
      });
  }

  async function handleQuantityChange(listingId, quantity) {
    // An empty or zero field while typing is not a valid quantity; ignore it.
    if (!Number.isInteger(quantity) || quantity < 1) return;
    setActionError(null);
    try {
      await updateCartItem(listingId, quantity);
      loadCart();
      refreshCart();
    } catch (err) {
      setActionError(err);
    }
  }

  async function handleRemove(listingId) {
    setActionError(null);
    try {
      await removeFromCart(listingId);
      loadCart();
      refreshCart();
    } catch (err) {
      setActionError(err);
    }
  }

  if (status === "loading") return <div className="page"><LoadingSpinner /></div>;
  if (status === "error") return <div className="page"><ErrorMessage error={error} onRetry={() => { setStatus("loading"); loadCart(); }} /></div>;
  if (cart.items.length === 0) return <div className="page"><EmptyState message="Your cart is empty." actionLabel="Browse listings" onAction={() => navigate("/")} /></div>;

  return (
    <div className="page">
      <p className="eyebrow">Basket</p>
      <h1>Your cart</h1>
      {actionError && <ErrorMessage error={actionError} />}
      <div className="stack">
        {cart.items.map((item) => (
          <div key={item.listingId} className="card item-row">
            <Link to={`/listings/${item.listingId}`}><strong>{item.title}</strong></Link>
            <input
              className="qty"
              type="number"
              min="1"
              value={item.quantity}
              onChange={(e) => handleQuantityChange(item.listingId, Number(e.target.value))}
            />
            <span className="price">{formatCurrency(item.price * item.quantity)}</span>
            <button className="btn danger" onClick={() => handleRemove(item.listingId)}>Remove</button>
          </div>
        ))}
      </div>
      <div className="total-bar">
        <h3>Total {formatCurrency(cart.total)}</h3>
        <Link to="/checkout" className="btn">Checkout</Link>
      </div>
    </div>
  );
}
