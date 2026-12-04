# Visual checks

Looks, layout and motion are not covered by automated tests (see "Testing standard" in `CLAUDE.md`). After changing one of these areas, look at it in a real browser, on a wide screen and on a phone. Each line is something that has broken before or that is easy to break without noticing.

## Navigation bar

- On a page that does not open on a full-screen photo (Contact, Services), the bar is solid from the start. Never white words on the pale background.
- With the navigation colours left blank in `/design`, the bar uses the button colours. With them set, it uses those.
- Over an opening photo the name stays in the middle of the bar.
- Opening the menu does not move the centred name.
- Menu open on a wide screen: only "close menu" and the X show, and the bar is see-through, also on pages without an opening photo.
- Menu open on a phone: the bar stays solid, there is no "close menu" label, and the X is on the screen.
- Closing the menu: the links do not pop back over the menu while it is still fading.
- Like Rising Roots: links spread evenly, a hairline from edge to edge, a menu button of two thin lines, and about a one second fade between see-through and solid.

## Page builder blocks

- On a phone, photo galleries and image grids drop to two columns.
- Free-form section: "Text fades up" off leaves the words still, a moving background photo moves, and "Scroll overlap" lets the next section slide over it.

## Studio screens

- Design: with Performance mode on, the paper grain control is greyed out and says why. The photo colour control stays usable.
- Design: an empty navigation colour shows a dimmed swatch, not black.
- Blog editor: the post wears the site's colours and fonts, including text with no font of its own.
- Photo library and Testimonials: the chosen filter pill is readable (its words against its fill).
- Every admin page still fills the width (the hidden Payload side menu must keep its place in the grid, or pages collapse).
- Studio and Studio Manager: nothing looks clickable and does nothing; unbuilt sections say "soon"; recent photos load quickly (small copies).
- Studio "Create Collection" opens the new collection page.
- Design: each colour and font control has a name a screen reader can read.
