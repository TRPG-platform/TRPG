## Purpose

Room realtime is the live connection every member of a room keeps open. The server is the only source of truth for room state; it checks permissions, applies changes, and broadcasts them to the room's members, and members who reconnect catch up to the latest state.

## ADDED Requirements

### Requirement: Room-scoped live connection

When a member opens a room page, the browser SHALL open one live connection authenticated by the user's login and subscribed only to that room. The room state, chat and dice of the same page SHALL share that one connection instead of each opening their own. The server SHALL refuse the connection for users who are not members of the room. Events SHALL be delivered only to members of the same room. Before every broadcast the server SHALL check again that each receiving connection still belongs to a logged-in member, so a member who logged out, left or was removed receives nothing more. That check SHALL use a fixed number of database queries per broadcast, however many connections the room has.

#### Scenario: Non-member is refused

- **WHEN** a logged-in user who is not a member tries to connect to room A7F3K9
- **THEN** the server refuses the connection and the page shows why the room cannot be opened (the lobby shows 你不是這個房間的成員, the game room shows 無法讀取房間，請確認登入與房間權限。) with a 返回首頁 button

#### Scenario: One connection per page

- **WHEN** a player opens the game room of A7F3K9
- **THEN** the browser keeps one live connection to the room, shared by the room state, chat and dice

#### Scenario: Broadcast cost does not grow with the room

- **WHEN** a player in a room of 5 members rolls dice 50 times in one batch
- **THEN** each of the 50 broadcasts checks the receivers with the same number of database queries as in a room of 2 members, and every member still receives only what they may see

#### Scenario: Removed member stops receiving

- **WHEN** the GM removes a player and then rolls dice
- **THEN** the removed player's connection is closed and the roll is not sent to them

#### Scenario: Events stay in their room

- **WHEN** a member of room A7F3K9 marks ready
- **THEN** members of other rooms receive no event

### Requirement: Server-authoritative state with versions

Every change to room state SHALL be sent as a request to the server, checked for permission, applied, and then broadcast with a room state version number that increases by 1 for each applied change. A browser that receives a version more than 1 above its own SHALL request the full room state.

#### Scenario: Missed event is recovered

- **WHEN** a browser at version 12 receives an event with version 14
- **THEN** it requests and displays the full room state at version 14 or later

#### Scenario: Permission checked on the server

- **WHEN** a player sends a request to change a GM-only setting
- **THEN** the server rejects it, the version does not change, and no event is broadcast

### Requirement: Online presence and reconnection

The server SHALL mark a member online while their connection is open and offline 10 seconds after it closes. During a disconnection the page SHALL show 重新連線中… and block actions; after reconnecting it SHALL load the full current room state before unblocking. In the game room it SHALL also reload the open chat channel, the dice history and the list of whisper conversations. While connected, new chat messages and dice rolls SHALL be shown from the event itself, which the server has already filtered for that member, without reloading the chat page or the dice history. Because an event can be lost without the connection noticing a drop, the game room SHALL also reload the room state, the open chat channel and the dice history when the browser reports that the network is back, or when the page becomes visible again after being hidden for at least 5 seconds. If the room ended during the disconnection, the page SHALL show the ended state instead of a connection error.

#### Scenario: Short disconnect

- **WHEN** a player's network drops for 5 seconds and returns
- **THEN** other members never see the player go offline, and the player's page shows the current state after reconnecting

#### Scenario: Long disconnect

- **WHEN** a player's connection stays closed for 10 seconds
- **THEN** other members see the player's online dot turn off

#### Scenario: Whisper received while disconnected

- **WHEN** a player's connection drops, another member starts a whisper with them, and the connection returns
- **THEN** the new whisper conversation appears in the player's list without reloading the page

#### Scenario: Events lost without a reconnect

- **WHEN** a player's network stops delivering events for a few seconds but the connection is not closed, another member speaks during that time, and the browser then reports the network is back
- **THEN** the missed message appears on the player's page without reloading the page

#### Scenario: Returning to the tab

- **WHEN** a player switches to another app for 30 seconds and comes back to the game room tab
- **THEN** the page reloads the room state, the open chat channel and the dice history once, and shows anything it missed

#### Scenario: Room ended while disconnected

- **WHEN** the GM ends the room while a player is disconnected and the player's page tries to reconnect
- **THEN** the player's page shows that the room has ended
