const APP_VERSION = "1.2.1";
const GITHUB_REPO = "NBlancs/CourtLens";
const RELEASES_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases`;

function parseParts(v) {
  return String(v || "0")
    .trim()
    .replace(/^v/i, "")
    .split("-")[0]
    .split(".")
    .map((n) => parseInt(n, 10) || 0);
}

function compareVersions(a, b) {
  const pa = parseParts(a);
  const pb = parseParts(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function parseGitHubRelease(payload) {
  const tag = String(payload?.tag_name || "").trim();
  const version = tag.replace(/^v/i, "");
  const assets = Array.isArray(payload?.assets) ? payload.assets : [];
  const apk =
    assets.find((a) => String(a?.name || "").toLowerCase().endsWith(".apk")) ||
    null;
  return {
    version,
    title: String(payload?.name || tag || `CourtLens v${version}`).trim(),
    notes: String(payload?.body || "").trim(),
    htmlUrl: String(payload?.html_url || RELEASES_PAGE_URL).trim(),
    apkUrl: apk ? String(apk.browser_download_url || "").trim() : "",
    apkName: apk ? String(apk.name || "").trim() : "",
    apkSize: apk && Number.isFinite(apk.size) ? apk.size : null,
  };
}

async function checkGitHubRelease(
  currentVersion = APP_VERSION,
  fetchImpl = fetch,
) {
  const response = await fetchImpl(RELEASES_API_URL, {
    headers: {
      Accept: "application/vnd.github+json",
      "Cache-Control": "no-cache",
    },
  });
  if (response.status === 404) {
    return {
      status: "up-to-date",
      currentVersion,
      version: currentVersion,
      title: `CourtLens v${currentVersion}`,
      notes: "",
      htmlUrl: RELEASES_PAGE_URL,
      apkUrl: "",
      apkName: "",
      apkSize: null,
    };
  }
  if (!response.ok) {
    throw Error(`GitHub Releases check failed (${response.status})`);
  }
  const payload = await response.json();
  const release = parseGitHubRelease(payload);
  const newer =
    !!release.version && compareVersions(release.version, currentVersion) > 0;
  return {
    status: newer ? "available" : "up-to-date",
    currentVersion,
    ...release,
  };
}

async function check(api) {
  if (!api.isEnabled) return "disabled";
  return (await api.checkForUpdateAsync()).isAvailable
    ? "available"
    : "current";
}
async function install(api) {
  if (!(await api.fetchUpdateAsync()).isNew) throw Error("No new bundle");
  return api.reloadAsync();
}

module.exports = {
  APP_VERSION,
  GITHUB_REPO,
  RELEASES_API_URL,
  RELEASES_PAGE_URL,
  compareVersions,
  parseGitHubRelease,
  checkGitHubRelease,
  check,
  install,
};
