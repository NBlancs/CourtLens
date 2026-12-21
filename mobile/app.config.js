const projectId = process.env.EAS_PROJECT_ID;
const cert = process.env.COURTLENS_CERT;
if (projectId && !cert)
  throw Error("Set COURTLENS_CERT to the public update certificate");
module.exports = {
  name: "CourtLens",
  slug: "courtlens",
  version: "1.1.0",
  orientation: "portrait",
  userInterfaceStyle: "dark",
  backgroundColor: "#0A0C09",
  android: { package: "com.courtlens.mobile", versionCode: 2 },
  ios: { bundleIdentifier: "com.courtlens.mobile" },
  runtimeVersion: { policy: "fingerprint" },
  updates: projectId
    ? {
        url: "https://u.expo.dev/" + projectId,
        checkAutomatically: "NEVER",
        codeSigningCertificate: cert,
        codeSigningMetadata: { keyid: "main", alg: "rsa-v1_5-sha256" },
      }
    : { enabled: false },
  extra: { eas: { projectId } },
};
