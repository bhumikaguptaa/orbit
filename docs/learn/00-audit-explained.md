# The audit, in plain language

**What is an audit?** Before building on top of someone's work, we read it, run it, and write down what's solid and what isn't. Think of a home inspection before renovating. It's about the code, not about Ewa.

## What exists
A clickable *prototype*: it looks like Orbit, but nothing real happens. "Face ID" is a 1.2-second timer. "Pay $100" flips a flag in your browser. There are no smart contracts and no blockchain at all. That's normal for a first draft, and the design, wording and flow are good starting points.

## Lessons from the main issues
1. **A duplicated file (`/share` = `/circle`).** Copy-paste is how bugs hide: the Share page shows the Create form. Lesson: every screen needs a quick test that it shows what it should.
2. **Money rules in the browser.** The collateral number is computed in the web page. On a blockchain, the *contract* must compute it, because anyone can modify what runs in their browser. Rule of thumb: the UI displays, the contract decides.
3. **Fake data pretending to be real** (`round = 4`, "3 days left"). Fine for a mock, but once contracts exist the UI must read the real round and deadline from the chain.
4. **The lint error.** Setting state inside `useEffect` triggers an extra render. Small, but linters catch it for free.
5. **Accessibility gaps.** Labels not tied to inputs and emoji-only status exclude screen-reader users. Cheap to fix early, painful late.
6. **No `.gitignore`.** Build output (`.next/`) got mixed into git status. Later, the same file will protect your **private keys** in `.env`, which is why we set it up now.

## Plan, in one paragraph
Keep the look and voice, rebuild the screens on real contracts, add tests and CI, and teach you each step in `docs/learn/`.
