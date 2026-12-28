# Info cards

The top of a plan page: When, Where, Who, and the bill afterwards. Inspired by the departure board at Seoul Station.

- Same layout on every card: label, one big fact, up to four plain lines, and one number (or the directions arrow) bottom right.
- **One card is lit** and spans the full width: whatever matters right now. It sits on the plan's painted scene; the bill stays plain violet (`primary-base`, white text), because money isn't the time for a joke. The rest are plain white, side by side. Never light two.
- **Scenes**: flat fills with a 2px ink line and one 3D Dibby, on a 358 by 300 board. The words take the top 130 or so, so nothing busy goes there. One thing per person going (a lit window, an umbrella). The sky follows the start time. Afterwards Dibby's asleep on the rooftops and it asks "How was it?".
- New scene: draw it in `packages/shared/src/scene-art.ts` with the `scene` paints, add it to `SCENES` in `scenes.ts`, and make Dibby's pose with `packages/ui/assets/dibby/scenes.py`.
- Hosts can choose a scene in Edit plan. Match the plan is the default.
- Who shows faces, and how many spots are left under the count.
- No icons, badges or extra colour on the plain cards. If there's nothing to say, say TBA or leave the line out.
- What they say comes from `@dibs/shared/plan-cards`. Don't work it out in the screen.
- Web: `apps/web/app/p/[slug]/PlanCards.tsx`. App: `apps/mobile/components/dibby/plan-cards.tsx`.

## Under the cards

- **Next card**: one crew-coloured card with the one thing to do next (violet to get people in, mint for the day, sun for afterwards), black text, one button. Lime only on "Send to the group chat" while it's just you. What it says comes from `@dibs/shared/next-card`.
- **Tiles**: You're in, Share, Calendar, Ask Dibby. 60px, always in that order. Only your answer (mint) and Dibby have colour, so the card above stays the loudest thing.
- **Latest**: one white row with whoever did it, and how many are new.
