import { copyFileSync } from "node:fs";

copyFileSync(
  new URL("../../../public/brand-logo.png", import.meta.url),
  new URL("../build/icon.png", import.meta.url),
);
