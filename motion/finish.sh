#!/bin/sh
# Joins the frames and the sound into the finished video, and measures the result.
# The whole ad, from the project folder:
#   node motion/prepare.mjs && python motion/sound.py && node motion/shoot.mjs --out frames --frames && sh motion/finish.sh
set -e
cd "$(dirname "$0")/.."
ffmpeg -nostdin -v error -y -framerate 60 -i .tmp/ad/frames/f_%05d.png -i .tmp/ad/sound.wav \
  -vf "scale=1920:1080:out_color_matrix=bt709:out_range=tv,format=yuv420p" \
  -c:v libx264 -preset medium -crf 16 -profile:v high -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -b:a 192k -ar 48000 -t 22 -movflags +faststart motion/minute-ad.mp4
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,nb_frames,duration,color_space:format=size -of default=nw=1 motion/minute-ad.mp4
