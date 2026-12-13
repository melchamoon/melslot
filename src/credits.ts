import { bonusTitle } from "./bonus-track.ts";
import { asset } from "./files.ts";

export const bonusCredit = "ボーナス　" + bonusTitle;
export const soundCredit = "効果音：hitoshi by Senses Circuit";
export const soundSource = "https://www.senses-circuit.com/";
export const reelSource = "https://github.com/melchamoon/melzon";

const library = soundSource + "sounds/bgm/";
export const musicCredits = [
  {
    label: "BGM：hitoshi by Senses Circuit",
    songs: [
      { name: "練習　ループ#160", url: library + "loop160/" },
      { name: "和楽器セッション　ループ#158", url: library + "loop158/" },
      { name: "ボーナス確定　ジングル#24", url: library + "jingle-24/" },
      { name: "ボーナス終了　ジングル#22", url: library + "jingle-22/" },
    ],
  },
  {
    label: "BGM：TAZ by Senses Circuit",
    songs: [
      { name: "セッション　ループTAZ#04", url: library + "loop-taz-04/" },
      { name: "AT　ループTAZ#1", url: library + "loop-taz-01/" },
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
    '<details id="credits"><summary>著作権・クレジット</summary>' +
    '<div class="credit-songs"><strong>オリジナル曲</strong><span>' +
    bonusCredit +
    "</span></div>" +
    creditLink(soundSource, soundCredit) +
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
      reelSource,
      "図柄：melchamoon/melzon",
      "ベル・チェリー・スイカ",
    ) +
    creditLink(
      asset("fonts/OFL.txt"),
      "書体：Dela Gothic One",
      "Copyright 2020 The Dela Gothic Project Authors<br>SIL Open Font License 1.1",
    ) +
    "</details>"
  );
}
