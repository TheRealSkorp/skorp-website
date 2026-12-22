# skorp

Personal portfolio of skorp: website design and development, and mods for Puck.

Plain HTML, CSS and JavaScript, with no build step. Serve the folder to see it:

```
python -m http.server 5173
```

Hosted on Railway: the `Dockerfile` and `Caddyfile` serve the files on the port Railway provides.

- `index.html`: page content
- `styles.css`: design tokens, layout and the page around the bigger pieces
- `script.js`: header, menu, status island, and loading the bigger pieces when they get close to the screen
- `js/` and `css/`: one file each per piece
  - `arena`: the 3D rink and shooting challenge in the hero
  - `work`: EPS screens, the Season 1 bracket and the ceremony clip
  - `schedule`, `transfer`, `bots`: working demos of the two EPS Discord bots, and what they share
  - `demos`: the team color and league table demos
  - `cup`, `medal`, `metal`: the 3D trophy and medal, and what they share
  - `sharpness`: lowers the 3D resolution on slow graphics cards
- `tests/`: `node tests/<name>.test.mjs`, no install needed
- `fonts/`: Archivo (OFL). `vendor/three/`: three.js r188 (MIT), trimmed to what the site uses. `design/three.mjs` rebuilds it
- `images/`: EPS screenshots (`eps/`), the ceremony clip, and `og-rink.jpg`, the link preview card (a 1200 x 630 capture of the hero)
- `design/clip.swift`: crops, trims and compresses a screen recording into a small silent MP4, with no ffmpeg needed. The ceremony clip came from:
  `swift design/clip.swift "<recording>.mov" images/ceremony.mp4 2.0 16.5 114 248 1696 1060 960 600 30 1600000`
  (start, end, crop x, y, width, height in source pixels, output width, height, fps, bitrate)
