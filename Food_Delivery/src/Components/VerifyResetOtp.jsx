import React, { useState, useEffect } from "react"
import "../index.css"
import { useNavigate } from "react-router-dom"

const API_URL = "http://127.0.0.1:5050/api"

const VerifyResetOtp = () => {
  const navigate = useNavigate()
  const [otp, setOtp]               = useState("")
  const [message, setMessage]       = useState("")
  const [hint, setHint]             = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    const phone = sessionStorage.getItem("reset_phone")
    const h     = sessionStorage.getItem("reset_hint")
    if (!phone) { navigate("/forgot-password"); return }
    setHint(h || "OTP sent to your registered email.")
  }, [navigate])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setMessage("")
    const phone = sessionStorage.getItem("reset_phone")
    try {
      setIsSubmitting(true)
      const response = await fetch(`${API_URL}/forgot-password/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, otp }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || "OTP verification failed.")

      // Save reset token for the next step
      sessionStorage.setItem("reset_token", data.token)
      sessionStorage.removeItem("reset_hint")
      navigate("/reset-password")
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
          <label htmlFor="ResetOtp">Enter OTP</label>
          <input
            id="ResetOtp"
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
            {isSubmitting ? "Verifying..." : "Verify OTP"}
          </button>
        </form>
        <button className="Link" type="button" onClick={() => navigate("/forgot-password")}>← Resend OTP</button>
      </div>
    </div>
  )
}

export default VerifyResetOtp
