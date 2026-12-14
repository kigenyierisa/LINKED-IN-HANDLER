# LinkedPilot

LinkedPilot is a Chrome Manifest V3 extension that helps you draft LinkedIn posts, prepare replies to LinkedIn posts, and organize scheduled posts in a local queue.

## Features

- **Write:** Generate three distinct post drafts from an idea in Professional, Casual, or Bold tone. Edit drafts, regenerate individual options, copy text, or insert it into LinkedIn's post composer.
- **Reply:** Select a LinkedIn post and generate three reply options: Insightful, Thoughtful question, and Short and warm. Edit or copy a reply, or insert it into that post's comment box.
- **Queue:** Save drafts, schedule posts, and manage queued items. Scheduled posts are attempted automatically while Chrome is running; overdue posts are attempted when Chrome next starts.
- **Voice DNA:** Save examples of your writing to guide the style of generated drafts.
- **AI providers:** Connect NVIDIA, OpenAI, OpenRouter, Anthropic, Google Gemini, or a custom HTTPS OpenAI-compatible chat completions endpoint.
- **Local-first settings:** Provider credentials, preferences, Voice DNA, and queue data are stored in the browser's local extension storage.

## Install for development

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and select the project folder containing `manifest.json`.
5. Open LinkedPilot from the extensions menu or its toolbar button, then open **Settings** to choose a provider and enter its API key and model.
6. Use **Test connection** to check the provider configuration.

There is no build step or package installation. The extension uses vanilla JavaScript modules, HTML, and CSS.

## Use

### Write a post

1. In **Settings**, configure an AI provider and optionally save Voice DNA.
2. Open **Write**, enter an idea, choose a tone, and generate drafts.
3. Edit, copy, or insert a draft into LinkedIn. Inserting text does not publish it.
4. To publish immediately, use **Post on LinkedIn** and confirm the prompt. You can also save a draft or schedule it in the queue.

### Reply to a post

1. Open LinkedIn and select a post with **Reply with LinkedPilot**, or use **Read this post** from the Reply panel.
2. Generate, edit, or copy a reply.
3. **Insert into comment box** places the text in the selected post's comment editor. It does not submit the comment; review and submit it yourself on LinkedIn.

### Schedule posts

Schedule a post from a draft and manage it in **Queue**. LinkedPilot uses Chrome alarms and the LinkedIn composer to attempt scheduled posts. Chrome must be running, and you must be signed in to LinkedIn. If Chrome is closed at the scheduled time, overdue items are attempted the next time Chrome starts. Check your LinkedIn feed if a notification says that a post could not be confirmed before retrying.

## Provider and data notes

- You supply and manage your own provider API key and model name.
- AI requests are sent from the extension's background service worker to the provider you selected. LinkedPilot does not route them through a LinkedPilot-operated server.
- Your idea, selected post text, and saved Voice DNA may be included in AI prompts when generating drafts or replies. Review the selected provider's data policies before sending sensitive content.
- API keys, provider settings, Voice DNA, and queue items are kept in `chrome.storage.local` on this browser. Removing the extension may remove its local data.
- For a custom provider, enter an HTTPS OpenAI-compatible chat completions base URL. LinkedPilot requests host access for the custom provider when you test the connection.

## Permissions

The extension requests these Chrome permissions for its features:

| Permission | Purpose |
| --- | --- |
| `sidePanel` | Show the LinkedPilot interface in Chrome's side panel. |
| `storage` | Save provider settings, Voice DNA, and queue items locally. |
| `alarms` | Run scheduled queue attempts and restore pending schedule alarms. |
| `notifications` | Report scheduled-post success or failure. |
| `activeTab` and `scripting` | Communicate with the active LinkedIn tab and inject or initialize the LinkedPilot content script when needed. |
| LinkedIn host access | Read the selected post and interact with LinkedIn's post and comment editors. |
| Provider host access | Send AI requests to supported provider APIs. Optional HTTPS host access is used for a custom endpoint. |

LinkedIn's interface can change, which may affect post detection, insertion, or publishing. The selectors and fallbacks are maintained in `lib/selectors.js`.

## Project layout

```text
background.js       Extension service worker, provider routing, and queue scheduling
content.js          LinkedIn page integration
lib/api.js          AI provider request handling
lib/prompts.js      Draft/reply prompts, response parsing, and character limits
lib/selectors.js    LinkedIn selector registry and fallbacks
sidepanel/          Side panel HTML, styles, assets, and application code
icons/              Extension and notification icons
manifest.json       Manifest V3 configuration
```

## Current limitations

- LinkedIn's selectors and composer behavior can change; live publishing should be monitored and confirmed in LinkedIn.
- Scheduled posting requires Chrome to be running at the scheduled time, or later to attempt overdue posts.
- LinkedPilot does not submit comments or replies. It only inserts reply text into the selected comment editor.
- AI response speed improvements, such as faster-model options or streaming, are deferred until after v1.

