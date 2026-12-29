# Handplay: hand gesture games for your webcam

**Handplay is a free arcade of 12 webcam games that you play with hand gestures, your face and your body, built with Python, MediaPipe, OpenCV and Three.js, and run on your own computer.**

[![CI](https://github.com/kulkarnishub377/handplay/actions/workflows/ci.yml/badge.svg)](https://github.com/kulkarnishub377/handplay/actions/workflows/ci.yml)
![Python 3.11 | 3.12](https://img.shields.io/badge/Python-3.11%20%7C%203.12-3776AB?logo=python&logoColor=white)
![OpenCV 4.10+](https://img.shields.io/badge/OpenCV-4.10%2B-5C3EE8?logo=opencv&logoColor=white)
![MediaPipe 0.10](https://img.shields.io/badge/MediaPipe-0.10-0097A7?logo=google&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Three.js 0.188](https://img.shields.io/badge/Three.js-0.188-000000?logo=threedotjs&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20modules-F7DF1E?logo=javascript&logoColor=black)
![WebGL](https://img.shields.io/badge/WebGL-990000?logo=webgl&logoColor=white)
![Tested on Windows and Linux](https://img.shields.io/badge/tested%20on-Windows%20%7C%20Linux-555555)

![Handplay menu with 12 webcam games controlled by hand gestures](docs/menu.jpg)

**Contents:** [What it is](#what-is-handplay) · [Games](#the-12-games) · [How to play](#how-to-play) · [Quick start](#quick-start) · [Options](#command-line-options) · [How it works](#how-it-works) · [Technologies](#technologies) · [Requirements](#performance-and-requirements) · [Troubleshooting](#troubleshooting) · [Privacy](#privacy) · [FAQ](#faq) · [Tests](#tests-and-contributing) · [Credits](#credits-and-licence)

## What is Handplay?

Handplay turns a normal webcam into a game controller. A Python program reads the camera with OpenCV and tracks you with Google's MediaPipe models. Your browser shows the camera picture and draws 3D games on top of it with Three.js. You do not need a controller, gloves or a depth camera.

- Hand tracking with 21 points per hand, for up to two hands.
- Face tracking with a live 478-point face mesh, used for 3D masks and mouth control.
- Body pose tracking and a person cut-out for backgrounds and copies of yourself.
- 3D models that were scanned or shared under open licences, HDR lighting, bloom, and simulated fire, smoke and explosions.
- A "How to play" screen before every game. It shows each move and ticks it when the camera sees you do it.
- Buttons you can press with your hand: point and hold. In menus you can also pinch. A mouse works too.
- Best scores saved on your computer for Fruit Slice, Space Shooter, Rock Paper Scissors, Snack Catch, Strike a Pose and Angle Lab.
- Sound made in code, with a sound on/off button and a full screen button.
- A demo mode with simulated hands for computers without a webcam.

## The 12 games

| | | |
| :---: | :---: | :---: |
| [![Shadow Clones: copies of yourself in a webcam picture](docs/clones.jpg)](#shadow-clones)<br>**[Shadow Clones](#shadow-clones)**<br>Fill the room with copies of you | [![Anime Powers: energy and fire effects from hand signs](docs/anime.jpg)](#anime-powers)<br>**[Anime Powers](#anime-powers)**<br>Fourteen powers from hand signs | [![Mask Theatre: 3D face mask filter that follows your face](docs/masks.jpg)](#mask-theatre)<br>**[Mask Theatre](#mask-theatre)**<br>3D masks that talk when you do |
| [![Fruit Slice: cut fruit with a sword steered by your hand](docs/fruit.jpg)](#fruit-slice)<br>**[Fruit Slice](#fruit-slice)**<br>A sword in your hand | [![Space Shooter: a spaceship flown with your palm](docs/space.jpg)](#space-shooter)<br>**[Space Shooter](#space-shooter)**<br>Fly by hand | [![Rock Paper Scissors against a robot hand](docs/rps.jpg)](#rock-paper-scissors)<br>**[Rock Paper Scissors](#rock-paper-scissors)**<br>Beat the robot hand |
| [![Snack Catch: eat falling food with your mouth](docs/snack.jpg)](#snack-catch)<br>**[Snack Catch](#snack-catch)**<br>Eat with your real mouth | [![Strike a Pose: body pose game with a wooden mannequin](docs/pose.jpg)](#strike-a-pose)<br>**[Strike a Pose](#strike-a-pose)**<br>Copy the figure with your arms | [![Air Hockey played with your palm](docs/hockey.jpg)](#air-hockey)<br>**[Air Hockey](#air-hockey)**<br>One or two players |
| [![Angle Lab: live hand joint angles](docs/lab.jpg)](#angle-lab)<br>**[Angle Lab](#angle-lab)**<br>Your hand bones and angles | [![Air Draw: paint in the air with one finger](docs/draw.jpg)](#air-draw)<br>**[Air Draw](#air-draw)**<br>Paint with light, oil or ink | [![Air Strings: play virtual strings with your fingers](docs/synth.jpg)](#air-strings)<br>**[Air Strings](#air-strings)**<br>Music in the air |

## How to play

Pick a game in the menu, read its "How to play" screen and press **Start**.

- **Press a button:** point at it and hold still for about a second. In menus you can also pinch.
- **See the rules again:** press the "How to play" button or the **H** key. The game pauses.
- **Go back:** press **Esc** or the "Menu" button. In full screen, the first Esc leaves full screen.

### Shadow Clones

Call up to eight copies of yourself.

<details>
<summary>Moves and tips for Shadow Clones</summary>

| Move | What happens |
| --- | --- |
| Hold up two fingers | The clones appear in a cloud of smoke |
| Cross two pointing fingers | The same |
| Make a fist | The clones vanish |
| Hold a finger on a button | Change the number, the place or the delay |

- Places: your room, a city at night, a temple garden or a neon studio.
- "Moving late" makes each clone copy you a little later, like a dance line.
- Stand back so your whole upper body is in the picture.

</details>

### Anime Powers

Find all fourteen powers. There is no timer and nothing to lose.

<details>
<summary>All 14 hand signs and powers</summary>

| Hand sign | Power |
| --- | --- |
| Fist, then open | Energy beam. Hold the fist longer for a bigger one |
| Open hand | Spell circle that turns with your palm |
| Two fingers | Lightning |
| Index and little finger | Fire |
| Three fingers | Ice. Let go to throw it |
| OK sign | Wind sphere. Let go to burst it |
| Finger gun | Spirit shots |
| One finger | Light trail |
| Thumb and little finger | Thunder from above |
| Thumb down | Black hole |
| Thumb up | Petal storm |
| Two open hands together | Giant sphere. Pull them apart to grow it |
| Two fists | Full power aura |
| Open your mouth wide | Dragon breath |

- Hold each sign for a moment, with your palm towards the camera.
- Use a different power in each hand.

</details>

### Mask Theatre

An AR face mask filter with twelve masks that move with your face.

<details>
<summary>Moves, masks and tips for Mask Theatre</summary>

| Move | What happens |
| --- | --- |
| Pass a hand over your face | The mask burns away and the next one appears |
| Open your mouth | The jaw moves with yours. Demons breathe fire |
| Turn your head | See the mask from the side, with light and shadow |
| Hold a finger on a picture | Pick any mask from the row at the top |

- Masks: Devil, Hannya, Hacker, Cyber, Horned skull, Fox, Cat, Tiger, Samurai, Carnival, Temple guardian and Robot.
- Raise your eyebrows to make the eyes glow.
- Two people can each wear a mask.

</details>

### Fruit Slice

Cut the fruit with a sword before it falls. Never touch a bomb.

<details>
<summary>Moves, scoring and tips for Fruit Slice</summary>

| Move | What happens |
| --- | --- |
| Point one finger | The sword points where your finger points |
| Make a fist | You grip the sword like a handle. Turn your wrist to turn the blade |
| Swing fast | Only a quick swing cuts |
| Use both hands | Two hands hold two swords |

**Scoring:** each fruit +10. Three or more in one swing add +5 each. A fallen fruit costs 1 of 3 lives. A bomb ends the game.

- Wait until two or three fruits line up, then cut them in one swing.
- Bombs hiss and throw sparks. Pull your hand back when you see them.

</details>

### Space Shooter

Fly through the waves, shoot everything and stay alive.

<details>
<summary>Moves, scoring and tips for Space Shooter</summary>

| Move | What happens |
| --- | --- |
| Move your open hand | The ship follows your palm and fires by itself |
| Tilt your hand | The ship leans and its shots go the way you tilt |
| Make a fist | A shield throws shots back. Your own guns stop |
| Open your hand again | The shield drops and its energy fills up |

**Scoring:** Scout 10, Rock 15, Weaver 20, Gunner 40, Flagship 500.

- Gold crystal: triple shot. Blue: full shield. Green: one more life.
- Every fourth wave brings a flagship. Keep moving sideways and bounce its shots back.

</details>

### Rock Paper Scissors

The first to win three rounds against the robot hand takes the match.

<details>
<summary>Moves, scoring and tips for Rock Paper Scissors</summary>

| Move | Meaning |
| --- | --- |
| Fist | Rock, which breaks scissors |
| Open hand | Paper, which covers rock |
| Two fingers | Scissors, which cut paper |

**Scoring:** each round won +100, and +50 more for each win in a row.

- Change your hand on the third beat and hold it still until the robot shows its move.
- The robot picks at random. It never looks at your hand first.

</details>

### Snack Catch

Eat as much falling food as you can in 60 seconds, using your own mouth.

<details>
<summary>Moves, scoring and tips for Snack Catch</summary>

| Move | What happens |
| --- | --- |
| Move your head | Line your mouth up under the food |
| Open your mouth | The food goes in when it reaches your lips |
| Close it for chillies | A chilli costs time and sets your breath on fire |

**Scoring:** the first bite is 10. Each bite in a row adds 2 more, up to 28. A chilli takes 5 seconds off the clock.

- Missing any food ends the row, so eat the near ones first.
- Sit far enough back to have room on both sides.

</details>

### Strike a Pose

A body pose game: copy the wooden figure with both arms. You have 60 seconds.

<details>
<summary>Moves, scoring and tips for Strike a Pose</summary>

| Move | What happens |
| --- | --- |
| Copy both arms | The figure is your mirror image, so use the arm on the same side |
| Hold still when they turn green | After half a second the next pose comes |

**Scoring:** each pose +100, and up to +120 more if you match it quickly.

- Step back until your elbows and hands are in the picture.
- Red means that part of the arm is still wrong. Fix the upper arm first.

</details>

### Air Hockey

Hit the puck into the other goal. The first to 7 wins.

<details>
<summary>Moves and tips for Air Hockey</summary>

| Move | What happens |
| --- | --- |
| Move your palm | The yellow mallet on the right follows it |
| Hit through the puck | A fast hand gives a hard shot |
| Rest in front of your goal | Your mallet blocks shots when you hold still |
| Bring in a second hand | A hand on the left half steers the red mallet, for two players |

- Shots off the side walls are hard for the computer.
- The computer gets faster each time you score.

</details>

### Angle Lab

See the bones of your hand and measure every joint.

<details>
<summary>Moves, challenge and tips for Angle Lab</summary>

| Move | What happens |
| --- | --- |
| Show one or two hands | Bones line up with your fingers. 180° means straight |
| Bend a finger | Its number falls and its bar gets shorter |
| Tilt, lean and turn | Three dials show how your hand is turned |
| Hold a finger on "Tilt challenge" | Match ten degrees at a time against the clock |

**Scoring:** 1 point for each angle matched in 45 seconds.

- Keep your palm towards the camera for the most exact numbers.

</details>

### Air Draw

Paint in the air with light, oil or ink.

<details>
<summary>Moves and tips for Air Draw</summary>

| Move | What happens |
| --- | --- |
| One finger | Paints. Move slowly for a thick line, quickly for a thin one |
| Two fingers | Lifts the brush so you can move without painting |
| Fist | Rubs out what is under it |
| Hold a finger on a button | Pick a colour, brush or size, undo, or save the picture |

- Neon glows, oil shines like wet paint, ink bleeds into the paper.
- Save puts a picture in your Downloads folder.

</details>

### Air Strings

Play fifteen strings in the air, with a guitar, harp or thumb piano sound.

<details>
<summary>Moves and tips for Air Strings</summary>

| Move | What happens |
| --- | --- |
| Pass a finger over a string | It is plucked. Low notes are left, high notes are right |
| Sweep across | Strum a chord. Faster is louder |
| Tilt your hand | The note bends |
| Make a fist | All strings go quiet |

- Every note fits every other one, so nothing sounds wrong.
- If you hear nothing, click the page once. Browsers need that before they allow sound.

</details>

## Quick start

You need [Python](https://www.python.org/downloads/) 3.11 or 3.12, a webcam, [Git](https://git-scm.com/) and a browser with WebGL (Chrome or Edge).

```
git clone https://github.com/kulkarnishub377/handplay.git
cd handplay
```

**Windows:** double-click `start.bat`. The first run makes a local `.venv` folder and installs the libraries there.

Or do it by hand in a terminal:

```
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python run.py
```

**Linux and macOS:**

```
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python run.py
```

On Ubuntu or Debian you may first need these system libraries:

```
sudo apt-get install -y libgl1 libglib2.0-0 libegl1 libgles2
```

Automated tests run on Windows and Linux. macOS is not part of them.

The first run downloads the four AI models (about 21 MB), checks them, and opens the page in your default browser. Press Ctrl+C in the terminal to stop.

## Command-line options

Add these after `run.py` (or after `start.bat`).

| Option | What it does |
| --- | --- |
| `--demo` | Simulated hands, no webcam. Games that need your face or body do not work in this mode |
| `--camera 1` | Use another camera (default 0) |
| `--resolution 4k` | Highest video size to ask the camera for: `720p`, `1080p` (default) or `4k` |
| `--port 9000` | Use another port (default 8000). If it is busy, the next free one is used |
| `--no-browser` | Do not open the browser |
| `--verbose` | Show all of MediaPipe's console messages. Known noise is hidden by default |

## How it works

Python does the camera work and the AI. The browser does the drawing and the game logic. They talk over a WebSocket on your own machine.

```mermaid
flowchart LR
    cam[Webcam] --> cap[Capture thread<br>OpenCV, newest frame only]
    cap --> track[Hand tracking thread<br>MediaPipe, sees every frame]
    cap --> enc[2 encoder threads<br>JPEG]
    cap --> extra[Face, pose and cut-out models<br>one thread each, take turns when a game needs several]
    track --> pack[Finishing thread<br>joint angles, gestures, one message per frame]
    enc --> pack
    extra --> pack
    pack -->|WebSocket| web[Browser<br>JavaScript, Three.js, WebGL]
    web -->|which models the game needs| extra
    web -->|HTTP| score[Best scores<br>data/scores.json]
```

| AI model | What it gives | Used by |
| --- | --- | --- |
| Hand Landmarker | 21 points per hand | Hand gestures and buttons everywhere |
| Face Landmarker | 478 points and expressions | Mask Theatre, Snack Catch, Anime Powers |
| Pose Landmarker (full) | Body points from head to hips | Strike a Pose |
| Selfie Segmenter | The person cut out of the picture | Shadow Clones, Anime Powers |

## Technologies

| Technology | Used for |
| --- | --- |
| Python | The backend: camera, tracking, web server, scores |
| OpenCV (contrib) | Reading the webcam, image resizing, JPEG encoding, cleaning the edge of the cut-out |
| MediaPipe | Hand landmarks, face mesh, body pose and person segmentation |
| NumPy | Joint angles, gesture rules and smoothing |
| FastAPI and Uvicorn | Serving the page, the WebSocket and the score API |
| JavaScript (ES modules), HTML, CSS | Menu, games and interface, with no build step and no npm |
| Three.js 0.188 and WebGL | 3D models, HDR lighting, bloom, particles. Included in the repository |
| pytest and GitHub Actions | Tests and continuous integration |

## Project folders

| Path | Contents |
| --- | --- |
| `run.py`, `start.bat` | Start the app |
| `backend/pipeline.py` | Camera, tracking and encoding workers |
| `backend/extras.py` | Face, body pose and person cut-out models |
| `backend/priority.py` | Asks Windows to run the tracking at full speed |
| `backend/geometry.py` | Joint angles, hand tilt, gesture names, smoothing |
| `backend/server.py` | Web server and WebSocket |
| `frontend/js/games/` | One file per game |
| `frontend/js/gl/` | 3D drawing: stage, effects, face mesh |
| `frontend/js/howto.js` | Goal, moves, scoring and tips of every game |
| `frontend/assets/` | 3D models, textures, lighting and pictures |
| `tests/` | Automated tests |
| `models/`, `data/` | AI models and best scores, created when the app runs |

## Performance and requirements

- **Computer:** any machine that runs Python 3.11 or 3.12 and a browser with WebGL.
- **Camera:** any webcam. The app asks for up to 1080p by default.
- **Measured:** on a laptop with Intel Iris Xe graphics, 56 to 60 pictures a second in Fruit Slice, Anime Powers, Mask Theatre and Shadow Clones, with about 18 to 24 hand positions a second. That test ran hand tracking and the game together in a 1440 x 810 window, with a moving photo in place of the webcam.
- **Slow or laggy:** close other busy programs first. Chat apps and updates in the background can take half of a laptop's processor.
- **Internet:** needed for installing and for the first model download. After that it works offline.

## Troubleshooting

- **The camera could not be opened:** close Teams, Zoom or other apps that use it, then check Windows Settings > Privacy & security > Camera. Try `--camera 1` if you have more than one.
- **Tracking is jumpy:** face a light, and keep your hand 40 to 100 cm from the camera.
- **No sound:** click the page once. Browsers block sound until you do.
- **The browser cannot show 3D graphics:** turn on hardware acceleration (WebGL) in its settings, or use Chrome or Edge.
- **A game asks for a real webcam:** start the app without `--demo`.
- **A model could not be downloaded:** the console prints its address and the folder to save it in.
- **You need more detail:** start with `--verbose`.

## Privacy

- Camera pictures are processed on your own computer. Handplay does not upload or save them.
- Handplay has no accounts and no tracking.
- **But:** Google's MediaPipe library itself tries to send usage statistics (not video) to Google. There is no known switch to turn this off. If you do not want it, block internet access for Python in your firewall. Do this after the first download; the app works offline from then on.
- The server listens only on your computer (`127.0.0.1`), and the camera stream is only given to its own page.
- The camera turns off when you close or hide the page, or after 25 seconds if no page opens.
- Best scores are stored in `data/` on your computer.

## FAQ

### How do I play games with hand gestures using a webcam?

Install Python 3.11 or 3.12, clone this repository and follow the [Quick start](#quick-start) (on Windows, double-click `start.bat`). Your browser opens a menu of 12 games that you control with your hands in front of the webcam.

### Which hand gestures does it recognise?

Handplay recognises a fist, open hand, four fingers, one finger, two fingers, three fingers, rock sign (index and little finger), OK sign, pinch, finger gun, thumb and little finger, thumb up and thumb down. It also measures hand tilt, joint angles and movement speed.

### Does it need a GPU?

No dedicated graphics card was needed in testing: a laptop with Intel Iris Xe integrated graphics drew about 60 pictures a second in the games measured. The browser does need WebGL, so keep hardware acceleration on.

### Does it work without internet?

Yes, after the libraries and the AI models have been downloaded once. The games, 3D files and Three.js are all on your computer.

### Is my webcam video sent anywhere?

Handplay does not upload your video. Google's MediaPipe library does try to send usage statistics (not video) to Google, as described under [Privacy](#privacy).

### Do I need a special camera or controller?

No. A normal webcam is enough, with no gloves, markers or depth sensor.

### Can I try it without a webcam?

Yes, run it with `--demo` to get simulated hands. The games that need your face or body will not run in demo mode.

### Can two people play?

Yes. Air Hockey has a two-player mode with one hand on each half, and Mask Theatre can put a mask on two faces.

### Is it a good computer vision project for students?

It shows hand tracking with MediaPipe hand landmarks, gesture recognition from joint angles, face mesh, pose estimation and segmentation in one OpenCV Python project. The gesture rules are in `backend/geometry.py` and have tests.

## Tests and contributing

```
python -m pip install -r requirements-dev.txt
python -m pytest
```

Use the Python inside `.venv` for these commands. Tests of the real models are skipped until the models have been downloaded. GitHub Actions runs the tests on Windows and Linux with Python 3.11 and 3.12, and checks the JavaScript syntax, for every push to `main` and every pull request.

Bug reports and pull requests are welcome through GitHub issues. To add a game, start from a file in `frontend/js/games/`, then add it to `MODES` in `frontend/js/main.js`, its rules in `frontend/js/howto.js`, its cover pictures in `frontend/assets/covers/` and its place in the menu grid in `frontend/css/`.

## Credits and licence

The 3D models, lights, pictures, fonts and code libraries come from many authors under several licences, including CC BY 4.0, CC0, MIT, Apache 2.0 and the SIL Open Font License. See [CREDITS.md](CREDITS.md) for each item. The repository does not have a licence file for its own code at this time.

---

**Keywords:** `hand gesture games` `webcam games` `hand tracking` `gesture recognition` `MediaPipe hand landmarks` `OpenCV Python project` `face mesh` `AR face mask filter` `pose estimation game` `Three.js` `WebGL` `FastAPI` `computer vision project for students`
