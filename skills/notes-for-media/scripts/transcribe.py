"""Transcribe audio/video to SRT using faster-whisper.

Usage:
    python transcribe.py <input_file> [--model small] [--language zh] [--output <output_path>]

Output: SRT file with timestamped subtitles.
"""
import argparse
import sys
from pathlib import Path

try:
    from faster_whisper import WhisperModel
except ImportError:
    sys.exit("faster-whisper not installed. Run: pip install faster-whisper")


def main():
    parser = argparse.ArgumentParser(description="Transcribe audio/video to SRT using faster-whisper")
    parser.add_argument("input", help="Path to audio or video file")
    parser.add_argument("--model", default="small", help="Whisper model size (tiny/base/small/medium/large-v3)")
    parser.add_argument("--language", default="zh", help="Language code (default: zh)")
    parser.add_argument("--output", "-o", help="Output SRT file path (default: same name as input with .srt)")
    args = parser.parse_args()

    input_path = Path(args.input)
    if not input_path.exists():
        print(f"Error: {input_path} not found", file=sys.stderr)
        sys.exit(1)

    output_path = Path(args.output) if args.output else input_path.with_suffix(".srt")

    try:
        import torch
        device = "cuda" if torch.cuda.is_available() else "cpu"
        compute_type = "float16" if device == "cuda" else "int8"
    except ImportError:
        device = "cpu"
        compute_type = "int8"

    print(f"Loading model '{args.model}' on {device} ({compute_type})...", file=sys.stderr)
    model = WhisperModel(args.model, device=device, compute_type=compute_type)

    print(f"Transcribing: {input_path}", file=sys.stderr)
    segments, info = model.transcribe(str(input_path), language=args.language, beam_size=5)

    with open(output_path, "w", encoding="utf-8") as f:
        for i, segment in enumerate(segments, 1):
            start = format_time(segment.start)
            end = format_time(segment.end)
            f.write(f"{i}\n")
            f.write(f"{start} --> {end}\n")
            f.write(f"{segment.text.strip()}\n\n")
            print(f"  [{start} --> {end}] {segment.text.strip()}", file=sys.stderr)

    print(f"\nSRT saved to: {output_path}", file=sys.stderr)


def format_time(seconds: float) -> str:
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    ms = int((seconds % 1) * 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


if __name__ == "__main__":
    main()
