# Skills applied

Replies go through `lib/skills/router.ts`. Each studio gets at most three short sections from `lib/skills/library.ts`. Those sections are original summaries. The credit on each skill names the upstream repo. The repos themselves are not vendored. Settings → Skills can turn a skill off or pin up to three. Usage is written to the audit log as action `skills`.

`matchSkillPacks` returns at most three packs for a prompt. Each one has a name, a one-line description, and a body. Studio packs stay the ones `skillForPrompt` already selects, and that function still returns at most two. Five short original packs can fill the remaining slots: connectors (what a connector may read), routines (a cron run is not approval), drafts (save before send), media (do not claim a file exists until it does), and meetings (agenda and decisions, no invented attendees). That text is not copied from the Anthropic skill repositories.

| Guide | Where it shows up |
| --- | --- |
| ui-ux-pro-max | Shared tokens in `app/globals.css` and `components/ui`: 24px cards, 14px fields, pill buttons, focus rings, empty library copy, reduced motion. |
| garden-skills/scroll-craft | Landing scroll reveals, hero stagger, showcase crossfade, use-case accordion height, carousel 300ms ease. |
| Karpathy guidelines | Small functions, no extra framework, mock image path is one header check, tests next to the behavior. |
| cc-thinking-skills | Studio flows stay one step each: draft, then edit, then export. |
| project-architect | Route handlers are the gateway. Studios do not call providers from the browser. |
| addyosmani/agent-skills | Performance and a11y notes in the quality pack: lazy Monaco, virtualized model list, accessible names, IME-safe Enter. |
| anthropics/skills | Slide export uses wide layout, notes, and hex colors without a leading `#`. The deck assistant’s patch stays on one slide: rewrite, chart, diagram, restyle, or notes. |
| mattpocock/skills | Slides are an outline first, then a canvas. The prompt is the spec for the deck. |
| ECC | Destructive removes ask for confirmation before the delete request. |
| Mck-ppt-design-skill / presentation-skill | Deck canvas keeps title, body, and speaker notes as separate pieces. |
| Video skills | Export is an explicit ffmpeg step with a second music track, volume, and fades. |
| Deep-Research-skills / deer-flow / open-deep-research | Research page searches public pages and can draft a brief. It does not invent citations. |
| suparagent | Agents plan, use one tool or one delegation, and stop on “needs input”. |
| billion-context | Messages are kept. Older turns fold into summaries. Recent turns stay verbatim. Sources are not deleted. |
| rea | Reverse-engineering pack is methodology only. No attack procedures, no proxy, no identity harvest. |
| astryx | `isComposing` plus key code 229, buttons default to `type="button"`, and controls have accessible names. Tailwind stays; StyleX was not added. |

Topcoat and MuJoCo are not in the app. A second gateway and a physics runtime would not make the studios more reliable.
