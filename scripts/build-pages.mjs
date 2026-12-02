import { spawnSync } from "node:child_process";
import { copyFile, readdir } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const next = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const build = spawnSync(process.execPath, [next, "build", "--webpack"], {
  env: { ...process.env, CF_PAGES: "1" },
  stdio: "inherit",
});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

if (process.platform === "win32") {
  // Next 16.3.3 exports nested segment files with Windows separators. The
  // browser requests the same dotted filenames it uses for Linux exports.
  for (const entry of await readdir("out", { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".txt")) continue;
    const source = join(entry.parentPath, entry.name);
    const parts = relative("out", source).split(sep);
    const segmentStart = parts.findIndex(part => part.startsWith("__next."));
    if (segmentStart < 0 || segmentStart === parts.length - 1) continue;
    const segmentRoot = join("out", ...parts.slice(0, segmentStart), parts[segmentStart]);
    await copyFile(source, join(dirname(segmentRoot), parts.slice(segmentStart).join(".")));
  }
}
