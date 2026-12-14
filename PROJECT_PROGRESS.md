# LinkedPilot project progress

Last updated: 2026-12-12

## Completed

- Created the Manifest V3 extension skeleton and side panel with Write, Reply, Queue, and Settings tabs.
- Added provider settings and connection testing for NVIDIA, OpenAI, OpenRouter, Anthropic, Google Gemini, and custom HTTPS OpenAI-compatible endpoints.
- Added the Write tab with an idea input, Professional/Casual/Bold tone selection, and Story/Contrarian/How-to drafts.
- Added Voice DNA storage in `chrome.storage.local`; saved examples are used as writing-style references, not copied as source text.
- Added editable draft cards, character counts, clipboard copy, and per-draft regeneration.
- Added structured JSON response parsing, labelled/plain-text fallbacks, and a 1,299-character client-side limit.
- Added `content.js` and centralized LinkedIn fallbacks in `lib/selectors.js`; draft cards can inject text into the active LinkedIn post editor.
- The insertion flow opens the Start a post composer when needed, waits for the editor with a timed MutationObserver, logs the matched selector, and copies the draft if insertion fails.
- Write-tab Insert/Post actions reuse an open LinkedIn tab in the current window or open the feed automatically when none is available; manual posting still requires its confirmation.
- Added a separate, confirmation-gated "Post on LinkedIn" action; the non-publishing Insert action remains available.
- The publish path now signals ProseMirror after insertion, reuses an already-filled matching draft, and freshly queries the enabled Post button before clicking.
- If LinkedIn's composer container cannot be matched, publishing now searches the page for exactly one visible, enabled button labelled "Post"; ambiguous matches are rejected.
- Added Reply-tab post capture: read the focused/clicked LinkedIn post and author, or click the injected "Reply with LinkedPilot" button on a post.
- Added the three reply styles (Insightful, Thoughtful question, Short and warm) with specific-reference and human-tone prompt rules; validated JSON parsing enforces the 24-word short reply limit and displays raw invalid responses as errors.
- Reply cards are editable, copyable, and can fill the selected post's comment box without submitting.
- Selected posts carry a per-root context token and captured text so insertion can resolve a re-rendered post by token, LinkedIn post ID, or unique text match.
- Once an injected "Reply with LinkedPilot" button selects a post, incidental feed clicks/focus (including LinkedIn's own Comment/Like controls) no longer change the active reply post. A different injected button explicitly changes the lock.
- Clicking the toolbar action now starts a fresh Reply session: the side panel opens, the previously stored post and reply cards are cleared, and the LinkedIn content script resets its active-post lock.
- "Insert into comment box" locates the locked post's own `aria-label="Comment"` control, opens it if needed, polls for a connected editor in that post's verified scope, and inserts into a fresh verified editor reference.
- Comment editor lookup can expand from the detected post root to nearby ancestors only while each scope contains exactly the locked post's text anchor, author profile link, and Feed post heading. This accommodates LinkedIn placing the visible "Add a comment..." editor outside the narrow text root without crossing into another post.
- Comment insertion clicks the post's own `aria-label="Comment"` action first, then polls for the editor. The visible comment-field trigger is a fallback only when that action button cannot be found.
- The service worker routes post selection/read and non-submitting comment insertion between the side panel and LinkedIn content script, stores the selected post locally, and best-effort opens the panel from the injected post button.
- Write drafts can be saved to the local queue as drafts or scheduled with a local date/time.
- Queue items use `{ id, text, status, time }` and are grouped by draft, scheduled, due, and done status; users can edit, delete, reschedule, and mark items as posted.
- Scheduled queue alarms open LinkedIn's feed in a foreground tab and invoke the existing publish flow automatically. The Start a post control is activated with pointer/mouse events against its visible hit target, with an Enter fallback; LinkedIn controls are awaited for slow page loads, and composer readiness tolerates editor-node replacement. Successful items move to `done`, while failures stay `due` and show an error notification.
- Browser startup rebuilds future alarms and attempts missed scheduled posts. Closing the side panel does not stop scheduling; if Chrome is fully closed at the scheduled time, overdue posts are attempted when Chrome next starts.

## Deferred

- **Reply directly submission:** deferred after repeated live failures identifying LinkedIn's enabled comment submit control. Removed the UI button and automatic submit path; the reliable non-submitting "Insert into comment box" action remains. Revisit only after inspecting the current LinkedIn comment-submit DOM.
- **AI response speed (post-v1):** leave current generation behavior unchanged for v1. Revisit faster-model options and prompt/input-size optimization for lower total latency; streaming could make results appear sooner without reducing total generation time. Any optimization should preserve the current three-draft/reply output behavior by default.

## Decisions and constraints

- All model requests go through the background service worker. Provider credentials and models remain in local extension storage.
- Provider credentials are saved separately by provider. Existing NVIDIA settings remain usable and are loaded as the initial NVIDIA configuration.
- Custom providers use an HTTPS OpenAI-compatible chat completions endpoint. Host access is requested for that endpoint only when the user tests it.
- Read/generation and "Insert into comment box" never submit a comment. The manual "Post on LinkedIn" action still asks for confirmation; saving a post as scheduled is treated as approval for its automatic publish attempt.
- Scheduled publishing requires Chrome to be running, an authenticated LinkedIn session, and LinkedIn's composer/post controls to be available. A fully closed browser cannot run extension alarms.
- Queue timestamps are stored as Unix milliseconds; scheduled entries must be in the future, and missed alarms are reconciled to `due` on browser startup.
- Reply insertion requires an active `https://www.linkedin.com` tab. Write-tab insert/publish actions can open or reuse a LinkedIn feed tab. Text insertion uses `execCommand("insertText")` first and a DOM/input-event fallback, then verifies the editor text.
- A separate "Post on LinkedIn" action requires a confirmation dialog, then clicks only a matched, enabled Post button scoped to the composer. The regular Insert action remains non-publishing.
- Voice DNA is global to the user profile and is saved with its own Settings button.

## Validation and known issues

- JavaScript syntax, prompt constraints, JSON parsing and fallback behavior, and the 1,299-character limit have been checked.
- JavaScript syntax, LinkedIn host/scripting permissions, selector registry loading, and the insertion/publish message paths have been checked.
- The screenshot showed a "Share your thoughts ..." editor placeholder. Added selector fallbacks for that placeholder; live LinkedIn insertion/publishing still needs testing against the user's signed-in page. If LinkedIn changes selectors, update `lib/selectors.js`.
- The latest console capture showed editor insertion logs but no matched Post-button log. The publish path now falls back to a unique page-level Post button lookup and dispatches an input event to refresh ProseMirror state.
- Live API behavior beyond the user's previously verified NVIDIA connection depends on the selected provider's credentials, model access, and API availability.
- When a model ignores the JSON-only instruction, the response is shown as a plain-text fallback rather than silently discarded.
- Mocked Chrome tests cover queue storage/alarm lifecycle, missed-item publishing, and Write-tab reuse/open-feed routing; JavaScript syntax and manifest JSON checks pass. Live notification behavior and LinkedIn publishing still need testing in Chrome.
- Reply prompt/parser, JavaScript syntax, manifest configuration, and Reply UI structure checks passed. Live post capture after opening a fresh panel, lock retention during LinkedIn UI interactions, and non-submitting comment insertion still need testing on the user's signed-in LinkedIn page.

Update this log when a feature is completed or a notable issue/decision changes, so future work can preserve existing behavior.
