const fs = require("node:fs");
const path = require("node:path");
const {
  AndroidConfig,
  withAndroidColors,
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require("expo/config-plugins");

const { colors } = require("../src/theme");

const KOTLIN_FILES = [
  "CourtLensApkStore.kt",
  "CourtLensApkInstallReceiver.kt",
  "CourtLensUpdaterModule.kt",
  "CourtLensUpdaterPackage.kt",
];

function ensurePermission(manifest, permissionName) {
  const list = manifest["uses-permission"] || [];
  const exists = list.some(
    (item) => item?.$?.["android:name"] === permissionName,
  );
  if (!exists) {
    list.push({ $: { "android:name": permissionName } });
  }
  manifest["uses-permission"] = list;
}

function ensureReceiver(app, receiverObj) {
  const list = app.receiver || [];
  const name = receiverObj.$["android:name"];
  const exists = list.some((item) => item?.$?.["android:name"] === name);
  if (!exists) {
    list.push(receiverObj);
  }
  app.receiver = list;
}

const withInAppUpdater = (config) => {
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    ensurePermission(manifest, "android.permission.REQUEST_INSTALL_PACKAGES");

    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    ensureReceiver(app, {
      $: {
        "android:name": ".CourtLensApkInstallReceiver",
        "android:exported": "false",
      },
    });
    ensureReceiver(app, {
      $: {
        "android:name": ".CourtLensUpdateCompletedReceiver",
        "android:exported": "false",
      },
      "intent-filter": [
        {
          action: [
            { $: { "android:name": "android.intent.action.MY_PACKAGE_REPLACED" } },
          ],
        },
      ],
    });
    return cfg;
  });

  config = withAndroidColors(config, (cfg) => {
    cfg.modResults = AndroidConfig.Colors.assignColorValue(cfg.modResults, {
      name: "colorPrimary",
      value: colors.accent,
    });
    return cfg;
  });

  config = withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes("CourtLensUpdaterPackage")) {
      const marker = "PackageList(this).packages.apply {";
      if (contents.includes(marker)) {
        contents = contents.replace(
          marker,
          `${marker}\n              add(CourtLensUpdaterPackage())`,
        );
      }
      cfg.modResults.contents = contents;
    }
    return cfg;
  });

  config = withDangerousMod(config, [
    "android",
    async (cfg) => {
      const srcDir = path.join(__dirname, "android");
      const dstDir = path.join(
        cfg.modRequest.platformProjectRoot,
        "app/src/main/java/com/courtlens/mobile",
      );
      fs.mkdirSync(dstDir, { recursive: true });
      for (const file of KOTLIN_FILES) {
        fs.copyFileSync(path.join(srcDir, file), path.join(dstDir, file));
      }
      return cfg;
    },
  ]);

  return config;
};

module.exports = withInAppUpdater;
