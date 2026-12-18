## Purpose

Game room panels arrange everything around the chat and dice areas during play: the scene area, the player's own character panel, the GM's player list with stat adjustment, the shared clue memo, and the GM's settings panel.

## ADDED Requirements

### Requirement: Role-based game room layout

The game room SHALL use the compact room header and place the scene area top-centre, the chat area below it, and the dice panel top-right for everyone. For a player, the left panel SHALL be their own character panel and the right column SHALL show the dice panel, the player list, and the memo. For the GM, the left panel SHALL be the player list followed by the game settings, and the right column SHALL show the dice panel, the asset library, and the memo.

#### Scenario: Player layout

- **WHEN** a player opens the game room
- **THEN** the left panel shows their own character and the right column shows 玩家列表 and 備忘錄

#### Scenario: GM layout

- **WHEN** the GM opens the game room
- **THEN** the left panel shows every player with portrait, PL badge, name, and occupation, followed by 使用規則 and the four switches

### Requirement: Own character panel

A player's character panel SHALL show the character summary (portrait, name, occupation, HP current/max, SAN current/max) and collapsible sections 屬性, 技能（N）, 持有物, 背景, 備註. 技能（N） SHALL list only skills with occupation, interest, or growth points, where N is their count. 持有物 SHALL show the character's 裝備 tab as bulleted lists in up to three groups: 武器 (one bullet per weapon with name, damage, and skill name with its normal / hard / extreme values), 物品 (攜帶物品), and 特殊物品 (特殊／魔法物品). The 攜帶物品 and 特殊／魔法物品 text SHALL be split into one bullet per line, with spaces around each line removed and empty lines skipped. A group with no entries SHALL be hidden; when every group is empty, 持有物 SHALL show 目前沒有資料. HP and SAN SHALL update on screen within 2 seconds of any change by the GM or by a sanity check.

技能（N）, 持有物, 背景 and 備註 SHALL each be at most 5.25rem tall when open, the same height as the 備忘錄 preview. Each of these sections SHALL scroll inside itself when its content is longer, so long content never lengthens the page. Long text without spaces, such as a URL, SHALL wrap instead of being cut off. The headers of 技能（N）, 持有物, 背景 and 備註 SHALL each have an eye button on the right, shown whether the section is open or folded; it SHALL open a dialog titled with the section name that shows the section's full content without a height limit, and the dialog SHALL close with its close button or Esc. At most one of these four sections SHALL be open at a time: opening one SHALL fold the other three, and 技能（N） SHALL be the one open when the panel first appears. Opening and folding SHALL animate briefly where the browser supports it, so the headers below do not jump at once; users who ask for reduced motion SHALL get no animation. 屬性 is not part of this group.

#### Scenario: Long backstory

- **WHEN** a character's 背景 is 3,000 characters long and the player opens it
- **THEN** the section content is 5.25rem tall, the same as the 備忘錄 preview, and the backstory scrolls inside it

#### Scenario: One section open at a time

- **WHEN** 技能（94） is open and the player opens 持有物
- **THEN** 持有物 opens and 技能（94）, 背景 and 備註 are folded; 屬性 stays as it was

#### Scenario: View a whole section

- **WHEN** a character has 107 belongings and the player clicks the eye button on 持有物
- **THEN** a dialog titled 持有物 lists all 107 entries; closing it returns focus to the eye button

#### Scenario: Belongings listed one per line

- **WHEN** the character's 攜帶物品 reads 懷錶, 樂譜夾、鋼筆、手帕, an empty line, and 旅館鑰匙 302 號房 on separate lines, and the character has the weapon 自動手槍 (damage 1D8, skill 手槍 40)
- **THEN** 持有物 shows 武器 with one bullet 自動手槍 · 傷害 1D8 · 手槍 40 / 20 / 8, and 物品 with three bullets 懷錶 / 樂譜夾、鋼筆、手帕 / 旅館鑰匙 302 號房; 特殊物品 is not shown

#### Scenario: No belongings

- **WHEN** the character has no weapons and both item fields are empty
- **THEN** 持有物 shows 目前沒有資料

#### Scenario: Skills section counts trained skills

- **WHEN** the character has points in 圖書館使用, 聆聽, 心理學, 偵查, 歷史 only
- **THEN** the section header reads 技能（5） and lists those five skills with their final values

#### Scenario: Live SAN update

- **WHEN** a sanity check lowers the player's SAN from 70 to 66
- **THEN** the panel shows SAN 66/73 without reloading

### Requirement: GM adjusts player stats

In the game room, the character owner and the GM may edit the character's current HP, MP, SAN, luck, and displayed attributes. Saving updates the character panel and the GM's player list. Cancelling discards the draft. The lobby's read-only preview may not edit any character.

The GM SHALL open any player's full character sheet from the player list and adjust current HP, MP, SAN, and LUCK with − and + buttons or by typing a value. The server SHALL clamp values to the limits from percentile-rules, save them to the character, and broadcast the change. Players SHALL NOT change another character's values.

#### Scenario: Clamped adjustment

- **WHEN** the GM types HP 15 for a character whose HP max is 11
- **THEN** the stored and displayed HP is 11

### Requirement: Personal room memo

Each participant has an editable 備忘錄 for the room. Shared clues are published separately in the 線索 chat tab.

The 備忘錄 panel SHALL show a preview of the note and a pencil button on its header. The pencil SHALL open a dialog that starts in editing, with the note in a text box and 取消 and 儲存 below it; the dialog header SHALL have only a close button. 儲存 SHALL save the note and close the dialog; 取消, the close button and Esc SHALL close it without saving. When the dialog closes, focus SHALL return to the pencil button.

#### Scenario: Edit the memo from the panel

- **WHEN** a player clicks the pencil on 備忘錄, types a note and clicks 儲存
- **THEN** the dialog closes and the panel preview shows the new note

#### Scenario: Players take separate notes

- **WHEN** two players save different notes and reopen the same room
- **THEN** each sees only their own note

### Requirement: In-game settings panel

The GM sees the read-only rule system and four lobby-style switches: 禁止 PL 使用既有角色 (locked at game start), 特效 (toggleable; effect behavior pending), GM–player whispers and player–player whispers. The two whisper permissions start with the lobby values and change independently during play. Only participants see their conversation in the room UI. Turning off a channel disables sending and replying while its history remains readable.

#### Scenario: Toggle whispers during play

- **WHEN** the GM turns off 開放密語頻道（玩家→玩家） during play
- **THEN** players can no longer pick other players as whisper recipients

### Requirement: GM player menu

In the GM's player list, clicking a player SHALL open a menu with 查看角色卡, 要求技能檢定, and 理智檢定. 查看角色卡 SHALL open that character's full sheet with stat adjustment. 要求技能檢定 and 理智檢定 SHALL start the flows defined in dice-and-checks for that player.

#### Scenario: Open the GM player menu

- **WHEN** the GM clicks 斯卓貝瑞 in the player list
- **THEN** a menu shows 查看角色卡, 要求技能檢定, and 理智檢定

### Requirement: View other players' summary

In a player's player list, clicking another player SHALL show only that character's read-only summary: portrait, name, occupation, HP current/max, SAN current/max, and the start of the profile text. Attributes, skills, and backstory SHALL NOT be shown or sent to the player's browser.

#### Scenario: Player views another character

- **WHEN** player 波太透 clicks 斯卓貝瑞 in the player list
- **THEN** 波太透 sees 斯卓貝瑞's summary, and the data received contains no skills or backstory


