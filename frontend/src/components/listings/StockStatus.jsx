import "./stock-status.css";

export function StockStatus({ listing }) {
  if (listing.type !== "product") return null;

  const stock = listing.stock;
  const known = Number.isInteger(stock) && stock >= 0;
  const soldOut = known && stock === 0;

  return (
    <p className={`stock-status${soldOut ? " stock-status-empty" : ""}`}>
      {known ? (soldOut ? "Out of stock · 0 available" : `${stock} in stock`) : "Stock availability not provided"}
    </p>
  );
}
