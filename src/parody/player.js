import * as palette from "./palette.js";
import { drawing } from "./drawing.js";
import { lettering } from "./lettering.js";
import { transition } from "./transition.js";
import scenes from "./scenes.js";
const { W, H, GAP, mk } = palette;
// Match bonus music at -14 LUFS before scene ducking. Most recordings
// measure -18.4 LUFS, except the quieter theme and the ordinary cafe opening.
function musicGain(id, song) {
  if (id === "stick" && song === "theme") return 2.344;
  if (id === "cardduel" && song === "normal") return 1;
  return 1.66;
}
export function player(cv, D, mode, im, hit, buf, bus) {
  const main = cv.getContext("2d"),
    state = {
      c: main,
    },
    S = {},
    st = {},
    SEQ = D.games.map((b) => ({
      b,
    }));
  const bad = (message) => {
    throw Error(D.id + " " + message);
  };
  const A = () => bus.ac,
    clock = () => performance.now();
  let muted = false,
    voices = [],
    cur = null,
    want = null,
    ducked = false;
  function snd(k, at = 0, g = 1, op = false) {
    if (!D.sfx[k]) {
      bad("音がありません: " + k);
      return;
    }
    const b = hit[k];
    if (muted || !b) return;
    const a = A();
    const t = a.currentTime + at / 1000,
      s = a.createBufferSource(),
      v = a.createGain(),
      m = D.sfx[k][1];
    s.buffer = b;
    v.gain.value = m.gain * g;
    if (m.loop) {
      s.loop = true;
      s.loopStart = m.loop;
      s.loopEnd = m.loop * 2;
      v.gain.setValueAtTime(m.gain * g, t + 12);
      v.gain.linearRampToValueAtTime(0, t + 16);
    }
    s.connect(v);
    v.connect(bus.fx);
    s.start(t);
    if (m.loop) s.stop(t + 16.1);
    if (!op) {
      const q = {
        s,
        v,
      };
      voices.push(q);
      s.onended = () => {
        voices = voices.filter((x) => x !== q);
      };
    }
  }
  // 鳴っている効果音を d 秒で消す
  function hush(d = 0.12) {
    if (!bus.ac) return;
    const t = bus.ac.currentTime;
    voices.forEach(({ s, v }) => {
      v.gain.cancelScheduledValues(t);
      v.gain.setValueAtTime(v.gain.value, t);
      v.gain.linearRampToValueAtTime(0, t + d);
      s.stop(t + d + 0.01);
    });
    voices = [];
  }
  // from を渡すと、同じ曲でもその秒から弾き直す。id が null なら fade 秒で止める
  function music(k, fade = 0.1, from) {
    if (k && !D.bgm[k]) {
      bad("曲がありません: " + k);
      k = null;
    }
    want = k;
    ducked = false;
    const ok = !muted && k && buf[k] && bus.ac;
    if (cur && (!ok || cur.id !== k || from != null)) {
      const t = bus.ac.currentTime,
        { s: locals, g: localg } = cur;
      localg.gain.cancelScheduledValues(t);
      localg.gain.setValueAtTime(localg.gain.value, t);
      localg.gain.linearRampToValueAtTime(0, t + fade);
      locals.stop(t + fade + 0.05);
      cur = null;
    }
    if (!ok || cur) return;
    const a = A(),
      s = a.createBufferSource(),
      g = a.createGain();
    const gain = musicGain(D.id, k);
    g.gain.value = gain;
    s.buffer = buf[k];
    s.loop = true;
    s.loopStart = 0.1;
    s.loopEnd = 0.1 + D.bgm[k][1];
    s.connect(g);
    g.connect(bus.tune);
    s.start(0, from || 0);
    cur = {
      id: k,
      gain,
      s,
      g,
    };
  }
  // 曲の音量を d 秒で v 倍にする。次の場面で元に戻る
  function duck(v, d = 0.4) {
    ducked = v !== 1;
    if (cur) {
      const t = bus.ac.currentTime;
      cur.g.gain.cancelScheduledValues(t);
      cur.g.gain.setValueAtTime(cur.g.gain.value, t);
      cur.g.gain.linearRampToValueAtTime(cur.gain * v, t + d);
    }
  }
  const kit = {
    ...palette,
    S,
    PT: D.points,
    musicOn: bus.musicOn,
    c: main,
    state,
    D,
    im,
    bad,
    mode,
    snd,
    hush,
    music,
    duck,
  };
  Object.assign(kit, drawing(kit));
  Object.assign(kit, lettering(kit));
  Object.assign(kit, transition(kit));
  kit.mode = () => mode;
  const rewardTag = scenes[D.id](kit);
  const whites = (s) =>
    [
      ...((s.tr || "fade") === "flash" ? [[0, 0.96]] : []),
      ...(s.white || []).map((v) => (Array.isArray(v) ? v : [v, 0.95])),
    ].sort((a, b) => a[0] - b[0]);
  let snap = null,
    flashes = [];
  const grab = () => {
    snap ??= mk(W, H);
    snap.getContext("2d").drawImage(cv, 0, 0);
  };
  function songAt(g, i) {
    for (let a = g; a >= 0; a--)
      for (let b = a === g ? i : SEQ[a].b.length - 1; b >= 0; b--) {
        const v = S[SEQ[a].b[b]].bgm;
        if (v !== undefined)
          return {
            own: a === g && b === i,
            v,
          };
      }
    return {
      own: false,
      v: null,
    };
  }
  function show(g, i, auto) {
    const k = SEQ[g].b[i],
      s = S[k];
    if (st.beat) grab();
    const n = clock();
    Object.assign(st, {
      g,
      i,
      beat: k,
      t0: n,
      q: [],
      tr: s.tr || "fade",
      jump: null,
    });
    // 早押しで白い光が近づいたときは、後のほうを弱くする
    flashes = flashes.filter((localv) => localv <= n);
    st.white = whites(s).map(([ms, locala]) => {
      const localv2 = n + ms,
        ok = flashes.every((q) => Math.abs(q - localv2) >= GAP);
      if (ok) flashes.push(localv2);
      return [ms, ok ? locala : locala * 0.1];
    });
    flashes = flashes.slice(-8);
    hush(s.keep ?? (auto ? 0.35 : 0.12));
    const { own, v } = songAt(g, i),
      [m, o = {}] = Array.isArray(v) ? v : [v];
    if (own)
      st.q.push({
        t: n + (o.at || 0),
        f: () => music(m, o.fade ?? (m ? 0.05 : 0.3), o.from),
      });
    else if (m !== want) music(m, 0.05);
    else if (ducked) duck(1, 0.2);
    const a = (ms, f, gain) =>
      typeof f === "function"
        ? st.q.push({
            t: n + ms,
            f,
          })
        : snd(f, ms, gain);
    try {
      s.enter?.(a);
    } catch (e) {
      bad("enter で止まりました: " + e.message);
    }
    tick();
  }
  const fire1 = (x) => {
    try {
      x.f();
    } catch (e) {
      bad("enter で予約した処理が止まりました: " + e.message);
    }
  };
  function tick() {
    if (!st.beat) return;
    const n = clock();
    st.q
      .filter((x) => x.t <= n)
      .sort((a, localb) => a.t - localb.t)
      .forEach((x) => {
        st.q.splice(st.q.indexOf(x), 1);
        fire1(x);
      });
    const b = SEQ[st.g].b;
    if (st.i < b.length - 1 && n - st.t0 >= S[st.beat].len)
      show(st.g, st.i + 1, true);
  }
  function frame(k, t, prev, tr = S[k].tr || "fade", white = whites(S[k])) {
    state.scene = k;
    const c = (state.c = main);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    c.filter = "none";
    const draw = () => {
      c.save();
      try {
        S[k].draw(t);
      } catch (e) {
        bad(
          "draw が " + Math.round(t) + " ミリ秒で止まりました: " + e.message,
          "draw" + e.message,
        );
      }
      c.restore();
      c.globalAlpha = 1;
    };
    kit.TR[tr](t, prev, draw, S[k].bands || ["#ff5a7a", "#ffd34d", "#5ccbff"]);
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (const [ms, a] of white) {
      const p = (t - ms) / GAP;
      if (p >= 0 && p < 1) kit.wash("#fff", (1 - p) ** 1.4 * a);
    }
  }
  let raf = 0,
    onComplete;
  function render() {
    tick();
    const t = clock() - st.t0;
    frame(st.beat, t, snap, st.tr, st.white);
    // Use the frame that shows NEXT, including the same pause on the last
    // game where the tag itself is omitted. Earlier cuts advance in tick().
    if (
      onComplete &&
      st.i === SEQ[st.g].b.length - 1 &&
      t >= kit.cue(st.beat)
    ) {
      const done = onComplete;
      onComplete = undefined;
      done();
    }
    raf = requestAnimationFrame(render);
  }
  function mute() {
    muted = true;
    hush();
    music(null);
  }
  return {
    mute,
    rewardTag,
    resumeMusic() {
      if (!muted && want && !cur) music(want);
    },
    playing: () => !!onComplete,
    play(turn, restore, done) {
      onComplete = done;
      cancelAnimationFrame(raf);
      const g = turn - 1;
      if (restore) {
        const i = SEQ[g].b.length - 1,
          beat = SEQ[g].b[i];
        Object.assign(st, {
          g,
          i,
          beat,
          t0: clock() - kit.cue(beat) - 500,
          q: [],
          white: [],
          tr: "fade",
        });
        const { v } = songAt(g, i);
        music(Array.isArray(v) ? v[0] : v);
      } else show(g, 0, false);
      render();
    },
    stop() {
      cancelAnimationFrame(raf);
      mute();
    },
  };
}
