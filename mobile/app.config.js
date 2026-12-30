const { colors } = require("./src/theme");
const projectId = process.env.EAS_PROJECT_ID;
const cert = process.env.COURTLENS_CERT;
if (projectId && !cert)
  throw Error("Set COURTLENS_CERT to the public update certificate");
module.exports = {
  name: "CourtLens",
  slug: "courtlens",
  version: "2.6.1",
  orientation: "portrait",
  userInterfaceStyle: "dark",
  backgroundColor: colors.canvas,
  primaryColor: colors.accent,
  icon: "./assets/courtlens-icon.png",
  splash: {
    image: "./assets/courtlens-mark.png",
    resizeMode: "contain",
    backgroundColor: colors.canvas,
  },
  web: {
    favicon: "./assets/courtlens-icon.png",
  },
  androidStatusBar: {
    backgroundColor: colors.canvas,
    barStyle: "light-content",
  },
  androidNavigationBar: {
    backgroundColor: colors.canvas,
    barStyle: "light-content",
  },
  plugins: [
    [
      "expo-splash-screen",
      {
        image: "./assets/courtlens-mark.png",
        imageWidth: 144,
        resizeMode: "contain",
        backgroundColor: colors.canvas,
        dark: {
          image: "./assets/courtlens-mark.png",
          backgroundColor: colors.canvas,
        },
      },
    ],
    "./plugins/withInAppUpdater",
  ],
  android: {
    package: "com.courtlens.mobile",
    versionCode: 17,
    adaptiveIcon: {
      foregroundImage: "./assets/courtlens-adaptive.png",
      monochromeImage: "./assets/courtlens-adaptive.png",
      backgroundColor: colors.canvas,
    },
  },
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
