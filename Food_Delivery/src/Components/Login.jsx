import React, { useState } from "react"
import "../index.css"
import { useNavigate } from "react-router-dom"

const API_URL = "http://127.0.0.1:5050/api"

const Login = () => {
  const navigate = useNavigate()
  const [formData, setFormData]       = useState({ phone: "", password: "" })
  const [message, setMessage]         = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((d) => ({ ...d, [name]: value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setMessage("")
    try {
      setIsSubmitting(true)
      const response = await fetch(`${API_URL}/login/initiate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || "Login failed.")

      // Save phone so the OTP page can use it
      sessionStorage.setItem("otp_phone", data.phone)
      sessionStorage.setItem("otp_hint",  data.message)
      navigate("/verify-login-otp")
    } catch (err) {
      setMessage(err.message || "Login failed. Make sure the API server and MongoDB are running.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="page">
      <div className="container login-container">
        <h1>Login</h1>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="Phone">Phone Number</label>
          <input id="Phone" name="phone" type="tel" placeholder="Enter Your Phone Number"
            autoComplete="tel" value={formData.phone} onChange={handleChange} required />

          <label htmlFor="LoginPassword">Password</label>
          <input id="LoginPassword" name="password" type="password" placeholder="Enter Your Password"
            autoComplete="current-password" value={formData.password} onChange={handleChange} required />

          {message && <p className="form-message error">{message}</p>}

          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Verifying..." : "Login"}
          </button>
        </form>

        <button className="Link forgot-link" type="button" onClick={() => navigate("/forgot-password")}>
          Forgot Password?
        </button>

        <p id="inline">Don't have an account :</p>
        <button className="Link" type="button" onClick={() => navigate("/")}>Sign Up</button>
      </div>
    </div>
  )
}

export default Login
