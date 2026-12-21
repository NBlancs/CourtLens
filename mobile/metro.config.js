const { getDefaultConfig } = require("expo/metro-config");
const config = getDefaultConfig(__dirname);
// Allow source-only previews before the native update dependency is installed.
try {
  require.resolve("expo-updates");
} catch (error) {
  if (process.env.EAS_PROJECT_ID) throw error;
  config.resolver.resolveRequest = (context, name, platform) =>
    name === "expo-updates"
      ? { type: "empty" }
      : context.resolveRequest(context, name, platform);
}
module.exports = config;
