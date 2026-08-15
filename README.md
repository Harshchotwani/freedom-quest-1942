# PROJECT 1942

<p align="center">
  <strong>An Independence Day playable-history game</strong><br/>
  First person · Bombay, August 1942 · Three rooms · Four endings
</p>

<p align="center">
  <a href="https://harshchotwani.github.io/freedom-quest-1942/"><strong>Play the game</strong></a>
  ·
  <a href="https://github.com/Harshchotwani/freedom-quest-1942">Source</a>
</p>

<p align="center">
  <img src="shots/latest-alley.png" alt="PROJECT 1942 — rain-soaked Bombay lane, first person, August 1942" width="100%"/>
</p>

You are not a leader. You are the boy who happened to be passing.

On 9 August 1942 the Congress leadership is arrested before dawn and the papers go silent. **PROJECT 1942** puts you in a rain-soaked Bombay lane in first person. You pick up what other people dropped — a folded note, a wet proof sheet, a decision you cannot take back.

The boy and the lane are fiction. The Quit India resolution of 8 August 1942, the arrests that followed, and underground Congress Radio are not. Every archive card in the game says which is which.

---

## Made for VibeSwaraj

**VibeSwaraj** — An Independence Day Online Vibe Coding Build Session  
**Date:** 15 August 2026  
**Mode:** Online  

This Independence Day we were not only celebrating freedom — we were coding it. PROJECT 1942 was built in this session: an online vibe-coding build where everyone ships something of their own.

> VibeSwaraj — because freedom looks better when you build it.

**Built in about 4 hours** (and a little more polish after) as a single playable web experience: 3D rooms, score, history cards, and a live GitHub Pages deploy.

### Paste this into the submission form

| Field | Value |
| --- | --- |
| **Project Name** | PROJECT 1942 |
| **GitHub Repo Link** | https://github.com/Harshchotwani/freedom-quest-1942 |
| **Deployment Link** | https://harshchotwani.github.io/freedom-quest-1942/ |

---

## Screenshots

All stills below are the latest captures of this build (live landing + current 3D lane).

### Landing — PROJECT 1942

<img src="shots/latest-landing.png" alt="Live landing masthead: PROJECT 1942, Bombay August 1942" width="100%"/>

<img src="shots/latest-cta.png" alt="Enter, Demo, Sound, Guide, and Present on the File 1942 card" width="100%"/>

### Intro lockup

<img src="shots/latest-intro.png" alt="Intro title card: PROJECT 1942, Begin the journey" width="100%"/>

### Personal file

<img src="shots/latest-character.png" alt="Rohan Kapoor personal file before entering the lane" width="100%"/>

### The lane

<img src="shots/latest-alley.png" alt="First-person rain lane with HUD, chapter slate, and interaction rings" width="100%"/>

| Cobbles and gold rings | Lamps, cart, bunting |
| --- | --- |
| <img src="shots/latest-cobble.png" alt="Wet cobbles and gold interaction markers"/> | <img src="shots/latest-lamps.png" alt="Alley lamps, handcart, and tricolour bunting"/> |

---

## What you play

1. **The lane** — Find the folded note. Knock at the lantern door. Optional: a pasted notice with a secret mark.
2. **The cellar press** — Read the machine and the proof sheets. Three hidden marks decode a message.
3. **The choice** — A friend in a raid, or a packet that has to move. One third path unlocks if you earned enough knowledge or trust.
4. **The archive** — Verified history drawers (Quit India, voices of 1942), then 1942 → 1947, then a 2026 pledge card you can download.

Four endings: courage, silent resistance, community, knowledge — driven by stats and that last moral call.

---

## How to play

| Input | Action |
| --- | --- |
| **W A S D** | Walk |
| **Shift** | Run |
| **Click the scene** | Pointer-lock mouse look (Esc to release) |
| **E** | Pick up / open whatever is glowing |
| **Enter** or **Demo** on the landing | Starts the score (BGM) |

A skippable **guide** lights the next object in the room. Settings sit on the landing and under an in-game Settings control. Sound can be turned off.

---

## Stack

- **React 19** + **Vite**
- **Three.js** via **React Three Fiber** + **Drei** + postprocessing
- **Tailwind CSS v4**
- Live on **GitHub Pages** from Actions (`npm ci` → `npm run build` → deploy `dist`)

```bash
npm install
npm run dev
```

Open the URL Vite prints. Production build: `npm run build`.

---

## History, kept honest

Photographs on the landing and in the archive are public-domain Wikimedia Commons plates (Gandhi at Gowalia Tank, the AICC session, teargas in the maidan, and later 1947 frames). Sources and licences: [`public/assets/CREDITS.md`](public/assets/CREDITS.md).

Rohan Kapoor, the envelope, the cellar press puzzle, and the raid choice are invented. They stand in for unnamed messengers — not for any one documented person.

---

<p align="center">
  <em>PROJECT 1942</em> · VibeSwaraj · 15 August 2026 · Online vibe coding session
</p>
