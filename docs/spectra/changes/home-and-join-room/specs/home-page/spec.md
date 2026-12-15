## Purpose

The home page is the first screen of Takoyaki. It introduces the site, offers the two main entry points — creating a room and finding a game — and lists upcoming games that are recruiting players.

## ADDED Requirements

### Requirement: Hero and entry buttons

The home page SHALL show the headline 讓每一場冒險，都有屬於他的舞台。, the subtitle describing the site, and two buttons: 建立房間 and 搜尋團務. 建立房間 SHALL open the create-room flow owned by room-lobby; 搜尋團務 SHALL open the join-room page. A visitor who is not logged in and clicks either button SHALL be sent to the login page first.

#### Scenario: Create room entry

- **WHEN** a logged-in user clicks 建立房間
- **THEN** the create-room flow opens

#### Scenario: Visitor clicks an entry button

- **WHEN** a visitor who is not logged in clicks 搜尋團務
- **THEN** the login page is shown, and after login the join-room page opens

### Requirement: Visitor and signed-in versions

The home page SHALL show the visitor version (Figma TV-1) to a visitor who is not logged in, and the signed-in version (Figma TV-2) to a logged-in user. The page SHALL switch versions as soon as the login state changes, without a page reload.

#### Scenario: Visitor opens the home page

- **WHEN** a visitor who is not logged in opens the home page
- **THEN** the visitor version (TV-1) is shown, without the 近期開團 section

#### Scenario: Logged-in user opens the home page

- **WHEN** a logged-in user opens the home page
- **THEN** the signed-in version (TV-2) is shown

#### Scenario: Log out on the home page

- **WHEN** a logged-in user logs out from the avatar menu while on the home page
- **THEN** the visitor version (TV-1) is shown without a page reload

### Requirement: Upcoming recruiting games

Below the hero, the signed-in version of the home page SHALL show a section titled 近期開團; the visitor version SHALL NOT show this section. The section SHALL list the rooms the logged-in user can return to: rooms whose status is waiting or playing and in which the user is the GM or a player. A waiting room SHALL appear because a member who closes the page without choosing 離開房間 is still in the room. Rooms whose status is ended SHALL NOT appear. The section SHALL show every matching room with no upper limit, in one row that scrolls horizontally. A sort menu next to the title SHALL offer two orders: 遊玩時間 (scheduled start time, soonest first; the default) and 房間建立時間 (room creation time, newest first). Each card SHALL show the cover image, the script title, the rule label, play style (the script's type: 調查劇本, 冒險劇本 or 其他) and player range, the scheduled date and time, the player count as 等待中（joined/max） for a waiting room or 跑團中（joined/max） for a playing room, and the user's role in that room (GM or PL). Clicking a card SHALL open that room's lobby when it is waiting and its game room when it is playing. When no room matches, the section SHALL show 目前沒有開團，來當第一個開團的人吧！ with the 建立房間 button.

#### Scenario: Cards sorted by start time

- **WHEN** the user is in three playing rooms and the sort menu shows 遊玩時間
- **THEN** the cards appear soonest first

##### Example: sort order

- **GIVEN** the user is in the playing rooms 洋詭異人館 (11/11 20:00), 失落的文明 (11/12 20:00), 霧都。追跡。 (11/10 20:00)
- **WHEN** the home page loads
- **THEN** the cards appear in the order 霧都。追跡。, 洋詭異人館, 失落的文明

#### Scenario: Sort by room creation time

- **WHEN** the user picks 房間建立時間 in the sort menu
- **THEN** the most recently created room appears first

##### Example: creation order

- **GIVEN** the user is in the playing rooms 洋詭異人館 (created 11/05), 失落的文明 (created 11/08), 霧都。追跡。 (created 11/03)
- **WHEN** the user picks 房間建立時間
- **THEN** the cards appear in the order 失落的文明, 洋詭異人館, 霧都。追跡。

#### Scenario: No upper limit

- **WHEN** the user is in seven playing rooms
- **THEN** all seven cards are shown in one row and the user can scroll right to see the ones beyond the screen width

#### Scenario: GM returns to a game in progress

- **WHEN** the GM of a playing room clicks 返回首頁 in the game room, chooses 暫時離開, and then clicks that room's card on the home page
- **THEN** the game room opens again with the current game state

#### Scenario: Player returns to a game in progress

- **WHEN** a player of a playing room goes back to the home page
- **THEN** the room's card shows the role PL, and clicking it opens the game room; entering the original room code on the join-room page also opens the game room

#### Scenario: Member returns to a waiting room

- **WHEN** a member of a waiting room closes the page without leaving the room and opens the home page again
- **THEN** the room's card shows 等待中 with the member count, and clicking it opens the lobby with the same members and chosen characters

#### Scenario: Rooms the user cannot return to are hidden

- **WHEN** a room is ended, or the user is not its GM or a player
- **THEN** it does not appear in 近期開團
