import { dailyLocations } from "../daily-stage.ts";
import { debugBuild } from "../build.ts";
import { settingZeroNormalScale } from "../engine/settings.ts";
import type { GameState, Setting } from "../engine/types.ts";
import {
  byId,
  skills,
  secrets,
  type SkillId,
  type Skill,
  type Speech,
  type SkillLevel,
} from "./catalog.ts";
import * as g from "./progress.ts";
import { borrowed, canChangeSeat, canStrike } from "./progress.ts";
import { mysteryTile, paper, tile } from "./tile.ts";

export const num = (v: number) => v.toLocaleString("ja-JP");
type Geometry = ReturnType<typeof layout>;
type Marks = { open: SkillId | null; fresh: SkillId | null };
/** ゲームとコメント一覧で同じ顔を使う。4列×3行、左上から右へ 0〜11。 */
const speaker = { mel: "める", nagi: "ナギ" };
function portrait(who: keyof typeof speaker, face: number) {
  const x = ((face % 4) * 100) / 3;
  const y = Math.floor(face / 4) * 50;
  return `<span class="portrait" role="img" aria-label="${speaker[who]}" style="background-image:var(--${who});background-position:${x}% ${y}%"></span>`;
}
const COLUMNS = 5; // at の1つ目は 0.5〜4.5
const ROW = 100; // at の2つ目が1増えるごとの px
const TOP = 58;
const BOTTOM = 72; // 最下段のアイコンと価格の下に余白を残す

/** @returns 画面の幅に合わせた大きさと、スキルごとの中心の位置 */
export function layout(clientWidth: number) {
  const width = Math.min(500, clientWidth);
  const column = width / COLUMNS;
  const size = Math.min(62, column * 0.74);
  const pos = Object.fromEntries(
    skills.map(({ id, at: [x, y] }) => [
      id,
      { x: x * column, y: TOP + y * ROW },
    ]),
  );
  const height = TOP + Math.max(...skills.map((s) => s.at[1])) * ROW + BOTTOM;
  return { width, height, size, pos };
}

export function presentation(s: GameState) {
  const levelOf = (id: SkillId) => g.levelOf(s, id);
  const owned = (skill: Skill) => levelOf(skill.id) > 0;
  const isMax = (skill: Skill) => levelOf(skill.id) === skill.levels.length;
  const nextLevel = (skill: Skill) => g.nextLevel(s, skill);
  const progressCount = (skill: Skill) =>
    skill.cond ? g.count(s, skill.cond.count) : 0;
  const unitOf = (skill: Skill) => (skill.cond?.count === "games" ? "G" : "回");
  const missing = (skill: Skill) => g.missing(s, skill);
  const isLit = (skill: Skill) => !!g.active(s, skill.id);
  const status = (skill: Skill) => g.status(s, skill);
  const phase = (skill: Skill) => g.phase(s, skill);
  const activeLabel = () => `高確中 あと${s.skills?.high}G`;
  const waitLeft = (skill: Skill) => g.waitLeft(s, skill);
  const movable = (skill: Skill) => skill.id === "moveSeat";
  const waitSpan = (skill: Skill) =>
    movable(skill) ? g.moveSpan(s) : g.chargeSpan(s, skill);
  const seenSetting = () => g.seenSetting(s);
  const settingChoices = () => g.settingChoices(s);
  const chargeSpan = (skill: Skill) => g.chargeSpan(s, skill);
  const chargeCut = () => g.chargeCut(s);
  const usable = () => g.usable(s);
  const allMax = debugBuild && skills.every(isMax);
  const hiddenWords = secrets.filter(
    (key) => !allMax && !g.count(s, key.count),
  );
  const hush = (text: string) =>
    hiddenWords.reduce((t, k) => t.replaceAll(k.word, "？？？"), text);
  const button = (attrs: string, text: string | number) =>
    `<button type="button" ${attrs}>${text}</button>`;
  const price = (cost: number) => (cost ? num(cost) + "枚" : "無料");
  const disabled = (text: string) => button("disabled", text);
  const list = (...rows: ([string, string] | 0 | false)[]) =>
    `<dl>${rows
      .filter((row): row is [string, string] => !!row)
      .map(([term, body]) => `<div><dt>${term}</dt><dd>${body}</dd></div>`)
      .join("")}</dl>`;

  /** 今の状態を短い言葉で。例「Lv.3」「使える」「500枚で上げられる」 */
  function words(skill: Skill) {
    const have = levelOf(skill.id);
    const out = [];
    if (!have) out.push("未入手");
    else {
      if (skill.levels.length > 1) out.push("Lv." + have);
      const step = phase(skill);
      if (skill.toggle) out.push(isLit(skill) ? "オン" : "オフ");
      else if (skill.id === "stageMove" && s.skills?.destination)
        out.push("予約中：" + dailyLocations[s.skills.destination]);
      else if (skill.readsSetting) out.push(seenSetting());
      else if (movable(skill))
        out.push(
          step === "ready"
            ? "移動できる"
            : `移動まであと${num(waitLeft(skill))}G`,
        );
      else if (step === "active") out.push(activeLabel());
      else if (skill.charge && step)
        out.push(
          {
            set: skill.win ? "次のゲームで当選" : "次のゲームで引く",
            charge: "チャージ中",
            ready: "使える",
          }[step],
        );
      else out.push("入手ずみ");
    }
    if (status(skill) === "can")
      out.push(
        `${price(nextLevel(skill).cost)}で${have ? "上げられる" : "買える"}`,
      );
    return out;
  }
  /** 読み上げ用 */
  const describe = (skill: Skill) => words(skill).join("、");

  // ---- ボタン ----
  function buyButton(skill: Skill) {
    if (isMax(skill) || phase(skill) === "active") return "";
    const next = nextLevel(skill);
    const have = levelOf(skill.id);
    switch (status(skill)) {
      case "locked":
        return disabled("累計200Gで解放");
      case "can":
        return button(
          'class="buy" data-do="buy"',
          `${price(next.cost)}で${have ? `Lv.${have + 1}に上げる` : "手に入れる"}`,
        );
      case "cond":
        return disabled(
          `条件まであと${num(next.n - progressCount(skill))}${unitOf(skill)}`,
        );
      default:
        return disabled(`メダルがあと${num(next.cost - usable())}枚必要`);
    }
  }
  function flagButton(skill: Skill) {
    const step = phase(skill);
    const flag = s.skills?.flag;
    if (step === "active") return disabled(activeLabel());
    if (step === "set")
      return disabled(hush(skill.win || "次のゲームで必ず引きます"));
    if (step === "charge")
      return disabled(`チャージ中　あと${num(waitLeft(skill))}G`);
    if (s.spin) return disabled("リール停止後に使えます");
    if (skill.win && !canStrike(s)) return disabled("通常時の当選前に使えます");
    if (flag)
      return disabled(`先に「${hush(byId[flag].name)}」を消化してください`);
    return button('class="buy" data-do="use"', "使う");
  }
  function moveButton(skill: Skill) {
    if (phase(skill) !== "ready")
      return disabled(`移動まであと${num(waitLeft(skill))}G`);
    return button(
      (status(skill) === "can" ? "" : 'class="buy" ') + 'data-do="move"',
      "台を移動する",
    );
  }
  /** 番号を選び、下のボタンで確定する */
  function settingDial(dialed: Setting | null) {
    const { setting } = s;
    const choices = settingChoices();
    const picked = dialed ?? setting;
    const special: Partial<Record<Setting, string>> = {
      7: 'class="seven" ',
      0: 'class="zero" ',
    };
    const numbers = choices.map((v) =>
      button(
        `${special[v] || ""}data-seat="${v}" aria-pressed="${picked === v}" aria-label="設定${v}"`,
        v,
      ),
    );
    return (
      `<div class="dial${choices.length > 7 ? " two" : ""}" role="group" aria-label="この台の設定">${numbers.join("")}</div>` +
      (picked === setting
        ? disabled("変える設定を選んでください")
        : button(
            'class="buy" data-do="setting"',
            `設定${picked}に変えて0Gから始める`,
          ))
    );
  }
  function buttons(skill: Skill, dialed: Setting | null) {
    let html = buyButton(skill);
    if (!owned(skill)) return html;
    if (skill.toggle)
      html += button(
        'data-do="toggle"',
        isLit(skill) ? skill.toggle.off : skill.toggle.on,
      );
    if (skill.id === "stageMove") {
      const destination = s.skills?.destination;
      const options = Object.entries(dailyLocations)
        .filter(([place]) => place !== s.daily.place)
        .map(
          ([place, name]) =>
            `<option value="${place}"${place === destination ? " selected" : ""}>${name}</option>`,
        );
      html +=
        `<select aria-label="次の日常ステージ" id="stageDestination">` +
        `<option value="" disabled${destination ? "" : " selected"}>行き先を選んで予約</option>${options.join("")}</select>`;
      if (destination)
        html += button('data-do="cancelStage"', "予約を取り消す");
    }
    if (skill.charge) html += flagButton(skill);
    if (skill.settings || movable(skill)) {
      if (!canChangeSeat(s))
        html += disabled(
          s.skills?.flag
            ? "先に予約したフラグを消化してください"
            : "遊技の区切りで変更できます",
        );
      else {
        if (s.mode !== "normal" || s.cue || s.pledge || s.park)
          html += "<small>変更すると進行中の遊技は終了します。</small>";
        html += skill.settings ? settingDial(dialed) : moveButton(skill);
      }
    }
    return html;
  }

  // ---- 説明 ----
  function effectNote(level: SkillLevel) {
    return level.note ?? "";
  }
  function facts(skill: Skill) {
    const have = levelOf(skill.id);
    const next = nextLevel(skill);
    const max = isMax(skill);
    let html = "";
    if (skill.charge) {
      const span = chargeSpan(skill);
      const cut = chargeCut();
      html += list([
        "チャージ",
        (span
          ? `使ってから${num(span)}G`
          : skill.duration
            ? "なし。高確終了後に使えます"
            : "なし。毎ゲーム使えます") + (cut ? `（${cut}%短縮中）` : ""),
      ]);
    }
    if (have && (skill.readsSetting || skill.settings)) {
      const seen = seenSetting();
      html += list([
        "この台",
        `<b>${seen}</b>${seen.includes("〜") ? "のどれか" : ""}`,
      ]);
    }
    if (skill.duration && s.skills?.lastHigh != null)
      html += list([
        "前回",
        s.skills.lastHigh
          ? s.skills.lastHigh + "G目に中段チェリー当選！ 高確終了"
          : "10G経過で高確終了",
      ]);
    if (next.note)
      html += list(
        have && ["今", effectNote(skill.levels[have - 1])],
        !max && [have ? "次" : "効果", `Lv.${have + 1}　${effectNote(next)}`],
      );
    if (!max) {
      const requirement = skill.cond?.text ?? "";
      const done = Math.min(progressCount(skill), next.n);
      const width = !next.n ? 100 : (100 * done) / next.n;
      const debt = borrowed(s) && status(skill) === "poor";
      html +=
        '<div class="requirements">' +
        list(
          [
            "条件",
            !next.n
              ? "メダルのみ"
              : `${hush(requirement).replace("{n}", num(next.n))}　<b>${num(done)}／${num(next.n)}</b><span class="gauge"><i style="width:${width}%"></i></span>`,
          ],
          [
            "メダル",
            (next.cost ? price(next.cost) : "不要") +
              (debt
                ? `（借りたメダルの残り${num(borrowed(s))}枚は使えません）`
                : ""),
          ],
        ) +
        "</div>";
    }
    return html;
  }

  /** 取得前は最初のレベル、取得済みなら現在のレベルの台詞を出す。 */
  function speech([who, face, line]: Speech) {
    return `<p class="say">${portrait(who, face)}「${hush(line)}」</p>`;
  }

  /** @param dialed 設定変更キーで選んでいる番号。選んでいなければ null */
  function sheetHtml(skill: Skill, dialed: Setting | null) {
    if (missing(skill)) {
      // 未公開の中間スキルを飛ばし、今目指せる前提までさかのぼる。
      let target = skill;
      let pre = byId[missing(target)!];
      while (missing(pre)) {
        target = pre;
        pre = byId[missing(target)!];
      }
      const need = target.needs[pre.id]!;
      const icon = tile(pre, owned(pre) ? "lit" : status(pre), {
        have: levelOf(pre.id),
      });
      const label = hush(pre.name) + (need > 1 ? " Lv." + need : "");
      const jump = button(
        `class="go-pre" data-jump="${pre.id}"`,
        `${icon}先に「${label}」が必要`,
      );
      return `<div class="who">${mysteryTile()}<div><h3 id="sheet-title">？？？</h3><p>前提スキルを取得すると公開されます</p></div></div><div class="cta">${jump}</div>`;
    }
    const have = levelOf(skill.id);
    const leveled = skill.levels.length > 1;
    const look = !have
      ? status(skill)
      : isLit(skill) && phase(skill) !== "charge"
        ? "lit"
        : "off";
    let about = skill.duration
      ? `次のゲームから最大${skill.duration}G、中段チェリー当選確率が${effectNote(skill.levels[Math.max(0, have - 1)])}になります。中段チェリーに当選すると終了します。`
      : skill.about;
    if (skill.id === "trainingInvite" && s.setting === 0)
      about += `設定0では、表示した確率の${settingZeroNormalScale * 100}%で抽選します。`;
    const title =
      hush(skill.name) + (leveled ? " Lv." + Math.max(1, have) : "");
    const state = words(skill)
      .slice(leveled && have ? 1 : 0, leveled && have ? 2 : 1)
      .join(" ");
    return (
      `<div class="who" style="--stock:${paper[skill.branch]}">${tile(skill, look, { have })}<div><h3 id="sheet-title">${title}</h3>` +
      `<p>${state}</p></div></div>` +
      `<p class="about">${hush(about)}</p>${facts(skill)}<div class="cta">${buttons(skill, dialed)}</div>` +
      speech(skill.say || skill.levels[Math.max(0, have - 1)].say!)
    );
  }

  /** 前提のスキルから下のスキルへの線 */
  function wires({ width, height, pos }: Geometry, fresh: SkillId | null) {
    let glow = "";
    for (const skill of skills)
      for (const from of Object.keys(skill.needs)) {
        const a = pos[from];
        const b = pos[skill.id];
        const locked = missing(skill);
        const line = locked
          ? 'stroke="#aa9883" stroke-dasharray="4 6" opacity=".6"'
          : `stroke="${paper[skill.branch]}"`;
        const route =
          a.y === b.y
            ? `H${b.x}`
            : skill.id === "autoPlay"
              ? `V${a.y + ROW / 2}H${b.x}V${b.y}`
              : `V${b.y - ROW / 2}H${b.x}V${b.y}`;
        glow += `<path class="${fresh === skill.id ? "now" : ""}" d="M${a.x} ${a.y}${route}" ${line} stroke-width="2.5"/>`;
      }
    return `<svg class="wires" width="${width}" height="${height}" fill="none" stroke-linecap="round" aria-hidden="true">${glow}</svg>`;
  }

  /** アイコンの下に出す値段・残りG数 */
  function tag(skill: Skill, state: string, step: string) {
    // レベルを上げられる間も待ち時間を表示する。価格は詳細で確認できる。
    if (step === "charge")
      return `<span class="price wait">あと${num(waitLeft(skill))}G</span>`;
    if (step === "active")
      return `<span class="price active">${activeLabel()}</span>`;
    if (skill.id === "stageMove" && s.skills?.destination)
      return '<span class="price">予約中</span>';
    if (step === "set") return '<span class="price">次のゲーム</span>';
    if (state === "can" || (state === "poor" && !owned(skill)))
      return `<span class="price">${nextLevel(skill).cost ? num(nextLevel(skill).cost) : "無料"}</span>`;
    if (skill.readsSetting && owned(skill))
      return `<span class="price wait">${seenSetting()}</span>`;
    return "";
  }

  function node(skill: Skill, { size, pos }: Geometry, { open, fresh }: Marks) {
    const state = status(skill);
    const have = levelOf(skill.id);
    const step = phase(skill);
    const waiting = step === "charge";
    const more = state === "can" ? " more" : "";
    const look = waiting
      ? "off charge" + more
      : have
        ? (isLit(skill) ? "lit" : "off") + more
        : state;
    let progress = 0;
    if (waiting)
      progress = Math.max(1, 100 - (100 * waitLeft(skill)) / waitSpan(skill));
    else if (state === "cond" && !have)
      progress = Math.max(
        1,
        Math.min(100, (100 * progressCount(skill)) / nextLevel(skill).n),
      );
    const { x, y } = pos[skill.id];
    const hidden = !!missing(skill);
    const cls =
      "node" +
      (state === "can" ? " ready" : "") +
      (fresh === skill.id ? " new" : "");
    return (
      `<button type="button" class="${cls}" data-id="${skill.id}" aria-expanded="${open === skill.id}"` +
      ` aria-label="${hidden ? "？？？、前提スキルが必要" : hush(skill.name) + "、" + describe(skill)}" style="left:${x}px;top:${y}px;--size:${size}px">` +
      `${hidden ? mysteryTile() : tile(skill, look, { progress, have }) + tag(skill, state, step)}</button>`
    );
  }

  /** @param marks open 説明を開いているスキル、fresh 今買ったスキル */
  const treeHtml = (geo: Geometry, marks: Marks) =>
    `<div class="lane" style="width:${geo.width}px;height:${geo.height}px">` +
    wires(geo, marks.fresh) +
    skills.map((skill) => node(skill, geo, marks)).join("") +
    "</div>";

  return { treeHtml, sheetHtml };
}
