import fs from "node:fs";

const source = fs.readFileSync("astro-engine/aspect-events.js", "utf8")
  .replace("export function findExactAspectEvents", "function findExactAspectEvents");
const output = "/* Generated from aspect-events.js by scripts/build-aspect-events-browser.mjs. */\\n" +
  "(function(global){\\n" + source +
  "\\n global.AstroAspectEvents=Object.freeze({findExactAspectEvents});\\n})(globalThis);\\n";
fs.writeFileSync("astro-engine/aspect-events-browser.js", output);
