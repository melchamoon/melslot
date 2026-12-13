// The duration is fixed by each game's cue sheet. Time is always measured
// from an integer frame to avoid drifting the last embedded percussion hit.
const { spawn, execFileSync } = require("node:child_process");
const events = require("node:events");
const nodePath = require("node:path");
const { mkdirSync } = require("node:fs");
const { W, H, FPS, screen, preload, film } = require("./screen.cjs");
const jobs = {
  episode: [240, 4.05],
  opening: [480, 13.38],
  drum: [60, 0.33],
  guitar: [60, 0.23],
  duo: [60, 1.48],
  session: [96, 2.42],
  wagakki: [116, 2.2],
  live: [102, 2.47],
  encore: [84, 1.46],
  finale: [384, 11.53],
  bonus: [108, 1.52],
  blue: [147, 2.88],
  countdown: [177, 3.69],
  double: [96, 1.785],
  premium: [276, 7.97],
};
const silent = ["-hide_banner", "-v", "error", "-y"];
const paths = (name) => [
  nodePath.join(__dirname, "rendered", name + ".mp4"),
  nodePath.join(__dirname, "rendered", name + ".jpg"),
];
async function write(name) {
  const [frames, poster] = jobs[name];
  const [movie, thumb] = paths(name);
  const drawer = require("./" + name + ".cjs");
  if (drawer.prepare) await drawer.prepare();
  const ff = spawn(
    "ffmpeg",
    [
      ...silent,
      "-f",
      "rawvideo",
      "-vcodec",
      "rawvideo",
      "-s",
      W + "x" + H,
      "-pix_fmt",
      "rgba",
      "-r",
      String(FPS),
      "-i",
      "pipe:0",
      "-an",
      "-vf",
      "scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p",
      "-c:v",
      "libx264",
      "-crf",
      "21",
      "-threads",
      "4",
      "-preset",
      "medium",
      "-color_primaries",
      "bt709",
      "-colorspace",
      "bt709",
      "-color_trc",
      "bt709",
      "-movflags",
      "+faststart",
      movie,
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const closed = events.once(ff, "close");
  for (let frame = 0; frame < frames; frame++) {
    if (drawer.load) await drawer.load(frame);
    film(drawer, frame / FPS);
    if (!ff.stdin.write(Buffer.from(screen.data())))
      await events.once(ff.stdin, "drain");
  }
  ff.stdin.end();
  const [status] = await closed;
  if (status !== 0) throw Error(name + ": ffmpeg returned " + status);
  execFileSync("ffmpeg", [
    ...silent,
    "-ss",
    String(poster),
    "-i",
    movie,
    "-vf",
    "scale=520:292:flags=lanczos:in_color_matrix=bt709:out_color_matrix=bt601",
    "-q:v",
    "2",
    "-frames:v",
    "1",
    thumb,
  ]);
  console.log(name, frames, "frames, poster at", poster);
}
async function main() {
  await preload();
  mkdirSync(nodePath.join(__dirname, "rendered"), { recursive: true });
  const names = process.argv.slice(2);
  if (
    !names.length ||
    names.some((name) => name !== "all" && !Object.hasOwn(jobs, name))
  )
    throw Error("Choose all or a clip: " + Object.keys(jobs).join(", "));
  for (const name of names.includes("all") ? Object.keys(jobs) : names)
    await write(name);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
