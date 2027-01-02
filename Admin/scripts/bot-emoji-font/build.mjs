/**
 * Makes src/assets/fonts/devflow-bots.woff2, the colour font that shows our emoji in running
 * text and text boxes, from src/components/botEmoji/collection.ts.
 *
 *   pip install fonttools brotli
 *   node scripts/bot-emoji-font/build.mjs        (PYTHON=… to choose the python)
 *
 * Only needed after the collection changes; the font is kept in the repository.
 */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));
const admin = join(here, "../..");

const { outputFiles } = await build({
  entryPoints: [join(admin, "src/components/botEmoji/collection.ts")],
  bundle: true,
  format: "esm",
  write: false,
});
const { BOT_EMOJI } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString("base64")}`);

const circle = (x, y, r) => `M${x - r} ${y}A${r} ${r} 0 1 1 ${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}Z`;
const lights = ({ lights: rows, x, y, gap }) => {
  const d = rows
    .flatMap((row, r) =>
      Array.from(row).map((dot, c) =>
        dot === "#" ? circle(x + (c - (row.length - 1) / 2) * gap, y + (r - (rows.length - 1) / 2) * gap, gap * 0.46) : ""
      )
    )
    .join("");
  return d ? [{ d, fill: "#ffffff" }] : [];
};

const input = BOT_EMOJI.map(emoji => ({
  char: emoji.char,
  name: emoji.name,
  layers: [...emoji.back, ...lights(emoji), ...emoji.front],
}));
const { status } = spawnSync(
  process.env.PYTHON || "python3",
  [join(here, "font.py"), join(admin, "src/assets/fonts/devflow-bots.woff2")],
  { input: JSON.stringify(input), stdio: ["pipe", "inherit", "inherit"] }
);
process.exit(status ?? 1);
