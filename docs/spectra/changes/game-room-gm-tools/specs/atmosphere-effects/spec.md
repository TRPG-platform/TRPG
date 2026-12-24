## Purpose

Atmosphere effects make a player's screen react to their character's sanity, darkening as SAN falls and flickering when it is very low, to add tension to horror play. The GM can turn the effects on or off for the whole room.

## ADDED Requirements

### Requirement: Sanity-based screen effects

When the room's 特效 switch is on, each player's own screen SHALL show an effect based on their character's current SAN compared with the SAN they had when the game started. The effect SHALL apply only to that player's screen; other members, including the GM, SHALL NOT see it. The effect SHALL update within 2 seconds of a SAN change.

#### Scenario: Effect levels

- **WHEN** a player's SAN changes
- **THEN** their screen shows the effect for the new level

##### Example: effect levels with starting SAN 70

| Current SAN | Ratio to start | Effect |
|---|---|---|
| 70 | 100% | none |
| 50 | 71% | none |
| 35 | 50% | dark vignette around the screen edges |
| 14 | 20% | dark vignette plus a short flicker every 8 seconds |
| 0 | 0% | dark vignette plus flicker |

#### Scenario: Effect stays private

- **WHEN** player 波太透 reaches 20% SAN
- **THEN** only 波太透's screen flickers

#### Scenario: SAN drops in the local game-room preview

- **WHEN** the player's SAN decreases with 特效 on
- **THEN** their scene image shows dense grayscale television static with darkened edges for approximately 320 ms, with no SAN text over the static
- **AND** the flash is skipped when the player requests reduced motion

### Requirement: GM effects switch

The GM SHALL turn effects on or off for the room with the 特效 switch; the default SHALL be on. Turning it off SHALL remove all effects from every player's screen within 2 seconds.

#### Scenario: Turn effects off

- **WHEN** the GM turns 特效 off while a player's screen is flickering
- **THEN** the flicker and vignette disappear on that player's screen

### Requirement: Personal effects switch

Each player SHALL have their own 特效 switch at the right end of the scene title bar; the default SHALL be on. It SHALL affect only that player's screen (SAN effects, hit flash, and dice animations) and SHALL be remembered in that player's browser. The GM's room switch SHALL stay the master: while the GM has effects off, every player's switch SHALL show off and SHALL NOT be changeable, labelled 特效（GM 已關閉）. The GM SHALL NOT see this switch; the GM uses the room switch.

#### Scenario: A player turns off their own effects

- **WHEN** the GM's 特效 is on and player A turns their own 特效 off
- **THEN** player A sees no effects or dice animations, while player B still sees them

#### Scenario: GM turns room effects off

- **WHEN** the GM turns 特效 off
- **THEN** every player's switch shows off with 特效（GM 已關閉） and cannot be clicked

### Requirement: Reduced motion and readability

The flicker SHALL be skipped when the player's system requests reduced motion, keeping only the vignette. Effects SHALL NOT cover the chat input, the dice panel, or buttons, and SHALL NOT block clicks.

#### Scenario: Reduced motion

- **WHEN** a player whose system requests reduced motion reaches 20% SAN
- **THEN** their screen shows the vignette without flicker


