import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bonusInputs,
  loopInputs,
  sampleInputs,
} from "../tools/sound-inputs.ts";
import { packSamples } from "../tools/pack-samples.ts";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { deflateSync, inflateSync } from "node:zlib";
import { tailPadding } from "../tools/encode-sample.ts";
import { readBanks } from "../tools/read-banks.ts";
import { isFileServingAllowed, resolveConfig } from "vite";
import {
  cues,
  type Cue,
  banks,
  basicCues,
  readBank,
  attackOffset,
  momentCues,
  rewardCues,
  zoneCues,
  readStrike,
  strikeFrames,
  prefixSize,
} from "../src/sample-bank.ts";

const load = (file: string) =>
  readFile(new URL("../assets/" + file, import.meta.url));
const basic = await load("basic.sfx");
const others = await load("cabinet.sfx");
const plain = (packed: Buffer) => Uint8Array.from(packed).buffer;
const checksums = {
  revivalTitle:
    "bccd846d58d03c110c8f9042d259d441bbc74e219dd77ecace6fb3b0e1598727",
  pageTurn: "349d26b1f058c9fa369848930962557e3ae77bf69acddceb4c2a3e6dfbd0acf0",
  sessionRewind:
    "d339cce83889aa76c6979fb7a3b48ce1a19e9faed8be94d43ea10338dab4a405",
  episodeHit:
    "64c2b4715a007e0ecdc7f34755eb93e6241548768a93855cdf8d137a38bc9946",
  rapidStop: "662615eb03bb3bf7381e1b2c8ac5c486e3007b7f7641da7f4ac2369f8bd94bc1",
  bonusTitle:
    "e5a107fdb50869c3a8885f39e1b666a729ad725227b8804669627626124a3382",
  moveTitle: "7f48a3d4c57e341db791048ee6621f01a35b3f1a04e13e89689a4ae4f31940d6",
  rareNav: "6c2316d7cd27f53daee61222bc7d62d5bd17bcbfd6edbe82913f678225356441",
  navLever: "629fd69d14a197ffc21c02fed08853a79b9f394a5cb75fbb4e92312e018cd574",
  failure: "ad4bea612eb57a5fa1be846a4c1bdcb9da27d1c61e512a9b851df40ab28df214",
  giftMiss: "ac3b8818d151a23dadc137420ef60f2b53129ad873ff6c79e971450313862dba",
  bell: "c9ff4290e8c47d3b506687a0096d0e16c27f2aa450b3d21be0d828fc138b4fd4",
  melon: "e2ba46fd75538ab8cd54fc1d6705a3ea2eaca0d1f7400f4ca3269626b890ac05",
  cherry: "b7f1fd80f1557d5d97a8bfaed6d5274486f2d8b1c0fcac34402a564d0891135a",
  practiceBlue:
    "5b67d936e2839673e6293544621a4a9f65074f116b057cf399bb9d9299fd941b",
  fullCombo: "487ddae151921f4e0a2aaa28911c92234a1ae121c9347ef40b800292d7954c7c",
  freeze: "24ff7e112fa510e29c391e40fca090b37348aa2d0467ecd1516af414acf81cca",
  reveal: "f952f8aaf08e7997ceb1641766b1d4d99131a296703651fbb35bcb06c210d5dc",
  power: "10a01ad2e1b9aec2380e69aef3f42770bc4738be21ecd373913bdba4023d7649",
  session: "2c3b50169701f8d96b9400240be19e3b95afe478cfb520a920c86bb3f2c20b93",
  result: "51dd397f0514301ec73842d4ce7b7b3278c803849fe02936455b632ef874aa22",
  dialogue: "1feb4b700b90bf1fd34259ee55d6d403d8ebddff4a6ee467442e18106ce9c805",
  reelStop: "005de598ceee536a0e419c20c235ab110ed1b2dad8292519792f733161721aab",
  jackpot: "7595ab4ff8ec3d4d70768f6e3d4d2029a9496245d64635fe91051aaa4c418106",
  stEntry: "56d7b38bcfc501cd2091771f23cb384f65ff5356cd3fd6a2a27a7fe3b9d62cf1",
  rise: "9c302d18d64de7be0ad63e47a5e39dd0794a1be63a3006a4affccd3107337066",
  buildUp: "f66d8950e63d07f74961bcac1addecc3c9f0f8d084c18e4f64567e01b4192b05",
  normalCut: "d3a14794226cd921a20c10d4beeb030ee3fe1dfeaae146ab7bd4eb725ce74d3a",
  hotCut: "5689662bba014b46f1b54f507085ea9a7849b81a16b59774ef20c2c6b565b31d",
  mechanism: "4b8d3ca52f85231420c722ef87ade702c8ea0e23752405a662318cc6f307ad88",
  jackpotHit:
    "769a09c83a162b034fbe9edb99beff8133874393cf5befac7b10e75032b86e07",
  driveBlackout:
    "d6099219c4599d8587f3c57b1442383f1139548a9b11d55589ccb2aaad3c4cfc",
  sirenHigh: "873683f36817400c00986d18c48c7f9cc0d33639f0066f89134a65e8d327449c",
  overlayIntroAHalf:
    "08e7e72f6b7c9f5a7e5915ab63c33483958a72d362979e8ba8de80bcaf44cee5",
  overlayIntroAOne:
    "bcfc21c7d4d8c244230568047f853f114322b613a43f9b58ab8a89850c7bb9de",
  overlayIntroBHalf:
    "9674e2a3a849c453dda30478e96788ce420b1cb64dbcd7a601e9271f3ce235b3",
  overlayIntroBOne:
    "1499b3533a8be0d181b9444e051b1eb6c58b50764905ee10f49a75f54087f774",
  overlayIntroCHalf:
    "5156ba0c3fb441cb9b63e97173c21716c1d68b101945511c2713c55dc9de7eb1",
  overlayIntroCOne:
    "34b9876e638b19b8320e4ea178aaccd748a9f461c58f743bdb04f63ffa1c9193",
  overlayIntroDHalf:
    "c658b25eb5c0ea0e4ffe9a27efdc064809f38987b59bd1b363ac5061825f553f",
  overlayIntroDOne:
    "db62dde790cf8b815c5b9df6848d7e36197dde38b62184b64282dd3e28b76e73",
  overlayResultSmallA:
    "6730f6723026b7c6d5fe9b7e9cfd9cb5ff7d752f13a655504dd581a3b3215551",
  overlayResultSmallB:
    "fe90127bfeede953bf7afa6347b322271da0fb081cf168bb545a31d7b95f2abb",
  overlayResultMediumA:
    "b037cf6b2fd8fc9159443066b2ec218df04c96fb93c047d3191030d759b6c44e",
  overlayResultMediumB:
    "0fda327bb525b7e3cc921359914826c306909fbe4e1c9b86b6a15371dc032a6b",
  overlayResultLargeA:
    "4720b957257c04ddc3c7b8f63bb3d3a57e7def445f93ccdb6b2d8d1156d6bfd5",
  overlayResultLargeB:
    "ec36d8d0446d51b7d114f0e61ec8116077ba64f129775dc4704ab05ff2c3991e",
  overlayResultRainbowA:
    "cb5e6a8070dec434e6a1c4a95b2ee8a1cd50d83058289bd068481ca19060d9ce",
  overlayResultRainbowB:
    "00f17d252ed1172cde3bb173ff182ad2f68a5df9b5dd1762818d3601be69c6d2",
  skyTomMid: "703a04c011b22302ba1409faa410188aa749ddb7cd4df92c3ce55ee0bf3bbe1c",
  skyKick: "9c5140c21cf2b1bdd7b0a858d20b188db3bb780c506a21626ec5e9e11c43e9ae",
  skyCrash: "86f860e36a1b2cb447b7b72b39a1fa91ce745bc4bad6993cd30a01538ab81d24",
  skyClap: "de16206949f4bd6a70c789196c70efd16a2886dda1b502e3a4d4c983b6659433",
  skyPower: "90b608e4b30ad3e371778a4d91d60d6a8488f5ded7e6460c8f644723ef550fd4",
  skyRiser: "fc4551e967dfc1adc7e274809161162ffeb55cb0c0e2a587b3ab50c8b39369f9",
  skyBoom: "53f31cf9f1ef2ec983889cf607591968e72057d353b87689b23cc81ca2e34c1d",
  skyBurst: "f5c5aa5d32f88e2a6073e5227d315698a392849a596047ad27a3f3a14aaa0fcd",
  skyWhistle:
    "0e505cc928e88fad2cf37e6005c44b6e54ba3fec954c85469b21ace34dde3ba6",
  skySoar: "cd2b2b616d760d84fa46fa1caaab3692f399fc828194163cdeef6be99d8075dc",
  skyCrackle:
    "0241c2e445fe4dedbdc20894769a4b008248bd8ba7ea27922f5185aff30170b3",
  skyChime: "557871ce9fce5eac247aaa4b174f983a459fdc899309e7c14a37a04a6f6929d8",
  practiceRed:
    "227449129872b9a36acf320ff09b3006c7dc4d33024a056a221fe47c3d4a5e0c",
  orderBell: "bde14567ef994614a82f8d6eec328d6e1437d4a46765b29f2318fb8d47f52a58",
  navMiss: "bf3d0d57c4ba961acc84460c9aa97a70a497d50e3c056b3e9c82a6e013690c61",
  waitTone: "7517efb997ad54ef91ddecd45f9d097b5c13e6acbc144c5fdd904fc8ec3a1afb",
  strongSession:
    "df2ce255314de8ae1f5c39327d32ffa91839c1fea5b4561dc64f9b2ef0002cca",
  middleCherry:
    "d4534b5137eceb2d39105dcb7f7d5d3a736522375f99ab67a94a7a073bf52d90",
  gaugeMax: "5ac733d6ff44db3407d668ff55831b015fb2c6f126461363122ed74b3420df1e",
  invitation:
    "39f1285a209037c79280f4e1ff3ed22c5a6b1cba46acb5dd35f50788ae83ec6a",
  stampCard: "9503e3663045d512d1941833d13c9479aa98d12451bd3d98a75e71fec690ebbd",
  practiceRetry:
    "171c898b075ce7fcdbbd7151d9cad9ea4c37a4059c5e5b18150dc35d9d06dfa9",
  question: "14d09c5d6bb7a037311a948e7e7fdc9b5ddfaa86a0118fdaa769749d6d05f8ac",
  nightPark: "b761194a4492291ba33d81a32c0eb52ff23da7cd6789496b88d28c442934b774",
  hotDialogue:
    "ea0910dba29de0662dbd1cf84e0ff673cd47347f579b5a9cad62fa105946c54b",
  czStop1: "6a0943ea6a437cdc05a1223bea394af1e626f4863b0000f47669d7e98895ba07",
  czStop2: "4369828e17ac2c564a727f12785f8b0a30438123e9e2cc6a5fb674cfefe1368a",
  czStop3: "177309f96ac8dfc981ada1d2990154bcbdeabe9d4f425de42f014cbd9e9bdef9",
  partClear: "42aa444ebf3374c3e18af0b115d4a7f72d8a14768689340cbd2215cad6a77fde",
  judgeStart:
    "6bc7f96434fdf3b1b5850165f2e7273e547c8854b42c45c52040be425a6e44be",
  rainbowCut:
    "25299d1705eba53cbcdd5aab774a7949137e20440863966d594448f909f2f029",
  victory: "43c7e5976458864af13711c0c0adcd3534a2fa8747ed0807a35c0ba11fc1500c",
  bonusStart:
    "ba95020ac4f06da45e0780123d716299cf6afeacca898234b8997dee4ec220e3",
  drumEntry: "f0610033a807f57d6a82e52443a33b6f2bcd42846d571153ec70cfb5efec7e99",
  guitarEntry:
    "a7e5d4f14c2635d1c3a42608c602c086649379abfb3ee35e6512866e23adf52b",
  duoEntry: "4ebb349097e5b858c248751c42d8460818b3865bcf54a717eb5c20adff5bad0d",
  chargeGreen:
    "82c527d7d20b0ac787346e776af4fff09a1a8ec7501c729d1ba5e43507da503f",
  chargeRed: "3124ffbda81c2432f03f0fd61c6ee23e366bbaa573c7156a5800381271b8954f",
  bet: "4066facedcbb7c5d54b00d02ed0a6695db3d89a65a36c5313f39745fe4a19adf",
  finaleAward:
    "75602afe0e49d2f161f585d521362cfb9b958762e04c184f3f99d80565f3b54b",
  sessionTitle:
    "ead0a4ce1dd9ca1b28f1933ef12d8a1fae67943689b57cec8ca226d75926d216",
  superSessionTitle:
    "9d2ebffcc1b4224318f63afe3394ee0ce32a7a8154fd50b800dc0dc0dacacc52",
  confirmation:
    "6eb193f320b9b819a1f0a845c1dfc089206604ec74f7c74c2034f0d61e5b26cc",
  wagakkiTitle:
    "4f617bc89b31cb8eddf161df08db5bde01717311573aeb3506fe96f93315185e",
  skyVolley: "4355dee7aa134008d45148e2315a83e6a83beba9154aff5e6ea5e46d1e0229b9",
  skyShot: "d63e28a96a397aa9c688bb2ea7788440ec60ab524259fd467ec13e11b84256b3",
  skyShotLarge:
    "1afad8e0186f2824891d4f18460563c115a254537aac07ab03ab1b7eaeff67bc",
  skyGreen: "563def3aa23e873d0551d576be4ad7cc3b7ddcccdea6a69328485448f7c4ae51",
  skyRed: "fea305f64a68de1ae8fdd78dffc9495b632a2f5fb25289ae92715e8c4e583a40",
  skyRainbow:
    "a51b77319643ffae017dc504344737245b8abe19cb5d1bcb49e7e6abe721b9b4",
  skySkip: "5766d649aadfaa89905d03e2b4cc4e156a62fd4c7149a7fa3c75deb484818c40",
  driveGreen:
    "9f749378fa203fee735d07ba6c9ecb43c5361615026d24f44101aa0e04ab7d5a",
  driveRed: "526a71b1448ce239c4db52f5267ed3da4776198f2567613c59efd678a894420f",
  driveRainbow:
    "e36938d0204ca45a2e9acb7f09b9cf6e4221c6ce160bb19ba0c08e9990e32a47",
  driveRise: "6f85f76213bc0a67e4535c68bb86c1bf960ad342c2cee1dbeb21e086d0d28e85",
  driveSpace:
    "4e0506c2e7d86b5d28b351c3b130751eb336c0e3ae1c67f0476dd73d3b1a4b16",
  driveSkip: "b71007fdd788582b0902f612f8f1c155eb8959a2fb66b72dc2369f8a25ef8fb1",
  payChargeOne:
    "8b89a68882725ef13fb6da5e0934179324b9c577c06fd476071433f2e710473b",
  payChargeTwo:
    "6f37f62e06031f7dc8a53b12f023be249e733818a0c3fdb504a7ac44cd7f584a",
  payGain: "fd2093cb9e2e96e24ec586b8e244409147cddc7ecf4ec12c6d33cdf66f3fbb52",
  payGainRich:
    "69702a6c329111de2d7b20a94a245fe74e88e053344f4e2fcf6068a7382fa440",
  beatLever: "17abba9df6748a57d19ad6fdc9219c23a9c2f23719e0342255530d733d2b3e79",
  beatOne: "3cd94ce271a130c9c1c74565d8eb1c67922ac4b15adae654cd80a19d49369e1f",
  beatTwo: "ad30d305343fbb4d8b1e021029746bd8bf548d31bbaff9a33efdb475db64dda4",
  beatThree: "7abd33a7e517c3b82bc431365b3b153c3891bf024d3ca63c614cad63432d0e6b",
  driveIgnite:
    "51d071e957f5d984e5177a830f58d7dae9e06fcb1fbf1ab64954d9b0098696ef",
  driveDepart:
    "aac432314d48370dc0a5dff3bd0b8a11b4bde63f13e5c3f6412290e74a285a2c",
  payPress: "878ddf04e34bfaa82ddede9da0469a5e3b2fa725fd14de9eaf9fd8e3d65e8b8e",
  driveBolt: "fa06ca2fb7a0d87c08bb16f1e693a92c9f93c580e67c618894065aaa12d01bb0",
};

// Encoded from PCM. Playing them as PCM took 14 MB, most of the program.
const encoded = [
  ["freeze", 0.31],
  ["reveal", 0.27],
  ["rapidStop", 0.26],
  ["bonusTitle", 0.26],
  ["moveTitle", 2],
  ["jackpot", 0.21],
  ["rise", 0.18],
  ["stEntry", 0.27],
  ["buildUp", 0.13],
  ["hotCut", 0.18],
  ["mechanism", 0.15],
  ["jackpotHit", 0.19],
  ["driveBlackout", 0.29],
  ["sirenHigh", 0.14],
  ["confirmation", 0.25],
  ...cues
    .filter((key) => key.startsWith("overlay"))
    .map((key) => [key, 0.13] as const),
] as const;
// Pass the real PCM through the same channel conversion as the browser,
// then reassemble it for a bit-exact comparison with the source hash.
function roundTrip(pcm: DataView) {
  const stereo = readStrike(pcm, (channels, frames, rate) => {
    assert.deepEqual([channels, frames, rate], [2, 88200, 44100]);
    const audio = Array.from(
      { length: channels },
      () => new Float32Array(frames),
    );
    return { getChannelData: (i: number) => audio[i] };
  });
  const data = Buffer.alloc(strikeFrames * 4);
  for (let channel = 0; channel < 2; channel++) {
    const samples = stereo.getChannelData(channel);
    for (let i = 0; i < samples.length; i++)
      data.writeInt16LE(samples[i] * 32768, 4 * i + 2 * channel);
  }
  return data;
}
const bank = await readBanks(
  (data) => Promise.resolve(Buffer.from(data)),
  roundTrip,
);

await test("組み込んだ118音のデータ・割り当てとセリフの音量を保持する", () => {
  assert.equal(bank.size, cues.length);
  assert.equal(bank.size, 118);
  assert(!Array.from<string>(bank.keys()).includes("sessionChime"));
  assert.equal(bank.get("dialogue")?.level, 0.12);
  for (const key of cues) {
    const entry = bank.get(key)!;
    const hash = createHash("sha256").update(entry.buffer);
    assert.equal(hash.digest("hex"), checksums[key], key);
    assert.equal(entry.level, sampleInputs[key][1] / 100, key);
  }
});

await test("購入した演出音を元の割り当てから3〜4dB上げ、自作の音は原音で音量を決め、音割れする3音のほかは一律0.5倍で鳴らす", () => {
  // Historical levels are independent of the packer's current inputs.
  const before: Partial<Record<Cue, number>> = {
    freeze: 21,
    reveal: 18,
    dialogue: 12,
    result: 21,
    session: 16,
    reelStop: 18,
    jackpot: 14,
    rise: 12,
    stEntry: 18,
    buildUp: 9,
    hotCut: 12,
    mechanism: 10,
    jackpotHit: 13,
  };
  const unchanged = ["reelStop", "dialogue", "result"];
  for (const key of cues) {
    const previous = before[key];
    if (previous === undefined) continue;
    const gain = bank.get(key)!.level;
    if (unchanged.includes(key)) {
      assert.equal(gain, previous / 100, key);
    } else {
      const db = 20 * Math.log10(gain / (previous / 100));
      assert.ok(db >= 3 && db <= 4, key + " " + db + " dB");
      assert.equal(gain, Math.floor(previous * 1.5) / 100, key);
    }
  }
  for (const key of [
    ...momentCues,
    ...rewardCues,
    ...zoneCues,
    "power",
    "normalCut",
    "giftMiss",
    "navLever",
    "bet",
    "waitTone",
    "finaleAward",
    "sessionTitle",
  ] as const)
    if (key !== "driveSpace") assert.equal(bank.get(key)!.level, 0.5, key);
  // These would clip at the level of the others.
  assert.equal(bank.get("superSessionTitle")!.level, 0.62);
  assert.equal(bank.get("driveSpace")!.level, 0.6);
  assert.equal(bank.get("driveBolt")!.level, 0.83);
});

await test("開演サイレンは上乗せ・停止と同時に鳴っても出力圧縮の開始レベルに達しない", () => {
  // Worst case: the three peaks coincide, before master attenuation.
  for (const accent of ["buildUp", "hotCut"] as const) {
    const bound = (["sirenHigh", "reelStop", accent] as const)
      .map((key) => bank.get(key)!.level)
      .reduce((sum, level) => sum + level);
    assert.ok(bound < 0.625, accent);
  }
});

await test("停止音だけを PCM で持ち、長い音は制作情報を除いた圧縮音源で個別音量を守る", () => {
  assert.equal(bank.get("reelStop")!.buffer.length, 2 * 44100 * 4);
  for (const key of cues)
    if (key !== "reelStop")
      assert.notEqual(bank.get(key)!.buffer.toString("latin1", 0, 4), "RIFF");
  assert.equal(encoded.length, 31);
  for (const [key, level] of encoded) {
    const entry = bank.get(key)!;
    assert.equal(entry.level, level);
    // The recording begins with its first frame, without a tag of the maker.
    assert.equal(entry.buffer.readUInt16BE(0), 0xfffb, key);
    // More would let WebKit cut the beginning off.
    assert.ok(tailPadding(entry.buffer) <= 1152, key);
  }
});

await test("最初の操作で鳴る音は本体に埋め込み、残りの音は別のパックに一度だけ入れる", async () => {
  const names = async (packed: Buffer) =>
    [
      ...(await readBank(
        plain(packed),
        () => Promise.resolve(0),
        () => 0,
      )),
    ].map(([key]) => key);
  const first = await names(basic);
  const rest = await names(others);
  assert.deepEqual(first.toSorted(), basicCues.toSorted());
  assert.deepEqual([...first, ...rest].toSorted(), cues.toSorted());
  // It is part of the program, which has to arrive before the first game.
  assert.ok(basic.length < 300_000, String(basic.length));
});

await test("プログラムに埋め込んだ base64 からも、ファイルと同じ音を読み取る", async () => {
  const embedded = await readBank(
    basic.toString("base64"),
    (data) => Promise.resolve(Buffer.from(data)),
    roundTrip,
  );
  assert.equal(embedded.size, basicCues.length);
  for (const [key, sample] of embedded)
    assert.deepEqual(sample, bank.get(key), key);
});

await test("一部の音源を再生できなくても他の効果音は使える", async () => {
  const flac = 0x664c6143;
  const supported = await readBank(
    plain(others),
    (data) => {
      if (new DataView(data).getUint32(0) === flac)
        throw new Error("FLAC unsupported");
      return Promise.resolve(data.byteLength);
    },
    () => assert.fail("no strike"),
  );
  const lost = banks["cabinet.sfx"].filter((key) => !supported.has(key));
  assert.deepEqual(
    lost,
    cues.filter((key) => bank.get(key)!.buffer.readUInt32BE(0) === flac),
  );
  assert(lost.length > 0 && supported.size > 90);
});

await test("後続ヘッダーの欠落でデコード済みの効果音を失わない", async () => {
  const head = prefixSize + others.readUInt32BE(5);
  const data = inflateSync(others.subarray(head));
  const partial = Buffer.concat([
    others.subarray(0, head),
    deflateSync(data.subarray(0, data.readUInt32BE(1) + 7)),
  ]);
  const first = await readBank(
    plain(partial),
    (clip) => Promise.resolve(clip.byteLength),
    (pcm) => pcm.byteLength,
  );
  assert.deepEqual([...first.keys()], ["freeze"]);
});

await test("開発サーバーでは原本を非公開にし、Vite 標準の保護も残す", async () => {
  const config = await resolveConfig({ envDir: false }, "serve");
  const allowed = (path: string) => isFileServingAllowed(config, resolve(path));
  assert.equal(allowed("src/audio.ts"), true);
  const raw = await readFile("assets/source/README.md", "utf8");
  const rows = [...raw.matchAll(/^\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|/gm)];
  // The sets below match every row to an input, so no fixed count is needed.
  assert(rows.length > 0);
  assert.equal(new Set(rows.map((row) => row[1])).size, rows.length);
  assert.equal(new Set(rows.map((row) => row[2])).size, rows.length);
  const local: string[] = [];
  const bgm = new Set([
    ...Object.values(loopInputs),
    ...Object.values(bonusInputs),
  ]);
  const musicCount = bgm.size;
  const se = new Set(cues.map((cue) => sampleInputs[cue][0]));
  const unused = new Set([
    "spin-start.wav",
    "blackout.wav",
    "rise-effect.wav",
    "chance-stop.wav",
    "cut-in.wav",
    "bonus-notice-unused.mp3",
    "suspense.wav",
    "siren-low.wav",
    "tremor.wav",
    "hot-impact.wav",
    "bet-press.wav",
    "reel-start.wav",
    "replay-chime.wav",
    "bell-chime.wav",
    "chance-notice.wav",
    "replay-win.mp3",
    "practice-start.mp3",
    "practice-red.mp3",
    "cross-wind.mp3",
    "sky-tom-low.flac",
  ]);
  for (const [index, [, name, original]] of rows.entries()) {
    const group = index < musicCount ? "bgm" : "se";
    assert.match(name, /^[a-z]+(?:-[a-z]+)*\.(?:wav|mp3|flac)$/);
    local.push(
      "assets/source/" + group + "/" + name,
      "assets/source/" + group + "/" + original,
    );
    if (group === "bgm") assert(bgm.delete(name), name);
    else if (!se.delete(name)) assert(unused.delete(name), name);
  }
  assert.equal(bgm.size + se.size + unused.size, 0);
  for (const file of [
    ".env",
    ".env.local",
    ".git/config",
    ".npmrc",
    "secret.key",
    ...local,
    "assets/source/notes.txt",
  ]) {
    assert.equal(allowed(file), false, file);
  }
});

await test("セッション目は左右の早い方の明瞭な音から1msだけ戻す。無音・冒頭音は切らない", () => {
  const left = new Float32Array(6000),
    right = new Float32Array(6000);
  const audio = {
    sampleRate: 44100,
    numberOfChannels: 2,
    getChannelData: (ch: number) => (ch === 0 ? left : right),
  };
  assert.equal(attackOffset("session", audio), 0);
  left[5] = 0.01;
  left[1450] = 0.6;
  right[1100] = -0.08;
  assert.equal(attackOffset("session", audio), 1100 / 44100 - 0.001);
  left[0] = 0.9;
  assert.equal(attackOffset("session", audio), 0);
});

await test("入賞・練習・自作・圧縮した音はモノラルの弱い立ち上がりも残し、他の音の頭は変えない", () => {
  assert.deepEqual(
    rewardCues.map((id) => bank.get(id)?.level),
    [0.5, 0.5, 0.5, 0.5, 0.5],
  );
  for (const sampleRate of [22050, 44100, 48000]) {
    const data = new Float32Array(sampleRate / 5);
    const audio = {
      sampleRate,
      numberOfChannels: 1,
      getChannelData: () => data,
    };
    const first = Math.round(sampleRate * 0.047);
    data[first - 5] = 0.001;
    data[first] = -0.006;
    data[first + 90] = 0.1;
    for (const key of [
      ...rewardCues,
      ...momentCues,
      ...zoneCues,
      ...encoded
        .map(([id]) => id)
        .filter((id) => !["freeze", "driveBlackout", "moveTitle"].includes(id)),
      "bet",
      "finaleAward",
      "sessionTitle",
      "superSessionTitle",
      "driveBolt",
    ] as const)
      assert.equal(attackOffset(key, audio), first / sampleRate - 0.001);
    assert.equal(
      attackOffset("session", audio),
      (first + 90) / sampleRate - 0.001,
    );
    // These open with a silence of their own, or have none to skip.
    for (const key of [
      "freeze",
      "driveBlackout",
      "moveTitle",
      "reelStop",
      "dialogue",
      "power",
      "result",
      "normalCut",
    ] as const)
      assert.equal(attackOffset(key, audio), undefined);
    data.fill(0);
    data[sampleRate * 0.15] = 0.8;
    assert.equal(attackOffset("bell", audio), 0);
    data[0] = 0.35;
    assert.equal(attackOffset("melon", audio), 0);
  }
});

await test("初回入力の前に停止音を同期で引き渡し、他の音の解凍とデコード完了には依存しない", async () => {
  const observed: string[] = [];
  let calls = 0;
  const task = readBank(
    plain(basic),
    async (file) => {
      calls++;
      return Promise.resolve(file.byteLength);
    },
    (pcm) => roundTrip(pcm).length,
    (key) => observed.push(key),
  );
  assert.deepEqual(observed, ["reelStop"]);
  assert.equal(calls, 0);
  await task;
  assert.equal(calls, basicCues.length - 1);
  assert.deepEqual(observed.toSorted(), basicCues.toSorted());
});

await test("同期停止音の形式・長さ・音量が不正なバンクは音声を引き渡さない", async () => {
  for (const [offset, value] of [
    [0, 0],
    [5, 3],
    [5, 88201 * 4],
    [4, 0xff000000],
  ]) {
    const copy = plain(basic);
    new DataView(copy).setUint32(offset, value);
    await assert.rejects(
      readBank(
        copy,
        () => Promise.resolve(0),
        () => assert.fail("bad PCM"),
      ),
      /bank version|strike header/,
    );
  }
});

await test("全音源を再パックしても先行停止音と後続の効果音の並びと波形を保つ", async () => {
  const pcm = bank.get("reelStop")!.buffer;
  const header = Buffer.alloc(44);
  header.write("RIFF");
  header.writeUInt32LE(pcm.length + 36, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(44100, 24);
  header.writeUInt32LE(44100 * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  const files = new Map(
    cues.map((cue) => [
      sampleInputs[cue][0],
      cue === "reelStop" ? Buffer.concat([header, pcm]) : bank.get(cue)!.buffer,
    ]),
  );
  for (const [file, keys] of Object.entries(banks)) {
    const rebuilt = packSamples((name) => files.get(name)!, keys);
    const fresh = await readBank(
      plain(rebuilt),
      (clip) => Promise.resolve(Buffer.from(clip)),
      roundTrip,
    );
    assert.equal(fresh.size, keys.length, file);
    for (const [key, sample] of fresh)
      assert.deepEqual(sample, bank.get(key), key);
  }
});

await test("先頭の非同期デコードを待たず、末尾の効果音まで順に読み取る", async () => {
  let finish!: (value: number) => void;
  const slow = new Promise<number>((release) => {
    finish = release;
  });
  const order: string[] = [];
  let count = 0;
  const last = banks["cabinet.sfx"].at(-1);
  const task = readBank(
    plain(others),
    (input) => (++count === 1 ? slow : Promise.resolve(input.byteLength)),
    (pcm) => pcm.byteLength,
    (key) => {
      order.push(key);
      if (key === last) finish(1);
    },
  );
  const result = await task;
  assert.deepEqual(order, [
    ...banks["cabinet.sfx"].filter((key) => key !== "freeze"),
    "freeze",
  ]);
  assert.equal(result.size, order.length);
});
