import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { getOrderById, cancelOrder, payForOrder } from "../../api/ordersApi.js";
import { LoadingSpinner } from "../../components/common/LoadingSpinner.jsx";
import { ErrorMessage } from "../../components/common/ErrorMessage.jsx";
import { formatCurrency, formatDateTime } from "../../utils/formatters.js";
import { ORDER_STATUS, canRefund } from "../../utils/constants.js";

export function OrderDetailPage() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState(null);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState(null);
  const [confirmingRefund, setConfirmingRefund] = useState(false);
  const [refunding, setRefunding] = useState(false);

  useEffect(() => {
    load();
  }, [id]);

  function load() {
    setStatus("loading");
    getOrderById(id)
      .then((data) => {
        setOrder(data);
        setStatus("success");
      })
      .catch((err) => {
        setError(err);
        setStatus("error");
      });
  }

  async function handlePay() {
    setPaying(true);
    setPayError(null);
    try {
      const { checkoutUrl } = await payForOrder(id);
      window.location.href = checkoutUrl;
    } catch (err) {
      setPayError(err.message);
      setPaying(false);
      load(); // order may have just been cancelled
    }
  }

  async function handleRefund() {
    setRefunding(true);
    setPayError(null);
    try {
      await cancelOrder(id); // server refunds because the order is 'paid'
      setConfirmingRefund(false);
      load(); // status is now 'refunded'
    } catch (err) {
      setPayError(err.message);
      load(); // the order may have changed (e.g. already refunded or too old)
    } finally {
      setRefunding(false);
    }
  }

  async function handleCancel() {
    setPayError(null);
    try {
      await cancelOrder(id);
    } catch (err) {
      setPayError(err.message);
    }
    load();
  }

  if (status === "loading") return <div className="page"><LoadingSpinner /></div>;
  if (status === "error") return <div className="page"><ErrorMessage error={error} /></div>;

  return (
    <div className="page">
      <p className="eyebrow">Receipt</p>
      <h1>Order #{order.id}</h1>
      <p className="muted">{formatDateTime(order.createdAt)}</p>
      <p>Status <span className={`badge ${order.status}`}>{order.status}</span></p>
      {order.shippingAddress && (
        <div className="card order-address">
          <p className="eyebrow">Delivery address</p>
          <address>
            {[
              order.shippingAddress.fullName,
              order.shippingAddress.line1,
              order.shippingAddress.line2,
              order.shippingAddress.city,
              order.shippingAddress.postalCode?.toUpperCase(),
              order.shippingAddress.country,
            ]
              .filter(Boolean)
              .map((line) => (
                <span key={line}>{line}</span>
              ))}
          </address>
        </div>
      )}
      <div className="stack">
      {order.items.map((item) => (
        <div key={item.listingId} className="card order-item-row">
          {item.photoUrl ? (
            <img className="order-item-photo" src={item.photoUrl} alt={item.title} />
          ) : (
            <div className="order-item-photo" />
          )}
          <span>{item.title} × {item.quantity}</span>
          <span className="price">{formatCurrency(item.price * item.quantity)}</span>
        </div>
      ))}
      </div>
      <div className="total-bar">
        <h3>Total {formatCurrency(order.totalInCents)}</h3>
      </div>
      {payError && <div className="card error-banner"><p>{payError}</p></div>}
      {order.status === ORDER_STATUS.PENDING && (
        <div className="row order-actions">
          <button className="btn" disabled={paying} onClick={handlePay}>
            {paying ? "Opening Stripe…" : "Click to pay"}
          </button>
          <button className="btn danger" onClick={handleCancel}>Cancel order</button>
        </div>
      )}
      {canRefund(order) && !confirmingRefund && (
        <div className="row order-actions">
          <button className="btn danger" onClick={() => setConfirmingRefund(true)}>
            Cancel &amp; refund
          </button>
          <span className="muted">You can cancel within 7 days of ordering.</span>
        </div>
      )}
      {canRefund(order) && confirmingRefund && (
        <div className="card order-actions">
          <p>
            Cancel this order and refund {formatCurrency(order.totalInCents)} to your card?
            This can't be undone.
          </p>
          <div className="row">
            <button className="btn danger" disabled={refunding} onClick={handleRefund}>
              {refunding ? "Refunding…" : "Yes, cancel and refund"}
            </button>
            <button
              className="btn secondary"
              disabled={refunding}
              onClick={() => setConfirmingRefund(false)}
            >
              Keep my order
            </button>
          </div>
        </div>
      )}
      {order.status === ORDER_STATUS.REFUNDED && (
        <p className="muted order-actions">
          This order was cancelled and refunded. Refunds usually reach your card in 5–10 working days.
        </p>
      )}
    </div>
  );
}
