import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import PublicOnlyRoute from "./components/auth/PublicOnlyRoute";
import AppLayout from "./layouts/AppLayout";
import Hub from "./pages/Hub/Hub";
import Capture from "./pages/Capture/Capture";
import Vault from "./pages/Vault/Vault";
import Coach from "./pages/Coach/Coach";
import Arena from "./pages/Arena/Arena";
import Journey from "./pages/Journey/Journey";
import Login from "./pages/Login/Login";
import Signup from "./pages/Signup/Signup";
import EmailVerificationPending from "./pages/EmailVerificationPending/EmailVerificationPending";
import VerifyEmail from "./pages/VerifyEmail/VerifyEmail";
import ForgotPassword from "./pages/ForgotPassword/ForgotPassword";
import ResetPassword from "./pages/ResetPassword/ResetPassword";

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/verify-email/pending" element={<EmailVerificationPending />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/" element={<Hub />} />
              <Route path="/capture" element={<Capture />} />
              <Route path="/vault" element={<Vault />} />
              <Route path="/coach" element={<Coach />} />
              <Route path="/arena" element={<Arena />} />
              <Route path="/journey" element={<Journey />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
