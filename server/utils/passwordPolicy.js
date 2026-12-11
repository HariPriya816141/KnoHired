function validatePassword(password) {
  if (typeof password !== "string") return "Password is required.";
  if (password.length < 10 || Buffer.byteLength(password, "utf8") > 72) {
    return "Password must be between 10 and 72 characters.";
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must include uppercase, lowercase and numeric characters.";
  }
  return null;
}

module.exports = { validatePassword };
