"""Trim and mix the Sound recordings into offline game assets."""
from pathlib import Path
import base64
import json
import subprocess

root = Path(__file__).resolve().parents[1]
sources = root / "audio-src"
engine = next(sources.glob("music-6s-*.wav"))
music = next(sources.glob("music-44s-*.wav"))
effects = next(sources.glob("music-12s-*.wav"))


def encode(source, name, filters, channels, join=False):
    destination = sources / f"{name}.mp3"
    graph = ["-filter_complex", filters, "-map", "[audio]"] if join else ["-af", filters]
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
         *graph, "-ac", str(channels), "-ar", "44100", "-codec:a", "libmp3lame",
         "-q:a", "2", str(destination)],
        check=True,
    )
    return base64.b64encode(destination.read_bytes()).decode("ascii")


def loop(source, name, start, period, seam, processing, channels=1):
    # Join two points one loop period apart. Samples near the splice overlap
    # while the middle of the recording retains its original timing.
    end = start + period
    graph = (
        f"[0:a]atrim=start={start}:end={end+seam},asetpts=PTS-STARTPTS,asplit=3[m][h][t];"
        f"[m]atrim=start={seam}:end={period},asetpts=PTS-STARTPTS[main];"
        f"[h]atrim=end={seam},asetpts=PTS-STARTPTS[head];"
        f"[t]atrim=start={period},asetpts=PTS-STARTPTS[tail];"
        f"[tail][head]acrossfade=d={seam}:c1=tri:c2=tri[seam];"
        f"[seam][main]concat=n=2:v=0:a=1,{processing}[audio]"
    )
    return encode(source, name, graph, channels, join=True)


def cue(name, start, end, fade, processing):
    duration = end - start
    filters = (
        f"atrim=start={start}:end={end},asetpts=PTS-STARTPTS,"
        f"afade=t=in:d=.006,afade=t=out:st={duration-fade}:d={fade},{processing}"
    )
    # FFmpeg time parameters use a leading zero.
    return encode(effects, name, filters.replace("d=.006", "d=0.006"), 1)


clips = {
    "power": loop(engine, "v8-load", .42, 4.7, .25, "highpass=f=43,volume=3.1dB"),
    "music": loop(music, "race-music", 1.42, 38.92, .105, "highpass=f=45,volume=2.8dB", 2),
    "start": cue("green-flag", 0, .65, .065, "highpass=f=90,volume=6dB,alimiter=limit=0.8:level=0"),
    "finish": cue("checkered-flag", 2.69, 5.34, .22, "volume=6dB,alimiter=limit=0.82:level=0"),
    "impact": cue("body-hit", 6.39, 7.14, .12, "highpass=f=40,volume=3dB,alimiter=limit=0.85:level=0"),
    "dirt": loop(effects, "dirt-slide", 8.04, 1.74, .21, "highpass=f=115,volume=14dB"),
}
(root / "art" / "race-sounds.js").write_text(
    "// Generated with tools/race_audio.py\nconst RACE_SOUNDS = " + json.dumps(clips) + ";\n",
    encoding="ascii",
)
