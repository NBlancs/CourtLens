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
module.exports = { check, install };
