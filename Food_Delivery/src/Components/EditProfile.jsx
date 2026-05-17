import React, { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import "../index.css"

const API_URL = "http://127.0.0.1:5050/api"

const EditProfile = () => {
  const navigate = useNavigate()
  const [currentUser, setCurrentUser] = useState(null)
  const [form,    setForm]    = useState({ name: "", email: "" })
  const [message, setMessage] = useState("")
  const [msgType, setMsgType] = useState("")  // "success" | "error"
  const [saving,  setSaving]  = useState(false)

  useEffect(() => {
    const stored = sessionStorage.getItem("current_user")
    if (!stored) { navigate("/login"); return }
    const user = JSON.parse(stored)
    setCurrentUser(user)
    setForm({ name: user.name || "", email: user.email || "" })
  }, [navigate])

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm(f => ({ ...f, [name]: value }))
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setMessage("")
    if (!form.name.trim()) { setMessage("Name cannot be empty."); setMsgType("error"); return }

    try {
      setSaving(true)
      const res  = await fetch(`${API_URL}/profile`, {
        method:  "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: currentUser.phone, name: form.name.trim(), email: form.email.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || "Update failed.")

      // Update sessionStorage so Home.jsx shows new name/initials
      const updated = { ...currentUser, name: form.name.trim(), email: form.email.trim() }
      sessionStorage.setItem("current_user", JSON.stringify(updated))

      setMessage("Profile updated successfully! ✅")
      setMsgType("success")
      setTimeout(() => navigate("/home"), 1200)
    } catch (err) {
      setMessage(err.message || "Failed to update profile.")
      setMsgType("error")
    } finally {
      setSaving(false)
    }
  }

  const initials = currentUser
    ? currentUser.name.trim().split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase()
    : "?"

  return (
    <div className="edit-profile-page">
      <header className="orders-header">
        <button className="orders-back" type="button" onClick={() => navigate("/home")}>
          ← Back
        </button>
        <h1 className="orders-title">Edit Profile</h1>
      </header>

      <div className="edit-profile-body">
        {/* Avatar */}
        <div className="edit-profile-avatar">{initials}</div>
        <p className="edit-profile-phone">📞 {currentUser?.phone}</p>
        <p className="edit-profile-note">Phone number cannot be changed.</p>

        <form className="edit-profile-form" onSubmit={handleSave}>
          <div className="checkout-field">
            <label htmlFor="ep-name">Full Name</label>
            <input
              id="ep-name"
              name="name"
              type="text"
              placeholder="Your full name"
              value={form.name}
              onChange={handleChange}
              required
            />
          </div>

          <div className="checkout-field">
            <label htmlFor="ep-email">Email Address</label>
            <input
              id="ep-email"
              name="email"
              type="email"
              placeholder="your@email.com"
              value={form.email}
              onChange={handleChange}
            />
          </div>

          {message && (
            <p className={`edit-profile-msg ${msgType}`}>{message}</p>
          )}

          <button
            className="place-order-btn"
            type="submit"
            disabled={saving}
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </form>
      </div>
    </div>
  )
}

export default EditProfile
