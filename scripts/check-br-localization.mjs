import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, relative, sep } from "node:path";
import {
  DEFAULT_LOCALE,
  formatBrCount,
  formatBrUtcTimestamp,
} from "../src/lib/locale.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const inventoryOnly = process.argv.includes("--inventory-only");

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(dir, entry.name);
      return entry.isDirectory() ? walk(path) : entry.isFile() ? [path] : [];
    }),
  );
  return nested.flat();
}

function reviewInventory(markdown, paths) {
  const rows = new Map();
  for (const match of markdown.matchAll(
    /^\| `(src\/[^\x60]+)` \| (.+?) \|/gm,
  )) {
    const [, path, status] = match;
    assert(!rows.has(path), `Duplicate inventory path: ${path}`);
    rows.set(path, status);
  }
  assert(rows.size > 0, "Localization inventory is empty");
  const known = new Set(paths);
  const stale = [...rows.keys()].filter((path) => !known.has(path));
  const absent = paths.filter((path) => !rows.has(path));
  assert.equal(stale.length, 0, `Stale inventory paths: ${stale.join(", ")}`);
  assert.equal(absent.length, 0, `Unlisted source paths: ${absent.join(", ")}`);
  return [...rows].filter(
    ([, status]) =>
      !/^(?:Reviewed —|Intentional technical exception:|Intentional historical exception:)/.test(
        status,
      ),
  );
}

function checkLayout(source) {
  assert.equal(DEFAULT_LOCALE, "pt-BR");
  assert.match(source, /<html\b[^>]*\blang=\{DEFAULT_LOCALE\}/);
  assert.match(
    source,
    /import\s*\{\s*DEFAULT_LOCALE\s*\}\s*from\s*["']@\/lib\/locale["']/,
  );
}

function checkFixtures() {
  assert.equal(formatBrCount(1234, "campo", "campos"), "1.234 campos");
  assert.equal(formatBrCount(1, "signatário", "signatários"), "1 signatário");
  assert.match(
    formatBrUtcTimestamp(Date.UTC(2027, 0, 15, 8) / 1000),
    /^15 de janeiro de 2027.*08:00 UTC$/,
  );
}

// Negative controls: these must fail, rather than simply scanning for English.
assert.throws(() => checkLayout('<html lang="en-US">'));
assert.throws(() =>
  reviewInventory("| `src/app/a.tsx` | Reviewed — fixture |", [
    "src/app/b.tsx",
  ]),
);
assert.equal(
  reviewInventory("| `src/app/a.tsx` | Pending source review |", [
    "src/app/a.tsx",
  ]).length,
  1,
);

const files = (
  await Promise.all(
    ["app", "components", "lib"].map((name) => walk(join(root, "src", name))),
  )
)
  .flat()
  .map((path) => relative(root, path).split(sep).join("/"))
  .filter(
    (path) => /\.tsx?$/.test(path) && !/\.(?:test|dbtest)\.tsx?$/.test(path),
  )
  .sort();
const inventory = await readFile(
  join(root, "plans/locale-inventory.md"),
  "utf8",
);
const open = reviewInventory(inventory, files);
checkLayout(await readFile(join(root, "src/app/layout.tsx"), "utf8"));
checkFixtures();

console.log(
  `BR_LOCALIZATION_INVENTORY_OK (${files.length} files; ${open.length} unresolved reviews)`,
);
if (open.length) {
  console.error(
    "Localization acceptance remains open; complete the line-level inventory and documented exceptions.",
  );
  for (const [path] of open) console.error(path);
  if (!inventoryOnly) process.exitCode = 1;
} else if (!inventoryOnly) {
  console.log("BR_LOCALIZATION_OK");
}
