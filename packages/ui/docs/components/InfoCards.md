# Info cards

The top of a plan page: When, Where, Who, and the bill afterwards. Inspired by the departure board at Seoul Station.

- Same layout on every card: label, one big fact, up to four plain lines, and one number (or the directions arrow) bottom right.
- **One card is lit** (`primary-base`, white text) and spans the full width: whatever matters right now. The rest are plain white, side by side. Never light two.
- No icons, badges or extra colour on the cards. If there's nothing to say, say TBA or leave the line out.
- What they say comes from `@dibs/shared/plan-cards`. Don't work it out in the screen.
- Web: `apps/web/app/p/[slug]/PlanCards.tsx`. App: `apps/mobile/components/dibby/plan-cards.tsx`.
