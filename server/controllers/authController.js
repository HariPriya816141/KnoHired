const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/userModel");
const { validatePassword } = require("../utils/passwordPolicy");
const { createSecureToken, hashToken } = require("../utils/secureToken");
const { sendVerificationEmail } = require("../services/emailService");
const { COOKIE_NAME, setAuthCookie, clearAuthCookie } = require("../utils/authCookie");

const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const EMAIL_RESEND_COOLDOWN_MS = 60 * 1000;
const createToken = (userId, tokenVersion = 0) => jwt.sign({ sub: userId, ver: tokenVersion }, process.env.JWT_SECRET, { expiresIn: "7d" });
const publicUser = user => ({
  id: user._id,
  name: user.name,
  email: user.email,
  emailVerified: Boolean(user.emailVerified),
  verificationStatus: user.verificationStatus || "legacy",
});

function genericVerificationResponse(res) {
  return res.json({ success: true, message: "If the account needs verification, we'll attempt to send a link." });
}

function logEmailFailure(action, error) {
  // Error messages can contain addresses, URLs, or provider details. Never log token material.
  console.error(`${action} email could not be sent.`, error?.name || "unknown error");
}

async function deliverVerificationEmail(user, token) {
  try {
    await sendVerificationEmail({ to: user.email, name: user.name, token });
    return true;
  } catch (error) {
    logEmailFailure("Verification", error);
    return false;
  }
}

const signup = async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (name.length < 2 || name.length > 60) return res.status(400).json({ success: false, message: "Name must be between 2 and 60 characters." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ success: false, message: "Enter a valid email address." });
    const passwordError = validatePassword(password);
    if (passwordError) return res.status(400).json({ success: false, message: passwordError });

    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(409).json({ success: false, message: "An account with this email already exists." });

    const { token, tokenHash } = createSecureToken();
    const user = await User.create({
      name,
      email,
      passwordHash: await bcrypt.hash(password, 12),
      emailVerified: false,
      verificationStatus: "pending",
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS),
      emailVerificationLastSentAt: new Date(),
    });
    const emailRequestAccepted = await deliverVerificationEmail(user, token);

    return res.status(201).json({
      success: true,
      verificationPending: true,
      emailRequestAccepted,
      message: emailRequestAccepted
        ? "Your account is created. If email delivery is configured, check for a verification link; development links appear in the backend preview."
        : "Your account is created, but the email could not be sent. Try resending when email service is available.",
      user: publicUser(user),
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: "An account with this email already exists." });
    console.error("Signup failed:", error?.name || "unknown error");
    return res.status(500).json({ success: false, message: "Unable to create your account right now." });
  }
};

const login = async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!email || !password) return res.status(400).json({ success: false, message: "Email and password are required." });

    const user = await User.findOne({ email }).select("+passwordHash");
    const validPassword = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!validPassword) return res.status(401).json({ success: false, message: "Invalid email or password." });
    const isLegacyAccount = user.verificationStatus === "legacy";
    const isVerifiedAccount = user.verificationStatus === "verified" && user.emailVerified === true;
    if (!isLegacyAccount && !isVerifiedAccount) {
      return res.status(403).json({
        success: false,
        code: "EMAIL_VERIFICATION_REQUIRED",
        message: "Verify your email before signing in. You can request a new verification link.",
      });
    }

    setAuthCookie(res, createToken(user._id.toString(), user.tokenVersion));
    return res.json({ success: true, user: publicUser(user) });
  } catch (error) {
    console.error("Login failed:", error?.name || "unknown error");
    return res.status(500).json({ success: false, message: "Unable to log in right now." });
  }
};

const resendVerification = async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return genericVerificationResponse(res);

    const now = Date.now();
    const { token, tokenHash } = createSecureToken();
    const user = await User.findOneAndUpdate(
      {
        email,
        $and: [
          { $or: [{ emailVerified: false }, { emailVerified: { $exists: false } }] },
          { $or: [{ verificationStatus: { $in: ["legacy", "pending"] } }, { verificationStatus: { $exists: false } }] },
          {
            $or: [
              { emailVerificationLastSentAt: { $exists: false } },
              { emailVerificationLastSentAt: null },
              { emailVerificationLastSentAt: { $lte: new Date(now - EMAIL_RESEND_COOLDOWN_MS) } },
            ],
          },
        ],
      },
      {
        $set: {
          emailVerificationTokenHash: tokenHash,
          emailVerificationExpiresAt: new Date(now + VERIFICATION_TOKEN_TTL_MS),
          emailVerificationLastSentAt: new Date(now),
        },
      },
      { returnDocument: "after", runValidators: true }
    );
    if (!user) return genericVerificationResponse(res);
    await deliverVerificationEmail(user, token);
    return genericVerificationResponse(res);
  } catch (error) {
    console.error("Verification resend failed:", error?.name || "unknown error");
    return genericVerificationResponse(res);
  }
};

const verifyEmail = async (req, res) => {
  try {
    const token = req.body?.token;
    if (typeof token !== "string" || token.length < 32 || token.length > 128) {
      return res.status(400).json({ success: false, message: "This verification link is invalid or expired." });
    }
    const user = await User.findOneAndUpdate(
      {
        emailVerificationTokenHash: hashToken(token),
        emailVerificationExpiresAt: { $gt: new Date() },
        $and: [
          { $or: [{ emailVerified: false }, { emailVerified: { $exists: false } }] },
          { $or: [{ verificationStatus: { $in: ["legacy", "pending"] } }, { verificationStatus: { $exists: false } }] },
        ],
      },
      {
        $set: { emailVerified: true, verificationStatus: "verified" },
        $unset: { emailVerificationTokenHash: 1, emailVerificationExpiresAt: 1 },
      },
      { returnDocument: "after", runValidators: true }
    );
    if (!user) return res.status(400).json({ success: false, message: "This verification link is invalid or expired." });
    return res.json({ success: true, user: publicUser(user), message: "Your email is verified. You can now sign in." });
  } catch (error) {
    console.error("Email verification failed:", error?.name || "unknown error");
    return res.status(500).json({ success: false, message: "Unable to verify this email right now." });
  }
};

const me = async (req, res) => res.json({ success: true, user: publicUser(req.user) });

const logout = async (req, res) => {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) {
    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      clearAuthCookie(res);
      return res.json({ success: true, message: "Logged out successfully." });
    }

    try {
      const user = await User.findById(payload.sub);
      if (user) {
        user.tokenVersion = (user.tokenVersion || 0) + 1;
        await user.save();
      }
    } catch (error) {
      clearAuthCookie(res);
      console.error("Logout failed:", error?.name || "unknown error");
      return res.status(500).json({ success: false, message: "Unable to end your session right now." });
    }
  }

  clearAuthCookie(res);
  return res.json({ success: true, message: "Logged out successfully." });
};

module.exports = { signup, login, resendVerification, verifyEmail, me, logout };
