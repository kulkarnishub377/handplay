# Handplay

[![CI](https://github.com/kulkarnishub377/handplay/actions/workflows/ci.yml/badge.svg)](https://github.com/kulkarnishub377/handplay/actions/workflows/ci.yml)

Twelve games and tools you play with your hands, face and body through a webcam. Python runs four AI models with OpenCV and MediaPipe; the browser draws everything in plain HTML, CSS and JavaScript.

![The menu](docs/menu.png)

## Start

You need Python 3.11 or 3.12, a webcam, and Chrome or Edge.

```
git clone https://github.com/kulkarnishub377/handplay.git
cd handplay
```

**Windows:** double-click `start.bat`. The first run installs the libraries into a local `.venv` folder.

**Any system:**

```
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt    # Windows
.venv/bin/python -m pip install -r requirements.txt        # macOS, Linux
```

Then run `run.py` with that same Python. It downloads the AI models once (about 21 MB) and opens the page.

| Option | What it does |
| --- | --- |
| `--demo` | Simulated hands, no webcam needed |
| `--camera 1` | Use another camera |
| `--resolution 4k` | Ask a 4K camera for full quality (default `1080p`). A camera that cannot do it uses its own maximum |
| `--port 9000` | Use another port (default 8000) |
| `--no-browser` | Do not open the browser |

## Games and tools

| Name | How you play |
| --- | --- |
| Shadow Clones | Hold up two fingers to fill the screen with copies of yourself; change the backdrop |
| Mask Theatre | Fox, oni, cat, robot, devil and hacker masks copy your blinks, brows and mouth; wipe a hand across your face to switch |
| Snack Catch | Catch falling food with your real mouth, and avoid the chillies |
| Strike a Pose | Match the figure with both arms before time runs out |
| Fruit Slice | Swipe your index finger through the fruit and avoid the bombs |
| Air Hockey | Your palm is the mallet; one player, or two with a hand on each side |
| Space Shooter | Fly with your palm, tilt to aim, make a fist for the shield |
| Rock Paper Scissors | First to three rounds against the computer |
| Anime Powers | Fist then open hand fires a beam; also lightning, fire, petals and an energy sphere |
| Angle Lab | Live joint angles for every finger, plus a tilt challenge |
| Air Draw | One finger draws, two move, a fist erases; saves a PNG |
| Air Strings | Play notes in the air; height is volume, tilt is vibrato |

To press any button by hand, point at it and hold for about a second. In menus you can also pinch. The mouse works everywhere, and Esc returns to the menu.

## AI models

| Model | Gives | Used by |
| --- | --- | --- |
| Hand Landmarker | 21 points per hand | Everything |
| Face Landmarker | 478 points and expressions | Mask Theatre, Snack Catch |
| Pose Landmarker (full) | 33 body points | Strike a Pose |
| Selfie Segmenter | Cuts the person out of the picture | Shadow Clones |

## How it works

```
webcam -> capture thread -> 1 to 3 tracking threads (MediaPipe, angles, gestures) -> WebSocket -> browser
                         -> 2 encoder threads (JPEG) ------------------------------^
                         -> face, body and cut-out models, a thread each, only when a game needs them
                            score thread -> data/scores.json
```

| Path | Contents |
| --- | --- |
| `backend/pipeline.py` | Camera, tracking and encoding workers |
| `backend/extras.py` | Face, body and person cut-out models |
| `backend/geometry.py` | Joint angles, hand tilt, gesture names, smoothing |
| `backend/server.py` | Web server and WebSocket |
| `frontend/js/games/` | One file per game |
| `frontend/js/labels.js` | The drawn label art |

To add a game, copy a file in `frontend/js/games/`, give it `update(dt)` and `draw(g)`, list any extra models in `needs`, add it to `MODES` in `main.js`, then add its art in `labels.js` and its place in the menu grid in `style.css`.

## Privacy

Video never leaves your computer and is never saved. The server only accepts connections from its own page on this machine. The camera opens when you start the app and turns off when you close or hide the page, or after 25 seconds if no page opens.

## Tests

```
python -m pip install -r requirements-dev.txt
python -m pytest
```

GitHub Actions runs the same tests on Windows and Linux for every push to `main` and every pull request.

## Troubleshooting

- **The camera could not be opened:** close Teams, Zoom or other apps using it, then check Windows Settings > Privacy & security > Camera. Try `--camera 1` if you have more than one.
- **Tracking is jumpy:** face a light, and keep your hand 40 to 100 cm from the camera.
- **No sound:** click the page once. Browsers block sound until you do.

## Licences

The bundled fonts, Dela Gothic One and Zen Kaku Gothic New, are subsets under the SIL Open Font License; see `frontend/fonts/`. The AI models are downloaded from Google's MediaPipe project.
