# Signed-in component checks

From the frontend directory, run this with the project's development dependencies and a local Playwright Chromium installation.

```sh
node --test tests/signed-in/checks.mjs
```

To use an existing browser binary, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its absolute path before running the command. The checks use Node's test runner independently of the Clerk setup in the Playwright application suite.

The bundle uses the actual client layout, pages, guided tour, public lessons, onboarding form, subscription gate, query hooks, practice logic, stores, font, CSS modules and Tailwind styles. Test adapters cover Clerk, Next navigation and request headers, image handling, the API transport and telemetry. The harness uses Sentry’s locked Webpack dependency and the project’s pinned axe-core package.

Each scenario uses a fresh offline Chromium context. Playwright fulfills requests to `sorami.invalid` from memory and local assets and rejects any unexpected requests. No credentials, database or running server are needed.

The checks exercise desktop and phone interactions, guided tour steps, goals and retries, persistence across reloads, separation between learners, free and paid states, keyboard navigation, layout overflow and automated accessibility scans. A simulated sign-up widget follows the redirect from a public lesson. The dashboard checks verify that introductory lessons suggest a next step without submitting a graded score.

The library fixture models the Go handlers for owned groups, favorites, vocabulary searches and grammar. It can reject a request once so the tests can verify which changes the client retries. Each vocabulary type has one sample entry. The fixture does not implement the full search engine.

The quiz checks open `/study/quiz/:id` through the actual study session page. They use its subscription gate, lesson controls, generation hook, questions and scoring. An in-memory transport serves a three-question Japanese quiz, missing data, an invalid answer key or a failed request. The tests exercise keyboard and touch input, explanations, score resets, retries and dashboard navigation.

The [Chat tutor checks](chat.mjs) mount the real chat screen and composer. They compare the available workspace and composer at 320, 390, 1366 and 2560 pixels, exercise keyboard prompts, check the send button stays clear of Mochi, and scroll a long synthetic conversation in dark mode. The [startup checks](checks.mjs) delay the simulated Clerk browser session, verify that a paid learner can type into the prepared composer, and check plan denial and isolation across accounts. These checks make no AI or transcript requests.

The [Ask Mochi checks](coach.mjs) run the real panel and stream parser. They check that the floating launcher leaves study controls usable, hides while the panel is open and regains focus when it closes. An in-memory response splits Japanese text across network chunks. The checks cover keyboard and touch navigation, opt-in exercise sharing, truncation of long passages, internal recommendations, plan denial, recovery, cancellation and isolation when switching accounts. The tests follow a link to Learning preferences, switch Settings tabs, check account isolation, and search for a page locally with no model request. No AI provider is contacted.

The [navigation checks](sidebar.mjs) cover active links across browser history, keyboard focus, the persistent mobile dock, Library links, draft retention, and each learner’s sidebar and sound preferences. They check three pins, recent activity order, fresh session links and account switching. The [answer sound checks](answer-sounds.mjs) verify the sequence of audio cues and silence after a failed save.

The [clip checks](clips.mjs) open Clips from Study, simulate a media error and retry, answer by keyboard, and load a replay only when requested. They use simulated sign-in, API responses and a local lesson recording. Switching learners clears the clip. The Go and plugin tests check ownership and expiring signatures separately.

Live Clerk sessions, billing, server authorization, API response compatibility, Next server rendering and physical devices require separate integration checks.

The sidebar checks verify the logo above navigation, in-place group expansion, and temporary expansion on hover or keyboard focus without moving the lesson. Leaving the sidebar restores its compact icons and closes temporary groups. Mochi checks cover moving the floating window, returning to chat, locked previews, saving and retrying an outfit, point totals and switching learners. These tests simulate the rewards API. The Go suite checks earning points against disposable PostgreSQL data.
