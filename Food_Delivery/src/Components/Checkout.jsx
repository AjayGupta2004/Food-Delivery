import React, { useEffect, useState } from "react"
import { useNavigate, useLocation } from "react-router-dom"
import "../index.css"

const API_URL = "http://127.0.0.1:5050/api"
// Delivery fee is loaded from MongoDB /api/settings — change it in Compass anytime

const Checkout = () => {
  const navigate   = useNavigate()
  const location   = useLocation()
  const cartItems  = location.state?.cartItems  || []
  const cartTotal  = location.state?.cartTotal  || 0

  const [currentUser, setCurrentUser] = useState(null)
  const [payment, setPayment]         = useState("cod")
  const [placing, setPlacing]         = useState(false)
  const [error, setError]             = useState("")
  const [deliveryFee, setDeliveryFee] = useState(0)
  const [feeLoading, setFeeLoading]   = useState(true)
  const [address, setAddress]         = useState({
    fullName:  "",
    phone:     "",
    street:    "",
    city:      "",
    state:     "",
    pincode:   "",
  })

  // Redirect if no items in cart + load user + fetch delivery fee from DB
  useEffect(() => {
    if (cartItems.length === 0) { navigate("/home"); return }
    const stored = sessionStorage.getItem("current_user")
    if (stored) {
      const u = JSON.parse(stored)
      setCurrentUser(u)
      setAddress(a => ({
        ...a,
        fullName: u.name  || "",
        phone:    u.phone || "",
      }))
    }
    // Fetch delivery fee from MongoDB settings
    const fetchFee = async () => {
      try {
        const res  = await fetch(`${API_URL}/settings`)
        const data = await res.json()
        setDeliveryFee(data.settings?.delivery_fee ?? 40)
      } catch {
        setDeliveryFee(40) // fallback if server unreachable
      } finally {
        setFeeLoading(false)
      }
    }
    fetchFee()
  }, [navigate, cartItems])

  const handleAddressChange = (e) => {
    const { name, value } = e.target
    setAddress(a => ({ ...a, [name]: value }))
  }

  const grandTotal = cartTotal + deliveryFee

  const handlePlaceOrder = async () => {
    const { fullName, phone, street, city, state, pincode } = address
    if (!fullName || !phone || !street || !city || !state || !pincode) {
      setError("Please fill in all delivery address fields."); return
    }
    if (!currentUser?.phone) {
      setError("Session expired. Please log in again."); return
    }
    try {
      setPlacing(true)
      setError("")
      const res  = await fetch(`${API_URL}/orders`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone:           currentUser.phone,
          items:           cartItems.map(i => ({
            productId: i.id,
            name:      i.name,
            price:     i.amount,
            quantity:  i.quantity,
            total:     i.total,
          })),
          deliveryAddress: address,
          paymentMethod:   payment,
          subtotal:        cartTotal,
          deliveryFee:     deliveryFee,
          total:           grandTotal,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || "Order failed.")
      navigate("/order-success", { state: { orderId: data.orderId, grandTotal } })
    } catch (err) {
      setError(err.message || "Failed to place order.")
    } finally {
      setPlacing(false)
    }
  }

  return (
    <div className="checkout-page">
      <header className="checkout-header">
        <button className="checkout-back" type="button" onClick={() => navigate("/home")}>
          ← Back
        </button>
        <h1 className="checkout-title">Checkout</h1>
      </header>

      <div className="checkout-body">
        {/* ── Order Summary ─────────────────────────────────── */}
        <section className="checkout-section">
          <h2 className="checkout-section-title">🛒 Order Summary</h2>
          <div className="checkout-items">
            {cartItems.map(item => (
              <div key={item.id} className="checkout-item">
                <img src={item.image} alt={item.name} className="checkout-item-img" />
                <div className="checkout-item-info">
                  <span className="checkout-item-name">{item.name}</span>
                  <span className="checkout-item-qty">× {item.quantity}</span>
                </div>
                <span className="checkout-item-price">Rs. {item.total}</span>
              </div>
            ))}
          </div>
          <div className="checkout-fee-row">
            <span>Items subtotal</span><span>Rs. {cartTotal}</span>
          </div>
          <div className="checkout-fee-row">
            <span>Delivery fee</span>
            <span>{feeLoading ? "Loading..." : `Rs. ${deliveryFee}`}</span>
          </div>
          <div className="checkout-fee-row total-row">
            <span>Grand Total</span>
            <strong>{feeLoading ? "..." : `Rs. ${grandTotal}`}</strong>
          </div>
        </section>

        {/* ── Delivery Address ──────────────────────────────── */}
        <section className="checkout-section">
          <h2 className="checkout-section-title">📍 Delivery Address</h2>
          <div className="checkout-form-grid">
            <div className="checkout-field">
              <label htmlFor="co-fullName">Full Name</label>
              <input id="co-fullName" name="fullName" type="text"
                placeholder="Your full name" value={address.fullName}
                onChange={handleAddressChange} />
            </div>
            <div className="checkout-field">
              <label htmlFor="co-phone">Phone</label>
              <input id="co-phone" name="phone" type="tel"
                placeholder="10-digit mobile number" value={address.phone}
                onChange={handleAddressChange} />
            </div>
            <div className="checkout-field full-width">
              <label htmlFor="co-street">Street / House No.</label>
              <input id="co-street" name="street" type="text"
                placeholder="e.g. 42, MG Road, Koramangala" value={address.street}
                onChange={handleAddressChange} />
            </div>
            <div className="checkout-field">
              <label htmlFor="co-city">City</label>
              <input id="co-city" name="city" type="text"
                placeholder="City" value={address.city}
                onChange={handleAddressChange} />
            </div>
            <div className="checkout-field">
              <label htmlFor="co-state">State</label>
              <input id="co-state" name="state" type="text"
                placeholder="State" value={address.state}
                onChange={handleAddressChange} />
            </div>
            <div className="checkout-field">
              <label htmlFor="co-pincode">Pincode</label>
              <input id="co-pincode" name="pincode" type="text"
                placeholder="6-digit pincode" maxLength={6} value={address.pincode}
                onChange={handleAddressChange} />
            </div>
          </div>
        </section>

        {/* ── Payment Method ────────────────────────────────── */}
        <section className="checkout-section">
          <h2 className="checkout-section-title">💳 Payment Method</h2>
          <div className="payment-options">
            {[
              { id: "cod",  label: "💵 Cash on Delivery" },
              { id: "upi",  label: "📲 UPI (Google Pay / PhonePe)" },
              { id: "card", label: "💳 Credit / Debit Card" },
            ].map(opt => (
              <label key={opt.id} className={`payment-option ${payment === opt.id ? "selected" : ""}`}>
                <input
                  type="radio" name="payment" value={opt.id}
                  checked={payment === opt.id}
                  onChange={() => setPayment(opt.id)}
                />
                {opt.label}
              </label>
            ))}
          </div>
        </section>

        {error && <p className="checkout-error">{error}</p>}

        <button
          className="place-order-btn"
          type="button"
          onClick={handlePlaceOrder}
          disabled={placing || feeLoading}
        >
          {feeLoading ? "Loading fee..." : placing ? "Placing Order..." : `Place Order · Rs. ${grandTotal}`}
        </button>
      </div>
    </div>
  )
}

export default Checkout
