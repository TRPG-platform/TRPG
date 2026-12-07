## Purpose

The character sheet lets a player create, view, edit, and delete their investigators in a notebook-style editor, and gives other features a read-only character summary. It stores rule-specific values through the percentile-rules module.

## ADDED Requirements

### Requirement: My characters list

The 我的角色卡 page SHALL show the current user's characters as cards with portrait (or a placeholder silhouette), name, occupation, and up to three tags, 6 cards per notebook page (3 columns × 2 rows) with the name written on the page below each portrait. Cards SHALL fill the left page first, then the right page from top left to bottom right; previous/next page controls SHALL appear only when both pages are full. A search box SHALL filter by name, occupation, or tag. The first card slot SHALL be 點此新增調查員檔案, which opens the editor for a new character named 未命名調查員. The new character SHALL NOT be stored until it is saved with 確定新增. The list SHALL load only each character's summary (portrait, name, occupation, tags, last edit time) and SHALL page and search on the page itself; the full sheet SHALL be loaded when a character is opened.

#### Scenario: Create from the list

- **WHEN** the user clicks 點此新增調查員檔案
- **THEN** the editor opens on the 身分 tab with the name 未命名調查員 and the button 確定新增, and nothing is stored yet

#### Scenario: Search characters

- **WHEN** the user types 警察 in the search box
- **THEN** only characters whose name, occupation, or tags contain 警察 are shown

### Requirement: Notebook editor tabs

The editor SHALL present the character as an open notebook with eight side tabs in this order: 調查員, 身分, 數值, 技能一, 技能二, 裝備, 背景, 紀錄. Each tab SHALL contain the fields below.

| Tab | Fields |
|---|---|
| 身分 | portrait upload, name, player name, file number, created date, occupation, occupation detail, education, era, gender, age, age adjustment, birthplace, residence, appearance |
| 數值 | nine attributes (initial and adjustment), current HP/MP/SAN/LUCK with − and + buttons, Build, Damage Bonus, MOV, injury state (健康, 重傷, 瀕死, 昏迷), insanity state (無, 暫時性瘋狂, 不定性瘋狂, 永久性瘋狂), insanity symptoms |
| 技能一, 技能二 | skills grouped as 社交, 移動, 戰鬥, 槍枝, 語言, 學問, 職業興趣, 調查; each row has a used-this-session checkbox, base, occupation, interest, growth, final, ½, ⅕; a skill search box and a 只看有加點 filter; custom rows for 其他 and 其他語言 |
| 裝備 | weapon list (weapon, skill, normal/hard/extreme, damage, range, uses, ammo, malfunction) with add and remove, belongings, special or magic items |
| 背景 | 思想與信念, 重要之人, 意義非凡之地, 寶貴之物, 特點, 羈絆, 背景故事, 故事小劇場／導入 |
| 紀錄 | relations (character, player, relation) with add and remove, 跑過劇本, 冒險故事特殊事件, 創傷或傷疤, 恐懼與狂熱, 第三類接觸, 閱讀的古籍, 已知法術及其使用方法 |

#### Scenario: Switch tabs keeps edits

- **WHEN** the user types an occupation on 身分, switches to 數值, and returns to 身分
- **THEN** the typed occupation is still shown

#### Scenario: Weapon row uses skill value

- **WHEN** the user adds a weapon row with skill 手槍 whose final value is 30
- **THEN** the row shows normal/hard/extreme as 30 / 15 / 6

### Requirement: Character portrait

The 身分 tab SHALL let the owner choose a portrait image in JPEG, PNG, or WebP format of at most 20 MB; other formats SHALL be refused with 肖像只接受 JPG、PNG、WebP and larger files with 圖片檔案不能超過 20 MB, without opening the crop dialog.

After a file is chosen, a 調整肖像 dialog SHALL show the image behind a fixed 3:4 frame, the same shape as the portrait on 身分 and in the character list. The image SHALL start scaled to just cover the frame and centered. The user SHALL be able to move the image by dragging or with the arrow keys, and zoom from 1× to 4× with a slider or the mouse wheel; the image SHALL always cover the whole frame. 確定 SHALL crop the framed area to a 600 × 800 JPEG and show it as the preview; 取消 SHALL close the dialog and keep the previous portrait.

The cropped image SHALL be uploaded only when the character is saved with 確定新增 or 確定修改. The server SHALL accept JPEG, PNG, or WebP of at most 2 MB, check the file content, not only the file name, and reject other formats with 肖像只接受 JPG、PNG、WebP and larger files with 肖像檔案不能超過 2 MB. Uploading a new portrait or removing the portrait SHALL delete the previous image file, and deleting the character SHALL delete its portrait file.

#### Scenario: Crop a portrait

- **WHEN** the user chooses a landscape photo on 身分, drags it so the face is inside the frame, zooms to 2×, and clicks 確定
- **THEN** the portrait preview shows exactly the framed area

#### Scenario: Cancel cropping

- **WHEN** the character already has a portrait and the user chooses a new photo, then clicks 取消 in 調整肖像
- **THEN** the previous portrait is still shown and nothing is marked 尚未儲存

#### Scenario: Upload a portrait on save

- **WHEN** the user crops a portrait on 身分, clicks 確定修改, and confirms
- **THEN** the cropped portrait is saved and shown on the overview and in the character list

#### Scenario: Portrait file too large

- **WHEN** the user chooses a 25 MB JPG
- **THEN** 調整肖像 does not open, the portrait is not changed, and 圖片檔案不能超過 20 MB is shown

### Requirement: Dice tool beside the notebook

While a character is open on any tab other than 調查員, the editor SHALL show the shared dice tool to the right of the notebook, the same one used when creating a character in the room lobby. Its skill check list SHALL use the final skill values of the character being edited. The 調查員 tab SHALL NOT show the dice tool. Rolls here are practice rolls for character creation and SHALL NOT be saved to the character or sent to any room.

#### Scenario: Dice tool on an editing tab

- **WHEN** the user opens a character and switches to 數值
- **THEN** the dice tool is shown to the right of the notebook

#### Scenario: No dice tool on the overview

- **WHEN** the user returns to the 調查員 tab
- **THEN** the dice tool is not shown

### Requirement: Save with server-computed values

Edits SHALL NOT be saved automatically. While editing, the top-right button SHALL read 確定新增 for a new character that has not been saved yet, and 確定修改 for an existing character; the page SHALL show 尚未儲存 while there are unsaved edits. 確定新增 SHALL create the character and return to the 調查員 overview. 確定修改 SHALL first ask 確定修改？ in a confirmation dialog, then save and return to the overview; with no edits it SHALL return to the overview without asking. Every save SHALL send the whole character with only raw inputs; derived values SHALL NOT be stored, and the server SHALL compute and return all derived values defined in percentile-rules, which the editor SHALL display. A rejected save SHALL keep the user's inputs and show the server's message next to the field.

A save with 確定修改 SHALL include the last-edit time the editor loaded. If the character was saved elsewhere since then (for example in another browser tab), the server SHALL refuse the save; the editor SHALL keep the user's inputs and show 角色卡已在別處更新 with a 重新載入 button that discards the edits and loads the latest version.

#### Scenario: Save with 確定修改

- **WHEN** the user changes STR from 45 to 50, clicks 確定修改, and confirms
- **THEN** the change is saved, the overview is shown, and the hard value becomes 25 as returned by the server

#### Scenario: No automatic save

- **WHEN** the user changes STR from 45 to 50 and waits without clicking 確定修改
- **THEN** nothing is saved and the page shows 尚未儲存

#### Scenario: Rejected save

- **WHEN** a save is rejected with 職業點數超出上限
- **THEN** the typed skill points remain on screen and the message appears above the skill table

#### Scenario: Saved in another tab

- **WHEN** the user opens 沈映月 in two tabs, saves a change in the first, then changes STR in the second and clicks 確定修改 and confirms
- **THEN** the second tab keeps the typed STR and shows 角色卡已在別處更新 with a 重新載入 button

### Requirement: Leave with unsaved edits

When the user tries to leave the editor without saving — by the 調查員 tab, the navigation bar's back button, a navigation bar link, or the browser's back button — and the character is new or has unsaved edits, the page SHALL ask 確定離開？ in a confirmation dialog. 取消 SHALL keep the user on the editor with the edits intact. 確定離開 SHALL discard the edits; a new character that was never saved with 確定新增 SHALL simply not be stored.

#### Scenario: Cancel leaving

- **WHEN** the user edits an existing character, clicks the 調查員 tab, and chooses 取消
- **THEN** the editor stays open with the edits intact

#### Scenario: Leave a new character

- **WHEN** the user clicks 點此新增調查員檔案, types a name, then clicks 首頁 in the navigation bar and chooses 確定離開
- **THEN** the home page opens and no new character appears in the list

### Requirement: Delete a character

The user SHALL be able to delete their own character after confirming. A character currently selected in a room that is waiting or playing SHALL NOT be deletable, and the page SHALL show 這個角色正在房間中使用，無法刪除.

#### Scenario: Delete blocked during play

- **WHEN** the user deletes 斯卓貝瑞 while it is selected in a playing room
- **THEN** the character is kept and the refusal message is shown

### Requirement: Read-only character summary

The capability SHALL provide a read-only summary of a character — portrait, name, occupation, HP current/max, SAN current/max, and the first 200 characters of the appearance or backstory — for use by room-lobby and the game room. The owner SHALL be able to open the full sheet from the summary.

#### Scenario: Summary in the room lobby

- **WHEN** room-lobby shows the character 沈映月 with current HP 11 and current SAN 65
- **THEN** it shows 沈映月, 音樂家, HP 11/11, SAN 65/99, and the start of the appearance text

### Requirement: Field visibility

Only the owner SHALL be able to edit a character. Inside a room, the GM SHALL be able to view the whole sheet, and other players SHALL see only the read-only summary. Outside rooms, nobody except the owner SHALL be able to view the character.

#### Scenario: Other player cannot read the backstory

- **WHEN** a player in the same room requests another player's full sheet
- **THEN** the server returns only the summary fields


