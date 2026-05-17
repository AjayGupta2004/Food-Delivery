import React, { useState } from "react"
import "../index.css"
import { useNavigate } from "react-router-dom"

const API_URL = "http://127.0.0.1:5050/api"

const SignUp = () => {
  const navigate = useNavigate()
  const [formData, setFormData] = useState({ name: "", phone: "", email: "", password: "", confirmPassword: "" })
  const [message, setMessage]       = useState("")
  const [messageType, setMessageType] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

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
    try {
      setIsSubmitting(true)
      const response = await fetch(`${API_URL}/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || "Signup failed.")
      setMessage(data.message || "Signup successful.")
      setMessageType("success")
      setTimeout(() => navigate("/login"), 700)
    } catch (err) {
      setMessage(err.message || "Signup failed. Make sure the API server and MongoDB are running.")
      setMessageType("error")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="page">
      <div className="container signup-container">
        <h1>Sign Up</h1>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="Name">Username</label>
          <input id="Name" name="name" type="text" placeholder="Enter Your Name"
            autoComplete="username" value={formData.name} onChange={handleChange} required />

          <label htmlFor="Mobile-Number">Phone Number</label>
          <input id="Mobile-Number" name="phone" type="tel" placeholder="Enter Your Phone Number"
            autoComplete="tel" value={formData.phone} onChange={handleChange} required />

          <label htmlFor="Email">Email Address</label>
          <input id="Email" name="email" type="email" placeholder="Enter Your Email"
            autoComplete="email" value={formData.email} onChange={handleChange} required />

          <label htmlFor="Password">Password</label>
          <input id="Password" name="password" type="password" placeholder="Enter Your Password"
            autoComplete="new-password" value={formData.password} onChange={handleChange} required />

          <label htmlFor="ConfirmPassword">Confirm Password</label>
          <input id="ConfirmPassword" name="confirmPassword" type="password" placeholder="Confirm Your Password"
            autoComplete="new-password" value={formData.confirmPassword} onChange={handleChange} required />

          {message && <p className={`form-message ${messageType}`}>{message}</p>}

          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : "Submit"}
          </button>
        </form>
        <p id="inline">Already have an account :</p>
        <button className="Link" type="button" onClick={() => navigate("/login")}>Login</button>
      </div>
    </div>
  )
}

export default SignUp
