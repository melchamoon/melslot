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
import { cabinetPlayer } from "../src/samples.ts";
import { stMusicDelay } from "../src/st-music.ts";
import { isFileServingAllowed, resolveConfig } from "vite";
import {
  cues,
  type Cue,
  stageCues,
  readBank,
  attackOffset,
  momentCues,
  rewardCues,
  zoneCues,
  readStrike,
  strikeFrames,
  prefixSize,
} from "../src/sample-bank.ts";

const packed = await readFile(
  new URL("../assets/cabinet.sfx", import.meta.url),
);
const bytes = Uint8Array.from(packed).buffer;
const checksums = {
  revivalTitle:
    "bccd846d58d03c110c8f9042d259d441bbc74e219dd77ecace6fb3b0e1598727",
  pageTurn: "349d26b1f058c9fa369848930962557e3ae77bf69acddceb4c2a3e6dfbd0acf0",
  sessionRewind:
    "4046dae2bc5fde0787365aa4fc688c75ea4c2bc4f3e0fa07313623109df77005",
  episodeHit:
    "64c2b4715a007e0ecdc7f34755eb93e6241548768a93855cdf8d137a38bc9946",
  rapidStop: "fd52bc40d0c0fc3d7714a6b205a0a2d3d95911a749a16ed6ae2569eb6d10043e",
  bonusTitle:
    "27d11289a84ee3be659d8de686d8ddd7b2a717cf5e1563c8f4c52594a8378a76",
  moveTitle: "5778b594ae685eed406c5549e8751778424ad01ff67ff1e12204ee7391325f5e",
  rareNav: "6c2316d7cd27f53daee61222bc7d62d5bd17bcbfd6edbe82913f678225356441",
  navLever: "629fd69d14a197ffc21c02fed08853a79b9f394a5cb75fbb4e92312e018cd574",
  failure: "ad4bea612eb57a5fa1be846a4c1bdcb9da27d1c61e512a9b851df40ab28df214",
  giftMiss: "ac3b8818d151a23dadc137420ef60f2b53129ad873ff6c79e971450313862dba",
  bell: "c9ff4290e8c47d3b506687a0096d0e16c27f2aa450b3d21be0d828fc138b4fd4",
  melon: "e2ba46fd75538ab8cd54fc1d6705a3ea2eaca0d1f7400f4ca3269626b890ac05",
  cherry: "b7f1fd80f1557d5d97a8bfaed6d5274486f2d8b1c0fcac34402a564d0891135a",
  skillUp: "5b67d936e2839673e6293544621a4a9f65074f116b057cf399bb9d9299fd941b",
  fullCombo: "487ddae151921f4e0a2aaa28911c92234a1ae121c9347ef40b800292d7954c7c",
  freeze: "51965bf163520d8c0ff1a9ff39113338491305ea8351a1868b6a71d2e727eabc",
  reveal: "71981adcb934a01d57fc6c5d28342747997ba38a922cea0753135f6a3c828939",
  power: "10a01ad2e1b9aec2380e69aef3f42770bc4738be21ecd373913bdba4023d7649",
  session: "2c3b50169701f8d96b9400240be19e3b95afe478cfb520a920c86bb3f2c20b93",
  result: "51dd397f0514301ec73842d4ce7b7b3278c803849fe02936455b632ef874aa22",
  dialogue: "1feb4b700b90bf1fd34259ee55d6d403d8ebddff4a6ee467442e18106ce9c805",
  // Hash the original stereo PCM, without the source files' iXML and JUNK.
  reelStop: "005de598ceee536a0e419c20c235ab110ed1b2dad8292519792f733161721aab",
  jackpot: "3f29fcc3f1ebafd0074a7ca59c4f4b53e003bc288e66b3eaa7607b11340f3e06",
  stEntry: "4ab8d4a23638b719f99be8a6513d8cde046e2ee5cd0144487e0e3bdfdf8ffc63",
  rise: "b548e16712c9d459593486cd41368c7ffc1c470e2810bedeb139e9255018c86d",
  buildUp: "96dbd9244451fbdecfa51755dc4d092ada681ee3e4af72324d233ac191141a13",
  normalCut: "d3a14794226cd921a20c10d4beeb030ee3fe1dfeaae146ab7bd4eb725ce74d3a",
  hotCut: "54507aff6f1fe4df532271bbf5f3d9a9a7ad6b6d885746c6e3dc1f2fd19db5bb",
  mechanism: "91527a0452818e0f245f5f358c08e540db9648e3992c32ceb7e85c4dca126730",
  jackpotHit:
    "203bd848784c5c6ddb6c7ebac58eabf2d125041fee12f7608b2be9177f522019",
  driveBlackout:
    "b3d97647797a625dfbaf33dd3e05fca1d1e85d00885d7d2c60c866530e57f178",
  sirenHigh: "b6b4fa7579b7dc0e661bfb9ff67c1787580e2b838c41512291b6de8a8a06f43d",
  overlayIntroAHalf:
    "181eb40bbb97b4bd512856d9ebfc3ac468db1fb79e8857e151921845b6a65e31",
  overlayIntroAOne:
    "7b3ea581edbde03205f4d42aec93451a6ae26490f10dede7f810cca0324b2357",
  overlayIntroBHalf:
    "65418affbb329339855ec1515a5357fbfb7ca5d25405cbb036007d57ff3605e6",
  overlayIntroBOne:
    "335fb39e58e32e7f2c94717fbb2e896257fbe43f9628a9bd9de1824aecdc49ff",
  overlayIntroCHalf:
    "8b0fff1edea1dc7d6137c7f76996de4d7f8415704d5348f0346748d67d213bab",
  overlayIntroCOne:
    "eacabc28ccdd1c1ed2036f9ccebc4183cf8af8c5bb7dea422a72374a8e079b7e",
  overlayIntroDHalf:
    "17230ed7307c0b49cffb21cc6c224bd311f1f7451faa748ce901b83394ac44e9",
  overlayIntroDOne:
    "b0eae98de08e2fb085f58f41aa050dc1badf4e846a48eef6f37bad845d78dbd0",
  overlayResultSmallA:
    "e6f19f7d8c83a96216d0b598c70a6969f522b6ca9c0c8c80c9599a066f40d617",
  overlayResultSmallB:
    "f82905eccf3550d84e5da45f1b201acab0d8986f8759de9e89f82a34e2ab16cb",
  overlayResultMediumA:
    "0fb3dbda2fbf401f4ed7fbe02e1db70196189860eba0b193d88a8f30aaf0b6bc",
  overlayResultMediumB:
    "035349aec1a107baba2673f645e9bcb725077e81793423240ddbda9cd3a32f75",
  overlayResultLargeA:
    "e24344e48ad6f07953ac440152d3a3c761401ad96610a758491a28d4c69edd7d",
  overlayResultLargeB:
    "75e387ea013bf37b2bba52d6cc6dca9271a441f61297d044252b29d59e4178a2",
  overlayResultRainbowA:
    "5e9347a7a5866d4c14cac520b24ca27a8a995eeb83a7b4248ce71d154a9fa04b",
  overlayResultRainbowB:
    "955b82a31ff2dc6f2c94dba278eaf5257ed3476556cc72c8096463c75e0bb920",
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
  strongSession:
    "df2ce255314de8ae1f5c39327d32ffa91839c1fea5b4561dc64f9b2ef0002cca",
  middleCherry:
    "d4534b5137eceb2d39105dcb7f7d5d3a736522375f99ab67a94a7a073bf52d90",
  gaugeMax: "5ac733d6ff44db3407d668ff55831b015fb2c6f126461363122ed74b3420df1e",
  invitation:
    "5f8323de1babc1132736b240af4f083a442d4b715f5321ed26603ce56e6040a5",
  stampCard: "9503e3663045d512d1941833d13c9479aa98d12451bd3d98a75e71fec690ebbd",
  practiceRetry:
    "171c898b075ce7fcdbbd7151d9cad9ea4c37a4059c5e5b18150dc35d9d06dfa9",
  question: "34ade88d1427c2f660e4cc2d4a0dc491697adb7035f3bff7a1077313a3ac7181",
  nightPark: "b761194a4492291ba33d81a32c0eb52ff23da7cd6789496b88d28c442934b774",
  hotDialogue:
    "3e8d9f0bfc2f1de504447ca1a891a5d53b7e0dd80b78fc619af64fb55b5964f6",
  czStop1: "e2120348f0e7a9f961540d4e64d324b8b0f09bfb169b748e0b63ccde852ff343",
  czStop2: "c6e8ce0b7c90d11bc3c370ad1f2162095d0c2fd3f0394df7003e7035631533dd",
  czStop3: "fb9afcca8b9b35f4394369e18d62a3e919527b5f3a38c9760c6e2f67311a75a8",
  partClear: "42aa444ebf3374c3e18af0b115d4a7f72d8a14768689340cbd2215cad6a77fde",
  judgeStart:
    "f141332e0278757e269ea169108d2cf618bc2a147d5d030698a6e8321e8bf5fe",
  judgeStop1:
    "140ee82d65d48beab6949921d7b4c1ce2b7ba888dcf52719f6d5f1809c57bf48",
  judgeStop2:
    "2cc85f3ce1ae5e393be5c304b048da765b20133df32276898386cf414f261482",
  judgeStop3:
    "1e5f55a887859d804aa6412a7ad9b97722bc8382ba8089f47481d727a4849284",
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
    "6ead773dff4fdaf4257919decd1bebc5b84193aaf6d342355cc1188d2b11674b",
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

const wav = [
  ["rapidStop", 4, 0.26],
  ["bonusTitle", 5, 0.26],
  ["moveTitle", 116707 / 44100, 2],
  ["reelStop", 2, 0.18],
  ["jackpot", 10, 0.21],
  ["rise", 4, 0.18],
  ["stEntry", 7, 0.27],
  ["buildUp", 4, 0.13],
  ["hotCut", 5, 0.18],
  ["mechanism", 10, 0.15],
  ["jackpotHit", 6, 0.19],
  ["driveBlackout", 126147 / 44100, 0.29],
  ["sirenHigh", 7, 0.14],
  ["overlayIntroAHalf", 2, 0.13],
  ["overlayIntroAOne", 2, 0.13],
  ["overlayIntroBHalf", 2, 0.13],
  ["overlayIntroBOne", 2, 0.13],
  ["overlayIntroCHalf", 2, 0.13],
  ["overlayIntroCOne", 2, 0.13],
  ["overlayIntroDHalf", 2, 0.13],
  ["overlayIntroDOne", 2, 0.13],
  ["overlayResultSmallA", 5, 0.13],
  ["overlayResultSmallB", 5, 0.13],
  ["overlayResultMediumA", 5, 0.13],
  ["overlayResultMediumB", 5, 0.13],
  ["overlayResultLargeA", 5, 0.13],
  ["overlayResultLargeB", 5, 0.13],
  ["overlayResultRainbowA", 5, 0.13],
  ["overlayResultRainbowB", 5, 0.13],
  ["confirmation", 5, 0.25],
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
const bank = await readBank(
  bytes,
  (data) => Promise.resolve(Buffer.from(data)),
  roundTrip,
);

await test("組み込んだ120音の波形・割り当てとセリフの音量を保持する", () => {
  assert.equal(bank.size, cues.length);
  assert.equal(bank.size, 120);
  assert(!Array.from<string>(bank.keys()).includes("sessionChime"));
  assert.equal(bank.get("dialogue")?.level, 0.12);
  for (const key of cues) {
    const entry = bank.get(key)!;
    const start = key !== "reelStop" && wav.some(([id]) => key === id) ? 44 : 0;
    const hash = createHash("sha256").update(entry.buffer.subarray(start));
    assert.equal(hash.digest("hex"), checksums[key], key);
    assert.equal(entry.level, sampleInputs[key][1] / 100, key);
  }
});

await test("必殺技タイトルは120ms間隔の4打、90msからフェードし、最後の音は余韻を残す", () => {
  const { buffer, level } = bank.get("moveTitle")!;
  assert.equal(level, 2);
  const pcm = buffer.subarray(44);
  const lead = Math.floor(44100 * 0.025);
  const interval = 44100 * 0.12;
  const fade = 44100 * 0.09;
  const sample = (frame: number, channel: number) =>
    pcm.readInt16LE(frame * 4 + channel * 2);
  assert.ok(pcm.subarray(0, lead * 4).every((v) => v === 0));
  for (let hit = 0; hit < 3; hit++) {
    for (let frame = 0; frame < interval; frame++) {
      const gain = frame < fade ? 1 : (interval - frame) / (interval - fade);
      for (let channel = 0; channel < 2; channel++) {
        const source = sample(lead + 3 * interval + frame, channel);
        const actual = sample(lead + hit * interval + frame, channel);
        assert.ok(Math.abs(actual - source * gain) <= 1);
      }
    }
  }
  assert.ok(pcm.subarray((lead + 4 * interval) * 4).some((v) => v !== 0));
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
    "finaleAward",
    "sessionTitle",
  ] as const)
    if (key !== "driveSpace") assert.equal(bank.get(key)!.level, 0.5, key);
  // These would clip at the level of the others.
  assert.equal(bank.get("superSessionTitle")!.level, 0.62);
  assert.equal(bank.get("driveSpace")!.level, 0.6);
  assert.equal(bank.get("driveBolt")!.level, 0.83);
});

await test("7揃いの実PCMは停止音と専用大当り音が重なっても出力圧縮の開始レベルに達しない", () => {
  // Decode the bank in memory. Check both channels, with no audio device.
  const mixed = new Float64Array(6 * 44100 * 2);
  const played: number[] = [];
  const cabinet = cabinetPlayer<{ duration: number; pcm: Buffer }, null>(
    async (receive) => {
      for (const id of ["reelStop", "jackpotHit"] as const) {
        const { buffer, level } = bank.get(id)!;
        const pcm = id === "jackpotHit" ? buffer.subarray(44) : buffer;
        receive(id, {
          level,
          buffer: { duration: pcm.length / (4 * 44100), pcm },
        });
      }
    },
    (_, { buffer, level }) => {
      played.push(level);
      for (let i = 0; i < buffer.pcm.length / 2; i++)
        mixed[i] += (buffer.pcm.readInt16LE(i * 2) * level) / 32768;
      return undefined;
    },
  );
  cabinet.playCue("seven", null);
  assert.deepEqual(played, [0.18, 0.19]);
  const peak = mixed.reduce((v, sample) => Math.max(v, Math.abs(sample)), 0);
  // The signal remains below the output knee even before master gain.
  assert.ok(peak > 0.36 && peak < 0.625, String(peak));
});

await test("開演サイレンとST突入は同じ長さでも異なる波形で、上乗せ・停止と同時に鳴らせる", () => {
  const siren = bank.get("sirenHigh")!;
  const entrance = bank.get("stEntry")!;
  assert.equal(siren.buffer.byteLength, entrance.buffer.byteLength);
  assert.notEqual(
    siren.buffer.readUInt32BE(44),
    entrance.buffer.readUInt32BE(44),
  );
  const first = Math.max(
    ...[44, 46].map((p) => Math.abs(siren.buffer.readInt16LE(p))),
  );
  assert.ok(first >= 32768 / 4, "サイレンは1フレーム目から鳴る");
  // Worst case: the three PCM peaks coincide, before master attenuation.
  for (const accent of ["buildUp", "hotCut"] as const) {
    const bound =
      siren.level + bank.get("reelStop")!.level + bank.get(accent)!.level;
    assert.ok(bound < 0.625, accent);
  }
});

await test("専用ゲインをかけたST突入音は曲の頭出し時に小さな余韻だけ残る", () => {
  const { buffer, level } = bank.get("stEntry")!;
  const rms = (ms: number) => {
    const first = 44 + 4 * Math.round((ms * 44100) / 1000);
    const samples = 2 * 2205; // Both channels over 50 ms.
    let power = 0;
    for (let i = 0; i < samples; i++)
      power += ((buffer.readInt16LE(first + i * 2) * level) / 32768) ** 2;
    return 10 * Math.log10(power / samples);
  };
  const tail = rms(stMusicDelay);
  assert.ok(tail > -42.1 && tail < -41.9, String(tail));
  assert.ok(rms(stMusicDelay - 1000) > tail + 12);
  assert.ok(rms(stMusicDelay + 300) < tail - 5);
});

await test("購入した PCM 音源は制作情報を含めず、ステレオPCMの秒数と個別音量を守る", () => {
  for (const [key, seconds, level] of wav) {
    const entry = bank.get(key)!;
    const buffer = entry.buffer;
    const length = seconds * 44100 * 4;
    assert.equal(entry.level, level);
    if (key === "reelStop") {
      assert.equal(buffer.length, length);
      continue;
    }
    assert.equal(buffer.length, length + 44);
    assert.equal(buffer.toString("ascii", 0, 4), "RIFF");
    assert.equal(buffer.readUInt32LE(4), buffer.length - 8);
    assert.equal(buffer.toString("ascii", 8, 16), "WAVEfmt ");
    assert.equal(buffer.readUInt32LE(16), 16);
    assert.equal(buffer.readUInt16LE(20), 1);
    assert.equal(buffer.readUInt16LE(22), 2);
    assert.equal(buffer.readUInt32LE(24), 44100);
    assert.equal(buffer.readUInt16LE(34), 16);
    assert.equal(buffer.toString("ascii", 36, 40), "data");
    assert.equal(buffer.readUInt32LE(40), length);
  }
});

await test("プログラムに埋め込んだ base64 からも、ファイルと同じ音を読み取る", async () => {
  const embedded = await readBank(
    packed.toString("base64"),
    (data) => Promise.resolve(Buffer.from(data)),
    roundTrip,
  );
  assert.deepEqual(embedded, bank);
});

await test("一部の音源を再生できなくても他の効果音は使える", async () => {
  const supported = await readBank(
    bytes,
    (data) => {
      if (new DataView(data).getUint32(0) !== 0x52494646)
        throw new Error("MP3 unsupported");
      return Promise.resolve(data.byteLength);
    },
    (pcm) => pcm.byteLength,
  );
  assert.deepEqual(
    [...supported.keys()],
    [
      "reelStop",
      "freeze",
      "reveal",
      "jackpot",
      "stEntry",
      "rise",
      ...stageCues.filter((key) => key !== "normalCut"),
      "sirenHigh",
      ...cues.slice(
        cues.indexOf("overlayIntroAHalf"),
        cues.indexOf("driveBlackout") + 1,
      ),
      "moveTitle",
      "rapidStop",
      "bonusTitle",
      "confirmation",
    ],
  );
});

await test("後続ヘッダーの欠落でデコード済みの効果音を失わない", async () => {
  const head = prefixSize + packed.readUInt32BE(5);
  const data = inflateSync(packed.subarray(head));
  const partial = Buffer.concat([
    packed.subarray(0, head),
    deflateSync(data.subarray(0, data.readUInt32BE(1) + 7)),
  ]);
  const first = await readBank(
    Uint8Array.from(partial).buffer,
    (clip) => Promise.resolve(clip.byteLength),
    (pcm) => pcm.byteLength,
  );
  assert.deepEqual([...first.keys()], ["reelStop", "freeze"]);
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
    "replay-win.mp3",
    "practice-start.mp3",
    "practice-red.mp3",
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

await test("入賞・練習・自作の音はモノラルの弱い立ち上がりも残し、他の音の頭は変えない", () => {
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
    for (const key of [
      "freeze",
      "reveal",
      "reelStop",
      "stEntry",
      "rise",
      "dialogue",
      "power",
      "result",
      "jackpot",
      ...stageCues,
      "sirenHigh",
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
    bytes,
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
  assert.equal(calls, cues.length - 1);
  assert.deepEqual(observed, [
    "reelStop",
    ...cues.filter((key) => key !== "reelStop"),
  ]);
});

await test("同期停止音の形式・長さ・音量が不正なバンクは音声を引き渡さない", async () => {
  for (const [offset, value] of [
    [0, 0],
    [5, 0],
    [5, 3],
    [5, 88201 * 4],
    [4, 0xff000000],
  ]) {
    const copy = bytes.slice(0);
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
  const header = Buffer.from(bank.get("jackpot")!.buffer.subarray(0, 44));
  const pcm = bank.get("reelStop")!.buffer;
  header.writeUInt32LE(pcm.length + 36, 4);
  header.writeUInt32LE(pcm.length, 40);
  const files = new Map(
    cues.map((cue) => [
      sampleInputs[cue][0],
      cue === "reelStop" ? Buffer.concat([header, pcm]) : bank.get(cue)!.buffer,
    ]),
  );
  const rebuilt = packSamples((name) => files.get(name)!);
  const fresh = await readBank(
    Uint8Array.from(rebuilt).buffer,
    (clip) => Promise.resolve(Buffer.from(clip)),
    roundTrip,
  );
  assert.deepEqual(fresh, bank);
});

await test("先頭の非同期デコードを待たず、末尾の効果音まで順に読み取る", async () => {
  let finish!: (value: number) => void;
  const slow = new Promise<number>((release) => {
    finish = release;
  });
  const order: string[] = [];
  let count = 0;
  const task = readBank(
    bytes,
    (input) => (++count === 1 ? slow : Promise.resolve(input.byteLength)),
    (pcm) => pcm.byteLength,
    (key) => {
      order.push(key);
      if (key === cues.at(-1)) finish(1);
    },
  );
  const result = await task;
  assert.deepEqual(order, [
    "reelStop",
    ...cues.filter((key) => key !== "reelStop" && key !== "freeze"),
    "freeze",
  ]);
  assert.equal(result.size, cues.length);
  assert.equal(order.at(-1), "freeze");
});

await test("PSV08の全6音が1ms以内に鳴り始め、打音やカットインを遅らせない", () => {
  for (const name of [...stageCues, "sirenHigh"] as const) {
    const clip = bank.get(name)!.buffer.subarray(44);
    let frame = 0;
    while (
      frame < 44 &&
      Math.abs(clip.readInt16LE(frame * 4)) < 164 &&
      Math.abs(clip.readInt16LE(frame * 4 + 2)) < 164
    )
      frame++;
    assert.ok(frame < 44, name);
  }
});
