# Dirt Outlaw

Open **index.html** in a modern WebGL browser to play. The browser game runs directly from the repository on GitHub Pages, with no backend needed. To generate an offline copy, run **python tools/pack.py** and open the resulting **Dirt Outlaw.html**.

## Racing

Choose a track and a late model with the menu arrows, then press **Play**. Hold **Gas** on the grid to start a five-lap race against seven computer drivers. The checkered line counts each lap. The first car to finish five laps wins.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Steer left | A or left arrow | Left chevron |
| Steer right | D or right arrow | Right chevron |
| Gas | W or up arrow | Gas |
| Brake and reverse | S or down arrow | Brake |

Use the four on-screen buttons together on a touchscreen. With a mouse, use the keyboard for any simultaneous controls. Press **Esc** or **P** to pause, resume, restart, or return to the menu. The speaker button controls your engine, other cars, sound effects, and racing music independently.

**Drift tip.** Build speed, turn into the corner and tap Brake. The rear gradually steps out while the car keeps moving forward. Keep some gas on and steer briefly the opposite way to straighten out. A sustained brake press stops the car and engages reverse after a short delay. Release Brake to coast or press Gas to switch back to forward. Steering has less authority at higher speeds, so set up tight turns early.

The darker arcs worn into the clay show the two grooves. The inside is shorter, while the outside carries more speed. Rivals carry more pace into the straights and look ahead for passing gaps. Tire stacks, haulers, canopies, the infield tower, and the scoring pylon can break on impact. The props reset when you start another race. A lap counts after you cross the course checkpoints in order. The outer concrete wall contains the field.

| Track | Approximate lap | Setting |
| --- | --- | --- |
| Copper Ridge | 549 m | Sunset |
| Pine Hollow | 414 m | Daytime, tight bends |
| Mesa Valley | 698 m | Night, long straights |

The #27 Viper XR, #12 Cyclone GT, #58 Hammer RS, #6 Falcon X and #33 Phantom S are original late models. They share an engine and have slightly different mass, which affects acceleration, steering response, and collisions.

## Source and tests

Open **index.html** in place to run the editable version. The simulation lives in **race.js**, car meshes in **models.js**, circuits in **speedway.js**, and controls, rendering, sound and menus in **game.js**, **game.css**, and **index.html**.

Run `python tools/pack.py` to rebuild the standalone HTML. The prebuilt graphics and engine loop are in **art/surfaces.js**. Regenerating them with **tools/surfaces.py** requires NumPy and Pillow. **tools/race_audio.py** uses FFmpeg to build **art/race-sounds.js** from the Sound recordings in **audio-src**. Three.js and Barlow Condensed licenses are in **vendor/LICENSE** and **art/LICENSE** and are embedded in the standalone game.

Run `node tests/physics.cjs` for deterministic collision and driving tests. With Playwright available to Node and Chrome installed, **tests/browser.cjs** checks the packaged game, and **tests/preview.cjs** captures desktop and mobile views from the editable version.
