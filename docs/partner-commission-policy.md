# CrediQ Partner Commission Policy

Status: approved policy decision; implementation pending code review and deployment.

## Commission rates

| Partner type | Default rate |
|---|---:|
| Tutorial centre | 20% |
| School | 15% |
| Student ambassador | 20% |
| Creator / community | 20% |
| Campaign | 0% |

Founder HQ may set a different rate for an individual partner by explicit agreement. The rate stored on the partner record is the agreed rate.

## Eligibility

- Commission is calculated only on money successfully received by CrediQ for an eligible paid product or subscription.
- A registration, free trial, failed payment, pending payment, chargeback, reversed payment, or refunded amount does not earn commission.
- The six-month eligibility period starts at the timestamp of the referred learner's first verified, successful NGN payment.
- Eligible subsequent payments are those verified on or after that first-payment timestamp and strictly before the six-calendar-month anniversary.
- The commission rate is the partner's recorded rate when the commission ledger entry is created. The ledger stores a snapshot of the rate and payment amount.
- No commission is earned after the eligibility window closes.
- Existing referrals are attributed using the referral code saved on the learner profile. Attribution must not be reassigned by later link clicks.

## Monthly settlement

- CrediQ reviews and settles partner balances monthly.
- Unpaid eligible commission balances below ₦5,000 carry forward.
- Once the total unpaid balance reaches ₦5,000, it can be included in a monthly payout batch.
- A payout is not considered paid until the founder records the transfer and payment reference.
- Each commission/payment pair must be recorded once only. Retries must not create duplicate commission entries.
- Refunds or reversals after commission accrual must be reconciled before payout; any already-paid related commission must be offset against a future balance or recovered by agreement.

## Operational controls

- Keep an auditable ledger of payment ID, learner ID, partner ID, payment amount, commission rate snapshot, commission amount, first verified payment time, eligibility end time, and payout status.
- Keep payout batches with month, amount, status, payment reference, and paid timestamp.
- Do not expose partner financial records publicly. Founder-only endpoints must perform server-side authentication and authorization.
- Report earned, pending, paid, and voided amounts separately. Do not label an estimate as an actual payable amount.

## Implementation status

The current Founder HQ partner view shows estimated commission from referred revenue. It does not yet enforce the six-month eligibility window or provide a complete commission ledger and payout workflow.

The migration in this branch prepares a commission ledger and extends payout states, but must not be applied to production until the corresponding server-side sync, payout generation, payout confirmation, and Founder HQ UI have been completed and reviewed.

Do not tell partners that automated monthly payouts are live until those controls are deployed and tested.
