import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  bonusTracks,
  isBonusMusic,
  readBonusRecording,
} from "../src/bonus-track.ts";
import {
  banks,
  basicCues,
  type Cue,
  cues,
  gainIntros,
  gainIntroSeconds,
  strikeFrames,
} from "../src/sample-bank.ts";
import { trackNames, tracks } from "../src/tracks.ts";
import { partNames, padding, readScore, scoreRate } from "../src/zone-score.ts";
import {
  bonusScenes,
  cueScenes,
  kindList,
  partScenes,
  placeList,
  trackScenes,
  type Kind,
  type Place,
  type Use,
} from "./audio-report-scenes.ts";
import { readBanks } from "./read-banks.ts";
import { bonusInputs, loopInputs, sampleInputs } from "./sound-inputs.ts";

const output = "tmp/audio-report.html";
const bankPath = (key: Cue) =>
  "assets/" + (basicCues.includes(key) ? "basic.sfx" : "cabinet.sfx");
const scorePath = "assets/stage.score";
const bonusKeys = Object.keys(bonusTracks).filter(isBonusMusic);

type Asset = { file: string; bytes: Buffer };
type Entry = {
  title: string;
  file: string;
  original?: string;
  key?: string;
  source: string;
  kinds?: Kind[];
  places: Place[];
  scene: string;
  preview: Asset;
};

function readLocal(path: string) {
  return readFileSync(new URL("../" + path, import.meta.url));
}

function asset(path: string): Asset {
  return { file: path, bytes: readLocal(path) };
}

// Use one integrated loudness target for music and effects. Pad only the
// measurement beyond the 400 ms EBU R128 window so even very short sounds count.
function normalizePreview(preview: Asset, directory: string): Buffer {
  const measurement = spawnSync(
    "ffmpeg",
    [
      "-nostdin",
      "-hide_banner",
      "-nostats",
      "-i",
      "pipe:0",
      "-af",
      "apad=whole_dur=0.6,ebur128=peak=true:framelog=verbose",
      "-f",
      "null",
      "-",
    ],
    { input: preview.bytes, encoding: "utf8" },
  );
  if (measurement.error) throw measurement.error;
  const summary = measurement.stderr.split("Summary:").at(-1)!;
  const loudness = summary.match(/I:\s+(-?[\d.]+) LUFS/);
  const peak = summary.match(/Peak:\s+(-?[\d.]+|-inf) dBFS/);
  if (measurement.status !== 0 || !loudness || !peak)
    throw new Error("音量を測定できません: " + preview.file);
  // Silence has no measurable loudness. Keep the original in that case.
  if (peak[1] === "-inf" || Number(loudness[1]) <= -70) return preview.bytes;

  const targetLufs = -21;
  const maximumTruePeak = -2;
  const gain = Math.min(
    targetLufs - Number(loudness[1]),
    maximumTruePeak - Number(peak[1]),
  );
  const wav = preview.file.endsWith(".wav");
  // A seekable output lets FFmpeg write the WAV length and MP3 gapless
  // metadata. A constant gain preserves the attack and decay of each sound.
  const path = join(directory, wav ? "preview.wav" : "preview.mp3");
  execFileSync(
    "ffmpeg",
    [
      "-nostdin",
      "-v",
      "error",
      "-xerror",
      "-y",
      "-i",
      "pipe:0",
      "-af",
      "volume=" + gain + "dB",
      ...(wav ? ["-c:a", "pcm_s16le"] : ["-c:a", "libmp3lame", "-q:a", "2"]),
      path,
    ],
    { input: preview.bytes },
  );
  return readFileSync(path);
}

// A WAV header restores the stop sample's implicit silent tail.
function strikeWave(pcm: DataView) {
  const size = strikeFrames * 4;
  const wav = Buffer.alloc(44 + size);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(44100, 24);
  wav.writeUInt32LE(44100 * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(size, 40);
  Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength).copy(wav, 44);
  return wav;
}

const originals = new Map(
  Array.from(
    readLocal("assets/source/README.md")
      .toString("utf8")
      .matchAll(/^\| `([^`]+)`\s*\| `([^`]+)`\s*\|\s*([^|]+)\|$/gm),
    ([, file, original, scene]) => [file, { original, scene: scene.trim() }],
  ),
);

function originalName(file: string) {
  const entry = originals.get(file);
  if (!entry) throw new Error("音源の対応表にファイル名がありません: " + file);
  return entry.original;
}

async function musicEntries(): Promise<Entry[]> {
  const score = await readScore(Uint8Array.from(readLocal(scorePath)).buffer);
  const loops = partNames.map((key) => {
    const [title, places, scene] = partScenes[key];
    const file = loopInputs[key];
    const { encoded, frames } = score.get(key)!;
    // Trim the circular padding and use a format supported by local browsers.
    const bytes = execFileSync(
      "ffmpeg",
      [
        "-nostdin",
        "-v",
        "error",
        "-xerror",
        "-i",
        "pipe:0",
        "-ss",
        String(padding),
        "-t",
        String(frames / scoreRate),
        "-c:a",
        "libmp3lame",
        "-q:a",
        "3",
        "-f",
        "mp3",
        "pipe:1",
      ],
      { input: encoded, maxBuffer: 32 * 1024 * 1024 },
    );
    return {
      title,
      file,
      key,
      original: originalName(file),
      source: scorePath,
      places,
      scene,
      preview: { file: key + ".mp3", bytes },
    };
  });
  const bonus = await Promise.all(
    bonusKeys.map(async (key) => {
      const { title, archive } = bonusTracks[key];
      const [places, scene] = bonusScenes[key];
      const file = bonusInputs[key];
      const source = "assets/" + archive;
      const bytes = Buffer.from(
        await readBonusRecording(
          Uint8Array.from(readLocal(source)).buffer,
          key,
        ),
      );
      return {
        title,
        file,
        key,
        original: originalName(file),
        source,
        places,
        scene,
        preview: { file, bytes },
      };
    }),
  );
  const loose = trackNames.map((key) => {
    const file = key + ".mp3";
    const source = "public/audio/" + file;
    const [places, scene] = trackScenes[key];
    return {
      title: tracks[key][0],
      file,
      key,
      places,
      scene,
      source,
      preview: asset(source),
    };
  });
  return [...loose, ...loops, ...bonus];
}

const gains = [
  ["overlayResultSmallB", "1〜99枚"],
  ["overlayResultMediumB", "100〜299枚"],
  ["overlayResultLargeB", "300枚以上"],
] as const satisfies ReadonlyArray<readonly [keyof typeof gainIntros, string]>;

function isCabinetCue(key: Cue): key is keyof typeof cueScenes {
  return Object.hasOwn(cueScenes, key);
}

function gainScene(amount: string) {
  const points = amount === "1〜99枚" ? "30〜99pt" : amount.replace("枚", "pt");
  return (
    "オートで消化する DUAL BONUS の " +
    amount +
    "の上乗せ第3停止、またはライブポイント " +
    points +
    " の中央加算演出"
  );
}

function sampleUse(key: Cue): Use {
  if (isCabinetCue(key)) return cueScenes[key];
  const gain = (scene: string, ...places: Place[]): Use => [
    ["上乗せ・獲得"],
    places,
    scene,
  ];
  if (key === "overlayIntroDHalf")
    return [
      ["操作・停止"],
      ["ST"],
      "必殺ライブチャレンジのチャージ中、各リール停止で必殺ゲージが増えるとき。通常の停止音に重ねる。",
    ];
  if (key === "overlayResultSmallA")
    return gain(
      "宝箱の当たり。導入Aの0.5秒後にアイコンが出るとき。STAR MINEの100枚未満の花火が開いた瞬間と、DUAL DRIVEの各停止で100枚未満を上乗せしたときにも使う。",
      "ボーナス",
      "SKY BONUS",
      "DUAL DRIVE・DUAL BONUS",
    );
  if (key === "overlayResultMediumA")
    return gain(
      "DUAL DRIVEの各停止で100〜299枚を上乗せしたとき。",
      "DUAL DRIVE・DUAL BONUS",
    );
  if (key === "overlayResultLargeA")
    return gain(
      "STAR MINEの100枚の花火、150枚か200枚の締めの大玉、DUAL DRIVEの各停止で300枚以上、DUAL BONUSで100枚の上乗せが出たとき。",
      "SKY BONUS",
      "DUAL DRIVE・DUAL BONUS",
    );
  for (const [result, amount] of gains) {
    const role =
      key === gainIntros[result]
        ? "の導入音。" +
          (key === "overlayIntroAHalf" ? "宝箱の当たりの導入音にも使う。" : "")
        : key === result
          ? "の導入音から " + gainIntroSeconds + " 秒後に鳴る結果音。"
          : "";
    if (role)
      return gain(
        gainScene(amount) + role,
        "ボーナス",
        "DUAL DRIVE・DUAL BONUS",
      );
  }
  return gain(
    "HSS02 の予備バリエーション。現行のゲーム内では使用場面なし。",
    "使用なし",
  );
}

async function effectEntries(): Promise<Entry[]> {
  const bank = await readBanks(async (input) => Buffer.from(input), strikeWave);
  const effects = cues.map((key) => {
    const [file] = sampleInputs[key];
    const [kinds, places, scene] = sampleUse(key);
    const sample = bank.get(key);
    if (!sample) throw new Error("音源がありません: " + key);
    return {
      title: file,
      file,
      key,
      original: originalName(file),
      kinds,
      places,
      scene,
      source: bankPath(key),
      preview: { file, bytes: sample.buffer },
    };
  });
  const used = new Set([
    ...Object.values(bonusInputs),
    ...Object.values(loopInputs),
    ...effects.map(({ file }) => file),
  ]);
  // Stored takes live only on this machine. Without the file there is
  // nothing to hear, so the report leaves the row out.
  const stored = Array.from(originals)
    .filter(
      ([file]) =>
        !used.has(file) &&
        existsSync(new URL("../assets/source/se/" + file, import.meta.url)),
    )
    .map(([file, { original, scene }]): Entry => {
      const source = "assets/source/se/" + file;
      return {
        title: file,
        file,
        original,
        source,
        kinds: ["保管素材"],
        places: ["使用なし"],
        scene,
        preview: asset(source),
      };
    });
  return [...effects, ...stored];
}

function escape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function tags(filter: "kind" | "place", names: readonly string[] = []) {
  return names
    .map((name) => `<span data-${filter}>${escape(name)}</span>`)
    .join("");
}

function options(names: readonly string[]) {
  return names
    .map((name) => `<option value="${escape(name)}">${escape(name)}</option>`)
    .join("");
}

function row(
  { title, file, original, key, source, kinds, places, scene, preview }: Entry,
  repeat: boolean,
  directory: string,
) {
  const mime = preview.file.endsWith(".wav") ? "audio/wav" : "audio/mpeg";
  const player = `<div class="buttons" data-audio="data:${mime};base64,${normalizePreview(preview, directory).toString("base64")}">
      <button type="button" class="play" aria-label="${escape(title)}を再生" data-play="1">▶ 再生</button>
      ${repeat ? `<button type="button" aria-label="${escape(title)}を3回再生" data-play="3">3回</button>` : ""}
    </div>`;
  return `<tr>
    <th scope="row"><strong>${escape(title)}</strong>
      ${file === title ? "" : `<code>${escape(file)}</code>`}
      ${original ? `<code>${escape(original)}</code>` : ""}
      ${key ? `<code>${escape(key)}</code>` : ""}
    </th>
    <td>
      <p class="tags">${tags("kind", kinds)}${tags("place", places)}</p>
      ${escape(scene)}<code>${escape(source)}</code>
    </td>
    <td>${player}</td>
  </tr>`;
}

const required = [
  ...Object.keys(banks).map((file) => "assets/" + file),
  scorePath,
  ...bonusKeys.map((key) => "assets/" + bonusTracks[key].archive),
  ...trackNames.map((key) => "public/audio/" + key + ".mp3"),
];
const missing = required.filter(
  (path) => !existsSync(new URL("../" + path, import.meta.url)),
);
if (missing.length) {
  console.error(
    "音源パックを復元してから再実行してください。手順は docs/testing.md の「非公開音源の準備」にあります。",
  );
  console.error(missing.join("\n"));
  process.exit(1);
}
try {
  execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
} catch {
  console.error("レポートの生成には libmp3lame 対応の FFmpeg が必要です。");
  process.exit(1);
}

const [music, effects] = await Promise.all([musicEntries(), effectEntries()]);
const directory = mkdtempSync(join(tmpdir(), "melslot-audio-report-"));
let report: string;
try {
  report = readLocal("tools/audio-report-template.html")
    .toString("utf8")
    .replace("<!-- KINDS -->", () => options(kindList))
    .replace("<!-- PLACES -->", () => options(placeList))
    .replace("<!-- MUSIC -->", () =>
      music.map((entry) => row(entry, false, directory)).join("\n"),
    )
    .replace("<!-- EFFECTS -->", () =>
      effects.map((entry) => row(entry, true, directory)).join("\n"),
    );
} finally {
  rmSync(directory, { recursive: true, force: true });
}
const target = new URL("../" + output, import.meta.url);
mkdirSync(new URL(".", target), { recursive: true });
writeFileSync(target, report);
console.log(output);
