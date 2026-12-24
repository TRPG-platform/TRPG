## Purpose

The character sheet lets a player create, view, edit, and delete their investigators in a notebook-style editor, and gives other features a read-only character summary. It stores rule-specific values through the percentile-rules module.

## ADDED Requirements

### Requirement: My characters list

The 我的角色卡 page SHALL show the current user's characters as cards with portrait (or a placeholder silhouette), name, occupation, and up to three tags, 6 cards per notebook page (3 columns × 2 rows) with the name written on the page below each portrait. Cards SHALL fill the left page first, then the right page; on every page, including pages reached with the next-page control, cards SHALL be placed from top left to bottom right in the same grid positions as a full page, never centered; previous/next page controls SHALL appear only when both pages are full. A search box SHALL filter by name, occupation, or tag. The first card slot SHALL be 點此新增調查員檔案, which opens the editor with a blank new character. The new character SHALL be stored only when the user clicks 確定新增.

#### Scenario: Create from the list

- **WHEN** the user clicks 點此新增調查員檔案
- **THEN** the editor opens on the 身分 tab with a blank character named 未命名調查員, and nothing is stored yet

#### Scenario: A partly filled page keeps the grid

- **WHEN** the user turns to a page that holds only two cards
- **THEN** the two cards sit in the first two slots of the top row of the left page, in the same positions as on a full page

#### Scenario: Search characters

- **WHEN** the user types 警察 in the search box
- **THEN** only characters whose name, occupation, or tags contain 警察 are shown

### Requirement: Sort my characters

A sort button beside the search box SHALL order the character list by last edit time. It SHALL read ⇅ 最新 while the newest edit is first (the default) and ⇅ 最早 while the oldest edit is first; each click SHALL switch between the two. Sorting SHALL apply together with the search box, a saved character SHALL move to its new position right away, and 點此新增調查員檔案 SHALL stay in the first slot whatever the order. The choice SHALL be remembered in the browser and restored the next time the page opens.

#### Scenario: Oldest first

- **WHEN** the user clicks ⇅ 最新
- **THEN** the button reads ⇅ 最早 and the character edited longest ago is shown right after 點此新增調查員檔案

#### Scenario: Edited character moves to the front

- **WHEN** the button reads ⇅ 最新 and the user saves a change to the last character with 確定修改
- **THEN** that character is shown right after 點此新增調查員檔案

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

The 身分 tab SHALL let the owner choose a portrait image in JPEG, PNG, or WebP format of at most 3 MB. The chosen image SHALL be shown as a preview right away and SHALL be uploaded only when the character is saved with 確定新增 or 確定修改. Transparent areas of a PNG or WebP image SHALL stay transparent in the preview and in the saved portrait, and the empty transparent margin around the figure SHALL be cut off. When the image does not match the shape of the portrait frame, the frame SHALL keep the top of the image and cut the bottom or the sides. The tab SHALL show the hint 建議使用去背的半身圖（PNG 或 WebP），透明背景會保留 below the portrait. The server SHALL check the file content, not only the file name, and SHALL reject other formats with 肖像只接受 JPG、PNG、WebP and larger files with 肖像檔案不能超過 3 MB. Uploading a new portrait or removing the portrait SHALL delete the previous image file, and deleting the character SHALL delete its portrait file.

#### Scenario: Upload a portrait on save

- **WHEN** the user chooses a 1 MB PNG on 身分, clicks 確定修改, and confirms
- **THEN** the portrait is saved and shown on the overview and in the character list

#### Scenario: Keep a transparent background

- **WHEN** the user chooses a PNG with a transparent background and saves the character
- **THEN** the saved portrait is a PNG whose background is still transparent

#### Scenario: Cut off the transparent margin

- **WHEN** the user chooses a 900×1200 PNG whose figure covers only the area from (300, 200) to (600, 1000)
- **THEN** the portrait contains only the figure, without the empty margin

#### Scenario: Full-body image in the frame

- **WHEN** the user chooses an image much taller than the portrait frame
- **THEN** the head is visible in the frame and the lower part is cut off

#### Scenario: Portrait too large

- **WHEN** the user chooses a 4 MB JPG
- **THEN** the portrait is not changed and 肖像檔案不能超過 3 MB is shown

### Requirement: Dice tool beside the notebook

While a character is open on any tab other than 調查員, the editor SHALL show the shared dice tool to the right of the notebook, the same one used when creating a character in the room lobby. Its skill check list SHALL use the final skill values of the character being edited. The 調查員 tab SHALL NOT show the dice tool. Rolls here are practice rolls for character creation and SHALL NOT be saved to the character or sent to any room.

#### Scenario: Dice tool on an editing tab

- **WHEN** the user opens a character and switches to 數值
- **THEN** the dice tool is shown to the right of the notebook

#### Scenario: No dice tool on the overview

- **WHEN** the user returns to the 調查員 tab
- **THEN** the dice tool is not shown

### Requirement: Page turn animation

Every switch between notebook tabs SHALL play a page turn over the notebook's spine. The front of the turning page SHALL show the old tab's page and its back SHALL show the new tab's page; the new tab's other page SHALL already be visible underneath as the page lifts. Pages shown on the turning paper are pictures only: they SHALL NOT accept input or be exposed to assistive technology, so only one working copy of the tab's fields ever exists. Switching to a later tab in the tab order SHALL turn the page from right to left; switching to an earlier tab SHALL turn it from left to right. Skipping over tabs SHALL turn one page per tab, up to 4 pages in quick succession. The turn SHALL take at most 1.1 seconds and SHALL NOT block clicks on the tabs; a new switch during a turn SHALL start a new turn toward the newly chosen tab. When the user's system asks for reduced motion, or the site's 減少動畫 switch is on, the tab SHALL change at once without a page turn.

#### Scenario: Turn forward

- **WHEN** the user is on 身分 and clicks 數值
- **THEN** a page turns from right to left and the 數值 tab is shown when it lands

#### Scenario: Turn backward

- **WHEN** the user is on 數值 and clicks 身分
- **THEN** a page turns from left to right and the 身分 tab is shown when it lands

#### Scenario: Skip several tabs

- **WHEN** the user is on 身分 and clicks 技能一
- **THEN** two pages turn from right to left one after the other and the 技能一 tab is shown when they land

#### Scenario: Typed values stay on the turning page

- **WHEN** the user changes a field on 身分 and clicks 數值
- **THEN** the turning page shows 身分 with the changed value, and returning to 身分 shows the same value

#### Scenario: Reduced motion

- **WHEN** the user's system has reduced motion turned on and the user clicks 數值
- **THEN** the 數值 tab is shown at once with no page turn

### Requirement: Book opening animation

Every time the user enters 我的角色, including clicking 我的角色 in the navigation bar while already on the page, the page SHALL first show the closed investigator handbook, then open its cover from right to left along the spine until it becomes the open notebook, with four blank pages turning in quick succession after the cover, ending on the 調查員 tab. The notebook tabs on the right SHALL slide out after the pages land. The whole animation SHALL take at most 2 seconds. Clicking anywhere or pressing any key SHALL skip to the open notebook at once; Ctrl, Shift, Alt, and Meta pressed alone, and keys already held down when the page opened, SHALL NOT skip it. Characters SHALL start loading when the page opens, without waiting for the animation, and the animation SHALL NOT wait for them. The animation SHALL NOT be exposed to assistive technology. It SHALL NOT play when the user's system asks for reduced motion, when the site's 減少動畫 switch is on, or when the cover image fails to load or is not ready within 0.8 seconds; the open notebook SHALL then be shown directly. Leaving the page and the create-character notebook in the room lobby SHALL have no such animation.

#### Scenario: Open the handbook

- **WHEN** the user clicks 我的角色 in the navigation bar from another page
- **THEN** the closed handbook opens, four blank pages turn, and the 調查員 tab is shown within 2 seconds

#### Scenario: Enter again from the same page

- **WHEN** the user is on 我的角色 and clicks 我的角色 in the navigation bar
- **THEN** the page starts over on the 調查員 tab and the handbook opens again

#### Scenario: Skip the opening

- **WHEN** the user clicks the handbook while it is opening
- **THEN** the open notebook on the 調查員 tab is shown at once, and no character is opened by that click

#### Scenario: Reduced motion on entry

- **WHEN** 減少動畫 is on and the user enters 我的角色
- **THEN** the open notebook is shown at once

#### Scenario: Cover image unavailable

- **WHEN** the cover image cannot be loaded
- **THEN** the open notebook is shown without the animation

### Requirement: Save with server-computed values

Edits SHALL NOT be saved automatically. While editing, the top-right button SHALL read 確定新增 for a character just created from the list, and 確定修改 for an existing character; the page SHALL show 尚未儲存 while there are unsaved edits. 確定新增 SHALL save and return to the 調查員 overview. 確定修改 SHALL first ask 確定修改？ in a confirmation dialog, then save and return to the overview; with no edits it SHALL return to the overview without asking. Every save SHALL send only raw inputs; the server SHALL compute and return all derived values defined in percentile-rules, and the editor SHALL display the returned values. A rejected save SHALL keep the user's inputs and show the server's message next to the field.

#### Scenario: Save with 確定修改

- **WHEN** the user changes STR from 45 to 50, clicks 確定修改, and confirms
- **THEN** the change is saved, the overview is shown, and the hard value becomes 25 as returned by the server

#### Scenario: No automatic save

- **WHEN** the user changes STR from 45 to 50 and waits without clicking 確定修改
- **THEN** nothing is saved and the page shows 尚未儲存

#### Scenario: Rejected save

- **WHEN** a save is rejected with 職業點數超出上限
- **THEN** the typed skill points remain on screen and the message appears above the skill table

### Requirement: Leave with unsaved edits

When the user tries to leave the editor without saving — by the 調查員 tab, the navigation bar's back button, a navigation bar link, or the browser's back button — and the character is newly created or has unsaved edits, the page SHALL ask 確定離開？ in a confirmation dialog. 取消 SHALL keep the user on the editor with the edits intact. 確定離開 SHALL discard the edits; a new character not yet confirmed with 確定新增 SHALL NOT be stored.

Reloading the page or closing the browser tab in the same situation SHALL show the browser's built-in leave warning instead, because browsers do not let a page show its own dialog there; its wording is set by the browser. Cancelling SHALL keep the user on the editor with the edits intact. When there is nothing unsaved, no warning SHALL appear.

#### Scenario: Cancel leaving

- **WHEN** the user edits an existing character, clicks the 調查員 tab, and chooses 取消
- **THEN** the editor stays open with the edits intact

#### Scenario: Leave a new character

- **WHEN** the user creates a character, then clicks 首頁 in the navigation bar and chooses 確定離開
- **THEN** the home page opens and the new character is not in the character list

#### Scenario: Reload with unsaved edits

- **WHEN** the user edits an existing character, reloads the page, and cancels the browser's warning
- **THEN** the page does not reload and the edits stay intact

#### Scenario: Reload a new character

- **WHEN** the user clicks 新增調查員, reloads the page before clicking 確定新增, and accepts the browser's warning
- **THEN** the page reloads and the character list has no new character

#### Scenario: Reload without edits

- **WHEN** the user opens an existing character, changes nothing, and reloads the page
- **THEN** the page reloads without a warning

### Requirement: Export a character

While an existing character is open in the editor, a 匯出角色卡 button next to 刪除調查員 SHALL open a menu to choose the format: PDF（列印） or Excel（.xlsx）. Both formats SHALL use the character's name as the file name, for example 斯卓貝瑞.pdf or 斯卓貝瑞.xlsx.

PDF SHALL open the browser's print dialog with a printable character sheet, so the user can choose 另存為 PDF or print it on paper. The sheet SHALL be black text on white A4 pages and contain: the name, occupation, player, rule system, tags, and portrait; every identity field; the nine attributes with their hard and extreme values; current and maximum HP, MP, SAN, and LUCK, Build, Damage Bonus, MOV, injury and insanity states; every skill with its final, half, and fifth values, grouped as on the skill tabs, with trained skills in bold; weapons, belongings, and special items; and the filled background and record fields. The page itself SHALL look unchanged while printing.

Excel SHALL download an .xlsx file at once, with five worksheets: 身分 (every identity field, name, occupation, player, tags, rule system), 數值 (each attribute's initial, adjustment, current, hard, and extreme values; current and maximum HP, MP, SAN, and LUCK; Build, Damage Bonus, MOV, injury and insanity states), 技能 (every skill with its group, custom name, base, occupation, interest, growth, final, half, and fifth values, and whether it was used this session), 裝備 (weapons, belongings, special items), and 背景與紀錄 (background and record fields, and relations). Numbers SHALL be stored as numbers so the user can calculate with them. The portrait SHALL NOT be included.

Both formats SHALL export the last saved version: when there are unsaved edits, the page SHALL say 匯出的是上次儲存的內容，尚未儲存的修改不包含在內. A character created but not yet confirmed with 確定新增 SHALL NOT be exportable. A file format for importing characters is a separate change.

#### Scenario: Export a saved character as PDF

- **WHEN** the user opens 斯卓貝瑞, clicks 匯出角色卡, chooses PDF（列印）, and then 另存為 PDF
- **THEN** a file named 斯卓貝瑞.pdf is offered, showing the character's fields, attributes, skills, and portrait

#### Scenario: Export a saved character as Excel

- **WHEN** the user opens 斯卓貝瑞, clicks 匯出角色卡, and chooses Excel（.xlsx）
- **THEN** a file named 斯卓貝瑞.xlsx is downloaded, and its 技能 worksheet lists every skill with its points and final values

#### Scenario: Export with unsaved edits

- **WHEN** the user changes the occupation of 斯卓貝瑞 without clicking 確定修改, then exports it in either format
- **THEN** the exported file shows the saved occupation, and the page says the unsaved edits are not included

#### Scenario: New character cannot be exported yet

- **WHEN** the user creates a character and has not clicked 確定新增
- **THEN** the 匯出角色卡 button is not shown

### Requirement: Delete a character

The user SHALL be able to delete their own character after confirming. Deleting SHALL be a soft delete: the server SHALL keep the stored character and its portrait file, mark it deleted, and treat it as not found in every later request, so it SHALL no longer appear in the list. When the owner's account is deleted, all of their characters SHALL be soft deleted the same way. A character currently selected in a room that is waiting or playing SHALL NOT be deletable, and the page SHALL show 這個角色正在房間中使用，無法刪除.

#### Scenario: Delete blocked during play

- **WHEN** the user deletes 斯卓貝瑞 while it is selected in a playing room
- **THEN** the character is kept and the refusal message is shown

#### Scenario: Deleted character is gone

- **WHEN** the user deletes 沈映月 and then opens 我的角色
- **THEN** 沈映月 is not listed, and opening its old address returns not found

### Requirement: Character in use

A character SHALL be in use while it is selected in a room that is waiting or playing. A character in use SHALL NOT be selectable in any other room; the server SHALL refuse such a selection. In another room's 角色庫, a character in use SHALL be listed but disabled, labelled 使用中（房號 X） with the code of the room using it. In the 我的角色 overview, the photo of a character in use SHALL show a gray ribbon labelled 使用中 across its top-right corner, running from upper left to lower right. In 我的角色 the owner SHALL still be able to open a character in use and switch its tabs, but every field SHALL be read-only, 確定修改 and 刪除調查員 SHALL NOT be available, and the page SHALL show 這個角色正在房間中使用，無法編輯. The server SHALL refuse saves from the character page while the character is in use. Changes made in the game room — GM stat adjustments, sanity checks, and the player's own current HP, MP, SAN, and LUCK — SHALL still be saved to the character. When the room ends or the player leaves it or selects another character, the character SHALL no longer be in use.

#### Scenario: Ribbon on a character in use

- **WHEN** the owner opens the 我的角色 overview while 斯卓貝瑞 is selected in waiting room A7F3K9
- **THEN** the photo of 斯卓貝瑞 shows a gray 使用中 ribbon across its top-right corner, and characters not in use show no ribbon

#### Scenario: Open a character in use

- **WHEN** the owner opens 斯卓貝瑞 in 我的角色 while it is selected in waiting room A7F3K9
- **THEN** the sheet opens read-only with 這個角色正在房間中使用，無法編輯, and no 確定修改 or 刪除調查員 button is shown

#### Scenario: Selecting a character in use in another room

- **WHEN** the owner opens 角色庫 in the lobby of room L3W8N6 while 斯卓貝瑞 is selected in waiting room A7F3K9
- **THEN** 斯卓貝瑞 is listed disabled with 使用中（房號 A7F3K9）, and a selection request for it is refused by the server

#### Scenario: Save refused while in use

- **WHEN** a save request for 斯卓貝瑞 arrives from the character page while it is selected in a playing room
- **THEN** the server refuses it and the stored character is unchanged

#### Scenario: Game room changes still saved

- **WHEN** the GM lowers 斯卓貝瑞's HP from 50 to 40 during play
- **THEN** the character's stored current HP is 40

#### Scenario: Editable again after the room ends

- **WHEN** the room that uses 斯卓貝瑞 ends
- **THEN** the owner can edit and delete 斯卓貝瑞 again

### Requirement: Read-only character summary

The capability SHALL provide a read-only summary of a character — portrait, name, occupation, HP current/max, SAN current/max, and the first 200 characters of the appearance or backstory — for use by room-lobby and the game room. The owner SHALL be able to open the full sheet from the summary.

#### Scenario: Summary in the room lobby

- **WHEN** room-lobby shows the character 沈映月 with current HP 11 and current SAN 65
- **THEN** it shows 沈映月, 音樂家, HP 11/11, SAN 65/99, and the start of the appearance text

### Requirement: Field visibility

On the character page only the owner SHALL be able to edit a character, and not while it is in use. Inside a room, the GM SHALL be able to view the whole sheet and, in the game room, adjust any value of that room's characters, attributes included; the player SHALL be able to adjust only their own character's current HP, MP, SAN, and LUCK there. Other players SHALL see only the read-only summary. Outside rooms, nobody except the owner SHALL be able to view the character.

#### Scenario: Other player cannot read the backstory

- **WHEN** a player in the same room requests another player's full sheet
- **THEN** the server returns only the summary fields

#### Scenario: Player cannot change their own attributes in the game room

- **WHEN** a player sends a change to their own character's STR during play
- **THEN** the server refuses it and STR is unchanged, while the GM's change to the same STR is saved


