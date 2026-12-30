## Purpose

The app shell is the shared page frame every Takoyaki page renders inside: the top navigation bar, the compact header used inside game rooms, the login redirect for protected pages, and the shared design tokens. It exists so that eight teammates building separate features produce pages that look and navigate the same.

## ADDED Requirements

### Requirement: Top navigation bar

Every page outside a game room SHALL render a top navigation bar containing the TAKOYAKI logo, four navigation items in this order — 首頁, 劇本與素材管理, 我的角色, 教學與資源 — and, for a signed-in user, the donate button followed by the user's avatar. The bar SHALL NOT show a notification bell, because notifications are out of scope. Clicking the logo or 首頁 SHALL navigate to the home page; each other item SHALL navigate to its own page route.

#### Scenario: Navigation items in fixed order

- **WHEN** a signed-in user opens any page outside a game room
- **THEN** the top bar shows the items 首頁, 劇本與素材管理, 我的角色, 教學與資源 in that order, followed by the donate button and the user's avatar, with no bell icon

#### Scenario: Navigate between sections

- **WHEN** the user clicks 我的角色 in the top bar
- **THEN** the browser navigates to the my-characters page without a full page reload

### Requirement: Donate button

For a signed-in user, the top navigation bar SHALL show a coin icon button labelled 贊助 to the left of the avatar, where the notification bell used to be. Visitors who are not logged in and the compact game room header SHALL NOT show it. Clicking it SHALL open the donate page at /donate, which lets the user pick NT$ 100, NT$ 300, NT$ 500, or a custom whole-number amount. No payment provider is connected yet, so the page's 前往付款 button SHALL stay disabled with the note 金流尚未開放，目前無法付款。; connecting a payment provider SHALL be a separate change. Beside the amounts, the donate panel SHALL show a glass piggy bank that changes to the next of four pictures, from empty to full, on each click. When a click fills it, gold coins SHALL burst out of its slot and fall away within 1.6 seconds, except when the user's system asks for reduced motion; 1.6 seconds after filling, with or without the coins, the piggy bank SHALL go back to the empty picture.

#### Scenario: Open the donate page

- **WHEN** a signed-in user clicks the coin icon in the top bar
- **THEN** the donate page opens with NT$ 100 selected and a disabled 前往付款 NT$ 100 button

#### Scenario: Coins burst when the piggy bank fills

- **WHEN** the user clicks the empty piggy bank three times, reaching the fourth picture
- **THEN** it shows the full picture, gold coins burst out of its slot, and after the coins are gone it shows the empty picture again

#### Scenario: Hidden for visitors

- **WHEN** a visitor who is not logged in opens the home page
- **THEN** the top bar shows the 登入 button and no coin icon

### Requirement: Back button

Every page except the home page SHALL show a back button at the left of the top navigation bar. On the top level of a navigation section (劇本與素材管理, 我的角色, 教學與資源), the back button SHALL go to the home page, whatever page the user came from. On a sub-screen of a section (for example, editing a character), it SHALL return to that section's top level. On any other page, it SHALL go to the previous page in the site, or to the home page when there is none.

#### Scenario: Back from a section's top level

- **WHEN** the user opens the join-room page, clicks 我的角色, and then clicks the back button
- **THEN** the home page is shown, not the join-room page

#### Scenario: Back from a sub-screen

- **WHEN** the user is editing a character and clicks the back button
- **THEN** the my-characters list is shown

### Requirement: Current page indicator

The navigation item that matches the current page SHALL be shown in its selected state (gold text with an underline), and all other items SHALL be shown in their normal state. Exactly one item SHALL be selected on pages that belong to a navigation section; pages that belong to no section SHALL show no selected item.

#### Scenario: Selected item follows the route

- **WHEN** the user is on the script library page
- **THEN** 劇本與素材管理 is in the selected state and 首頁, 我的角色, 教學與資源 are in the normal state

#### Scenario: Page outside any section

- **WHEN** the user is on the join-room page
- **THEN** no navigation item is in the selected state

### Requirement: Compact game room header

Pages inside a room (room lobby and game room) SHALL replace the top navigation bar with a compact header containing a leave button on the left, the TAKOYAKI logo, and the user's avatar, with no bell icon. Clicking the leave button SHALL ask for confirmation and, when confirmed, return the user to the home page.

#### Scenario: Leave a room from the header

- **WHEN** the user clicks the leave button in the compact header and confirms
- **THEN** the user is returned to the home page

#### Scenario: Cancel leaving

- **WHEN** the user clicks the leave button and then cancels the confirmation
- **THEN** the user stays on the current room page

### Requirement: Login redirect for protected pages

Every page except the home page, the login/register page, the forgot-password page, the tutorials page (`/resources`), and shared script links SHALL require a signed-in user. A visitor who is not signed in and opens a protected page SHALL be redirected to the login page, and after a successful login SHALL be sent back to the page they originally requested.

#### Scenario: Visitor opens a protected page

- **WHEN** a visitor who is not signed in opens the my-characters page
- **THEN** the login page is shown instead

#### Scenario: Visitor opens the tutorials page

- **WHEN** a visitor who is not signed in clicks 教學與資源 in the top bar, or opens `/resources` directly
- **THEN** the tutorials page is shown, with the 登入 button at the right of the top bar

#### Scenario: Return after login

- **WHEN** a visitor who was redirected from the my-characters page then logs in successfully
- **THEN** the my-characters page is shown

### Requirement: Shared design tokens

The frontend SHALL define the colors, fonts, and corner radii from the Figma design as named design tokens in one shared location, and every feature's components SHALL reference these tokens instead of hard-coded color values. The token set SHALL include at least: page background, panel background, border, secondary text, primary text, primary purple, accent gold, success green, and failure red; the body font and the heading font; and the card radius and button radius.

#### Scenario: Token values match the design

- **WHEN** a reviewer compares the token file with docs/design/figma/README.md
- **THEN** every token listed above exists and its value equals the value in the README table

#### Scenario: No hard-coded colors in feature code

- **WHEN** the lint check runs on the frontend source
- **THEN** it reports an error for any hex color literal outside the token file



### Requirement: Tutorials and resources page

The 教學與資源 navigation item SHALL open a tutorials page at `/resources` that renders the top navigation bar with 教學與資源 in the selected state. The page SHALL teach the platform's features with screenshots of the actual pages, each paired with written steps, grouped into these sections in this order: 帳號與設定, 建立與加入房間, 角色卡, 劇本與素材管理, 遊戲房, 擲骰, 贊助章魚燒. The 贊助章魚燒 section SHALL briefly and playfully introduce the 贊助 coin button and the donate page. The top navigation bar SHALL stay fixed at the top of the window while the page scrolls, and SHALL NOT cover the table of contents or the heading of a section the user jumps to. The page SHALL show a table of contents that links to each section, and each section that has its own page SHALL link to it; 遊戲房 and 擲骰 have no page of their own and SHALL show no link. Every screenshot SHALL have alternative text that describes what it shows. On each screenshot, buttons whose purpose is not clear from their look (icon-only buttons, or buttons whose text does not say what they do) SHALL be outlined with a gold frame and labelled with a short name; buttons whose text already says what they do SHALL NOT be outlined, and labels SHALL NOT cover one another. The page SHALL NOT start or stop the site-wide background music itself; it plays wherever the shared background music rule allows.

#### Scenario: Open the tutorials page

- **WHEN** a signed-in user clicks 教學與資源 in the top bar
- **THEN** the browser navigates to `/resources`, 教學與資源 is in the selected state, and the page shows the sections 帳號與設定, 建立與加入房間, 角色卡, 劇本與素材管理, 遊戲房, 擲骰, 贊助章魚燒 in that order

#### Scenario: Jump to a section

- **WHEN** the user clicks 角色卡 in the table of contents, or opens `/resources#characters` directly
- **THEN** the page scrolls to the 角色卡 section, and the 角色卡 heading shows below the top navigation bar

#### Scenario: Top navigation bar stays fixed

- **WHEN** the user scrolls down the tutorials page
- **THEN** the top navigation bar stays at the top of the window, and the table of contents stays visible below it on a wide screen

#### Scenario: Table of contents follows the reading position

- **WHEN** the user scrolls until the 角色卡 section heading is in the upper half of the window
- **THEN** 角色卡 in the table of contents shows a vertical line on its left and a lighter background and text color, and the other items show their normal state
- **WHEN** the user scrolls to the bottom of the page
- **THEN** the last section, 贊助章魚燒, is the selected item
- **WHEN** the user scrolls until the short 贊助章魚燒 heading is in the upper half of the window, even if the page cannot scroll further
- **THEN** 贊助章魚燒 is the selected item

#### Scenario: Only unclear buttons are outlined

- **WHEN** the user reads the step 調整跑團設定、邀請玩家
- **THEN** the icon-only invite link button in its screenshot is outlined with a gold frame labelled 邀請連結, and the step 在首頁建立房間 shows no frame because the 建立房間 button already says what it does
