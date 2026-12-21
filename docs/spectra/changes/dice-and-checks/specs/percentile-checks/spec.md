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

The dice panel SHALL have the tabs 圖形化擲骰 and 指令擲骰, plus a 擲骰紀錄 tab where the page turns it on (the character notebook does; the game room does not by default). The panel SHALL open on 圖形化擲骰 by default; after the user switches tabs, the chosen tab SHALL stay while the page is open. 圖形化擲骰 SHALL offer the 擲骰類型 一般擲骰, 技能判定, or 屬性判定: 一般擲骰 picks the dice faces (preset faces or 自訂面數) and the number of dice; 技能判定 picks a skill of the viewer's own character, shows its 技能成功率, and offers 判定難度 普通, 困難 (target halved, rounded down), or 極限 (target divided by 5, rounded down) and 額外骰子 for bonus or penalty dice. The 判定項目 list SHALL show every skill of the rule module: skills with occupation, interest, or growth points first, then the rest at their base values, each group in the character sheet's order. A custom skill row (其他語言, 美術工藝, and similar) SHALL show the name the player filled in, or the rule's default name when it is blank. The chosen skill SHALL stay chosen when the list order changes after the character is updated. 屬性判定 picks one of the viewer's own character's attributes (力量, 體質, 敏捷, 外貌, 意志, 智力, 體型, 教育, 幸運) or 理智 (SAN), 理智 chosen by default, and shows its 屬性數值 (幸運 and 理智 use the current value). It SHALL offer 調整值 as a success value and a failure value, each 0, a whole number, or a dice expression such as 1D6, both 0 by default, for every attribute, with the note 可填數值或骰子指令，例如 1、1D6、1D4+1；不需要時填 0。 屬性判定 SHALL NOT offer 判定難度 or 額外骰子. After the check, the value for the result (success or failure) SHALL be rolled and shown with the result; when both are 0 nothing is rolled. Both values SHALL be valid even when only one is rolled. The 調整值 roll SHALL NOT change the character. The 指令預覽 SHALL show .SC value success/failure for 理智 (for example .SC 60 1/3) and CC value name for other attributes, followed by success/failure when either is not 0. 指令擲骰 SHALL accept a dice expression typed by the user, with 常用指令 buttons (1D100, 1D20, 2D6+3, 2 3D6, CC 偵察). 指令擲骰 SHALL also accept a skill check typed as CC followed by the name of a skill or attribute of the viewer's own character: the name as the 判定項目 list shows it (a custom skill by the name the player filled in), an attribute by its Chinese name or code (幸運, INT), ignoring case and a leading ＊; 偵查 SHALL also match 偵察. The target SHALL come from the character's final value, never from the command; a command with a number instead of a name (CC 60) SHALL be refused with a hint to type a skill name. A command check SHALL use normal difficulty and no bonus or penalty dice. When several skills share the name, the first one in the 判定項目 list SHALL be used. In the game room the server SHALL judge the command check the same way as a 技能判定 from 圖形化擲骰. Both tabs SHALL offer 公開擲骰 or 暗骰. The GM SHALL ask players for checks verbally; the game room SHALL NOT have a separate check request. The result SHALL be recorded in 擲骰紀錄 as 1D100 ≦ target → roll with a green label for positive or best levels and a red label for negative or worst levels.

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

The GM SHALL ask a player for a sanity check verbally and tell them the loss expression pair success/failure (for example 1/1d6); the game room SHALL NOT have a separate sanity check request. The player SHALL choose 屬性判定, 理智, and enter the pair as 調整值. The check SHALL roll 1d100 against the character's current SAN: success when roll ≤ current SAN, failure otherwise, with roll 100 always failure; it has no 困難, 極限, 大成功, or 大失敗 levels, no difficulty, and no bonus or penalty dice. The matching loss SHALL be rolled and shown as SAN 損失 with the result. If the loss in one check is 5 or more, the result SHALL include 需進行 INT 檢定判定是否陷入暫時性瘋狂. The system SHALL NOT subtract the loss from SAN or change the insanity state: SAN loss is on hold (decided 2026-12-10), so the GM tells the outcome verbally and SAN is edited by hand. In the game room the server SHALL roll the check and the loss and store the roll as a skill check with skill id SAN.

#### Scenario: Sanity results

- **WHEN** a sanity check is resolved
- **THEN** the result and the loss are shown as follows, and SAN is not changed

##### Example: sanity checks

| Current SAN | 調整值 | Roll | Result | SAN 損失 shown | Extra |
|---|---|---|---|---|---|
| 65 | 1/1d6 | 40 | 成功 | 1 | none |
| 65 | 1/1d6 | 80 | 失敗 | 4 | none |
| 65 | 0/1d10 | 90 | 失敗 | 7 | INT check prompt |
| 99 | 1/1d6 | 100 | 失敗 | 5 | INT check prompt |

#### Scenario: Attribute check with 調整值

- **WHEN** a player chooses 屬性判定, 力量 with value 50, 調整值 0 and 2, and rolls 70
- **THEN** the result is 失敗 and shows 調整值 2 → 2, and the character is not changed

#### Scenario: Attribute check without 調整值

- **WHEN** a player chooses 屬性判定, 幸運, keeps 調整值 0 and 0, and rolls
- **THEN** only the 1D100 result is shown

### Requirement: Check visibility and authority

Checks SHALL use the server's stored character values, not values sent by the browser. Players SHALL make skill checks only for their own characters. Hidden checks SHALL follow the dice-roller hidden roll rule.

#### Scenario: Forged target value

- **WHEN** a player's request claims 偵查 target 99 while the stored final value is 75
- **THEN** the server judges against 75


