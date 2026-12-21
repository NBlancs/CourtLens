const test = require("node:test");
const assert = require("node:assert/strict");
const { apiBase } = require("../src/api");

test("local default and hosted HTTPS origin", () => {
  assert.equal(apiBase(""), "http://127.0.0.1:8765");
  assert.equal(apiBase("https://courtlens.vercel.app/"), "https://courtlens.vercel.app");
  for (const url of ["http://example.org", "https://user:pass@example.org", "https://example.org?secret", "invalid"]) {
    assert.throws(() => apiBase(url));
  }
});
