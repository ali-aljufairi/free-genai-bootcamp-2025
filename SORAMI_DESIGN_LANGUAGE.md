# Sorami · 空見

The cloud kitten Mochi is the face of Sorami. The sky connects the wordmark, cloud silhouette, bell and paper plane. The experience starts with a real Japanese sound or word and gives learners a clear next step.

## Use the existing artwork

Use Mochi’s face for the navigation mark, browser icon and Apple touch icon. Use the full Mochi illustration to welcome a learner, offer help or celebrate an answer. The hello, think and cheer poses live in [public/mochi](lang-portal/frontend/public/mochi). Include meaningful alt text only where the picture adds information. Mochi respects reduced motion.

Reserve large blue fields and yellow actions for high-priority moments. In a session the Japanese text, audio button and response controls take priority. Keep illustrations clear of text, even on a narrow phone.

## Layout and type

Use the shared [tokens](lang-portal/frontend/styles/globals.css) for sky blue, sun yellow, text, background, status, borders, focus and spacing. Pick semantic colors for surfaces and text, including in dark mode. Outfit is self-hosted. Mark Japanese content with lang="ja" for Japanese fonts and pronunciation.

Use standalone glyphs for icon controls. Reserve borders for elements that benefit from a visible boundary. Keep at least 44 px of clickable space, accessible names, clear hover feedback and a visible keyboard focus ring. The sound control uses a yellow speaker with a dark edge on light surfaces. Its crossed speaker indicates mute.

The header stays in place. Scroll the content below it. Navigation and command search open in the layout. Use an underline or left rule plus weight for selection, a visible outline for keyboard focus and two-pixel corners for controls. Show progress through counts, a clear label, and an actionable next step. Use text and icons alongside color for grading, warnings and access states.

Keep Today, Study and Review in the collapsible desktop sidebar. Practice, Tutor & tools, Library, Pinned and Recent start closed, including on deep links. Put the Mochi logo at the top of the sidebar, followed by the name and the width toggle. When collapsed, keep just Mochi and one icon per top-level link or group. Hovering or focusing the rail temporarily reveals the full panel over the lesson. Clicking a group reveals its links in place. Moving away restores the narrow rail. Only the width toggle changes the saved layout. Keep selected items identifiable with a line or heavier type. Use sky-blue dividers in both themes. Study gives access to all ten activities. Offer up to three pins and three other recently opened activities in the sidebar and on the phone Study screen. Keep search, theme, sound and account controls in the header. Mochi floats in the lower-right corner with a speech bubble and opens a movable floating window for chat, navigation and outfit customization. Never resize the study surface when opening Mochi. Leave clearance for actions underneath, especially when reordering. On phones, use a persistent bottom dock with icons and short labels. Give Mochi a dedicated space at the right edge so the launcher leaves all lesson controls accessible. Keep the dock visible during chat and preserve the learner’s draft when switching. Avoid hamburger menus.

Keep Mochi’s headwear, neckwear and companion consistent across study screens. Show the chosen scene behind Mochi in the store, wardrobe and dashboard. Give the mascot a clear silhouette and keep the scene inside the illustration area. Show the next lifetime milestone in the wardrobe. In the store, let learners preview any item, hear its Japanese name and see the spendable balance. Confirm the price and remaining points before purchase. Equipping and removing owned items are free. Preserve milestone unlocks when the learner spends points.

## Sound

Use short, related tones for practice starts, correct answers, mistakes, retries and completion. A wrong answer gets a gentle descending cue. A failed save has its own sound so learners can tell when to retry. Play a light chime when a notification or a complete Mochi reply arrives. Use separate sounds for confirming a save, buying an item, equipping an accessory and unlocking access.

Play each cue once, after the relevant result. Keep browsing and trying on items quiet. Honor the study sound setting and give spoken Japanese priority. Always show the result in text.

## Workflows to protect

- Visitors can listen and finish a full introductory lesson before creating an account. Make beginner and JLPT entry points visible.
- Onboarding should preserve earlier preferences. Save only changed fields. After a failed save keep the draft intact.
- The dashboard prioritizes reviews a learner can open. Leave real progress visible even if a plan expires.
- Practice should keep the same questions through a failed submission. Explanations, retries and the exit path must remain reachable on a phone.
- Provide keyboard access to navigation and activities through Command-K or Control-K. Name icon controls for assistive technology. Check at 320px, 390px and desktop widths.
