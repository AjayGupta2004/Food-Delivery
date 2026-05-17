import React, { useState, useEffect } from "react"
import "../index.css"
import { useNavigate } from "react-router-dom"

const API_URL = "http://127.0.0.1:5050/api"

const VerifyLoginOtp = () => {
  const navigate = useNavigate()
  const [otp, setOtp]               = useState("")
  const [message, setMessage]       = useState("")
  const [hint, setHint]             = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    const phone = sessionStorage.getItem("otp_phone")
    const h     = sessionStorage.getItem("otp_hint")
    if (!phone) { navigate("/login"); return }
    setHint(h || "OTP sent to your registered email.")
  }, [navigate])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setMessage("")
    const phone = sessionStorage.getItem("otp_phone")
    try {
      setIsSubmitting(true)
      const response = await fetch(`${API_URL}/login/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, otp }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || "OTP verification failed.")
      sessionStorage.removeItem("otp_phone")
      sessionStorage.removeItem("otp_hint")
      // Store logged-in user for profile display on Home page
      sessionStorage.setItem("current_user", JSON.stringify(data.user))
      navigate("/home")
    } catch (err) {
      setMessage(err.message || "Verification failed.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="page">
      <div className="container login-container">
        <h1>Verify OTP</h1>
        <p className="otp-hint">{hint}</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="LoginOtp">Enter OTP</label>
          <input
            id="LoginOtp"
            name="otp"
            type="text"
            inputMode="numeric"
            placeholder="6-digit OTP"
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
            required
          />
          {message && <p className="form-message error">{message}</p>}
          <button type="submit" disabled={isSubmitting || otp.length < 6}>
            {isSubmitting ? "Verifying..." : "Verify & Login"}
          </button>
        </form>
        <button className="Link" type="button" onClick={() => navigate("/login")}>← Back to Login</button>
      </div>
    </div>
  )
}

export default VerifyLoginOtp
