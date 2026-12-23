# The design language

**Four layers.** Ground (the page), Sheet (white cards), Core (one graphite focal card per screen), Controls (soft depth).

**What depth means.** Raised: you can tap it. Inset: it holds a value or the current choice. Flat and dashed: it only informs. Filled blue: the one primary action on a screen.

**Contour.** Every control, field and sheet keeps a solid edge; shadow alone never carries a boundary.

**Edge weight.** 1px everywhere. Small controls take the stronger edge (`edge/control`); rows, cards and chosen thumbs take the lighter one (`edge/raised`); sheets the faintest (`edge/card`). Focus is the only 2px edge.

**Nested corners.** Inner radius = outer radius − gap, wherever the gap is smaller than the outer radius (track 12, gap 4, thumb 8; bar track 8, gap 4, ends 4). Otherwise controls sit at least one radius in from their container, and keep their own radius.

**Shape.** 12 (`shape/md`): buttons, icon buttons, tracks, fields, chips, rows, nav items and inner cards. 8: segment thumbs inside a track. 16: sheets and the core card. Full round only for bars.

**Groove.** A base line with a faint highlight under it, on chart grid lines and card dividers inside controls.

**Type.** Inter 400 and 600, sizes 12 to 48, tabular figures. **Space.** 4, 8, 12, 16, 24, 40. **Radius.** 8, 12, 16, full.
Names follow the app's `src/interfaces/web/shared/tokens.css`.
