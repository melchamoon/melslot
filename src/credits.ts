import { bonusTracks } from "./bonus-track.ts";
import { asset } from "./files.ts";

const bonusSongs = [
  "赤7シングル　" + bonusTracks.singleBonus.title,
  "青7　" + bonusTracks.blueBonus.title,
  "赤7ダブル・DUAL BONUS　" + bonusTracks.originalBonus.title,
  "プロローグBONUS　" + bonusTracks.prologueBonus.title,
];
export const bonusCredit = bonusSongs.join("\n");
export const soundCredit = "効果音：hitoshi by Senses Circuit";
export const soundSource = "https://www.senses-circuit.com/";
export const bellCredit = "効果音：Springin’ Sound Stock";
export const bellSource =
  "https://www.springin.org/sound-stock/category/system/";

export const navCredit = "効果音：Video game treasure by Mixkit";
export const navSource = "https://mixkit.co/free-sound-effects/game/";

export const navLicense = "Mixkit Free License";

export const rareNavCredit = "効果音：New Skill 02.wav by LilMati";
export const rareNavSource =
  "https://freesound.org/people/LilMati/sounds/523754/";
export const rareNavLicense = "CC0";

const library = soundSource + "sounds/bgm/";
export const musicCredits = [
  {
    label: "BGM：hitoshi by Senses Circuit",
    songs: [
      { name: "夜の公園　ループ#164", url: library + "loop164/" },
      { name: "練習　ループ#160", url: library + "loop160/" },
      { name: "和楽器セッション　ループ#158", url: library + "loop158/" },
      { name: "アンコール　ループ#10", url: library + "loop10/" },
      {
        name: "DUAL DRIVE　" + bonusTracks.driveBonus.title,
        url: library + "the-big-four/",
      },
      { name: "ボーナス終了　ジングル#22", url: library + "jingle-22/" },
    ],
  },
  {
    label: "BGM：TAZ by Senses Circuit",
    songs: [
      { name: "セッション　ループTAZ#04", url: library + "loop-taz-04/" },
      { name: "ST　ループTAZ#1", url: library + "loop-taz-01/" },
    ],
  },
];

function creditLink(url: string, label: string, note = "") {
  return (
    '<a href="' +
    url +
    '" target="_blank" rel="noopener noreferrer" title="新しいタブで開く"><span>' +
    label +
    (note ? "<small>" + note + "</small>" : "") +
    '</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 4h7v7M20 4 10 14M9 5H4v15h15v-5"/></svg></a>'
  );
}

export function credits() {
  return (
    '<div id="credits">' +
    '<div class="credit-songs"><strong>ボーナス中の楽曲</strong>' +
    bonusSongs.map((line) => "<span>" + line + "</span>").join("") +
    "</div>" +
    creditLink(soundSource, soundCredit) +
    creditLink(bellSource, bellCredit) +
    creditLink(navSource, navCredit, navLicense) +
    creditLink(rareNavSource, rareNavCredit, rareNavLicense) +
    musicCredits
      .map(
        ({ label, songs }) =>
          '<div class="credit-songs"><strong>' +
          label +
          "</strong>" +
          songs.map(({ name, url }) => creditLink(url, name)).join("") +
          "</div>",
      )
      .join("") +
    creditLink(
      asset("fonts/OFL.txt"),
      "書体：Dela Gothic One、RocknRoll One、Reggae One、Russo One、DSEG7、Noto Sans JP、Noto Serif JP",
      "Copyright 2020 The Dela Gothic Project Authors<br>" +
        "Copyright 2020 The RocknRoll Project Authors<br>" +
        "Copyright 2020 The Reggae Project Authors<br>" +
        "Copyright (c) 2011-2012, Jovanny Lemonad<br>" +
        "Copyright (c) 2017, keshikan<br>" +
        "Copyright 2014-2021 Adobe<br>" +
        "Copyright 2012 Google Inc.<br>SIL Open Font License 1.1",
    ) +
    "</div>"
  );
}
