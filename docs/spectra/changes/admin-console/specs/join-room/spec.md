## MODIFIED Requirements

### Requirement: Join refusals

The server SHALL refuse a join and the page SHALL show a specific message, keeping the typed code, in each of these cases. A room hidden by an administrator SHALL be refused before the other checks.

#### Scenario: Refusal messages

- **WHEN** the join is refused
- **THEN** the page shows the message for that reason and the user stays on the join-room page

##### Example: refusal reasons

| Situation | Message |
|---|---|
| no room has this code | 找不到這個房號。 |
| room was hidden by an administrator, user is its GM | 這個房間已被管理員下架：<reason> |
| room was hidden by an administrator, anyone else | 這個房間已被管理員下架 |
| room has maxPlayers players already | 這個房間已經滿了 |
| room status is playing | 跑團已經開始，無法加入 |
| room status is ended | 這場跑團已經結束 |
