## Purpose

Room members can keep a readable record of a game session. This capability covers what the exported log contains, what each member is allowed to see in it, the file format, and where the export is offered.

## ADDED Requirements

### Requirement: Export the session log

Every member of a room, GM or player, SHALL be able to export the room's session log while the room is playing and after it has ended. 匯出團錄 SHALL open a dialog with checkboxes 場外, 我的私訊 and 我的備忘錄, all unchecked when the dialog opens (the GM has no memo, so the GM's dialog SHALL show only 場外 and 我的私訊), and the buttons 下載 and 取消. For the GM the dialog SHALL also show 這份團錄包含暗骰結果，分享給玩家前請留意。 While the log is being prepared, 下載 SHALL be disabled and show 匯出中…. If it fails, the dialog SHALL stay open with 匯出失敗，請再試一次。 and SHALL NOT download a file. The game room and the end page (/game-end) SHALL both offer 匯出團錄. The end page SHALL have no navigation bar and SHALL offer 返回首頁 and 匯出團錄; when the end page is opened without coming from a room, it SHALL offer only 返回首頁. Exporting SHALL NOT change any room data. Users who are not members SHALL NOT be able to export.

#### Scenario: Player exports during play

- **WHEN** a player in a playing room clicks 匯出團錄 and then 下載 without checking anything
- **THEN** one HTML file is downloaded that contains the main channel, clues and rolls, and contains no 場外 messages, whispers or memo

#### Scenario: Export after the room ended

- **WHEN** the GM has ended the script and a player clicks 匯出團錄 on the end page
- **THEN** the player can download the same log as before the room ended

#### Scenario: End page opened directly

- **WHEN** a signed-in user types the /game-end address instead of coming from a room
- **THEN** the page offers 返回首頁 and does not offer 匯出團錄

#### Scenario: Not a member

- **WHEN** a signed-in user who is not a member requests the room's session log
- **THEN** the server answers 403 and returns no log content

#### Scenario: Export fails

- **WHEN** the server cannot be reached after the user clicks 下載
- **THEN** the dialog stays open with 匯出失敗，請再試一次。 and no file is downloaded

### Requirement: Session log contents

The log SHALL start with the script title, room code, rule system, export time, and the member list. Each player's character name, occupation, HP and SAN SHALL be shown under the label 匯出時的數值. After that, main channel messages, clues and rolls SHALL be listed together from oldest to newest, with 場外 messages and whispers mixed in by time when they were selected. The exporter's own memo, when selected, SHALL be placed after the timeline. Deleted messages SHALL NOT appear. Edited messages SHALL be marked （已編輯）. A message with an attached image SHALL show ［圖片］ in place of the image. NPC messages SHALL use the NPC name saved with the message. Times SHALL use the exporter's local time zone.

#### Scenario: Messages and rolls in time order

- **WHEN** a player speaks at 20:01, rolls 偵察 at 20:02, and the GM replies at 20:03
- **THEN** the log lists the message, the roll, and the reply in that order

#### Scenario: Roll details

- **WHEN** the log contains an open skill check
- **THEN** it shows the roller, skill name, target, difficulty, dice value and result label

#### Scenario: Deleted message

- **WHEN** a member deleted a message before the export
- **THEN** neither its text nor a placeholder appears in the log

#### Scenario: Nothing happened yet

- **WHEN** a member exports a room with no messages and no rolls
- **THEN** the file still shows the script title and member list, with 還沒有任何紀錄。 in place of the timeline

### Requirement: Session log privacy

The server SHALL include only what the exporter is allowed to see in the game room, and SHALL apply this rule itself instead of relying on the browser. Whispers SHALL be included only when the exporter is the sender or the recipient; this also applies to the GM. A hidden roll SHALL include its result only for the roller and the GM; for other members it SHALL appear as 某某 進行了一次暗骰 with no expression, dice or total. A memo SHALL be included only in its owner's export.

#### Scenario: GM exports whispers

- **WHEN** player A and player B whispered to each other, player A whispered to the GM, and the GM exports with 我的私訊 checked
- **THEN** the log contains player A's whisper to the GM and nothing from the whispers between player A and player B

##### Example: hidden roll by player A with total 37

| Exporter | Shown in the log |
|---|---|
| Player A | full result with total 37, marked 暗骰 |
| GM | full result with total 37, marked 暗骰 |
| Player B | 玩家 A 的角色名稱 進行了一次暗骰 |

#### Scenario: Unselected content is not sent

- **WHEN** a member exports without checking 我的私訊
- **THEN** the server's response contains no whispers

### Requirement: Session log file

The log SHALL be one HTML file that opens without a network connection and loads no outside resources. All text entered by users, including messages, names, the script title and the memo, SHALL be shown as plain text and SHALL NOT run as code. The file name SHALL be 團錄_<script title>_<YYYY-MM-DD>.html, with characters not allowed in file names replaced by _; when the script title is not available, the room code SHALL be used instead.

#### Scenario: Message containing code

- **WHEN** a message is `<script>alert(1)</script>` and the exported file is opened
- **THEN** the message is shown as that exact text and no script runs

#### Scenario: File name

- **WHEN** a member exports a room playing 第七位乘客：終章? on 2026-12-16
- **THEN** the downloaded file is named 團錄_第七位乘客：終章__2026-12-16.html
