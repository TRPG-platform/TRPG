## MODIFIED Requirements

### Requirement: Donate button

For a signed-in user, the top navigation bar SHALL show a coin icon button labelled 贊助 to the left of the avatar, where the notification bell used to be. Visitors who are not logged in and the compact game room header SHALL NOT show it. Clicking it SHALL open the donate page at /donate, which lets the user pick NT$ 100, NT$ 300, NT$ 500, or a custom whole-number amount from 10 to 999. The page's 前往付款 button SHALL be enabled for a valid amount and start the payment described in the donation-payment capability; the page SHALL also show a 我的贊助紀錄 link to /donate/history. Beside the amounts, the donate panel SHALL show a glass piggy bank that changes to the next of four pictures, from empty to full, on each click. When a click fills it, gold coins SHALL burst out of its slot and fall away within 1.6 seconds, except when the user's system asks for reduced motion; 1.6 seconds after filling, with or without the coins, the piggy bank SHALL go back to the empty picture.

#### Scenario: Open the donate page

- **WHEN** a signed-in user clicks the coin icon in the top bar
- **THEN** the donate page opens with NT$ 100 selected and an enabled 前往付款 NT$ 100 button

#### Scenario: Coins burst when the piggy bank fills

- **WHEN** the user clicks the empty piggy bank three times, reaching the fourth picture
- **THEN** it shows the full picture, gold coins burst out of its slot, and after the coins are gone it shows the empty picture again

#### Scenario: Hidden for visitors

- **WHEN** a visitor who is not logged in opens the home page
- **THEN** the top bar shows the 登入 button and no coin icon
