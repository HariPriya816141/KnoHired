const jwt = require("jsonwebtoken");
const User = require("../models/userModel");
const { COOKIE_NAME, clearAuthCookie } = require("../utils/authCookie");

module.exports = async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[COOKIE_NAME];
    if (!token) return res.status(401).json({ success: false, message: "Please log in to continue." });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub);
    if (!user) return res.status(401).json({ success: false, message: "Your session is no longer valid. Please log in again." });
    if ((payload.ver ?? 0) !== (user.tokenVersion || 0)) return res.status(401).json({ success: false, message: "Your session is no longer valid. Please log in again." });
    const isLegacyAccount = user.verificationStatus === "legacy";
    const isVerifiedAccount = user.verificationStatus === "verified" && user.emailVerified === true;
    if (!isLegacyAccount && !isVerifiedAccount) {
      clearAuthCookie(res);
      return res.status(403).json({
        success: false,
        code: "EMAIL_VERIFICATION_REQUIRED",
        message: "Verify your email before accessing your workspace.",
      });
    }
    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: "Your session has expired. Please log in again." });
  }
};
