"""Read the game's effects, score and bonus archives. No extracted audio is written to disk."""

import json
import math
import struct
import subprocess
import sys
import zlib
from array import array
from functools import cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
ASSETS = ROOT / "assets"
PUBLIC = ROOT / "public"
BONUS = json.loads((ROOT / "src/bonus-tracks.json").read_text(encoding="utf-8"))
RATE = 48_000
CHANNELS = 2
# These two archive versions use ordered records, not embedded names.
# Correspond to src/sample-bank.ts (MSF1) and src/zone-score.ts (MSS1).
REWARDS = ("bell", "melon", "cherry", "skillUp", "fullCombo", "excellent")
STAGE = ("buildUp", "normalCut", "hotCut", "mechanism", "jackpotHit")
CUES = (
    "freeze",
    "reveal",
    "power",
    "dialogue",
    "result",
    "session",
    "jackpot",
    "stEntry",
    *REWARDS,
    None,  # Reserved MSF1 record.
    "rise",
    *STAGE,
    "sirenHigh",
    "overlayIntroAHalf",
    "overlayIntroAOne",
    "overlayIntroBHalf",
    "overlayIntroBOne",
    "overlayIntroCHalf",
    "overlayIntroCOne",
    "overlayIntroDHalf",
    "overlayIntroDOne",
    "overlayResultSmallA",
    "overlayResultSmallB",
    "overlayResultMediumA",
    "overlayResultMediumB",
    "overlayResultLargeA",
    "overlayResultLargeB",
    "overlayResultRainbowA",
    "overlayResultRainbowB",
    "driveBlackout",
    "judgeStick",
    "judgeGuitar",
    "judgeImpact",
)
ZONES = ("rehearsal", "session", "festival", "live", "park", "encore")
ST_TRACKS = ("live", "encore")


def inflate(data, name):
    decoder = zlib.decompressobj()
    unpacked = decoder.decompress(data) + decoder.flush()
    if not decoder.eof or decoder.unused_data:
        raise ValueError(f"Invalid compressed data in {name}")
    return unpacked


def decode(source, *, pcm=False, duration=None):
    """Decode from memory or a public track to interleaved 48 kHz stereo."""
    args = ["ffmpeg", "-nostdin", "-v", "error", "-xerror"]
    if pcm:
        args.extend(("-f", "s16le", "-ar", "44100", "-ac", "2"))
    supplied = isinstance(source, bytes)
    args.extend(("-i", "pipe:0" if supplied else source, "-map", "0:a:0"))
    if duration is not None:
        args.extend(("-t", str(duration)))
    args.extend(("-ar", str(RATE), "-ac", "2", "-f", "f32le", "pipe:1"))
    data = subprocess.run(args, input=source if supplied else None, stdout=subprocess.PIPE, check=True)
    sound = array("f", data.stdout)
    if sys.byteorder != "little":
        sound.byteswap()
    if not sound or len(sound) % CHANNELS:
        raise ValueError("Incomplete stereo track")
    return sound


def onset(key, sound):
    """Match attackOffset: scan both channels and keep 1 ms before the transient."""
    if key != "session" and key not in REWARDS:
        return sound
    threshold = 0.05 if key == "session" else 0.005
    for index, value in enumerate(sound[: RATE * CHANNELS // 10]):
        if abs(value) >= threshold:
            start = max(0, index // CHANNELS - RATE // 1000)
            return sound[CHANNELS * start :]
    return sound


@cache
def effects():
    raw = (ASSETS / "cabinet.sfx").read_bytes()
    magic, gain, length = struct.unpack_from(">4sBI", raw)
    full = 88_200 * 4
    if magic != b"MSF1" or not 0 < length <= full or length % 4 or gain > 100:
        raise ValueError("Invalid reel stop header in cabinet.sfx")
    # The first strike is raw interleaved PCM with an implicit silent tail.
    strike = raw[9 : 9 + length].ljust(full, b"\0")
    bank = {"reelStop": (decode(strike, pcm=True), gain / 100)}
    body = inflate(raw[9 + length :], "cabinet.sfx")
    pos = 0
    for key in CUES:
        gain, length = struct.unpack_from(">BI", body, pos)
        pos += 5
        if (key is not None and not length) or pos + length > len(body) or gain > 100:
            raise ValueError(f"Invalid effect {key}")
        if key is not None:
            clip = decode(body[pos : pos + length])
            bank[key] = (onset(key, clip), gain / 100)
        pos += length
    if pos != len(body):
        raise ValueError("Unexpected cabinet.sfx records")
    return bank


@cache
def sections():
    body = inflate((ASSETS / "stage.score").read_bytes(), "stage.score")
    if not body.startswith(b"MSS1"):
        raise ValueError("Unknown stage.score version")
    pos = 4
    result = {}
    for name in ZONES:
        frames, length, beats, level = struct.unpack_from(">IIHH", body, pos)
        pos += 12
        if not frames or not beats or level > 1000 or not length or pos + length > len(body):
            raise ValueError(f"Invalid score record {name}")
        result[name] = (frames, body[pos : pos + length])
        pos += length
    if pos != len(body):
        raise ValueError("Unexpected stage.score records")
    return result


def zone(name):
    frames, encoded = sections()[name]
    raw = decode(encoded)
    # Opus decodes at 48 kHz. Translate the archive's 44.1 kHz frame count
    # before removing the 100 ms circular padding on either side.
    start = RATE // 10 * CHANNELS
    size = round(frames * RATE / 44_100) * CHANNELS
    if len(raw) < start + size:
        raise ValueError(f"Short score loop: {name}")
    song = raw[start : start + size]
    # The same one-millisecond raised cosine as softenSeam in zone-score.ts.
    width = RATE // 1000
    for channel in range(CHANNELS):
        last = channel - CHANNELS
        center = (song[channel] + song[last]) / 2
        for i in range(width):
            weight = 0.5 + 0.5 * math.cos(math.pi * i / width)
            for index in (channel + i * CHANNELS, last - i * CHANNELS):
                song[index] += (center - song[index]) * weight
    return song


def bonus(key, duration):
    """Validate the game's MBG1 metadata before decoding a prefix in memory."""
    track = BONUS[key]
    name = track["archive"]
    if Path(name).name != name or not name.endswith(".encore"):
        raise ValueError(f"Invalid bonus archive name for {key}")
    data = inflate((ASSETS / name).read_bytes(), name)
    if len(data) < 16:
        raise ValueError(f"Short {name} header")
    magic, title_length, bpm, rate, size = struct.unpack_from(">4sHHII", data)
    start = 16 + title_length
    if (magic != b"MBG1" or bpm != track["bpm"] or rate != 44_100 or not size
            or size != len(data) - start or data[16:start].decode("utf-8") != track["title"]):
        raise ValueError(f"Invalid {name} metadata for {key}")
    samples = decode(data[start:], duration=duration)
    if len(samples) / (RATE * CHANNELS) + 0.15 < min(duration, track["duration"]):
        raise ValueError(f"Incomplete {name} recording")
    return samples
