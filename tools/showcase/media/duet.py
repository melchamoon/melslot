"""Validate the DUAL cut against accepted inputs before adding its soundtrack."""


def duet_cues(segment, recording, cues, emit):
    rows = recording["draws"]
    sirens = [cue for cue in cues if cue["key"] == "sirenHigh"]
    if segment != "drive":
        if sirens or any(row.get("drive") for row in rows):
            raise ValueError(f"{segment}: unexpected DUAL event")
        return

    modes = [(row.get("drive") or {}).get("mode") for row in rows]
    if modes != [None, *(["legend"] * 8), "bonus", "bonus", "bonus"]:
        raise ValueError("DUAL: missing notice, extension or payout")
    start = rows[1]["lever"]
    payout = rows[modes.index("bonus")]["lever"]
    music = [(ch["bgm"], ch["time"]) for ch in recording["chapters"]]
    if (len(music) != 3 or music[0][0] != "notice" or music[0][1] > rows[0]["lever"]
            or music[1:] != [("driveBonus", start), ("originalBonus", payout)]):
        raise ValueError("DUAL: wrong music or lever")
    fanfare = [cue["time"] for cue in cues if cue["key"] == "jackpot"]
    if fanfare != [rows[0]["lever"]] or len(sirens) != 1 or sirens[0]["time"] != start:
        raise ValueError("DUAL: notice and first active lever must each have a single cue")
    emit("sirenHigh", start, "dual-start", payout)
    # These two sounds are supplied by the editor using measured advances,
    # not the full figure on the closing lamp or the net of a paid win.
    if any(e["key"] in ("buildUp", "hotCut") for e in cues):
        raise ValueError("DUAL: duplicate gain")
    total = 0
    for i, row in enumerate(rows[1:], 1):
        at, step = row["time"], row["drive"]
        stops = sorted(e["time"] for e in cues if e["key"] == "reelStop" and row["lever"] < e["time"] <= at)
        if len(stops) != 3 or stops[-1] != at:
            raise ValueError("DUAL: missing third stop")
        added = step["total"] - total
        total = step["total"]
        if not isinstance(added, int) or added < 0 or step["added"] != added:
            raise ValueError("DUAL: inconsistent increase")
        note = "hotCut" if added >= 100 else "buildUp" if added else ""
        if step["note"] != note:
            raise ValueError("DUAL: wrong gain sound")
        if note:
            following = rows[i + 1]["lever"] if i + 1 < len(rows) else None
            emit(note, at, "dual-gain", following)
