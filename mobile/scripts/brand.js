// Compile the approved SVG to the raster formats Expo needs for native builds.
const fs = require("node:fs");
const path = require("node:path");
const { Resvg } = require("@resvg/resvg-js");
const { PNG } = require("pngjs");
const { colors } = require("../src/theme");

const assets = path.join(__dirname, "../assets");
const svg = fs.readFileSync(path.join(assets, "courtlens-logo.svg"), "utf8");
if (!svg.includes(`fill="${colors.accent}"`)) throw Error("Check the logo fill against the theme");

function render(name, size, opaque = false) {
  const inset = (1024 - size) / 2;
  const art = new Resvg(svg, { fitTo: { mode: "width", value: size } }).render();
  const canvas = new PNG({ width: 1024, height: 1024 });
  const mark = PNG.sync.read(art.asPng());
  PNG.bitblt(mark, canvas, 0, 0, size, size, inset, inset);
  // The iOS launcher must be RGB, with no alpha channel.
  const [red, green, blue] = Buffer.from(colors.canvas.slice(1), "hex");
  const options = opaque ? { colorType: 2, bgColor: { red, green, blue } } : {};
  fs.writeFileSync(path.join(assets, `courtlens-${name}.png`), PNG.sync.write(canvas, options));
}

render("mark", 1024);
render("icon", 896, true);
// The drawing occupies 190/224 of its viewBox. Keep it inside Android's 66/108 safe circle.
render("adaptive", 704);
