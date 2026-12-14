You are helping build "LinkedPilot", a Manifest V3 browser extension with a side panel
that helps me write, reply to, and schedule LinkedIn posts.

HARD RULES
- Vanilla JS (ES modules), HTML, CSS only. No frameworks, no bundlers, no npm packages.
- Manifest V3. Side panel via chrome.sidePanel. Scheduling via chrome.alarms.
- All AI calls go through the background service worker. Support NVIDIA, OpenAI, OpenRouter,
  Anthropic, Google Gemini, and custom HTTPS OpenAI-compatible endpoints. The selected
  provider, API keys, model names, and custom endpoint are read from chrome.storage.local,
  never hard-coded. Request optional host access only for a custom provider when testing it.
- The extension never clicks Send or Comment. It does not publish as part of generating or
  inserting a draft. The separate "Post on LinkedIn" action may click LinkedIn's Post button
  only after the user explicitly clicks that action and confirms the publish prompt.
- Build ONLY the feature I ask for. Do not refactor or touch unrelated files.
- Every async call has try/catch and shows a readable error in the UI.
- Keep files small: background.js, sidepanel/ (html, css, js), content.js, lib/ (api.js,
  storage.js, prompts.js).
- LinkedIn selectors change often: put all selectors in one file, lib/selectors.js, with
  fallbacks, so they are easy to fix.
- After each feature, give me a short manual test checklist.

DESIGN
- Clean, modern, calm. Dark/light follows the system. One accent color (LinkedIn-adjacent
  blue, #0A66C2 family). Rounded cards, generous spacing, system font stack, subtle
  transitions, no emoji clutter, no gradients overload.