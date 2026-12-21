function apiBase(value) {
  const url = (value || "").trim().replace(/\/$/, "");
  if (!url) return "http://127.0.0.1:8765";
  if (!/^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(url)) {
    throw new Error("Use an HTTPS API origin without a path or credentials");
  }
  return url;
}

module.exports = { apiBase };
