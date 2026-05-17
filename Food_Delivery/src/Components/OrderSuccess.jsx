import React, { useEffect } from "react"
import { useNavigate, useLocation } from "react-router-dom"
import "../index.css"

const OrderSuccess = () => {
  const navigate  = useNavigate()
  const location  = useLocation()
  const orderId   = location.state?.orderId   || "—"
  const grandTotal = location.state?.grandTotal || 0

  useEffect(() => {
    if (!orderId || orderId === "—") navigate("/home")
  }, [orderId, navigate])

  return (
    <div className="success-page">
      <div className="success-card">
        <div className="success-icon">🎉</div>
        <h1 className="success-heading">Order Placed!</h1>
        <p className="success-sub">Your food is being prepared. Estimated delivery: <strong>30–40 min</strong></p>

        <div className="success-detail-box">
          <div className="success-detail-row">
            <span>Order ID</span>
            <strong>#{orderId}</strong>
          </div>
          <div className="success-detail-row">
            <span>Amount Paid</span>
            <strong>Rs. {grandTotal}</strong>
          </div>
          <div className="success-detail-row">
            <span>Status</span>
            <span className="success-status">✅ Confirmed</span>
          </div>
        </div>

        <p className="success-track">You can track your order in your order history.</p>

        <button
          className="success-btn"
          type="button"
          onClick={() => navigate("/home")}
        >
          Back to Home
        </button>
      </div>
    </div>
  )
}

export default OrderSuccess
