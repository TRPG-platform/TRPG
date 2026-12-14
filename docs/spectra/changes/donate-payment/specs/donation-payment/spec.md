## Purpose

Signed-in users can support the Takoyaki team by paying with a credit card through ECPay. This capability covers creating a donation order, sending the user to the ECPay payment page, recording the result from ECPay's server notification, showing the result, and listing the user's own donations.

## ADDED Requirements

### Requirement: Start a donation

On the donate page, a signed-in user SHALL be able to pay the selected amount by clicking 前往付款 NT$ N. The amount SHALL be a whole number from 10 to 999; the server SHALL check the range itself and SHALL NOT trust an amount it did not check. When the order is created, the browser SHALL go to the ECPay credit card payment page for exactly that amount. While the order is being created, the button SHALL be disabled and show 前往付款中…. Visitors who are not logged in SHALL NOT be able to create an order.

#### Scenario: Pay a preset amount

- **WHEN** a signed-in user selects NT$ 300 and clicks 前往付款 NT$ 300
- **THEN** a pending donation of NT$ 300 is created for that user and the browser opens the ECPay payment page showing NT$ 300

#### Scenario: Custom amount out of range

- **WHEN** the user selects 自訂金額 and enters an amount that breaks the rule
- **THEN** the 前往付款 button stays disabled and the note under the input explains the rule

##### Example: custom amounts

| Input | Result |
|---|---|
| 10 | button enabled: 前往付款 NT$ 10 |
| 999 | button enabled: 前往付款 NT$ 999 |
| 9 | disabled, note 金額需為 10–999 的整數 |
| 1000 | disabled, note 金額需為 10–999 的整數 |
| 50.5 | disabled, note 金額需為 10–999 的整數 |
| empty | disabled, no note |

#### Scenario: Server rejects a tampered amount

- **WHEN** a client sends `POST /api/v1/donations` with amount 5
- **THEN** the server answers 400 with a field error on amount and creates no donation

#### Scenario: Payment not configured

- **WHEN** the server has no ECPay settings and the user clicks 前往付款
- **THEN** no order is created and the page shows 金流尚未設定，目前無法付款。

### Requirement: Record the payment result from ECPay

The server SHALL mark a donation as paid or failed only from ECPay's server-to-server notification, after checking its CheckMacValue, merchant ID, and amount. A notification with a wrong CheckMacValue SHALL be rejected and SHALL NOT change the donation. Repeated notifications for the same donation SHALL change it at most once. A simulated payment (SimulatePaid=1) SHALL count as paid only in the ECPay test environment.

#### Scenario: Successful payment notification

- **WHEN** ECPay sends a correctly signed notification with RtnCode 1 for a pending NT$ 300 donation
- **THEN** the donation becomes paid with the payment time and ECPay's trade number, and the server answers 1|OK

#### Scenario: Forged notification

- **WHEN** a notification arrives with a CheckMacValue that does not match
- **THEN** the server answers 400 and the donation stays pending

#### Scenario: Repeated notification

- **WHEN** ECPay sends the same successful notification a second time
- **THEN** the server answers 1|OK and the donation's paid time is unchanged

##### Example: notification outcomes

| Notification | Donation becomes |
|---|---|
| valid, RtnCode 1 | paid |
| valid, RtnCode other than 1 | failed |
| valid, TradeAmt differs from the donation | unchanged |
| valid, SimulatePaid 1, test environment | paid |
| valid, SimulatePaid 1, production | unchanged |
| wrong CheckMacValue | unchanged (400) |

### Requirement: Payment result page

After paying, ECPay SHALL bring the user back to /donate/result/:id. The page SHALL take the status only from the server, never from the URL. It SHALL show 贊助成功，謝謝你！ for paid, 付款失敗，沒有扣款。 with a 重新贊助 link to /donate for failed, and 付款處理中… for pending. While pending, it SHALL check again every 3 seconds, up to 10 times, and then say 還在處理中，請稍後到贊助紀錄查看。 A user SHALL only see their own donations; any other id SHALL show 找不到這筆贊助。

#### Scenario: Back from a successful payment

- **WHEN** the user finishes paying and ECPay's notification has already arrived
- **THEN** the result page shows 贊助成功，謝謝你！ and the amount

#### Scenario: Notification arrives late

- **WHEN** the user comes back before ECPay's notification arrives
- **THEN** the page shows 付款處理中… and switches to 贊助成功，謝謝你！ after the notification arrives

#### Scenario: Another user's donation

- **WHEN** a user opens /donate/result/:id for a donation that belongs to someone else
- **THEN** the page shows 找不到這筆贊助。 and no amount

### Requirement: Donation history

A signed-in user SHALL be able to open /donate/history from the 我的贊助紀錄 link on the donate page. It SHALL list only the user's own paid donations, newest payment first, each with the payment date and amount. With no paid donations it SHALL show 還沒有贊助紀錄。 Donations SHALL remain stored after the user deletes their account.

#### Scenario: View history

- **WHEN** a user who paid NT$ 100 on 2026-12-10 and NT$ 300 on 2026-12-12 opens /donate/history
- **THEN** the list shows NT$ 300 dated 2026-12-12 first, then NT$ 100 dated 2026-12-10

#### Scenario: Abandoned orders are hidden

- **WHEN** the user started a donation but closed the ECPay page without paying
- **THEN** that donation does not appear in the history
