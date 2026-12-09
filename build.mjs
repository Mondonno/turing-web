import { readFileSync, writeFileSync } from "node:fs";
const read = (file) =>
  readFileSync(new URL("./src/" + file, import.meta.url), "utf8");
const machineAPI =
  "chars,key,makeRun,normalize,parseFile,defaultMachine,serialize,exportMt";
const unwrap = (file, api) =>
  "(()=>{\n" + read(file).replace(/^export /gm, "") + "\nreturn {" + api +
  "};\n})()";
const script = '(()=>{\n"use strict";\nconst {' + machineAPI + "}=" +
  unwrap("machine.mjs", machineAPI) + ";\n" +
  "const {graphBranches}=" + unwrap("graph.mjs", "graphBranches") + ";\n" +
  read("app.js").replace(/^import\s[\s\S]*?from\s+["'][^"']+["'];\s*$/gm, "") +
  "\n})();";
if (/<\/script\b/i.test(script)) {
  throw new Error("Nieoczekiwany znacznik zamykający script");
}
let html = read("index.html").replace(
  '<link rel="stylesheet" href="terminal.css">',
  () => "<style>\n" + read("terminal.css") + "\n</style>",
)
  .replace(
    '<script src="app.js" type="module"></script>',
    () => "<script>\n" + script + "\n</script>",
  );
writeFileSync(new URL("./index.html", import.meta.url), html);
