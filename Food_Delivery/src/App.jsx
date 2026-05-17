import "./index.css"
import { Routes, Route } from "react-router-dom"
import SignUp           from "./Components/SignUp"
import Login            from "./Components/Login"
import Home             from "./Components/Home"
import VerifyLoginOtp   from "./Components/VerifyLoginOtp"
import ForgotPassword   from "./Components/ForgotPassword"
import VerifyResetOtp   from "./Components/VerifyResetOtp"
import ResetPassword    from "./Components/ResetPassword"
import Checkout         from "./Components/Checkout"
import OrderSuccess     from "./Components/OrderSuccess"
import OrderHistory     from "./Components/OrderHistory"
import EditProfile      from "./Components/EditProfile"

function App() {
  return (
    <Routes>
      <Route path="/"                  element={<SignUp />} />
      <Route path="/login"             element={<Login />} />
      <Route path="/verify-login-otp"  element={<VerifyLoginOtp />} />
      <Route path="/forgot-password"   element={<ForgotPassword />} />
      <Route path="/verify-reset-otp"  element={<VerifyResetOtp />} />
      <Route path="/reset-password"    element={<ResetPassword />} />
      <Route path="/home"              element={<Home />} />
      <Route path="/checkout"          element={<Checkout />} />
      <Route path="/order-success"     element={<OrderSuccess />} />
      <Route path="/orders"            element={<OrderHistory />} />
      <Route path="/edit-profile"      element={<EditProfile />} />
    </Routes>
  )
}

export default App
