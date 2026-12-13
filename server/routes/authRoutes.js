const express = require("express");
const rateLimit = require("express-rate-limit");
const { signup, login, resendVerification, verifyEmail, me, logout } = require("../controllers/authController");
const { forgotPassword, resetPassword } = require("../controllers/passwordRecoveryController");
const requireAuth = require("../middleware/requireAuth");

const router = express.Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, message: { success: false, message: "Too many authentication attempts. Please try again later." } });
const resendLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: "draft-8", legacyHeaders: false, message: { success: false, message: "Too many requests. Please try again later." } });
const verifyLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false, message: { success: false, message: "Too many requests. Please try again later." } });
const recoveryLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: "draft-8", legacyHeaders: false, message: { success: false, message: "If an account matches that email, we'll attempt to send a password reset link." } });
const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, message: { success: false, message: "Too many requests. Please try again later." } });

router.post("/signup", authLimiter, signup);
router.post("/login", authLimiter, login);
router.post("/verify-email", verifyLimiter, verifyEmail);
router.post("/resend-verification", resendLimiter, resendVerification);
router.post("/forgot-password", recoveryLimiter, forgotPassword);
router.post("/reset-password", resetLimiter, resetPassword);
router.get("/me", requireAuth, me);
router.post("/logout", logout);

module.exports = router;
