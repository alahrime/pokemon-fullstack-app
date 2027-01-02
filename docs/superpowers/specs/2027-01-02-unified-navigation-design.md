# Unified navigation

**Why.** On a phone the CP → IV tab started at 382px in a 390px window, inside a strip that scrolled sideways with no
hint. On desktop, destinations were split between a top bar (sections) and a side rail (that section's screens), so
most of the 15 screens were hidden at any moment. Approved 2027-01-02.

**Goal.** One grouped list of screens, the same everywhere, with every screen visible without scrolling sideways.

## Layout

| Width | Navigation | Bar at the top |
|---|---|---|
| ≥ 1200px | 200px sidebar: brand, then Analyze / Teams / Play with all 15 screens | search, league, account, alerts, theme |
| 768–1199px | the same sidebar at 88px: icon over a small label | the same, plus brand |
| < 768px, or ≤ 500px tall | bottom bar: Report, Battle, CP → IV, Rankings, Menu | one row: brand, league, alerts, theme |

- Menu opens a sheet with all 15 screens as tiles, plus Account and the shiny switch. It closes on choice, Escape, the
  scrim, or Menu again. The bar stays usable under it.
- The home page keeps its Pokémon search; on a phone that is a second row, on that page only.
- The section buttons, their hover panel, the section rail and the touch-only league strip are removed.
- Touch targets are at least 44px. Icons are one drawn set. Each screen keeps its hue; unread badges stay, and Menu
  carries the count for screens that are not on the bar.
- The chat dock and toasts sit above the bottom bar.

**Non-goals.** Page addresses, Ctrl/⌘ K, themes and the screens themselves do not change.

## Approaches

1. **Sidebar + bottom bar (picked).** Everything visible; costs 200px on the home page, which had no rail.
2. One top bar. Keeps full width, but 15 screens do not fit in a row, so most go back into dropdowns.
3. Keep both menus and restyle. Does not fix the split that prompted this.
