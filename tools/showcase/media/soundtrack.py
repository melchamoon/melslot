"""Reconstruct two-channel programme audio from accepted actions and the game banks."""

from array import array

from duet import GAIN_INTROS, GAIN_INTRO_SECONDS, duet_cues, gain_result

from banks import BONUS, CHANNELS, PUBLIC, RATE, STAGE, ST_TRACKS, ZONES, bonus, decode, effects, zone

# Broadcast mix levels are applied once to each full-band source. The score
# bank's gains apply to interactive play; here the dialogue needs more space.
LEVELS = {
    "rehearsal": 0.47,
    "session": 0.49,
    "festival": 0.42,
    "live": 0.44,
    "encore": 0.28,
    "normal": 0.83 * 0.8,
    "chance": 0.85,
    "cz": 0.62,
    "songDrum": 0.7,
    "songDuo": 0.7,
    "songGuitar": 0.7,
    "rush": 0.59,
    "upper": 0.54,
    "bonus": 0.58,
    "notice": 0,
    "result": 0,
    "park": 0.46 * 0.8,
    # Match the relative level of each game pack. Only DRIVE is quieter.
    **{key: 0.75 * (track["gain"] / BONUS["originalBonus"]["gain"]) for key, track in BONUS.items()},
}


def blue_additions(segment, recording, cues):
    """Match each SKY BONUS addition and the final decision to a third stop."""
    marks = [e for e in recording.get("evidence", []) if e["kind"] == "blue-add"]
    totals = [e for e in recording.get("evidence", []) if e["kind"] == "blue-total"]
    notes = [e for e in cues if e.get("trigger") == "blue-add" or e["key"] in GAIN_INTROS]
    if not marks and not notes and not totals and segment != "premium":
        return
    if segment != "premium" or len(marks) != 7 or len(notes) != len(marks):
        raise ValueError(f"{segment}: expected seven SKY BONUS additions")
    draws = recording["draws"]
    by_stop = {draw["time"]: i for i, draw in enumerate(draws)}
    total = 0
    first = by_stop.get(marks[0]["time"])
    if first is None or first + len(marks) + 1 >= len(draws):
        raise ValueError(f"{segment}: incomplete SKY BONUS sequence")
    for index, (mark, note) in enumerate(zip(marks, notes), first):
        draw = draws[index]
        at = draw["time"]
        added = mark["added"]
        total += added
        if mark["step"] != 4 or mark["value"] != total or added not in (50, 100, 200, 300):
            raise ValueError(f"{segment}: inconsistent SKY BONUS total at {at}")
        key = gain_result(added)
        if (mark["time"] != at or note["time"] != at or note["key"] != key
                or note.get("trigger") != "blue-add"):
            raise ValueError(f"{segment}: SKY BONUS sound out of sync at {at}")
        if sum((e["key"] in GAIN_INTROS or e["key"] == "skillUp")
               and abs(e["time"] - at) < 0.005 for e in cues) != 1:
            raise ValueError(f"{segment}: duplicated SKY BONUS sound at {at}")

    closing, payout = draws[index + 1:index + 3]
    at = closing["time"]
    if len(totals) != 1 or totals[0]["value"] != total or totals[0]["time"] != at:
        raise ValueError(f"{segment}: missing or incorrect SKY BONUS total")
    if any(e["key"] == "hotCut" and at <= e["time"] <= payout["lever"] for e in cues):
        raise ValueError(f"{segment}: duplicated SKY BONUS total")
    cues.append(dict(key="hotCut", time=at, trigger="blue-total", cap=payout["lever"] - at + 0.025))
    for i, note in enumerate(notes):
        at = marks[i]["time"]
        until = marks[i + 1]["time"] if i + 1 < len(marks) else closing["time"]
        cues.append(dict(key=GAIN_INTROS[note["key"]], time=at, trigger="blue-intro", cap=until - at + 0.025))
        if until <= at + GAIN_INTRO_SECONDS:
            cues.remove(note)
        else:
            note["time"] += GAIN_INTRO_SECONDS
            note["cap"] = until - note["time"] + 0.025


def seven_landings(segment, recording, cues):
    """An accepted lever starts exactly one approach. A real landing replaces it."""
    marks = [e for e in recording.get("evidence", []) if e["kind"] == "seven-landing"]
    accents = [e for e in cues if e.get("trigger") == "seven-landing"]
    if sorted(e["time"] for e in marks) != sorted(e["time"] for e in accents):
        raise ValueError(f"{segment}: seven accents do not match the captured landings")
    for mark in marks:
        lever, hit = mark["lever"], mark["time"]
        # Match the draw, not just the last reel. Blue additions and the
        # following payout chapter must leave this same recording running.
        music = {"bonus": "singleBonus", "double": "originalBonus", "blue": "blueBonus"}[mark["result"]]
        tracks = [
            (c["time"], c["bgm"]) for c in recording["chapters"]
            if c["bgm"] in BONUS or (c["time"] >= lever and c["bgm"] not in (None, "result"))
        ]
        if tracks != [(lever, music)]:
            raise ValueError(f"{segment}: expected {music} at the seven lever, got {tracks}")
        expected = {"bonus": "reveal", "double": "reveal", "blue": "mechanism"}[mark["result"]]
        approach = [e for e in cues if e["time"] == lever and e["key"] in ("reveal", "mechanism")]
        if (len(approach) != 1 or approach[0]["key"] != expected or
                abs(approach[0].get("cap", 0) - (hit - lever + 0.025)) > 0.00001):
            raise ValueError(f"{segment}: wrong seven approach at {lever}")
        accent = next(e for e in accents if e["time"] == hit)
        if accent["key"] != "jackpotHit" or not any(e["time"] == hit and e["key"] == "reelStop" for e in cues):
            raise ValueError(f"{segment}: seven accent without a matching reel stop at {hit}")
        if sum(e["key"] in ("rise", "jackpotHit") and abs(e["time"] - hit) < 0.005 for e in cues) != 1:
            raise ValueError(f"{segment}: duplicated seven accent at {hit}")
        following = next((row["lever"] for row in recording["draws"] if row["lever"] > hit), None)
        if following is not None:
            accent["cap"] = following - hit + 0.025


def draw_cues(segment, recording):
    """Supplement captured events with sounds caused by the final stop."""
    cues = [cue.copy() for cue in recording["effects"]]
    draws = recording["draws"]

    def emit(key, time, trigger, until=None):
        # Coalesce with a sample reported by the recorder for the same gesture.
        matches = [e for e in cues if e["key"] == key and abs(e["time"] - time) < 0.005]
        if len(matches) > 1:
            raise ValueError(f"{segment}: duplicated {key} at {time}")
        if matches:
            event = matches[0]
        else:
            event = {"key": key, "time": time}
            cues.append(event)
        event["trigger"] = trigger
        if until is not None:
            if until <= time:
                raise ValueError(f"{segment}: overlapping turns at {time}")
            event["cap"] = until - time + 0.025
        return event

    # Independently check the game's recorded cue against blue → yellow →
    # green → red → rainbow. An actual payout is a separate last-stop event.
    colour = 0
    for i, row in enumerate(draws):
        at = row["time"]
        following = draws[i + 1]["lever"] if i + 1 < len(draws) else None
        # The V enters on the last stop, even if the player missed the
        # payline. Keep this distinct from the next reversal's flower cue.
        if row.get("victory"):
            if row["victory"] != "rise":
                raise ValueError(f"{segment}: invalid V sound")
            emit("rise", at, "victory")
        award = row["payout"]
        if row["practice"]:
            if row["practice"] != {1: "skillUp", 2: "fullCombo", 3: "excellent"}.get(row["boost"]):
                raise ValueError(f"{segment}: inconsistent practice cue at {at}")
            emit(row["practice"], at, "practice", following)
        if award in ("bell", "melon", "cherry", "session"):
            if not (row["pay"] > 0 and row["last"] == row["role"] and not row["result"]):
                raise ValueError(f"{segment}: payout without an actual win at {at}")
            emit(award, at, "flowers" if award == "session" else "win-line", following)
        accent = row["storyBeat"]
        closing = row.get("storyEnd")
        if accent is not None:
            if closing is not None or colour >= 5:
                raise ValueError(f"{segment}: unexpected ST colour change at {accent}")
            colour += 1
            starting = any(g["kind"] == "silver" and g["end"] == accent for g in recording["guides"])
            if accent >= at or (not starting and accent != row["lever"]):
                raise ValueError(f"{segment}: story beat outside its game")
            key = "hotCut" if colour == 5 else "session"
            if row.get("storySound") != key or any(
                e["key"] in ("hotCut", "session") and e["key"] != key and abs(e["time"] - accent) < 0.005
                for e in cues
            ):
                raise ValueError(f"{segment}: wrong ST colour sound at {accent}")
            trigger = "story-rainbow" if colour == 5 else "story-start" if starting else "story-progress"
            emit(key, accent, trigger, following)
        elif row.get("storySound"):
            raise ValueError(f"{segment}: ST colour sound without a rise")
        elif closing is not None:
            if colour and closing.get("level") != colour:
                raise ValueError(f"{segment}: ST ending does not match recorded rises")
            colour = 0
            lever = row["lever"]
            stops = sorted(e["time"] for e in cues if e["key"] == "reelStop" and lever < e["time"] <= at)
            if closing["key"] != "buildUp" or len(stops) != 3 or stops[0] != closing["first"] or stops[-1] != at:
                raise ValueError(f"{segment}: ST ending without a valid first stop at {at}")
            first = stops[0]
            cut = closing["cut"]
            emit(closing["key"], lever, "story-final", following if cut == "none" else first)
            note = closing.get("note")
            if cut == "none" and note is None:
                continue
            # A rainbow has already confirmed the win and never shows a cut.
            if closing.get("level") == 5:
                raise ValueError(f"{segment}: unexpected ST ending cut at {first}")
            expected = {"normal": "normalCut", "red": "hotCut"}
            if cut not in expected or note != expected[cut]:
                raise ValueError(f"{segment}: unexpected ST ending cut at {first}")
            emit(note, first, "story-cut-" + cut, following)
        elif colour:
            raise ValueError(f"{segment}: ST colour sequence interrupted at {at}")
    if colour:
        raise ValueError(f"{segment}: incomplete ST colour sequence")
    for entry in recording["chapters"]:
        if entry["name"] == "LIVE JUDGE・運命の1ゲーム":
            emit("rise", entry["time"], "judge-entry")
    for light in recording["guides"]:
        if light["kind"] in ("silver", "cyan"):
            emit("rise", light["landed"], "session-triple")
    seven_landings(segment, recording, cues)
    for shot in recording.get("evidence", []):
        if shot["kind"] != "hot-cut":
            continue
        source, at = shot["source"], shot["time"]
        if source == "park":
            continue  # Older captures marked this silent illustration as a cut cue.
        if source not in ("practice", "session"):
            raise ValueError(f"{segment}: unknown red portrait at {at}")
        following = next((row["lever"] for row in draws if row["lever"] > at), None)
        emit("hotCut", at, "portrait-" + source, following)
    blue_additions(segment, recording, cues)
    duet_cues(segment, recording, cues, emit)
    if len(cues) != len({(e["time"], e["key"]) for e in cues}):
        raise ValueError(f"{segment}: duplicate sound cues")
    return sorted(cues, key=lambda event: event["time"])


def timeline(segment, recording, duration):
    """Match interruption and tail behaviour on the unrounded capture clock."""
    first = recording["zero"]
    samples = effects()
    events = draw_cues(segment, recording)
    plan = []
    for i, event in enumerate(events):
        key = event["key"]
        start = max(0, event["time"] - first)
        if start > duration or key not in samples:
            raise ValueError(f"{segment}: unexpected {key} at {start}s")
        end = start + event["cap"] if event.get("cap") else duration
        fade = 0.025 if event.get("cap") else 0.08
        for other in events[i + 1 :]:
            at = other["time"] - first
            if at >= end:
                break
            if at <= start:
                continue
            name = other["key"]
            if name in ("result", "jackpot"):
                end, fade = at, 0.035 if name == "result" else 0.08
                break
            # One foreground voice, matching src/samples.ts. A new cut
            # replaces the build-up or preceding portrait, never the stops.
            if ((key in STAGE and name in STAGE) or (key == "hotCut" and name == "freeze")
                    or (key == "rise" and name == "judgeStick")
                    or (key.startswith("judge") and name in ("judgeGuitar", "judgeImpact", "reveal", "mechanism", "driveBlackout"))
                    or (key == "reveal" and name == "reelStop")):
                end, fade = at + 0.025, 0.025
                break
            if key != "reelStop" and name == key:
                end = at + 0.025 if event.get("trigger") == "blue-add" else at
                fade = 0.025
                break
        for chapter in recording["chapters"]:
            at = chapter["time"] - first
            if not start < at < end:
                continue
            track = chapter["bgm"]
            if (key == "jackpot" and (track in BONUS or track in ST_TRACKS)) or (
                key == "result" and track in ST_TRACKS
            ):
                end, fade = at + 0.085, 0.09
        end = min(duration, end, start + len(samples[key][0]) / (CHANNELS * RATE))
        if end > start:
            plan.append(
                dict(
                    key=key,
                    at=start,
                    end=end,
                    fade=min(fade, end - start),
                    trigger=event.get("trigger", ""),
                )
            )
    return plan


def score(chapters, events, frames, fps):
    # Chapter seeking is tied to pictures; bonus music changes at the
    # recorded input, on the same sample clock as reverse and payout cues.
    tracks = [dict(c, at=c.get("music_at", c["at"])) for c in chapters if c["track"]]
    for event in events:
        if event["key"] != "stEntry":
            continue
        # The BGM cut is on the frame grid. Keep the 5.25 s ST stinger on
        # the audio clock even if a chapter starts on the nearest frame.
        frame = event["at"] * fps
        index = max(i for i, track in enumerate(tracks) if track["at"] <= frame + 0.501)
        current = tracks[index]
        if current["track"] not in ST_TRACKS:
            raise ValueError(f"ST stinger outside a live cut: {current}")
        stop = tracks[index + 1]["at"] if index + 1 < len(tracks) else frames
        silence = dict(current, track="notice")
        if abs(frame - current["at"]) > 0.501:
            index += 1
            tracks.insert(index, dict(silence, at=frame))
        else:
            tracks[index] = silence
        resume = frame + fps * 5.25
        if resume < stop - 0.05 * fps:
            tracks.insert(index + 1, dict(current, at=resume, start=0))
    if not tracks or tracks[0]["at"] != 0 or any(a["at"] >= b["at"] for a, b in zip(tracks, tracks[1:])):
        raise ValueError("Missing or disordered music cues")
    return tracks


def add_music(output, tracks, frames, fps):
    """Use absolute sample boundaries so consecutive cues never accumulate drift."""
    cache = {}
    needed = {}
    for i, track in enumerate(tracks):
        key = track["track"]
        if key in BONUS:
            stop = tracks[i + 1]["at"] if i + 1 < len(tracks) else frames
            end = track["start"] + (stop - track["at"]) / fps
            needed[key] = max(needed.get(key, 0), end)
    for index, track in enumerate(tracks):
        key = track["track"]
        level = LEVELS[key]
        if not level:
            continue
        last = index + 1 == len(tracks)
        end = frames if last else tracks[index + 1]["at"]
        begin = round(track["at"] * RATE / fps)
        size = round(end * RATE / fps) - begin
        offset = round(track["start"] * RATE)
        if key not in cache:
            if key in BONUS:
                cache[key] = bonus(key, needed[key])
            elif key in ZONES:
                cache[key] = zone(key)
            else:
                cache[key] = decode(PUBLIC / "audio" / f"{key}.mp3")
        sound = cache[key]
        rise = max(1, round(min(0.084 * RATE, size * 0.36)))
        tail = max(1, round(min((0.68 if last else 0.135) * RATE, size * 0.36)))
        pos = offset * CHANNELS % len(sound)
        dest = begin * CHANNELS
        for i in range(size):
            gain = level
            if i < rise:
                gain *= i / rise
            elif i > size - tail:
                gain *= (size - i) / tail
            output[dest] = sound[pos] * gain
            output[dest + 1] = sound[pos + 1] * gain
            pos += CHANNELS
            if pos == len(sound):
                pos = 0
            dest += CHANNELS


def mix(frames, fps, tracks, events):
    output = array("f", [0.0]) * (round(frames * RATE / fps) * CHANNELS)
    add_music(output, tracks, frames, fps)
    for event in events:
        clip, gain = effects()[event["key"]]
        start = round(event["at"] * RATE) * CHANNELS
        size = min(len(clip), len(output) - start, round((event["end"] - event["at"]) * RATE) * CHANNELS)
        tail = max(1, min(size, round(event["fade"] * RATE) * CHANNELS))
        # Web Audio leaves extra headroom. The complete mix is limited at mux time.
        gain *= 1.72
        for i, sample in enumerate(memoryview(clip)[:size]):
            output[start + i] += sample * gain * (1 if i < size - tail else (size - i) / tail)
    return output
