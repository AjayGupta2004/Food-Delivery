import React, { useState, useEffect } from "react"
import "../index.css"
import { useNavigate } from "react-router-dom"

const API_URL = "http://127.0.0.1:5050/api"

const ResetPassword = () => {
  const navigate = useNavigate()
  const [formData, setFormData]       = useState({ password: "", confirmPassword: "" })
  const [message, setMessage]         = useState("")
  const [messageType, setMessageType] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    const phone = sessionStorage.getItem("reset_phone")
    const token = sessionStorage.getItem("reset_token")
    if (!phone || !token) { navigate("/forgot-password"); return }
  }, [navigate])

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((d) => ({ ...d, [name]: value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setMessage(""); setMessageType("")

    if (formData.password !== formData.confirmPassword) {
      setMessage("Passwords do not match."); setMessageType("error"); return
    }
    if (formData.password.length < 6) {
      setMessage("Password must be at least 6 characters."); setMessageType("error"); return
    }

    const phone = sessionStorage.getItem("reset_phone")
    const token = sessionStorage.getItem("reset_token")

    try {
      setIsSubmitting(true)
      const response = await fetch(`${API_URL}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, token, ...formData }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || "Reset failed.")

      // Clear all reset session data
      sessionStorage.removeItem("reset_phone")
      sessionStorage.removeItem("reset_token")

      setMessage(data.message)
      setMessageType("success")
      setTimeout(() => navigate("/login"), 1500)
    } catch (err) {
      setMessage(err.message || "Password reset failed.")
      setMessageType("error")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="page">
      <div className="container login-container">
        <h1>New Password</h1>
        <p className="otp-hint">OTP verified! Set your new password below.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="NewPassword">New Password</label>
          <input
            id="NewPassword"
            name="password"
            type="password"
            placeholder="Enter New Password"
            autoComplete="new-password"
            value={formData.password}
            onChange={handleChange}
            required
          />
          <label htmlFor="ConfirmNewPassword">Confirm New Password</label>
          <input
            id="ConfirmNewPassword"
            name="confirmPassword"
            type="password"
            placeholder="Confirm New Password"
            autoComplete="new-password"
            value={formData.confirmPassword}
            onChange={handleChange}
            required
          />
          {message && <p className={`form-message ${messageType}`}>{message}</p>}
          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : "Reset Password"}
          </button>
        </form>
        <button className="Link" type="button" onClick={() => navigate("/login")}>← Back to Login</button>
      </div>
    </div>
  )
}

export default ResetPassword
