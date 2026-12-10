const { spawnSync } = require("node:child_process");
const path = require("node:path");

module.exports = async function beforePack() {
  const script = path.join(__dirname, "pack-standalone.mjs");
  const result = spawnSync(process.execPath, [script], { cwd: path.resolve(__dirname, "../../.."), stdio: "inherit" });
  if (result.status !== 0) throw new Error("pack-standalone failed");
};
