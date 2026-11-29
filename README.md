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
- `images/`: project screenshots
