const RENDER_PROXY_HOPS = 1;

function configureProxyTrust(app, env = process.env) {
  // Render appends the verified visitor IP to X-Forwarded-For; trust only that ingress hop.
  const trustedHops = env.RENDER === "true" ? RENDER_PROXY_HOPS : false;
  app.set("trust proxy", trustedHops);
  return trustedHops;
}

module.exports = { configureProxyTrust, RENDER_PROXY_HOPS };
