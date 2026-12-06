# DESIGN.md: Peppa

## The sentence
A grown-up holds a squishy toy camera, points it at the world, and hears it teach their child in three languages.
Every screen serves that sentence.

## Story (keynote order, one idea per screen)
Dream, then proof, then the reveal. The plush tells the story; the real prototype proves it.
1. **Hello**: "Kids ask 'what's that?' all day long. Now something answers." The plush Peppa, labelled as the version we're making.
2. **The problem** (`#problem`): "Every screen in your kid's life wants to be looked at." The plush turns round to show its lens.
3. **Three things, one friend**: camera, teacher, guardian.
4. **Snap** (`#snap`), on the real prototype: viewfinder, flash, thinking, then the result screen with **Take Again / Keep it**. Keep it saves the find, shows the find card (fact pill and the Malay and Mandarin words), then **Your turn**.
5. **My finds** (`#finds`, `#finds/<id>`): the device shows the finds grid. Back returns to the card.
6. **Today's quest** (`#quest`): take 3 pictures, ticked off from the visitor's own finds.
7. **Careful** (`#careful`): a knife is blocked (not shown or saved) and the parent app asks the grown-up to check in. Ping my child makes the device show "Mum is calling you!" with I'm Safe. Holding orange for 3 s sends an SOS (demo setup).
8. **This is Peppa today** (`#today`): the prototype on its own; Turn left, Turn right, Show the back, Flip the camera. In the toybox the camera flips open by itself so the lens faces the toys.
9. **Film** (`#film`): the team's 47-second demo, compressed to 720p (`public/video`). It breaks out of the column across the stage.
10. **Inside** (`#inside`, `#inside/<part>`): the prototype comes apart. Each part turns to face the visitor and a lock-on ring marks it.
11. **One more thing** (`#dream`): the prototype shrinks into the plush. "Same brain. Now it's huggable." Concept design.
12. **Close**: real specs only.

## Device screens
Every screen on the 3D device follows the team's UI mockups (UI MOCKUPS-1.pdf): cream ground `#F6EEDB`, deep green `#405C35` for the main action, butter `#F2CD75` pills, sky `#A8CCE0` for the second choice, flat round illustrations and Nunito type. Drawn in `src/site/screen.ts`. The parent's phone is the "My Little Explorer" app from the same mockups.

## Material
- **Two models, both built in Blender from code** (`/blender`, outputs in `public/models`).
  - `plush.py`: Peppa is sewn from flat panels and inflated with a cloth simulation, so panels puff and seams pucker. The screen window is pinned flat, as a rigid screen would hold it.
  - `prototype.py`: the team's black ESP-Mosaico as it is today, built from Espressif's V1.2 user guide photos and the demo footage. Front: black glass over the 2.16″ AMOLED. Top edge: six speaker slots and the orange Function (AI) button. Right edge: the H1 2×10 header holes and the printed pin legend. Bottom: POWER pill, USB-C, BOOT pill, LED and mic holes. Back: logo plate, QR code, four screws, seven gold pads. Left slot: the flip camera module, with an orange manual-focus ring, hinged on its outer edge (`CamHinge`), and flash LEDs and a red status LED on its back. Inside: CoreBoard (diagonal ESP32-S31, PSRAM, NOR flash, IMU, ES8311, vibration motor, tact switches) and BaseBoard (speaker, 60-pin BTB, pouch battery, headers, JST leads). Every part is its own `Part_*` group with an `explode` offset. Printed decals (`print_*` materials) are drawn as canvases in `src/site/prints.ts`.
- Rebuild: `blender -b -P blender/plush.py -- public/models`, then compress with `gltf-transform meshopt`.
- Peppa is a yellow bear-eared plush and must never look like a pig.

## Colour has a job
| Token | Hex | Used for |
|---|---|---|
| cream | `#F7F0E1` | stage and page |
| paper | `#FFFDF7` | cards, speech, dialog |
| ink | `#23301F` | text, borders, button depth |
| yellow | `#FFD22B` | Peppa herself, selection |
| orange | `#FF7A2F` | the one action: Snap (ink text on it) |
| blue | `#2673E8` | hearing words, language |
| green | `#2D8A4E` | a correct find (site); device screens use the mockup green `#405C35` |
| red | `#E6392F` | safety only |

## Type
Fredoka for headings and button labels. Plus Jakarta Sans for reading text. Nothing else.

## Controls
- Buttons are stuffed pillows: a filled face with a dashed stitch inside, and ink depth below. The `<button>` hit area never moves; only `.face` presses down.
- The toybox is real radio inputs, so arrow keys work. Snap is a real button. Finds are links.
- Hold for SOS works by pointer or by holding Space/Enter.
- Reduced motion: the stage jumps to each pose and nothing bobs, squashes or buzzes. Every action still works.

## Game references (behaviour only; all art is original)
- Title idle (Peppa's eyes follow the pointer while the headline holds still): `spiderman-ps4-perch-title-idle`.
- Lock-on ring with inward ticks that snaps to the chosen toy: `dragon-ball-z-tenkaichi-tag-team-psp-gamebox-controls`.
- Shelf → item → Back to the same shelf spot: `gran-turismo-psp-opening-study`.

## Honesty rules
- The child name (Aisyah), the place and everything on the parent's phone are labelled as sample data.
- The plush is labelled as a concept. The prototype is what works today.
- Inside: the parts are the board's real parts; their placement is drawn to explain, not to scale.
- Copy uses only facts from the build: ESP-Mosaico (ESP32-S31, 16 MB PSRAM, 16 MB flash + 128 MB storage, ES8311 audio with mic and 3 W speaker, Wi-Fi 6), 2.16″ 480×480 touch screen, about 2–3 s to an answer over a phone hotspot, EN/BM/中文, ages 3–6.
- A blocked picture is never shown or saved, including in the parent alert.
