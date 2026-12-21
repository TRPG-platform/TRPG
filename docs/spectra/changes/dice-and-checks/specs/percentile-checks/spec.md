## Purpose

Percentile checks are the rule module's skill check and sanity check. The module asks the dice roller for raw d100 values, judges the success level against the character's values, defines the sanity check rules, and returns a generic result level plus display text for the core to show.

## ADDED Requirements

### Requirement: Skill check success levels

A skill check SHALL roll 1d100 against a target value taken from the character's skill or attribute final value. The result level SHALL be decided as below, checked from top to bottom. The module SHALL return a generic level (best, positive, negative, worst) plus Chinese display text; the core SHALL style the result only by the generic level.

| Condition | Display text | Generic level |
|---|---|---|
| roll = 1 | 大成功 | best |
| roll ≥ 96 and target < 50, or roll = 100 | 大失敗 | worst |
| roll ≤ floor(target / 5) | 極限成功 | positive |
| roll ≤ floor(target / 2) | 困難成功 | positive |
| roll ≤ target | 成功 | positive |
| otherwise | 失敗 | negative |

#### Scenario: Judge results

- **WHEN** a skill check is resolved
- **THEN** the level follows the table

##### Example: skill check results

| Target | Roll | Result |
|---|---|---|
| 75 | 34 | 成功 |
| 75 | 15 | 極限成功 |
| 75 | 37 | 困難成功 |
| 60 | 88 | 失敗 |
| 40 | 97 | 大失敗 |
| 60 | 97 | 失敗 |
| 60 | 100 | 大失敗 |
| 10 | 1 | 大成功 |

### Requirement: Bonus and penalty dice

A skill check SHALL accept up to 2 bonus dice or up to 2 penalty dice, not both. Each bonus or penalty die SHALL roll an extra tens digit (0–9); the check SHALL use the lowest tens digit for bonus or the highest for penalty, combined with the single units die. A tens digit of 0 with units 0 SHALL count as 100.

#### Scenario: One bonus die

- **WHEN** a check with one bonus die rolls tens digits 7 and 2 and units digit 4
- **THEN** the roll used is 24

#### Scenario: One penalty die

- **WHEN** a check with one penalty die rolls tens digits 0 and 3 and units digit 0
- **THEN** the candidates are 100 and 30, and the roll used is 100

### Requirement: Skill check panel

The dice panel SHALL have the tabs 圖形化擲骰 and 指令擲骰, plus a 擲骰紀錄 tab where the page turns it on (the character notebook does; the game room does not by default). 圖形化擲骰 SHALL offer the 擲骰類型 一般擲骰 or 技能判定: 一般擲骰 picks the dice faces (preset faces or 自訂面數) and the number of dice; 技能判定 picks a skill of the viewer's own character, shows its 技能成功率, and offers 判定難度 普通, 困難 (target halved, rounded down), or 極限 (target divided by 5, rounded down) and 額外骰子 for bonus or penalty dice. The 判定項目 list SHALL show every skill of the rule module: skills with occupation, interest, or growth points first, then the rest at their base values, each group in the character sheet's order. A custom skill row (其他語言, 美術工藝, and similar) SHALL show the name the player filled in, or the rule's default name when it is blank. The chosen skill SHALL stay chosen when the list order changes after the character is updated. 指令擲骰 SHALL accept a dice expression typed by the user, with 常用指令 buttons (1D100, 1D20, 2D6+3, 2 3D6, CC 偵察). 指令擲骰 SHALL also accept a skill check typed as CC followed by the name of a skill or attribute of the viewer's own character: the name as the 判定項目 list shows it (a custom skill by the name the player filled in), an attribute by its Chinese name or code (幸運, INT), ignoring case and a leading ＊; 偵查 SHALL also match 偵察. The target SHALL come from the character's final value, never from the command; a command with a number instead of a name (CC 60) SHALL be refused with a hint to type a skill name. A command check SHALL use normal difficulty and no bonus or penalty dice. When several skills share the name, the first one in the 判定項目 list SHALL be used. In the game room the server SHALL judge the command check the same way as a 技能判定 from 圖形化擲骰. Both tabs SHALL offer 公開擲骰 or 暗骰. The GM SHALL ask players for checks verbally; the game room SHALL NOT have a separate check request. The result SHALL be recorded in 擲骰紀錄 as 1D100 ≦ target → roll with a green label for positive or best levels and a red label for negative or worst levels.

#### Scenario: Design sample record

- **WHEN** a player checks 偵查 with final value 75 and rolls 34
- **THEN** 擲骰紀錄 shows 1D100 ≦ 75 → 34 with a green 成功 label

#### Scenario: Hard difficulty

- **WHEN** a player chooses 技能判定, 偵查 with final value 75, and 困難
- **THEN** the check is judged against 37

#### Scenario: Skill list order and custom names

- **WHEN** a character has points in 偵查 and in the first 其他語言 row filled in as 日語, and no points in 聆聽
- **THEN** the 判定項目 list shows 日語 and 偵查 before 聆聽, and 聆聽 still appears with its base value

#### Scenario: Command skill check

- **WHEN** a player whose 偵察 final value is 65 types CC 偵察 in 指令擲骰 and presses 擲骰
- **THEN** the check is judged against 65, the same as choosing 偵察 in 技能判定

#### Scenario: Command check with a number

- **WHEN** a player types CC 60 偵察
- **THEN** the roll is refused with the hint 請輸入技能名稱，例如 CC 偵察。

#### Scenario: Free roll

- **WHEN** a player types 1d8+1 in the expression input and presses 擲骰
- **THEN** the result appears in 擲骰紀錄 and in the chat's Dice tab

### Requirement: Sanity check

The GM SHALL ask a player for a sanity check verbally and tell them the loss expression pair success/failure (for example 1/1d6); the game room SHALL NOT have a separate sanity check request. The player SHALL roll 1d100 with the dice panel and compare it with the character's current SAN: success when roll ≤ current SAN, failure otherwise, with roll 100 always failure. The player SHALL then roll the matching loss expression with the dice panel and subtract it from current SAN (not below 0). If the loss in one check is 5 or more, the result SHALL include 需進行 INT 檢定判定是否陷入暫時性瘋狂. If SAN reaches 0, the result SHALL include 永久性瘋狂 and the character's insanity state SHALL become 永久性瘋狂.

#### Scenario: Sanity results

- **WHEN** a sanity check is resolved
- **THEN** SAN changes as follows

##### Example: sanity checks

| Current SAN | Expression | Roll | Loss rolled | New SAN | Extra |
|---|---|---|---|---|---|
| 65 | 1/1d6 | 40 | 1 | 64 | none |
| 65 | 1/1d6 | 80 | 4 | 61 | none |
| 65 | 0/1d10 | 90 | 7 | 58 | INT check prompt |
| 3 | 1/1d6 | 50 | 5 | 0 | 永久性瘋狂, INT check prompt |

### Requirement: Check visibility and authority

Checks SHALL use the server's stored character values, not values sent by the browser. Players SHALL make skill checks only for their own characters. Hidden checks SHALL follow the dice-roller hidden roll rule.

#### Scenario: Forged target value

- **WHEN** a player's request claims 偵查 target 99 while the stored final value is 75
- **THEN** the server judges against 75


