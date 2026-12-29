# Rules for building from this file

For anyone, person or AI, who turns this design into code or adds to it.

## Building the app

- Start from the component's description and its linked source file. Extend that code; do not write a second version of it.
- One component here is one shared component in code, and screens only put them together. The full rule is in docs/design/components.md, One piece, one component.
- Use the token's code name, shown on every variable. Never copy a raw color or size.
- A status of "change" means the app has another value today. "New" means the app does not have it yet, and the name is a proposal. "Same" means the app has it already. "Merge" means it joins several pieces of the app into one.
- Take behavior from the annotations: motion, focus, reduced motion and hidden amounts are not visible in a picture.
- What senses a pointer stays put: a hover never moves or resizes a control, and a press shrinks it only by the shared tokens (UXC-14).
- The second half of a double click or tap does nothing where the first half changed the screen (UXC-15).
- An item of a list lights up for a mouse or the keyboard, never for a passing finger, and stays lit across the gap to the next (UXC-16).
- Going back leads to where the person was: the same place, order, filter and search (UXC-17).
- What scrolling or pointing chooses changes only clearly past the border, and a message about a wait shows only when there is time to read it (UXC-18).
- Length Stages (LS): words show the longest of their stages that fits, and shorten before anything moves or is cut; every stage means the same, and money is never shortened (docs/design/components.md, Length Stages).
- One change is played once: the browser's own move is not repeated, and a fade turns round from what is drawn (UXC-19).
- Never change the meaning of a word, label or figure. The app's words are the reference.
- The app's own contracts for money, privacy, motion and accessibility come before this file.

## Adding to the design

- Use an existing component before drawing a new one.
- Colors, spaces, radii, edges and type come from variables; depth and gradients from styles; icons from the Icons page. Nothing is drawn by hand twice.
- One deep card per screen, and one filled blue action.
- Value per share is the fund's own price; Performance is the person's holding, its value and what was put in. Each is drawn from its own data, so their shapes differ and they may move in opposite directions.
- Fund colors never look like a gain, a loss or the accent; an olive or a wine clearly unlike them is fine. Only a held fund has one; a sold fund is gray. `D.fundColor` asks the app's own rule.
- A new component needs a group, a name and an entry in the mapping in the same step. The check refuses it otherwise.

## Names

- Tokens: group/name, as in space/3. Styles: depth/card, surface/control.
- Components: a plain noun, first letter capital, as in Fund card. Variant names say what differs: Kind, Interaction, Open, Chosen.
- Interaction is always one of Rest, Hover, Pressed, Focus, Disabled, Busy or Invalid.
- Icons: Icon/name. Status marks: Mark/name.
