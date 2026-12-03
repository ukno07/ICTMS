# Changes in this revision

## Security
- Sign-in is throttled: five failed attempts for one account in 15 minutes return HTTP 429 for the rest of the window. This is per process, so it resets on restart.
- Unknown email addresses are hashed too, so response time no longer reveals which accounts exist. Failures still return the same message.
- Every response carries a Content-Security-Policy (scripts and styles from the same origin only, no framing), X-Frame-Options DENY and Referrer-Policy same-origin.
- A malformed percent-encoded URL returns 400 instead of 500.

## Tests
- New regression test covering the lockout, the security headers and the malformed-path guard. Suite: 26 passing.

## Known limits, not changed
- Throttling is keyed by account, so someone can briefly lock out a real user by guessing wrong passwords. Acceptable for a classroom server.
- README says Node 24; the suite also passes on Node 22.13+ with built-in SQLite.
