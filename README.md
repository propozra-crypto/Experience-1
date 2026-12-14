# Vice City — Mobile Open-World Prototype

A playable Three.js city prototype designed for desktop and mobile browsers. It includes a coastal district, roads, modular buildings and vehicles, a walkable character, traffic, a wanted-level police chase, a pistol, a minimap, an in-game phone, and pause/quality settings.

## Play on your phone

Open the live preview shown in this Arena conversation in your phone browser. No app install or Supabase setup is needed. Keep the page open in portrait or landscape orientation.

## Run locally

```sh
npm install
npm run dev
```

Open the Vite URL printed by the command. Add `?debug` to enable the Eruda mobile console.

## Controls

- **Desktop:** WASD / arrows move; hold Shift to run; Space jumps; drag to look; F or E enters/exits the nearby car; hold J to fire; P opens the phone; Escape pauses.
- **Touch:** left joystick moves and steers; use the right-side buttons to run, jump, fire, get in/out, accelerate, and brake; drag the scene to look.

The phone offers a car delivery, a 350 m exploration mission, weather presets, and a paid health refill. Shooting or causing collisions attracts police; wanted level cools down over time.
