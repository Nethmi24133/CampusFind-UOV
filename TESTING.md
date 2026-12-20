# Testing CampusFind with real campus items

Automated tests (`cd server && npm test`) prove the software logic. This document is for the
**user testing** part: trying the system with real items and real students.

## 1. Rules before you start

- Use **your own or volunteered items** (a water bottle, an umbrella, a notebook, a student card holder…).
  Never take items from other people to "test".
- Get **verbal/written consent** from every participant. Tell them the data is for a university project.
- Do **not** photograph readable student IDs, card numbers or phone numbers.
- Use test accounts or ask participants to register with a throw-away password.
- Delete test data at the end (Admin → Remove, or delete the Firestore collections).

## 2. Suggested setup

| Role | Who |
|---|---|
| Administrator | You (or a lecturer / staff volunteer) |
| Finders | 3–5 classmates |
| Claimants / owners | 3–5 classmates (different from the finder of the same item) |

Use 5–10 real items across at least 3 locations (Library, ICT Centre, Cafeteria…).

## 3. Scenarios to run

| # | Scenario | Expected result | Pass? |
|---|---|---|---|
| 1 | Finder reports a found item with photo, verification question and private answer | Item visible in Browse; private answer not visible anywhere public | |
| 2 | Owner has *already* reported it as lost | Owner gets a "possible match" notification and sees it on the dashboard | |
| 3 | Real owner claims the item with the correct answer | Admin sees a *Strong* match hint; admin + finder notified | |
| 4 | Someone who is **not** the owner guesses | Hint is *Weak*; admin rejects; claimant notified with the note | |
| 5 | Admin asks for more details | Claimant is notified, replies from dashboard, claim returns to the queue | |
| 6 | Two people claim the same item | Approving one automatically rejects the other | |
| 7 | Approved owner meets the admin and shows the 6-digit code | Entering the code marks the item *Returned* | |
| 8 | Admin enters a **wrong** code | Handover is refused | |
| 9 | Student tries admin pages / another student's claim | Access refused | |
| 10 | Use the app on a phone (portrait) | Layout is usable; dark mode works | |
| 11 | Login → *Forgot password?* with a registered e-mail | A 6-digit code arrives by e-mail (check Spam); the code page opens | |
| 12 | Enter a wrong code, then the right code, then a new password | Wrong code refused; right code accepted; login works with the new password only | |
| 13 | Ask for a code with an e-mail that is **not** registered | Same message as for a real e-mail, but no e-mail is sent | |

## 4. Measure (put these numbers in your report)

| Measure | How to get it |
|---|---|
| Items tested / successful returns | Admin dashboard: *Returned* and *% of found items returned* |
| Time from claim to decision | Timeline timestamps on each claim |
| Correct hints | For scenarios 3 and 4: did the match hint agree with the truth? |
| Usability | Ask each participant to rate 1–5: "Easy to report", "Easy to claim", "I trust the verification", "Notifications were useful" |
| Problems found | List bugs / confusing screens and what you changed |

## 5. Results log (copy into your report)

| Item | Finder | Claimant | Hint (strong/partial/weak) | Admin decision | Time to decision | Returned? | Notes |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

## 6. Honest limitations to mention

- The match hint is keyword-based and advisory; the administrator always decides.
- Notifications are in-app only (no e-mail/SMS yet).
- Photos are stored on the server disk unless Firebase Storage is configured.
