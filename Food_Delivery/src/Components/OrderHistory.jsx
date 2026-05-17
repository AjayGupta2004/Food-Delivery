import React, { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import "../index.css"

const API_URL = "http://127.0.0.1:5050/api"

const PAYMENT_LABELS = { cod: "💵 Cash on Delivery", upi: "📲 UPI", card: "💳 Card" }

const formatDate = (iso) => {
  if (!iso) return "—"
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  })
}

const OrderHistory = () => {
  const navigate     = useNavigate()
  const [orders,  setOrders]  = useState([])
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState("")
  const [expanded, setExpanded] = useState({})

  useEffect(() => {
    const stored = sessionStorage.getItem("current_user")
    if (!stored) { navigate("/login"); return }
    const user = JSON.parse(stored)

    const fetchOrders = async () => {
      try {
        const res  = await fetch(`${API_URL}/orders?phone=${encodeURIComponent(user.phone)}`)
        const data = await res.json()
        if (!res.ok) throw new Error(data.message || "Failed to fetch orders.")
        setOrders(data.orders || [])
      } catch (err) {
        setError(err.message || "Failed to load orders.")
      } finally {
        setLoading(false)
      }
    }
    fetchOrders()
  }, [navigate])

  const toggleExpand = (orderId) =>
    setExpanded(prev => ({ ...prev, [orderId]: !prev[orderId] }))

  const statusColor = (s) => {
    if (s === "confirmed") return "#27ae60"
    if (s === "preparing")  return "#e67e22"
    if (s === "delivered")  return "#2980b9"
    return "#888"
  }

  return (
    <div className="orders-page">
      <header className="orders-header">
        <button className="orders-back" type="button" onClick={() => navigate("/home")}>
          ← Back
        </button>
        <h1 className="orders-title">My Orders</h1>
      </header>

      <div className="orders-body">
        {loading && <p className="orders-loading">Loading your orders...</p>}
        {error   && <p className="orders-error">{error}</p>}

        {!loading && !error && orders.length === 0 && (
          <div className="orders-empty">
            <div className="orders-empty-icon">🍽️</div>
            <h3>No orders yet</h3>
            <p>You haven't placed any orders. Start ordering!</p>
            <button className="orders-cta" type="button" onClick={() => navigate("/home")}>
              Browse Food
            </button>
          </div>
        )}

        {orders.map((order) => (
          <div key={order.orderId} className="order-card">
            {/* Card Header */}
            <div className="order-card-header" onClick={() => toggleExpand(order.orderId)}>
              <div className="order-card-left">
                <span className="order-id">#{order.orderId}</span>
                <span className="order-date">{formatDate(order.createdAt)}</span>
              </div>
              <div className="order-card-right">
                <span
                  className="order-status-badge"
                  style={{ background: statusColor(order.status) + "22", color: statusColor(order.status) }}
                >
                  {order.status === "confirmed" ? "✅ Confirmed" :
                   order.status === "preparing"  ? "🍳 Preparing"  :
                   order.status === "delivered"  ? "📦 Delivered"  : order.status}
                </span>
                <strong className="order-total">Rs. {order.total}</strong>
                <span className="order-chevron">{expanded[order.orderId] ? "▲" : "▼"}</span>
              </div>
            </div>

            {/* Expandable Details */}
            {expanded[order.orderId] && (
              <div className="order-card-body">
                <div className="order-items-list">
                  {(order.items || []).map((item, idx) => (
                    <div key={idx} className="order-line-item">
                      <span className="order-line-name">{item.name}</span>
                      <span className="order-line-qty">× {item.quantity}</span>
                      <span className="order-line-price">Rs. {item.total}</span>
                    </div>
                  ))}
                </div>

                <div className="order-detail-row">
                  <span>Subtotal</span><span>Rs. {order.subtotal}</span>
                </div>
                <div className="order-detail-row">
                  <span>Delivery Fee</span><span>Rs. {order.deliveryFee}</span>
                </div>
                <div className="order-detail-row total-row">
                  <span>Grand Total</span><strong>Rs. {order.total}</strong>
                </div>

                <div className="order-meta">
                  <span>💳 {PAYMENT_LABELS[order.paymentMethod] || order.paymentMethod}</span>
                  {order.deliveryAddress && (
                    <span>
                      📍 {order.deliveryAddress.street}, {order.deliveryAddress.city}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export default OrderHistory
