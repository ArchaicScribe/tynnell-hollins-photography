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

## Menu, pages and footer

- Full-screen menu on a wide screen: one full-height column per photo card with the olive panel beside them; with no cards the links are centred. A tall menu scrolls and its top can be reached, and a long page title wraps.
- The "Work with me" pill's words can be read, and a card's focus ring shows over its photo.
- Moving between pages, the new page fades in while the bar and footer stay still. The first load does not fade.
- Footer: colours follow the navigation colours, tap targets are big enough on a phone, the photo strip is six across (three on a phone) with a short row centred, and a wide logo or long link does not push the page sideways.

## Colours, type and layout

- Keyboard focus can be seen everywhere, including the inquiry fields and the links on olive.
- On a phone, tapping a form field does not zoom the page.
- Pinned and sticky sections still stick (nothing hides overflow on the whole page).
- Headings are light, not bold, in the chosen fonts and never Times. The Birthstone script loads.
- Words on photos are cream, not white, over a wash in the palette colour (not neutral black), painted once.
- Olive and deep olive bands: words, buttons, cards and form errors can all be read on them, and so can the small uppercase line above a heading (full cream, not faded).
- Coming soon page: the labels and the "(optional)" hints read over the photo on a wide screen as well as a phone. The bright dress in the photo sits behind the Event Date hint, so check that one.
- Small text over a photo is measured, not judged by eye: take a screenshot with the text made transparent, then compare each line's colour with the pixels behind it (4.5 to 1 for small text, 3 to 1 for large). Scroll the page first so fade-ups have appeared, or they read as hidden. Olive link text on the bone ground is about 4.2 to 1 by Tynnell's choice of green; do not darken it without asking.
- Where a band meets another band or the footer there is no hard line and no light stripe.
- Taped photos: both tape strips lie on top of the photo.
- The booking page title is light on its dark photo.
- Admin buttons and text can be read against their backgrounds.
- Pinned testimonials: the portrait stays put while the quotes scroll, swaps with them, and stacks above them on a phone.

## Motion

- Parallax photos drift slower than the page, more for "Strong" than "Gentle", and never show a gap inside their frame.
- With "reduced motion" on, or animations off in Design, nothing moves: parallax, fades, photo slideshows, pinned sections.
- Repeated cards, steps and columns rise one after another. Printing a page shows every section.
- "Photo movement on scroll" works on each block that offers it, and does nothing on blocks saved without it.
- Extra photos on Split Image + Text fade briefly (two faces never linger on each other) and hold for the chosen seconds.
- Home favorites link to their pages, and the phone's address bar takes the background colour.

## Page builder blocks

- Canvas: a selected element's drag area and handles sit on that element, and an element underneath another can still be clicked.
- Canvas: the editor wears the site's colours and fonts (from Design), as visitors see them.
- Ready-made Rising Roots pages: sections in the reference order, short heroes until there is a photo, still heroes with side-by-side photos drifting.

- A "Full screen" opening photo shows its headline and button above a phone's browser toolbar.
- Opening photos: words are light, the brand wordmark is large and light with a hairline beside the tagline (stacked on a phone).
- Section headings are all one size (about 48px on a laptop); "Tall" spacing gives a background photo real room.
- Words on a photo canvas can be read over the photo, and her "theme" or "light" colour choice is used.
- Buttons change colour on hover and keyboard focus.
- Starter templates use only colours offered in the Background menu.
- Choice cards show no empty picture frames until one has a photo; a text-only split is a readable column.
- Accordion answers ease open and shut.
- Pinned sections fill the screen with the next section sliding over them on a solid ground; "desktop only" lets go on a phone.
- Window pane: the framed photo changes with the panel scrolled into view, and a full-screen canvas runs edge to edge.
- Ready-made pages have no solid section fills (one continuous paper background).
- Image element with extra photos: they fade over the one before (no page showing through), the overlay stays on top, and focal points are kept.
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
