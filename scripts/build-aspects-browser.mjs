import fs from "node:fs";

const source = fs.readFileSync("astro-engine/aspects.js", "utf8")
  .replace("export function aspectMotion", "function aspectMotion")
  .replace("export function supportedAspectDegrees", "function supportedAspectDegrees");
const output = "/* Generated from aspects.js by scripts/build-aspects-browser.mjs. */\n" +
  "(function(global){\n" + source +
  "\n global.AstroAspects=Object.freeze({aspectMotion,supportedAspectDegrees});\n})(globalThis);\n";
fs.writeFileSync("astro-engine/aspects-browser.js", output);
