import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { getMyOrders, payForOrder } from "../../api/ordersApi.js";
import { ORDER_STATUS } from "../../utils/constants.js";
import { LoadingSpinner } from "../../components/common/LoadingSpinner.jsx";
import { ErrorMessage } from "../../components/common/ErrorMessage.jsx";
import { EmptyState } from "../../components/common/EmptyState.jsx";
import { Pagination } from "../../components/common/Pagination.jsx";
import { formatCurrency, formatDate } from "../../utils/formatters.js";
import { usePagination } from "../../hooks/usePagination.js";

export function OrderHistoryPage() {
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState(null);
  const [payingId, setPayingId] = useState(null);
  const [payError, setPayError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const { page, pageSize, totalPages, setTotalPages, nextPage, prevPage } = usePagination();

  // Ask the backend for the live Stripe URL, then leave the app for Stripe.
  async function handlePay(orderId) {
    setPayingId(orderId);
    setPayError(null);
    try {
      const { checkoutUrl } = await payForOrder(orderId);
      window.location.href = checkoutUrl;
    } catch (err) {
      setPayError(err.message);
      setPayingId(null);
      setReloadKey((key) => key + 1); // order may have just been cancelled
    }
  }

  useEffect(() => {
    setStatus("loading");
    getMyOrders(page, pageSize)
      .then((data) => {
        setOrders(data.orders);
        setTotalPages(data.totalPages || 1);
        setStatus("success");
      })
      .catch((err) => {
        setError(err);
        setStatus("error");
      });
  }, [page, pageSize, reloadKey]);

  if (status === "loading") return <div className="page"><LoadingSpinner /></div>;
  if (status === "error") return <div className="page"><ErrorMessage error={error} /></div>;
  if (orders.length === 0) return <div className="page"><EmptyState message="No orders yet." /></div>;

  return (
    <div className="page">
      <p className="eyebrow">Purchases</p>
      <h1>Order history</h1>
      {payError && <div className="card error-banner"><p>{payError}</p></div>}
      <div className="stack">
      {orders.map((order) => (
        <div key={order.id} className="card order-row">
          <Link to={`/orders/${order.id}`}><strong>Order #{order.id}</strong></Link>
          <span className="muted">{formatDate(order.createdAt)}</span>
          <span className={`badge ${order.status}`}>{order.status}</span>
          <span className="price">{formatCurrency(order.totalInCents)}</span>
          <div className="order-action">
            {order.status === ORDER_STATUS.PENDING && (
              <button
                className="btn"
                disabled={payingId === order.id}
                onClick={() => handlePay(order.id)}
              >
                {payingId === order.id ? "Opening Stripe…" : "Click to pay"}
              </button>
            )}
          </div>
        </div>
      ))}
      </div>
      <Pagination page={page} totalPages={totalPages} onPrev={prevPage} onNext={nextPage} />
    </div>
  );
}
