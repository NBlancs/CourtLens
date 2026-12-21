const APP_VERSION = "1.3.2";
const GITHUB_REPO = "NBlancs/CourtLens";
const RELEASES_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const RELEASES_PAGE_URL = `https://github.com/${GITHUB_REPO}/releases`;
const SNOOZE_MS = 24 * 60 * 60 * 1000;
const AUTO_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const MAX_NOTES_CHARS = 12000;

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
  const digestMatch = /^sha256:([a-f0-9]{64})$/i.exec(
    String(apk?.digest || "").trim(),
  );
  return {
    version,
    title: String(payload?.name || tag || `CourtLens v${version}`).trim(),
    notes: String(payload?.body || "").trim().slice(0, MAX_NOTES_CHARS),
    htmlUrl: String(payload?.html_url || RELEASES_PAGE_URL).trim(),
    publishedAt: payload?.published_at ? String(payload.published_at) : null,
    apkUrl: apk ? String(apk.browser_download_url || "").trim() : "",
    apkName: apk ? String(apk.name || "").trim() : "",
    apkSize: apk && Number.isFinite(apk.size) ? apk.size : null,
    apkSha256: digestMatch ? digestMatch[1].toLowerCase() : "",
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
      publishedAt: null,
      apkUrl: "",
      apkName: "",
      apkSize: null,
      apkSha256: "",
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

const INLINE_RE =
  /(\*\*([^*]+)\*\*|__([^_]+)__|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*([^*\s][^*]*)\*)/g;

function parseInline(text) {
  const spans = [];
  let last = 0;
  for (const match of String(text || "").matchAll(INLINE_RE)) {
    const index = match.index ?? 0;
    if (index > last) {
      spans.push({ kind: "text", text: text.slice(last, index) });
    }
    if (match[2] ?? match[3]) {
      spans.push({ kind: "bold", text: match[2] ?? match[3] });
    } else if (match[4]) {
      spans.push({ kind: "code", text: match[4] });
    } else if (match[5] && match[6]) {
      spans.push({ kind: "link", text: match[5], url: match[6] });
    } else {
      spans.push({ kind: "italic", text: match[7] });
    }
    last = index + match[0].length;
  }
  if (last < String(text || "").length) {
    spans.push({ kind: "text", text: text.slice(last) });
  }
  return spans.filter((span) => span.text !== "");
}

function stripHtml(line) {
  return String(line || "").replace(/<\/?[A-Za-z][^>]*>/g, "");
}

function parseReleaseNotes(markdown) {
  if (!markdown) return [];
  const blocks = [];
  let paragraph = [];
  const flush = () => {
    if (paragraph.length) {
      blocks.push({ kind: "paragraph", spans: parseInline(paragraph.join(" ")) });
      paragraph = [];
    }
  };

  for (const rawLine of String(markdown).replace(/\r\n?/g, "\n").split("\n")) {
    const line = stripHtml(rawLine).replace(/\t/g, "  ");
    const trimmed = line.trim();
    if (!trimmed) {
      flush();
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flush();
      blocks.push({ kind: "rule" });
      continue;
    }
    const heading = /^(#{1,6})\s+(.*?)\s*#*$/.exec(trimmed);
    if (heading) {
      flush();
      blocks.push({
        kind: "heading",
        level: Math.min(3, heading[1].length),
        spans: parseInline(heading[2]),
      });
      continue;
    }
    const indent = line.length - line.trimStart().length;
    const depth = Math.min(2, Math.floor(indent / 2));
    const bullet = /^[-*+]\s+(.*)$/.exec(trimmed);
    if (bullet) {
      flush();
      blocks.push({ kind: "bullet", depth, spans: parseInline(bullet[1]) });
      continue;
    }
    const numbered = /^(\d{1,3})[.)]\s+(.*)$/.exec(trimmed);
    if (numbered) {
      flush();
      blocks.push({
        kind: "numbered",
        depth,
        number: numbered[1],
        spans: parseInline(numbered[2]),
      });
      continue;
    }
    const quote = /^>\s?(.*)$/.exec(trimmed);
    if (quote) {
      flush();
      if (quote[1].trim()) {
        blocks.push({ kind: "quote", spans: parseInline(quote[1]) });
      }
      continue;
    }
    paragraph.push(trimmed);
  }
  flush();
  return blocks;
}

function releaseSubtitle(title, version) {
  if (!title) return null;
  let stripped = String(title).trim().replace(/^CourtLens\s+/i, "");
  if (version) {
    for (const prefix of [`v${version}`, `V${version}`, String(version)]) {
      if (stripped.startsWith(prefix)) {
        stripped = stripped.slice(prefix.length).replace(/^\s*[:—–-]?\s*/, "");
        break;
      }
    }
  }
  return stripped || null;
}

function shouldAutoCheck(memory, now = Date.now()) {
  const last = memory?.lastAutoCheckAt;
  if (!Number.isFinite(last)) return true;
  return now - last >= AUTO_CHECK_INTERVAL_MS;
}

function shouldPrompt(state, memory, now = Date.now()) {
  if (!state?.version) return false;
  if (
    state.phase !== "available" &&
    state.phase !== "ready" &&
    state.phase !== "needs-install"
  ) {
    return false;
  }
  if (
    memory?.snoozedVersion === state.version &&
    Number.isFinite(memory?.snoozedUntil) &&
    now < memory.snoozedUntil
  ) {
    return false;
  }
  return true;
}

function whatsNewToShow(memory, currentVersion = APP_VERSION) {
  const wn = memory?.whatsNew;
  if (!wn || !wn.version || !wn.notes) return null;
  if (memory?.seenVersion === currentVersion) return null;
  if (compareVersions(currentVersion, wn.version) < 0) return null;
  return wn;
}

function markSeen(memory, currentVersion = APP_VERSION) {
  const next = { ...(memory || {}), seenVersion: currentVersion };
  if (next.whatsNew && compareVersions(currentVersion, next.whatsNew.version) >= 0) {
    delete next.whatsNew;
  }
  return next;
}

function getNativeUpdater() {
  try {
    const rn = require("react-native");
    if (!rn || rn.Platform?.OS !== "android") return null;
    const mod = rn.NativeModules?.CourtLensUpdater;
    if (!mod?.downloadApk || !mod?.installApk || !mod?.getInfo) return null;
    return {
      getInfo: () => mod.getInfo(),
      downloadApk: (req) => mod.downloadApk(req),
      cancelDownload: () => mod.cancelDownload?.(),
      canInstallApks: () => mod.canInstallApks?.() ?? Promise.resolve(true),
      openInstallPermissionSettings: () =>
        mod.openInstallPermissionSettings?.() ?? Promise.resolve(false),
      installApk: (req) => mod.installApk(req),
      onProgress: (listener) =>
        rn.DeviceEventEmitter.addListener("CourtLensUpdaterProgress", listener),
      onInstallStatus: (listener) =>
        rn.DeviceEventEmitter.addListener(
          "CourtLensUpdaterInstallStatus",
          listener,
        ),
    };
  } catch {
    return null;
  }
}

function createUpdateService(deps = {}) {
  const currentVersion = deps.currentVersion || APP_VERSION;
  const native = deps.native === undefined ? getNativeUpdater() : deps.native;
  const fetchImpl = deps.fetchImpl || ((...args) => fetch(...args));
  const now = deps.now || Date.now;

  let state = {
    phase: "idle",
    currentVersion,
    version: null,
    title: null,
    notes: null,
    percent: null,
    message: null,
    releaseUrl: RELEASES_PAGE_URL,
    kind: null,
    size: null,
    apkUrl: "",
    apkSha256: "",
    reason: null,
    checkedAt: null,
    installing: false,
    nativeSupported: Boolean(native),
  };
  let offer = null;
  let inFlight = null;
  const listeners = new Set();

  const setState = (patch) => {
    state = { ...state, ...patch };
    listeners.forEach((fn) => fn(state));
    return state;
  };

  native?.onInstallStatus?.(({ status, message }) => {
    if (status === "confirming") {
      setState({ installing: true, message: null });
    } else if (status === "failure") {
      setState({
        installing: false,
        message: message || "The update could not be installed. Try again.",
      });
    } else if (status === "cancelled" || status === "success") {
      setState({ installing: false, message: null });
    }
  });

  const runCheck = async (quiet) => {
    const before = state;
    setState({ phase: "checking", message: null });
    try {
      const res = await checkGitHubRelease(currentVersion, fetchImpl);
      const checkedAt = now();
      if (res.status !== "available" || !res.version) {
        offer = null;
        return setState({
          phase: quiet ? "idle" : "up-to-date",
          version: currentVersion,
          title: res.title || `CourtLens v${currentVersion}`,
          notes: res.notes || null,
          percent: null,
          message: null,
          releaseUrl: res.htmlUrl || RELEASES_PAGE_URL,
          kind: null,
          size: res.apkSize ?? null,
          apkUrl: "",
          apkSha256: "",
          reason: null,
          checkedAt,
          installing: false,
        });
      }

      const found = {
        version: res.version,
        title: res.title || `CourtLens v${res.version}`,
        notes: res.notes || null,
        releaseUrl: res.htmlUrl || RELEASES_PAGE_URL,
        size: res.apkSize ?? null,
        apkUrl: res.apkUrl || "",
        apkSha256: res.apkSha256 || "",
        checkedAt,
        reason: null,
        message: null,
        installing: false,
      };

      if (native && res.apkUrl) {
        let info = {};
        try {
          info = await native.getInfo();
        } catch {
          info = {};
        }
        const shaOk =
          !res.apkSha256 ||
          !info.readyApkSha256 ||
          info.readyApkSha256 === res.apkSha256;
        const alreadyReady = info.readyApkVersion === res.version && shaOk;
        offer = found;
        return setState({
          ...found,
          phase: alreadyReady ? "ready" : "available",
          kind: "apk",
          percent: alreadyReady ? 100 : null,
        });
      }

      offer = null;
      return setState({
        ...found,
        phase: "needs-install",
        kind: res.apkUrl ? "apk" : null,
        percent: null,
        reason: res.apkUrl
          ? "Download the latest APK directly from GitHub Releases to install on this device."
          : "View the latest release on GitHub Releases.",
      });
    } catch (e) {
      if (quiet) {
        return setState({
          ...before,
          phase: before.phase === "checking" ? "idle" : before.phase,
        });
      }
      return setState({
        phase: "error",
        message: e?.message || "Could not check GitHub Releases. Try again.",
      });
    }
  };

  const check = ({ quiet = false } = {}) => {
    if (inFlight) return inFlight;
    if (state.phase === "downloading") return Promise.resolve(state);
    inFlight = runCheck(Boolean(quiet)).finally(() => {
      inFlight = null;
    });
    return inFlight;
  };

  const download = async () => {
    if (!native || state.phase !== "available" || !offer?.apkUrl) return state;
    const target = offer;
    setState({ phase: "downloading", percent: 0, message: null });
    const sub = native.onProgress(({ received, total }) => {
      const denom = total > 0 ? total : target.size || 0;
      if (denom > 0 && state.phase === "downloading") {
        setState({
          percent: Math.min(100, Math.floor((received / denom) * 100)),
        });
      }
    });
    try {
      await native.downloadApk({
        url: target.apkUrl,
        version: target.version,
        size: target.size || 0,
        sha256: target.apkSha256 || "",
      });
      return setState({ phase: "ready", percent: 100, message: null });
    } catch (e) {
      if (e?.code === "E_CANCELLED") {
        return setState({ phase: "available", percent: null, message: null });
      }
      return setState({
        phase: "error",
        percent: null,
        message: e?.message || "The update download did not finish. Try again.",
      });
    } finally {
      sub?.remove?.();
    }
  };

  const retry = async () => {
    if (state.phase !== "error") return state;
    if (offer && native && state.kind === "apk") {
      setState({ phase: "available", message: null });
      return download();
    }
    return check({ quiet: false });
  };

  const cancel = () => {
    if (state.phase === "downloading") native?.cancelDownload?.();
  };

  const installApk = async () => {
    if (!native?.installApk || state.phase !== "ready" || !offer) {
      return "failed";
    }
    if (
      native.canInstallApks &&
      !(await native.canInstallApks().catch(() => false))
    ) {
      return "needs-permission";
    }
    try {
      setState({ message: null });
      await native.installApk({
        version: offer.version,
        sha256: offer.apkSha256 || "",
      });
      return "installing";
    } catch (e) {
      const code = e?.code;
      if (code === "E_PERMISSION") return "needs-permission";
      const text =
        e?.message || "Android could not start installing the update.";
      if (code === "E_SIGNER") {
        offer = null;
        setState({
          phase: "needs-install",
          kind: null,
          reason: text,
          message: null,
        });
      } else if (code === "E_VERIFY") {
        setState({ phase: "available", percent: null, message: text });
      } else {
        setState({ message: text });
      }
      return "failed";
    }
  };

  const canInstallApks = async () =>
    (await native?.canInstallApks?.().catch(() => false)) ?? false;

  const openInstallPermissionSettings = async () => {
    await native?.openInstallPermissionSettings?.().catch(() => false);
  };

  return {
    getState: () => state,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    check,
    download,
    retry,
    cancel,
    install: installApk,
    canInstallApks,
    openInstallPermissionSettings,
  };
}

const appUpdater = createUpdateService();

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
  SNOOZE_MS,
  AUTO_CHECK_INTERVAL_MS,
  compareVersions,
  parseGitHubRelease,
  checkGitHubRelease,
  parseInline,
  parseReleaseNotes,
  releaseSubtitle,
  shouldAutoCheck,
  shouldPrompt,
  whatsNewToShow,
  markSeen,
  getNativeUpdater,
  createUpdateService,
  appUpdater,
  check,
  install,
};
