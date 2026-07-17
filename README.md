# Highball

**A 1978 solid-state pinball table with real physics. Clear track, full speed.**

An interactive showcase by [Desert Data Labs](https://desertdatalabs.com): a complete pinball
machine in framework-free vanilla JS — no images, no audio files, no physics library. The world
runs fixed 240 Hz substeps (at the speed cap the ball moves less than its own radius per step,
so nothing tunnels); the flippers are kinematic capsules whose *surface velocity* does the
hitting, which is why a moving flipper launches and a resting one cradles.

The table: a shooter lane up the right side over a one-way gate — a full plunge rides the whole
orbit to the **spinner**, a soft one drops into the three lit **lanes** (flippers change the lit
lane, like they should). Three **pop bumpers** under the arch. The **R·A·I·L drop bank** advances
the bonus multiplier. **Slingshots** that kick like mules. The spinner stokes the boiler: a full
head of steam starts **THE EXPRESS** — twenty seconds of double scoring under a two-tone crossing
bell. Ball save, nudge with a tilt bob that means it, end-of-ball bonus counted out in chimes,
and the **knocker** at 60,000 — the most satisfying sound a machine ever made about giving you
something free. Complete the bank *twice* and **THE DOUBLEHEADER** dispatches a second locomotive
under a real horn cluster — two balls with real ball-to-ball physics, targets paying jackpots
while both run. A soft plunge into the lit lane is a **green board** (5,000), and at game's end
the glass draws a **match** number — hit it and the knocker pays a free game, 1978-style.

The machine explains itself the way machines did: **printed cards on the apron** — pull up the
CARDS chip any time.

**Live:** https://tgilbert14.github.io/highball/

## The controls

| Verb | Keys | Touch |
|---|---|---|
| Flippers | `←` `→` (or `Z` `/`) | tap and hold the screen sides |
| Plunger | hold `Space`, release to launch | hold the plunger knob |
| Nudge | `A` `W` `D` — gently | — |
| Start | `Enter` | the Start chip |

## Build

```
node build.js     # src/ fragments -> index.html (+ fragment.html, headless)
```

Fragments concatenate in order: tokens → shell → body → boot → geometry → physics → rules →
render → sound → interact → arrival. The build fails loudly if any `__PLACEHOLDER__` survives.

## House rules it honors

- Everything procedural: the playfield art, the backglass, the seven-segment score, the chime
  box — zero requests beyond the page itself.
- The art is baked once; the frame loop only moves what moves.
- Sound is a 1978 chime box (C5·E5·G5 bars), gesture-gated, honest toggle, hidden tabs silent.
- Keyboard end to end; the flipper zones are real buttons; a polite live region calls the game.
- Reduced motion: no attract chase, no Express strobe — steady lamps instead.
- No JS = a drawn brochure of the table. DPR capped at 2, one rAF ticker.

Forged by the MITHRIL guild (Desert Data Labs' web-experience crew), July 2026.
