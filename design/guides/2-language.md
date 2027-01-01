# The design language

**Three rules.** Tone makes the layers: each one up is a step lighter, in light and in dark. One light from above: raised tops catch it, sunken tops hold the shade. One deep card per screen, from ink to blue, down to the main action.

**Six heights.** Sunken (tracks, troughs), Page, Sheet (groups what belongs together), Row (opens something), Button (does something), Deep (the one thing to read first).

**The deep card.** Built of strata: the name and the figure, then up to four bands, each a step bluer, each with a lit line on top. It is as wide as its column and never repeated on a screen.

**What depth means.** Raised: you can tap it. Sunken: it holds the current choice. Outlined: you can type in it or tick it. Flat: it only informs. Filled blue: the one main action on a screen.

**Edges.** 1px everywhere. Sheets, rows and thumbs are traced: a faint edge, a lit top and a soft shadow. Small buttons are cut: a crisp line under them, at 3:1. Fields have a full outline, at 3:1. Focus is a 2px ring just outside the edge, or in its place where a control has none.

**Nested corners.** Inner radius = outer radius − gap, wherever the gap is smaller than the outer radius (track 12, gap 4, thumb 8). Otherwise controls sit at least one radius in from their container, and keep their own radius.

**Bars.** A trough only where part of the bar can stay empty, as in the monthly change and the progress of a save. A bar that is always full, the share bar, stands on the sheet by itself: 10 high, pieces 2 apart, corners of 3 between them, round ends. Point at a fund or a label in the list and its piece grows to one and a half times its height, while the others step back.

**Shape.** 12 (`shape/md`): buttons, icon buttons, tracks, fields, chips, rows, nav items and inner cards. 8: segment thumbs inside a track. 16: sheets and the deep card. Full round only for bars and dots.

**Color.** Blue is for action and for the current choice. Green and red are for gain and loss only, so no fund is ever green, red or close to them. Orange is for checkpoints and warnings. A save whose result is not known yet is neither a failure nor a warning, so its message has no color but its blue button's: the sheet's surface, a gray outline and a question mark.

**Type.** Inter 400 and 600, sizes 12 to 44. Every digit is equally wide, in words too; a hyphen keeps its own width. **Space.** 4, 8, 12, 16, 24, 40. **Radius.** 8, 12, 16, full; 3 and 5 for the pieces of the share bar only.

Names follow the app's `src/interfaces/web/shared/tokens.css`.
