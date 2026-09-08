# Authenticated app styling

Source: `src/components/LandingPage.tsx` at remote commit
`315c74c029098d0a9906a31e4825f6fc103f86bd`. The landing component and its
base styles are unchanged.

## Extracted design language

- Canvas `#061633`; navigation `#03122f`; cards `#071a3a`;
  secondary surfaces `#0a1f45`; hero surface `#0a1d3c`.
- Green primary action `#29d39c`, dark action text `#06253c`;
  secondary action border `#2bcaa1`, translucent `#082442` background.
- Body: Inter, normal weight, 13px / 24px; landing hero body becomes 14px
  on larger screens. Navigation and actions: 12px, 600 and 900 respectively.
- Headings: Lexend, weight 900, tight tracking. Landing hero is 34/48/58px;
  section headings are 30/40px; card headings are 18px.
  Product page titles use the 30/40px section scale, card and room titles 18px.
- Natural casing for headings, body, actions and navigation. Uppercase is
  reserved for small section eyebrow pills and existing data abbreviations.
- Square cards with 1px `#17305e` borders, 20px padding and
  `0 18px 35px rgba(0,0,0,.22)` shadows. Rounded 22px surfaces distinguish
  page introductions; pills and avatars retain circular shapes.
- Card grids use 24px gaps, descriptions 16–24px leading/spacing, and
  page sections have room to breathe. Dense auction/draft panels retain
  their functional layout and independently scrolling lists.
- Navigation follows the landing's 70px bar and green actions; product
  navigation retains the existing league switcher and tab destinations.
- White navigation hover; green button hover and focus outlines use the
  already established `#36dcaa` / `#29d39c` colors. Status warnings and
  destructive controls retain their semantic amber/red distinction.

## Review of previous attempts

`9062bf6` introduced palette variables but relied on `!important` aliases of
old class names. `81ab016` restyled navigation, `773e150` the shell,
`24ff74a` added broad typography overrides, and `e662192` / `315c74c`
adjusted shell/navigation text. These did not update the actual page
components. Keep their useful palette and navigation structure; replace the
compatibility bridge and blanket button overrides with explicit component
classes and per-component typography, surfaces and spacing. No history was
blindly reverted.

## Coverage and preservation

Dashboard, tournament and league screens, My Team, leaderboards, Squad
Board, Auction Room, Draft Room, trades, waivers, commissioner settings,
Create/Join League, Rules, account/profile/auth, player pool and shared UI
primitives have been updated. Cricket, Football, BGMI and Free Fire views
use the same typography and navy surfaces. My Team retains Player / Role /
Team / Price / Pts, generic shirt icons and plain club names.

Changes are presentation-only: CSS and class strings, plus removal of the
old inline input stylesheet in AuctionSetupModal after assigning its fields
the shared field class. No Supabase functions, migrations, database helpers,
routes, scoring, event handlers, hooks, state, conditional rendering or
component APIs were changed. The legacy injected upcoming-auction panel also
receives class-only updates, with its DOM insertion and refresh logic preserved.

## Validation

- Production Vite build passes; existing large-chunk warning remains.
- Four-sport scoring / H2H suite passes.
- 36 football points, H2H database and grades database tests pass.
- TypeScript reports the same 16 pre-existing diagnostics as the pinned
  baseline; no new diagnostics.
- AST comparison after excluding presentation attributes/style literals
  confirms unchanged application code and JSX behavior.
- LandingPage is byte-for-byte unchanged from the pinned baseline.
- Browser visual verification remains uncompleted: the supervised preview
  starts, but the available browser rejects the preview address with
  `ERR_BLOCKED_BY_CLIENT`. No screenshot or live-page approval is claimed.
  Major desktop/mobile pages still require visual review in a reachable
  browser before this redesign can be considered visually approved.
