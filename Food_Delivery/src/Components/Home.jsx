import React, { useEffect, useMemo, useRef, useState } from "react"
import "../index.css"
import { useNavigate } from "react-router-dom"

const API_URL = "http://127.0.0.1:5050/api"

const Home = () => {
  const navigate = useNavigate()
  const [searchTerm, setSearchTerm] = useState("")
  const [cart, setCart] = useState({})
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [foodItems, setFoodItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [currentUser, setCurrentUser] = useState(null)
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const profileRef    = useRef(null)
  const cartSaveTimer = useRef(null)
  const cartLoaded    = useRef(false)  // prevent saving before first load

  // Load logged-in user from session
  useEffect(() => {
    const stored = sessionStorage.getItem("current_user")
    if (stored) setCurrentUser(JSON.parse(stored))
  }, [])

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setIsProfileOpen(false)
        setDeleteConfirm(false)
      }
    }
    document.addEventListener("mousedown", handleOutsideClick)
    return () => document.removeEventListener("mousedown", handleOutsideClick)
  }, [])

  // Load cart from MongoDB when user is known
  useEffect(() => {
    const loadCart = async () => {
      if (!currentUser?.phone) return
      try {
        const res  = await fetch(`${API_URL}/cart?phone=${encodeURIComponent(currentUser.phone)}`)
        const data = await res.json()
        if (data.cart && Object.keys(data.cart).length > 0) {
          setCart(data.cart)
        }
      } catch (err) {
        console.warn("Could not load cart from DB:", err)
      } finally {
        cartLoaded.current = true
      }
    }
    loadCart()
  }, [currentUser])

  // Auto-save cart to MongoDB (debounced 800 ms after each change)
  useEffect(() => {
    if (!currentUser?.phone || !cartLoaded.current) return
    clearTimeout(cartSaveTimer.current)
    cartSaveTimer.current = setTimeout(async () => {
      try {
        // Build a rich items array so Compass shows product names + details
        const items = Object.entries(cart)
          .filter(([, qty]) => qty > 0)
          .map(([productId, qty]) => {
            const product = foodItems.find(f => String(f.id) === String(productId))
            return {
              productId,
              name:     product?.name    || productId,
              cuisine:  product?.cuisine || "",
              price:    product?.amount  || 0,
              quantity: qty,
              total:    (product?.amount || 0) * qty,
            }
          })

        await fetch(`${API_URL}/cart`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: currentUser.phone, cart, items }),
        })
      } catch (err) {
        console.warn("Could not save cart to DB:", err)
      }
    }, 800)
    return () => clearTimeout(cartSaveTimer.current)
  }, [cart, currentUser, foodItems])

  // Compute initials from user name
  const initials = currentUser
    ? currentUser.name.trim().split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase()
    : "?"

  const handleDeleteAccount = async () => {
    // Session expired — user logged in before sessionStorage was implemented
    if (!currentUser) {
      sessionStorage.clear()
      navigate("/login")
      return
    }
    if (!deleteConfirm) { setDeleteConfirm(true); return }
    try {
      setIsDeleting(true)
      const res = await fetch(`${API_URL}/account`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: currentUser.phone }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || "Delete failed.")
      sessionStorage.clear()
      navigate("/")
    } catch (err) {
      alert(err.message || "Failed to delete account.")
    } finally {
      setIsDeleting(false)
    }
  }
  const handleLogout = () => {
    sessionStorage.clear()
    navigate("/login")
  }

  const getImageSrc = (imageValue) => {
    if (!imageValue || typeof imageValue !== "string") {
      return ""
    }

    // Already a full data URL (e.g. "data:image/png;base64,...")
    if (imageValue.startsWith("data:")) {
      return imageValue
    }

    // Raw base64 string stored in MongoDB
    return `data:image/png;base64,${imageValue}`
  }

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const response = await fetch('http://127.0.0.1:5050/api/products')
        if (!response.ok) {
          throw new Error('Failed to fetch products')
        }
        const data = await response.json()
        const mappedData = data.map(item => ({
          ...item,
          image: getImageSrc(item.image)
        }))
        setFoodItems(mappedData)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    fetchProducts()
  }, [])

  const visibleFoodItems = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()

    if (!query) {
      return foodItems
    }

    return foodItems.filter((foodItem) => {
      const searchableText = `${foodItem.name} ${foodItem.cuisine} ${foodItem.tag}`
      return searchableText.toLowerCase().includes(query)
    })
  }, [searchTerm, foodItems])

  const cartItems = useMemo(() => {
    return foodItems
      .filter((foodItem) => cart[foodItem.id])
      .map((foodItem) => ({
        ...foodItem,
        quantity: cart[foodItem.id],
        total: foodItem.amount * cart[foodItem.id],
      }))
  }, [cart, foodItems])

  const cartItemCount = cartItems.reduce((total, item) => total + item.quantity, 0)
  const cartTotal = cartItems.reduce((total, item) => total + item.total, 0)

  const handleSearchSubmit = (event) => {
    event.preventDefault()
    document
      .getElementById("restaurants-title")
      ?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  const handleOrderNow = () => {
    document
      .getElementById("restaurants-title")
      ?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  const increaseQuantity = (foodItemId) => {
    setCart((currentCart) => ({
      ...currentCart,
      [foodItemId]: (currentCart[foodItemId] || 0) + 1,
    }))
  }

  const decreaseQuantity = (foodItemId) => {
    setCart((currentCart) => {
      const nextQuantity = (currentCart[foodItemId] || 0) - 1

      if (nextQuantity <= 0) {
        const { [foodItemId]: _removedItem, ...remainingCart } = currentCart
        return remainingCart
      }

      return {
        ...currentCart,
        [foodItemId]: nextQuantity,
      }
    })
  }

  return (
    <div className="home-page">
      <header className="home-header">
        <nav className="home-nav" aria-label="Main navigation">
          <div className="home-brand">
            <span className="home-brand-mark">F</span>
            <span>FoodieExpress</span>
          </div>

          <div className="home-location">
            <span>Deliver to</span>
            <strong>Bengaluru , India</strong>
          </div>

          <button
            className="home-cart-link"
            type="button"
            onClick={() => setIsCartOpen(true)}
          >
            Cart
            <span>{cartItemCount}</span>
          </button>

          <div className="home-profile-wrapper" ref={profileRef}>
            <button
              className="home-profile-button"
              type="button"
              onClick={() => { setIsProfileOpen(o => !o); setDeleteConfirm(false) }}
              title="My Profile"
            >
              {initials}
            </button>

            {isProfileOpen && (
              <div className="profile-dropdown" role="dialog" aria-label="Profile menu">
                <div className="profile-dropdown-avatar">{initials}</div>
                <div className="profile-dropdown-name">{currentUser?.name || "Guest"}</div>
                <div className="profile-dropdown-info">
                  <span>📞</span> {currentUser?.phone || "—"}
                </div>
                <div className="profile-dropdown-info">
                  <span>✉️</span> {currentUser?.email || "—"}
                </div>
                <hr className="profile-dropdown-divider" />
                <button
                  className="profile-nav-btn"
                  type="button"
                  onClick={() => { setIsProfileOpen(false); navigate("/orders") }}
                >
                  📋 My Orders
                </button>
                <button
                  className="profile-nav-btn"
                  type="button"
                  onClick={() => { setIsProfileOpen(false); navigate("/edit-profile") }}
                >
                  ✏️ Edit Profile
                </button>
                <hr className="profile-dropdown-divider" style={{ margin: "8px 0" }} />
                <button
                  className="profile-logout-btn"
                  type="button"
                  onClick={handleLogout}
                >
                  🚪 Logout
                </button>
                <div style={{ height: "8px" }} />
                {!deleteConfirm ? (
                  <button
                    className="profile-delete-btn"
                    type="button"
                    onClick={handleDeleteAccount}
                  >
                    🗑️ Delete Account
                  </button>
                ) : (
                  <div className="profile-confirm-box">
                    <p>Are you sure? This cannot be undone.</p>
                    <div className="profile-confirm-actions">
                      <button
                        className="profile-confirm-yes"
                        type="button"
                        onClick={handleDeleteAccount}
                        disabled={isDeleting}
                      >
                        {isDeleting ? "Deleting..." : "Yes, Delete"}
                      </button>
                      <button
                        className="profile-confirm-no"
                        type="button"
                        onClick={() => setDeleteConfirm(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </nav>
      </header>

      {isCartOpen && (
        <div
          className="cart-popup-backdrop"
          role="presentation"
          onClick={() => setIsCartOpen(false)}
        >
          <aside
            className="cart-panel cart-popup"
            aria-labelledby="cart-title"
            aria-modal="true"
            role="dialog"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="cart-heading">
              <div>
                <p>Your order</p>
                <h2 id="cart-title">Cart</h2>
              </div>
              <div className="cart-heading-actions">
                <span>{cartItemCount} items</span>
                <button
                  className="cart-close-button"
                  type="button"
                  aria-label="Close cart"
                  onClick={() => setIsCartOpen(false)}
                >
                  X
                </button>
              </div>
            </div>

            {cartItems.length > 0 ? (
              <>
                <div className="cart-items">
                  {cartItems.map((item) => (
                    <div className="cart-item" key={item.id}>
                      <img src={item.image} alt={item.name} />
                      <div>
                        <h3>{item.name}</h3>
                        <p>Rs. {item.total}</p>
                        <div className="quantity-control small">
                          <button
                            type="button"
                            onClick={() => decreaseQuantity(item.id)}
                          >
                            -
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => increaseQuantity(item.id)}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="cart-total">
                  <span>Total</span>
                  <strong>Rs. {cartTotal}</strong>
                </div>

                <button
                  className="checkout-button"
                  type="button"
                  onClick={() => {
                    navigate("/checkout", { state: { cartItems, cartTotal } })
                    setIsCartOpen(false)
                  }}
                >
                  Checkout
                </button>
              </>
            ) : (
              <div className="empty-cart">
                <h3>Your cart is empty</h3>
                <p>Add food items to see them here.</p>
              </div>
            )}
          </aside>
        </div>
      )}

      <main>
        <section className="home-hero" aria-labelledby="home-hero-title">
          <div className="home-hero-content">
            <h1 id="home-hero-title">Order your favourite food in minutes</h1>

            <form className="home-search-panel" onSubmit={handleSearchSubmit}>
              <input
                type="search"
                placeholder="Search for restaurants or dishes"
                aria-label="Search for restaurants or dishes"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
              <button type="submit">Search</button>
            </form>

            <div className="home-hero-actions">
              <button
                className="home-primary-action"
                type="button"
                onClick={handleOrderNow}
              >
                Order Now
              </button>
            </div>

            <div className="home-stats" aria-label="FoodieExpress highlights">
              <div>
                <strong>120+</strong>
                <span>Restaurants</span>
              </div>
              <div>
                <strong>25 min</strong>
                <span>Average delivery</span>
              </div>
              <div>
                <strong>4.6</strong>
                <span>User rating</span>
              </div>
            </div>
          </div>
        </section>

        <section className="home-section" aria-labelledby="restaurants-title">
          <div className="home-section-heading">
            <h2 id="restaurants-title">Food items</h2>
            <p>{loading ? 'Loading...' : error ? `Error: ${error}` : `${visibleFoodItems.length} items available`}</p>
          </div>

          {!loading && !error && visibleFoodItems.length > 0 ? (
            <div className="restaurant-grid">
              {visibleFoodItems.map((foodItem) => {
                const quantity = cart[foodItem.id] || 0

                return (
                  <article className="restaurant-card" key={foodItem.id}>
                    <div className="restaurant-photo">
                      <img src={foodItem.image} alt={foodItem.name} />
                      <span>{foodItem.tag}</span>
                    </div>
                    <div className="restaurant-details">
                      <div>
                        <h3>{foodItem.name}</h3>
                        <span className="restaurant-rating">
                          {foodItem.rating}
                        </span>
                      </div>
                      <p>{foodItem.cuisine}</p>
                      <div className="restaurant-meta">
                        <span>{foodItem.time}</span>
                        <span>{foodItem.price}</span>
                      </div>
                      <div className="restaurant-actions">
                        {quantity > 0 ? (
                          <div
                            className="quantity-control"
                            aria-label={`${foodItem.name} quantity`}
                          >
                            <button
                              type="button"
                              onClick={() => decreaseQuantity(foodItem.id)}
                            >
                              -
                            </button>
                            <span>{quantity}</span>
                            <button
                              type="button"
                              onClick={() => increaseQuantity(foodItem.id)}
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <button
                            className="add-cart-button"
                            type="button"
                            onClick={() => increaseQuantity(foodItem.id)}
                          >
                            Add to Cart
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : !loading && !error && (
            <div className="empty-search">
              <h3>No food items found</h3>
              <p>Try searching for biryani, pizza, paneer, momos, or burger.</p>
            </div>
          )}
        </section>
      </main>

      <footer className="home-footer">
        <p>FoodieExpress brings delicious meals from nearby kitchens to your door.</p>
      </footer>
    </div>
  )
}

export default Home
