import React, { useState } from "react"
import "../index.css"
import { useNavigate } from "react-router-dom"

const API_URL = "http://127.0.0.1:5050/api"

const ForgotPassword = () => {
  const navigate = useNavigate()
  const [phone, setPhone]           = useState("")
  const [message, setMessage]       = useState("")
  const [messageType, setMessageType] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setMessage(""); setMessageType("")
    try {
      setIsSubmitting(true)
      const response = await fetch(`${API_URL}/forgot-password/send-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || "Failed to send OTP.")
      setMessage(data.message)
      setMessageType("success")
      sessionStorage.setItem("reset_phone", data.phone)
      sessionStorage.setItem("reset_hint",  data.message)
      setTimeout(() => navigate("/verify-reset-otp"), 800)
    } catch (err) {
      setMessage(err.message || "Failed. Make sure the API server and MongoDB are running.")
      setMessageType("error")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="page">
      <div className="container login-container">
        <h1>Forgot Password</h1>
        <p className="otp-hint">Enter your registered phone number. We'll send an OTP to your email.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="ForgotPhone">Phone Number</label>
          <input
            id="ForgotPhone"
            name="phone"
            type="tel"
            placeholder="Enter Your Registered Phone"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
          {message && <p className={`form-message ${messageType}`}>{message}</p>}
          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Sending OTP..." : "Send OTP"}
          </button>
        </form>
        <button className="Link" type="button" onClick={() => navigate("/login")}>← Back to Login</button>
      </div>
    </div>
  )
}

export default ForgotPassword
