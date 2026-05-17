import { execFile } from "node:child_process"
import { createHash, pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto"
import http from "node:http"
import nodemailer from "nodemailer"
import "dotenv/config"   // loads .env into process.env automatically

// ─── Configuration (all values come from .env) ────────────────────────────────
const PORT        = process.env.PORT        || 5050
const HOST        = process.env.HOST        || "127.0.0.1"
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/food_delivery"
const EMAIL_USER  = process.env.EMAIL_USER  || ""
const EMAIL_PASS  = process.env.EMAIL_PASS  || ""


const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  auth: { user: EMAIL_USER, pass: EMAIL_PASS },
})

// ─── Helpers ─────────────────────────────────────────────────────────────────
const corsHeaders = {
  "Access-Control-Allow-Origin":  "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
}

const sendJson = (res, status, payload) => {
  res.writeHead(status, { ...corsHeaders, "Content-Type": "application/json" })
  res.end(JSON.stringify(payload))
}

const readBody = (req) =>
  new Promise((resolve, reject) => {
    let body = ""
    req.on("data", (chunk) => {
      body += chunk
      if (body.length > 1_000_000) { req.destroy(); reject(new Error("Body too large")) }
    })
    req.on("end",   () => { try { resolve(body ? JSON.parse(body) : {}) } catch { reject(new Error("Invalid JSON")) } })
    req.on("error", reject)
  })

const runMongoScript = (script, options = {}) => {
  const maxBuffer = options.maxBuffer ?? 1024 * 1024
  const timeout   = options.timeout   ?? 10000
  return new Promise((resolve, reject) => {
    execFile("mongosh", [MONGODB_URI, "--quiet", "--eval", script], { maxBuffer, timeout },
      (error, stdout, stderr) => {
        if (error) { reject(new Error(stderr.trim() || "MongoDB not reachable.")); return }
        const line = stdout.trim().split("\n").reverse().find((l) => l.trim().startsWith("{"))
        if (!line) { reject(new Error("MongoDB returned no valid response")); return }
        try { resolve(JSON.parse(line)) } catch { reject(new Error("Could not parse MongoDB response")) }
      })
  })
}

const normalizePhone = (v = "") => v.trim()
const hashPassword   = (pwd) => {
  const salt = randomBytes(16).toString("hex")
  const hash = pbkdf2Sync(pwd, salt, 100000, 64, "sha512").toString("hex")
  return { salt, hash }
}
const isPasswordValid = (pwd, salt, expected) => {
  const hash = pbkdf2Sync(pwd, salt, 100000, 64, "sha512").toString("hex")
  const a = Buffer.from(hash,     "hex")
  const b = Buffer.from(expected, "hex")
  return a.length === b.length && timingSafeEqual(a, b)
}
const generateOtp   = () => String(Math.floor(100000 + Math.random() * 900000))
const generateToken = () => randomBytes(32).toString("hex")
const maskEmail     = (email) => {
  const [local, domain] = email.split("@")
  return local.slice(0, 2) + "***@" + domain
}

// ─── Send OTP email ──────────────────────────────────────────────────────────
const sendOtpEmail = async (to, otp, type) => {
  const isLogin    = type === "login"
  const subject    = isLogin ? "FoodieExpress — Login OTP" : "FoodieExpress — Password Reset OTP"
  const purposeTxt = isLogin ? "complete your login" : "reset your password"

  // Always log OTP to terminal for debugging / fallback
  console.log(`\n🔐 OTP for ${to} [${type}]: ${otp}\n`)

  try {
    await transporter.sendMail({
      from: `"FoodieExpress 🍔" <${EMAIL_USER}>`,
      to,
      subject,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px;
                    border-radius:12px;border:1px solid #eee;background:#fff;">
          <h2 style="color:#e23744;margin:0 0 8px;">FoodieExpress</h2>
          <p style="color:#555;margin:0 0 20px;">
            Your one-time password to <strong>${purposeTxt}</strong>:
          </p>
          <div style="font-size:42px;font-weight:900;letter-spacing:10px;color:#162033;
                      padding:20px;background:#fff7f7;border-radius:10px;text-align:center;">
            ${otp}
          </div>
          <p style="color:#999;font-size:13px;margin:20px 0 0;">
            Valid for <strong>10 minutes</strong>. Never share this OTP with anyone.
          </p>
        </div>`,
    })
    console.log(`✅ OTP email sent successfully to ${to}`)
  } catch (emailErr) {
    console.warn(`⚠️  Email delivery failed (${emailErr.message}). OTP is shown above in terminal.`)
    // Don't throw — let the flow continue so user can use terminal OTP
  }
}

// ─── Signup ──────────────────────────────────────────────────────────────────
const signup = async (req, res) => {
  const body            = await readBody(req)
  const name            = String(body.name            || "").trim()
  const phone           = normalizePhone(body.phone)
  const email           = String(body.email           || "").trim().toLowerCase()
  const password        = String(body.password        || "")
  const confirmPassword = String(body.confirmPassword || "")

  if (!name || !phone || !email || !password || !confirmPassword) {
    sendJson(res, 400, { message: "Please fill all signup fields." }); return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    sendJson(res, 400, { message: "Please enter a valid email address." }); return
  }
  if (password !== confirmPassword) {
    sendJson(res, 400, { message: "Passwords do not match." }); return
  }
  if (password.length < 6) {
    sendJson(res, 400, { message: "Password must be at least 6 characters." }); return
  }

  const { salt, hash } = hashPassword(password)
  const payload = { name, phone, email, passwordSalt: salt, passwordHash: hash }

  const script = `
    const input = ${JSON.stringify(payload)};
    db.users.createIndex({ phone: 1 }, { unique: true });
    db.users.createIndex({ email: 1 }, { unique: true, sparse: true });
    const byPhone = db.users.findOne({ phone: input.phone });
    if (byPhone) {
      print(JSON.stringify({ ok: false, status: 409, message: "Phone number already registered." }));
    } else {
      const byEmail = db.users.findOne({ email: input.email });
      if (byEmail) {
        print(JSON.stringify({ ok: false, status: 409, message: "Email address already registered." }));
      } else {
        const r = db.users.insertOne({
          name: input.name, phone: input.phone, email: input.email,
          passwordSalt: input.passwordSalt, passwordHash: input.passwordHash,
          createdAt: new Date()
        });
        print(JSON.stringify({ ok: true, user: { id: r.insertedId.toString(), name: input.name, phone: input.phone, email: input.email } }));
      }
    }
  `
  const result = await runMongoScript(script)
  if (!result.ok) { sendJson(res, result.status || 400, { message: result.message }); return }
  sendJson(res, 201, { message: "Signup successful. Please login.", user: result.user })
}

// ─── Login step 1 — verify password, send OTP ───────────────────────────────
const loginInitiate = async (req, res) => {
  const body     = await readBody(req)
  const phone    = normalizePhone(body.phone)
  const password = String(body.password || "")

  if (!phone || !password) {
    sendJson(res, 400, { message: "Please enter phone number and password." }); return
  }

  const lookupScript = `
    const user = db.users.findOne({ phone: ${JSON.stringify(phone)} });
    if (!user) {
      print(JSON.stringify({ ok: false, status: 401, message: "Invalid phone number or password." }));
    } else {
      print(JSON.stringify({ ok: true, user: {
        id: user._id.toString(), name: user.name,
        phone: user.phone, email: user.email,
        passwordSalt: user.passwordSalt, passwordHash: user.passwordHash
      }}));
    }
  `
  const result = await runMongoScript(lookupScript)
  if (!result.ok) {
    await recordLoginAttempt({ phone, success: false })
    sendJson(res, result.status || 401, { message: result.message }); return
  }
  if (!isPasswordValid(password, result.user.passwordSalt, result.user.passwordHash)) {
    await recordLoginAttempt({ phone, userId: result.user.id, success: false })
    sendJson(res, 401, { message: "Invalid phone number or password." }); return
  }

  const otp = generateOtp()
  const otpPayload = { phone, email: result.user.email, otp }
  const otpScript = `
    const i = ${JSON.stringify(otpPayload)};
    db.otps.deleteMany({ phone: i.phone, type: "login" });
    db.otps.insertOne({ phone: i.phone, email: i.email, otp: i.otp, type: "login",
      expiresAt: new Date(Date.now() + 10 * 60 * 1000), used: false, createdAt: new Date() });
    print(JSON.stringify({ ok: true }));
  `
  await runMongoScript(otpScript)
  await sendOtpEmail(result.user.email, otp, "login")

  sendJson(res, 200, { message: `OTP sent to ${maskEmail(result.user.email)}`, phone })
}

// ─── Login step 2 — verify OTP ───────────────────────────────────────────────
const loginVerify = async (req, res) => {
  const body  = await readBody(req)
  const phone = normalizePhone(body.phone)
  const otp   = String(body.otp || "").trim()

  if (!phone || !otp) {
    sendJson(res, 400, { message: "Phone and OTP are required." }); return
  }

  const verifyPayload = { phone, otp }
  const script = `
    const i = ${JSON.stringify(verifyPayload)};
    const doc = db.otps.findOne({ phone: i.phone, type: "login", used: false, expiresAt: { $gt: new Date() } });
    if (!doc) {
      print(JSON.stringify({ ok: false, message: "OTP is invalid or has expired." }));
    } else if (doc.otp !== i.otp) {
      print(JSON.stringify({ ok: false, message: "Incorrect OTP. Please try again." }));
    } else {
      db.otps.updateOne({ _id: doc._id }, { $set: { used: true } });
      const user = db.users.findOne({ phone: i.phone });
      print(JSON.stringify({ ok: true, user: {
        id: user._id.toString(), name: user.name, phone: user.phone, email: user.email
      }}));
    }
  `
  const result = await runMongoScript(script)
  if (!result.ok) { sendJson(res, 400, { message: result.message }); return }

  await recordLoginAttempt({ phone, userId: result.user.id, success: true })
  sendJson(res, 200, { message: "Login successful.", user: result.user })
}

// ─── Forgot password step 1 — send OTP ───────────────────────────────────────
const forgotPasswordSendOtp = async (req, res) => {
  const body  = await readBody(req)
  const phone = normalizePhone(body.phone)

  if (!phone) {
    sendJson(res, 400, { message: "Please enter your registered phone number." }); return
  }

  const lookupScript = `
    const user = db.users.findOne({ phone: ${JSON.stringify(phone)} });
    if (!user) {
      print(JSON.stringify({ ok: false, status: 404, message: "No account found with this phone number." }));
    } else {
      print(JSON.stringify({ ok: true, email: user.email }));
    }
  `
  const result = await runMongoScript(lookupScript)
  if (!result.ok) { sendJson(res, result.status || 400, { message: result.message }); return }

  const otp = generateOtp()
  const otpPayload = { phone, email: result.email, otp }
  const otpScript = `
    const i = ${JSON.stringify(otpPayload)};
    db.otps.deleteMany({ phone: i.phone, type: "reset" });
    db.otps.insertOne({ phone: i.phone, email: i.email, otp: i.otp, type: "reset",
      expiresAt: new Date(Date.now() + 10 * 60 * 1000), used: false, createdAt: new Date() });
    print(JSON.stringify({ ok: true }));
  `
  await runMongoScript(otpScript)
  await sendOtpEmail(result.email, otp, "reset")

  sendJson(res, 200, { message: `OTP sent to ${maskEmail(result.email)}`, phone })
}

// ─── Forgot password step 2 — verify OTP, issue reset token ─────────────────
const forgotPasswordVerifyOtp = async (req, res) => {
  const body  = await readBody(req)
  const phone = normalizePhone(body.phone)
  const otp   = String(body.otp || "").trim()

  if (!phone || !otp) {
    sendJson(res, 400, { message: "Phone and OTP are required." }); return
  }

  const verifyPayload = { phone, otp }
  const verifyScript = `
    const i = ${JSON.stringify(verifyPayload)};
    const doc = db.otps.findOne({ phone: i.phone, type: "reset", used: false, expiresAt: { $gt: new Date() } });
    if (!doc) {
      print(JSON.stringify({ ok: false, message: "OTP is invalid or has expired." }));
    } else if (doc.otp !== i.otp) {
      print(JSON.stringify({ ok: false, message: "Incorrect OTP. Please try again." }));
    } else {
      db.otps.updateOne({ _id: doc._id }, { $set: { used: true } });
      print(JSON.stringify({ ok: true }));
    }
  `
  const verifyResult = await runMongoScript(verifyScript)
  if (!verifyResult.ok) { sendJson(res, 400, { message: verifyResult.message }); return }

  // Issue a short-lived reset token (15 min)
  const token = generateToken()
  const tokenPayload = { phone, token }
  const tokenScript = `
    const i = ${JSON.stringify(tokenPayload)};
    db.reset_tokens.deleteMany({ phone: i.phone });
    db.reset_tokens.insertOne({ phone: i.phone, token: i.token,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000), createdAt: new Date() });
    print(JSON.stringify({ ok: true }));
  `
  await runMongoScript(tokenScript)
  sendJson(res, 200, { message: "OTP verified. You can now reset your password.", token, phone })
}

// ─── Forgot password step 3 — set new password ───────────────────────────────
const resetPassword = async (req, res) => {
  const body            = await readBody(req)
  const phone           = normalizePhone(body.phone)
  const token           = String(body.token           || "").trim()
  const password        = String(body.password        || "")
  const confirmPassword = String(body.confirmPassword || "")

  if (!phone || !token || !password || !confirmPassword) {
    sendJson(res, 400, { message: "All fields are required." }); return
  }
  if (password !== confirmPassword) {
    sendJson(res, 400, { message: "Passwords do not match." }); return
  }
  if (password.length < 6) {
    sendJson(res, 400, { message: "Password must be at least 6 characters." }); return
  }

  // Validate reset token
  const tokenPayload = { phone, token }
  const tokenScript = `
    const i = ${JSON.stringify(tokenPayload)};
    const doc = db.reset_tokens.findOne({ phone: i.phone, token: i.token, expiresAt: { $gt: new Date() } });
    if (!doc) {
      print(JSON.stringify({ ok: false, message: "Reset session has expired. Please start over." }));
    } else {
      db.reset_tokens.deleteOne({ _id: doc._id });
      print(JSON.stringify({ ok: true }));
    }
  `
  const tokenResult = await runMongoScript(tokenScript)
  if (!tokenResult.ok) { sendJson(res, 400, { message: tokenResult.message }); return }

  const { salt, hash } = hashPassword(password)
  const updatePayload = { phone, passwordSalt: salt, passwordHash: hash }
  const updateScript = `
    const i = ${JSON.stringify(updatePayload)};
    const r = db.users.updateOne({ phone: i.phone }, { $set: { passwordSalt: i.passwordSalt, passwordHash: i.passwordHash } });
    if (r.matchedCount === 0) {
      print(JSON.stringify({ ok: false, message: "User not found." }));
    } else {
      print(JSON.stringify({ ok: true }));
    }
  `
  const updateResult = await runMongoScript(updateScript)
  if (!updateResult.ok) { sendJson(res, 400, { message: updateResult.message }); return }

  sendJson(res, 200, { message: "Password reset successfully. Please login with your new password." })
}

// ─── Login history ────────────────────────────────────────────────────────────
const recordLoginAttempt = async ({ phone, userId, success }) => {
  const payload = { phone, userId, success }
  const script = `
    const i = ${JSON.stringify(payload)};
    db.login_history.insertOne({ phone: i.phone, userId: i.userId || null,
      success: i.success, createdAt: new Date() });
    print(JSON.stringify({ ok: true }));
  `
  await runMongoScript(script)
}

// ─── Delete account ───────────────────────────────────────────────────────────
const deleteAccount = async (req, res) => {
  const body  = await readBody(req)
  const phone = normalizePhone(body.phone)

  if (!phone) {
    sendJson(res, 400, { message: "Phone is required." }); return
  }

  const script = `
    const phone = ${JSON.stringify(phone)};
    const user  = db.users.findOne({ phone });
    if (!user) {
      print(JSON.stringify({ ok: false, message: "Account not found." }));
    } else {
      db.users.deleteOne({ phone });
      db.login_history.deleteMany({ phone });
      db.otps.deleteMany({ phone });
      db.reset_tokens.deleteMany({ phone });
      db.carts.deleteOne({ phone });
      print(JSON.stringify({ ok: true }));
    }
  `
  const result = await runMongoScript(script)
  if (!result.ok) { sendJson(res, 404, { message: result.message }); return }
  sendJson(res, 200, { message: "Account deleted successfully." })
}

// ─── Cart ─────────────────────────────────────────────────────────────────────
const getCart = async (req, res) => {
  const url   = new URL(req.url, `http://${req.headers.host}`)
  const phone = normalizePhone(url.searchParams.get("phone") || "")

  if (!phone) { sendJson(res, 400, { message: "Phone is required." }); return }

  const script = `
    const doc = db.carts.findOne({ phone: ${JSON.stringify(phone)} });
    if (!doc) {
      print(JSON.stringify({ ok: true, cart: {} }));
    } else {
      print(JSON.stringify({ ok: true, cart: doc.cart || {} }));
    }
  `
  const result = await runMongoScript(script)
  sendJson(res, 200, { cart: result.cart || {} })
}

const saveCart = async (req, res) => {
  const body  = await readBody(req)
  const phone = normalizePhone(body.phone)
  const cart  = body.cart  || {}
  const items = body.items || []   // rich product details for Compass readability

  if (!phone) { sendJson(res, 400, { message: "Phone is required." }); return }

  const payload = { phone, cart, items }
  const script = `
    const i = ${JSON.stringify(payload)};
    db.carts.updateOne(
      { phone: i.phone },
      { $set: { phone: i.phone, cart: i.cart, items: i.items, updatedAt: new Date() } },
      { upsert: true }
    );
    print(JSON.stringify({ ok: true }));
  `
  await runMongoScript(script)
  sendJson(res, 200, { message: "Cart saved." })
}

// ─── Orders ─────────────────────────────────────────────────────────────────────
const placeOrder = async (req, res) => {
  const body    = await readBody(req)
  const phone   = normalizePhone(body.phone)
  const items   = body.items   || []
  const address = body.deliveryAddress || {}
  const method  = body.paymentMethod   || "cod"
  const subtotal    = body.subtotal    || 0
  const deliveryFee = body.deliveryFee || 0
  const total       = body.total       || 0

  if (!phone || items.length === 0) {
    sendJson(res, 400, { message: "Invalid order data. Cart is empty or phone missing." }); return
  }

  const orderId = randomBytes(4).toString("hex").toUpperCase()
  const payload = { phone, orderId, items, address, method, subtotal, deliveryFee, total, status: "confirmed" }

  const script = `
    const i = ${JSON.stringify(payload)};
    db.orders.insertOne({
      phone:           i.phone,
      orderId:         i.orderId,
      items:           i.items,
      deliveryAddress: i.address,
      paymentMethod:   i.method,
      subtotal:        i.subtotal,
      deliveryFee:     i.deliveryFee,
      total:           i.total,
      status:          i.status,
      createdAt:       new Date()
    });
    db.carts.updateOne(
      { phone: i.phone },
      { \$set: { cart: {}, items: [], updatedAt: new Date() } }
    );
    print(JSON.stringify({ ok: true, orderId: i.orderId }));
  `
  const result = await runMongoScript(script)
  if (!result.ok) { sendJson(res, 500, { message: "Failed to place order." }); return }
  sendJson(res, 201, { message: "Order placed successfully!", orderId: result.orderId })
}

// ─── Settings ──────────────────────────────────────────────────────────────────
const getSettings = async (req, res) => {
  const script = `
    // Auto-seed delivery_fee if this is the first time
    db.settings.updateOne(
      { key: "delivery_fee" },
      { \\$setOnInsert: { key: "delivery_fee", value: 40, createdAt: new Date() } },
      { upsert: true }
    );
    const docs = db.settings.find({}).toArray();
    const out  = {};
    docs.forEach(function(d) { out[d.key] = d.value; });
    print(JSON.stringify({ ok: true, settings: out }));
  `
  const result = await runMongoScript(script)
  sendJson(res, 200, { settings: result.settings || {} })
}

// ─── Order History ─────────────────────────────────────────────────────────────
const getOrders = async (req, res) => {
  const url   = new URL(req.url, `http://${req.headers.host}`)
  const phone = normalizePhone(url.searchParams.get("phone") || "")

  if (!phone) { sendJson(res, 400, { message: "Phone is required." }); return }

  const script = `
    const rows = db.orders.find({ phone: ${JSON.stringify(phone)} }).sort({ createdAt: -1 }).toArray();
    const out = rows.map(function(o) {
      return {
        orderId:         o.orderId,
        items:           o.items,
        deliveryAddress: o.deliveryAddress,
        paymentMethod:   o.paymentMethod,
        subtotal:        o.subtotal,
        deliveryFee:     o.deliveryFee,
        total:           o.total,
        status:          o.status,
        createdAt:       o.createdAt ? o.createdAt.toISOString() : ""
      };
    });
    print(JSON.stringify({ ok: true, orders: out }));
  `
  const result = await runMongoScript(script)
  sendJson(res, 200, { orders: result.orders || [] })
}

// ─── Profile Update ────────────────────────────────────────────────────────────
const updateProfile = async (req, res) => {
  const body  = await readBody(req)
  const phone = normalizePhone(body.phone)
  const name  = (body.name  || "").trim()
  const email = (body.email || "").trim().toLowerCase()

  if (!phone) { sendJson(res, 400, { message: "Phone is required." }); return }
  if (!name)  { sendJson(res, 400, { message: "Name cannot be empty." }); return }

  const payload = { phone, name, email }
  const script = `
    const i = ${JSON.stringify(payload)};
    const r = db.users.updateOne(
      { phone: i.phone },
      { \\$set: { name: i.name, email: i.email, updatedAt: new Date() } }
    );
    if (r.matchedCount === 0) {
      print(JSON.stringify({ ok: false, message: "User not found." }));
    } else {
      print(JSON.stringify({ ok: true }));
    }
  `
  const result = await runMongoScript(script)
  if (!result.ok) { sendJson(res, 404, { message: result.message || "User not found." }); return }
  sendJson(res, 200, { message: "Profile updated successfully." })
}

// ─── HTTP Server ──────────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders); res.end(); return
    }
    const url = new URL(req.url, `http://${req.headers.host}`)
    const path = url.pathname

    // Health
    if (req.method === "GET"  && path === "/api/health")                    { sendJson(res, 200, { message: "API server is running." }); return }

    // Auth
    if (req.method === "POST" && path === "/api/signup")                    { await signup(req, res); return }
    if (req.method === "POST" && path === "/api/login/initiate")            { await loginInitiate(req, res); return }
    if (req.method === "POST" && path === "/api/login/verify")              { await loginVerify(req, res); return }

    // Forgot / reset password
    if (req.method === "POST" && path === "/api/forgot-password/send-otp")  { await forgotPasswordSendOtp(req, res); return }
    if (req.method === "POST" && path === "/api/forgot-password/verify-otp"){ await forgotPasswordVerifyOtp(req, res); return }
    if (req.method === "POST" && path === "/api/reset-password")            { await resetPassword(req, res); return }

    // Products
    if (req.method === "GET"  && path === "/api/products") {
      const script = `
        const products = db.products.find({}).toArray();
        print(JSON.stringify({ data: products }));
      `
      try {
        const result = await runMongoScript(script, { maxBuffer: 200 * 1024 * 1024, timeout: 60000 })
        sendJson(res, 200, result.data)
      } catch {
        sendJson(res, 500, { message: "Error fetching products from database." })
      }
      return
    }

    // Account
    if (req.method === "DELETE" && path === "/api/account")                 { await deleteAccount(req, res); return }

    // Cart
    if (req.method === "GET"   && path === "/api/cart")                     { await getCart(req, res); return }
    if (req.method === "POST"  && path === "/api/cart")                     { await saveCart(req, res); return }

    // Orders
    if (req.method === "POST"  && path === "/api/orders")                   { await placeOrder(req, res); return }
    if (req.method === "GET"   && path === "/api/orders")                   { await getOrders(req, res); return }

    // Settings (delivery fee, etc.)
    if (req.method === "GET"   && path === "/api/settings")                  { await getSettings(req, res); return }

    // Profile
    if (req.method === "PUT"   && path === "/api/profile")                  { await updateProfile(req, res); return }

    sendJson(res, 404, { message: "Route not found." })
  } catch (err) {
    sendJson(res, 500, { message: err.message || "Server error. Please try again." })
  }
})

server.listen(PORT, HOST, () => {
  const uriHash = createHash("sha256").update(MONGODB_URI).digest("hex").slice(0, 8)
  console.log(`API server running at http://${HOST}:${PORT}`)
  console.log(`MongoDB URI configured. Reference: ${uriHash}`)
  console.log(`Email sender configured: ${EMAIL_USER}`)
})
