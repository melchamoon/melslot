const { loadImage } = require("@napi-rs/canvas");
const nodePath = require("node:path");
const { c, edge } = require("./screen.cjs");

let scene;
function episode() {
  c.drawImage(scene, 0, 0, 960, 540);
  edge(0.34, 0.71, "#120920");
}
episode.load = async (i) => {
  const name = (i + 1).toString().padStart(4, "0") + ".png";
  scene = await loadImage(nodePath.join(__dirname, "frames/highfive", name));
};
module.exports = episode;
