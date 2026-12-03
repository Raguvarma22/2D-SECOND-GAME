# ECLIPSE

ECLIPSE is a zero-dependency, browser-based shadow-swap puzzle platformer.

## Run locally

Open `index.html` in a modern browser, or serve this folder with any static
file server. The game uses only HTML, CSS, and the Web Audio API.

## Controls

- Move: `A` / `D` or the arrow keys
- Jump: `W` or `Up`
- Swap: `Space` or `E`
- Anchor the Shadow: `S` or `Shift`
- Pause / resume: `Esc` or `P`
- Restart the level: `R`

The title screen includes level select and a level editor. Editor test runs
return to the editor with `Esc`. Progress and level records are stored in the
browser's local storage.

## Publish on GitHub Pages

In the repository settings, choose **Pages**, select **Deploy from a branch**,
then select `main` and `/(root)`. The lowercase `index.html` is the Pages entry
point.
