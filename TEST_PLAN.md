# Tests
Automated: `npm test` → 9/9 passing (`test/app.test.js`).
Manual checks to run & record before demo (fill Result):
| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Open /display.html, upload from phone | Photo shows within ~1s | |
| 2 | Upload again from same phone | New photo, then earlier ones labelled "(earlier)" | |
| 3 | Open in private window, upload | Treated as new visitor | |
| 4 | Upload a .txt renamed .jpg | Rejected with error | |
| 5 | Untick consent | Rejected | |
