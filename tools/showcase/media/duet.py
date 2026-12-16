"""Validate the DUAL cut against accepted inputs before adding its soundtrack."""


GAIN_INTROS = {
    "overlayResultSmallB": "overlayIntroAHalf",
    "overlayResultMediumB": "overlayIntroBHalf",
    "overlayResultLargeB": "overlayIntroCHalf",
}
GAIN_INTRO_SECONDS = 0.5


def gain_result(added):
    if not added:
        return ""
    if added < 100:
        return "overlayResultSmallB"
    return "overlayResultMediumB" if added < 300 else "overlayResultLargeB"


def duet_cues(segment, recording, cues, emit):
    rows = recording["draws"]
    sirens = [cue for cue in cues if cue["key"] == "sirenHigh"]
    if segment != "drive":
        if sirens or any(row.get("drive") for row in rows):
            raise ValueError(f"{segment}: unexpected DUAL event")
        return

    modes = [(row.get("drive") or {}).get("mode") for row in rows]
    if modes != [None, *(["legend"] * 7), "bonus", "bonus", "bonus"]:
        raise ValueError("DUAL: missing notice, seven DRIVE games or payout")
    start = rows[1]["lever"]
    strike = start + 2.4
    payout = rows[modes.index("bonus")]["lever"]
    music = [(ch["bgm"], ch["time"]) for ch in recording["chapters"]]
    if (len(music) != 3 or music[0][0] != "notice" or music[0][1] > rows[0]["lever"]
            or music[1:] != [("driveBonus", start + 4), ("originalBonus", payout)]):
        raise ValueError("DUAL: wrong music or lever")
    fanfare = [cue["time"] for cue in cues if cue["key"] == "jackpot"]
    if fanfare != [rows[0]["lever"]] or len(sirens) != 1 or sirens[0]["time"] != strike:
        raise ValueError("DUAL: notice and logo strike must each have a single cue")
    # Cut the jingle at blackout. The siren waits for the logo.
    emit("jackpot", rows[0]["lever"], "dual-notice", start)
    emit("driveBlackout", start, "dual-blackout")
    emit("sirenHigh", strike, "dual-start", payout)
    if any(e["key"] in (*GAIN_INTROS, *GAIN_INTROS.values(), "buildUp", "hotCut") for e in cues):
        raise ValueError("DUAL: duplicate gain")
    total = 0
    gains = []
    for row in rows[1:]:
        at, step = row["time"], row["drive"]
        stops = sorted(e["time"] for e in cues if e["key"] == "reelStop" and row["lever"] < e["time"] <= at)
        if len(stops) != 3 or stops[-1] != at or stops[0] < start + 4:
            raise ValueError("DUAL: missing third stop")
        added = step["total"] - total
        total = step["total"]
        if not isinstance(added, int) or added < 0 or step["added"] != added:
            raise ValueError("DUAL: inconsistent increase")
        note = gain_result(added)
        if step["note"] != note:
            raise ValueError("DUAL: wrong gain sound")
        if note:
            gains.append((at, note))
    boundaries = [at for at, _ in gains] + [
        e["time"] for e in cues if e["key"] == "overlayResultRainbowB"
    ]
    for at, note in gains:
        end = min((time for time in boundaries if time > at), default=None)
        result = at + GAIN_INTRO_SECONDS
        emit(GAIN_INTROS[note], at, "dual-intro", end)
        if end is None or result < end:
            emit(note, result, "dual-gain", end)
