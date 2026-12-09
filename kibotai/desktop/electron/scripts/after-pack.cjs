const fs = require("node:fs");
const path = require("node:path");
const asar = require("@electron/asar");

/** electron-builder omits schema.sql from the asar when it is also an extraResource. */
exports.default = async function afterPack(context) {
  const asarPath = path.join(context.appOutDir, "resources", "app.asar");
  const tmp = path.join(context.appOutDir, "resources", ".asar-fix");
  asar.extractAll(asarPath, tmp);
  const root = path.join(__dirname, "..");
  for (const name of ["schema.sql", "migrate-sqlite.mjs", "prepare-data.mjs"]) {
    fs.copyFileSync(path.join(root, name), path.join(tmp, name));
  }
  fs.rmSync(asarPath, { force: true });
  await asar.createPackage(tmp, asarPath);
  fs.rmSync(tmp, { recursive: true, force: true });
};
