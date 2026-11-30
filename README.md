# skorp

Personal portfolio of skorp: website design and development, and mods for Puck.

Plain HTML, CSS and JavaScript, with no build step. Open `index.html` in a browser, or serve the folder:

```
python -m http.server 5173
```

Hosted on Railway: the `Dockerfile` serves the files with Caddy on the port Railway provides.

- `index.html`: page content
- `styles.css`: design tokens, layout and motion
- `script.js`: status island, nav highlight, scroll reveals and the hero puck animation
- `images/`: project screenshots, the ceremony clip (`ceremony.mp4`, `ceremony-poster.jpg`), and `og.png`, the link preview card
- `design/clip.swift`: crops, trims and compresses a screen recording into a small silent MP4, with no ffmpeg needed. The ceremony clip came from:
  `swift design/clip.swift "<recording>.mov" images/ceremony.mp4 2.0 16.5 114 248 1696 1060 960 600 30 1600000`
  (start, end, crop x, y, width, height in source pixels, output width, height, fps, bitrate)
- `design/og.svg`: source for `og.png` (1200 x 630). To rebuild on a Mac without extra tools: render it with `qlmanage -t -s 1200` from a copy set to `width="768" height="403.2"`, then crop the top 1200 x 630 with `sips`
