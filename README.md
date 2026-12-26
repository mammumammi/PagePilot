# PagePilot 0.18.0

An assistant for any website, quiz or game, in Chrome's side panel.

1. Unzip. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick this folder.
2. Open a website and click the PagePilot icon. Click **Add my key**, choose **OpenAI** or **Claude**, paste its key and press **Save and check key**.
3. Pick **Ask**, **Do**, **Quiz** or **Game**, type what you want, and press **Start**.

| Mode | What it does | Permission |
|---|---|---|
| Ask | Reads the page and answers | Never clicks |
| Do | Clicks and types for you | Asks once per task, and again for sensitive steps |
| Quiz | Does practice quizzes in most layouts, including embedded ones | Asks once per quiz, and again before handing in or filling personal details; may send screenshots to your AI |
| Game | Plays the game in the tab | Asks once per task; may send screenshots; Chrome shows a debugging banner |

Turn on **Ask me before every click** in Settings for full control. Use Quiz only where automation is allowed.

If a large part of the page comes from another site, Chrome asks for access to that site by name. Login, payment, ad and captcha frames are never included.

Quiz mode refuses pages that say they are a graded, final or proctored exam, and quizzes that offer prizes. To spot prizes it also checks the quiz page you opened just before; those addresses stay in this browser session only.

**Do** opens links, fills boxes and presses ordinary buttons after one approval. It asks again before paying, sending, posting, deleting, agreeing, using personal details or moving to another website. It stops at sign-in and payment sites.

**My notes** saves notes per topic. The notes you pick are sent to your AI with each step of that task.

After a quiz, PagePilot lists the answers it gave.

On returnoffergame.com, **Play the story** and **Play all side jobs** run without AI or a key.

The older tools (workflow recording, file attachments, dictation, notes, step-by-step game missions, model and token settings) are no longer on screen. Their code and saved data are still here, and saved schedules keep running.

---

# Older technical notes


## What changed in 0.18.0

- Mission 20: masks and the timeline are dragged with the mouse, so the desk work takes about half a second. The keyboard way is still there as a fallback.
- Mission 16: stands still until the clock waits for you, which avoids a three second countdown.
- Mission 17: the drone starts its feed as soon as it is steady over the yacht.
- Shorter key taps in the story and side jobs.

## What changed in 0.17.0

- Mission 1: a faster way back with the laptop, clear of the scanner and the carts. If it gets pushed off that line, the careful runner takes over.

## What changed in 0.16.0

- Zero-Disengagement and Ferry Dash: a steering key is released by itself if the next reading is late.
- Mission 10: the first two bots are pushed in with one run.
- Mission 12: quicker first rush, and it walks to the hiring window while the clock is stopped.
- Twin Peaks and Lombard: retuned for uneven timing, and the car returns to the fast line after drifting wide.

## What changed in 0.15.0

- Lombard and Twin Peaks follow lines computed on the game's own car physics, with the careful driver as a backup.
- Missions 11 and 21 aim with the mouse instead of the keys.
- Timed runs start by moving, without a separate key press first.

## What changed in 0.14.0

Return Offer is faster, with no errors in local test runs:

- The next mission starts at once instead of after a 1.5 second pause.
- Mission 13 rolls back before the first jam. Mission 17 sells the second slot. Mission 3 runs through fog banks for the speed boost.
- Missions 10, 12, 15, 16, 18, 19 and 23 sprint or take a shorter line. Mission 22 keeps running through its turns.
- First Check follows a clear route through the park, Zero-Disengagement steers around traffic, and Contactless runs until just before the scan.

## What changed in 0.8.0

- Supports all 15 side jobs. New: Return to Office, Contactless, Exit Velocity, Tip of the Cap Table, Four Blocks, First Check and Local Changes.
- **Play all 15 side jobs** uses the game's map to travel to each unfinished job.
- Main missions now use one continuous loop that retries a failed mission up to three times, waits through long scenes and presses Resume if the game pauses itself. Saved mission steps are only used by the AI mode.
- Tested by running this extension's background script against a local copy of the game (commit 93dfffa): all 25 missions and all 15 side jobs finished. It has not been run on the live site.
- The 15-minute limit no longer applies to play without AI.
- Finishing all 15 adds 39,000,000,000 points. The game's score link does not say whether a run was automated, so say so if you share one, and check any contest's rules first.

- Mission 6: the cart is found up to 97% of the screen width (was 82%), so it no longer stalls at the right edge.
- Missions 11 and 20: recognised even when a full-screen panel hides the mission header.
- Mission 20: reads the day counter instead of using fixed hold times, and only submits a receipt that shows 5/5 masked and 4/4 proof visible.
- `keys.local.json` is not included. Enter keys in Settings if you use AI features.

## Play without AI or Devin

1. Extract the ZIP. In Chrome 120+ open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select the folder containing `manifest.json`. If upgrading an unpacked copy, see below.
2. Open https://www.returnoffergame.com/ and PagePilot. In **Settings**, enable **Use Chrome Debugger** and save. Leave the API keys blank for local mode. Chrome shows a debugging banner during trusted input. Use this only on the intended game tab.
3. In **Mission-by-mission mode**, set **Mission #** to the current number in the game. Leave matching moves on. Optionally click **Add tested steps for missions 1, 5 and 7**. This adds up to 10 entries to empty routes; they are not a full walkthrough.
4. Choose **Run main missions · No AI**. Approve the task for the game. It reads the text on screen, plays with built-in controls and does not call a model. Turn on the automatic queue to continue through several missions.
5. For side jobs, choose **Play all 15 side jobs · No AI**, or fast travel to one and choose **Play current supported side job · No AI**. Approve the task. Timing and traffic vary. **Stop** cancels further input; it does not reverse prior actions.

**Saved mission steps** shows the target, input and next objective. These entries stay in this Chrome profile, independently of the game's save. Clearing move history also removes paused steps. The extension does not transfer your score. The regular **Run Mission** and generic agent controls are separate AI features and can incur charges.

PagePilot is a Chrome side-panel agent for automating browser tasks and research. It runs entirely as a Manifest V3 extension and connects directly to OpenAI using your API key. There is no build step, separate sign-in, or intermediary backend.

## Install and try it

1. Extract the ZIP to a permanent location. Open `chrome://extensions` in Chrome 120+ and turn on **Developer mode**. Select **Load unpacked** and choose the folder containing `manifest.json`.
2. Use Chrome's Extensions menu to pin **PagePilot**, then click its toolbar icon to open the side panel.
3. For AI features only, enter your provider key in **Settings** and click **Save settings**. Keys persist in the extension's local storage until cleared. Your project needs API access and billing; a ChatGPT subscription alone does not provide API access.
4. Open an ordinary website, describe what you want, then click **Start**. Runs are read-only by default. Explicitly enable reviewed actions for the current origin, visual evidence, or saved memory as needed. A blank task stays read-only.
5. Watch **Activity** for actions, questions, approval prompts and the final answer. Click **Stop** to prevent new actions. Stop cannot undo actions already dispatched.

**Updating an unpacked copy:** Keep the same extension folder to retain local settings and workflows. Replace its contents with the extracted files, click **Reload** on `chrome://extensions`, refresh open websites, and reopen PagePilot. After switching tabs, Chrome may still require a click on the PagePilot toolbar icon on the new tab for screenshots.

## Learn Devin automation

Open an interactive lesson such as [The Devin loop](https://learndevin.com/course/cloud-101/lesson/s-devin-loop). Enter **Complete this lesson** in the normal task box and click **Start**. Choose **Approve walkthrough** to allow actions in the current sandbox. There is no separate course panel. A blank task or a request for a summary does not grant action permission.

For the five supported English walkthroughs, this runs locally without a model request. Keep the guide visible. PagePilot follows the active demo frame, checks the step or tutorial page after each click, and pauses when it cannot identify a safe target. For example, at Cloud 101 step 7, review the demo question and click Send yourself, then choose **Resume**. With **Ask before each action** explicitly enabled, each click still requires review.

Approval covers one sandbox only, even if you request all courses. Review the last step and confirm completion on the site. A step limit can stop a long walkthrough; start again from the current step. Requests to navigate the catalog, course overviews, readings and videos use the normal AI run with reviewed actions. Credential answers are yours to enter. Opening a lesson does not mean it is complete.

## Automate a task

Enter a task and tick **Allow browser actions with review**. Choose how PagePilot should work, click **Start**, then review the site in **Activity**.

- **Ask before each action** (default): Use this for unfamiliar sites or when you want to choose an answer without checking it. PagePilot can verify a True/False answer that moves into a sentence.
- **Autopilot**: Try “Search for local events, filter by category, then show me the next page.” One approval covers recognized routine controls such as search fields, category filters, radio choices and Next page buttons. Works with AI tasks or local workflow replay. Other actions, including form submissions, uploads, payments, deletions, tab changes and unfamiliar controls, still need review.
- **Quest mode**: Enter “Finish this practice quest”, click **Start**, then **Approve quest**. Use only for practice where automation is allowed. Checking answers may record progress or use attempts.

Open the quiz on the page or in a visible embed from the same origin. PagePilot supports True/False, single and multiple choice, short text and numbers, sliders, dropdowns, matching and ordering with labelled drop areas, and pinning on supported diagrams. For pins, put the full diagram in view and tick **Allow on-demand screenshots and media evidence**. PagePilot sends a crop to the model and needs a visible marker, pin state or newly enabled check button to confirm placement.

- **Several questions on one page:** With a shared **Check Answers** button, PagePilot can plan multiple named radio groups, checkboxes and fields in one AI turn, then verify each change. Each action still counts toward the step limit. With separate checks, it works through clearly separated blocks in order under one approval. It skips blocks already marked complete and stops if the next block or its feedback is ambiguous.
- **Listening questions:** Enable **Allow short audio samples** in Settings and save, then tick **Allow on-demand screenshots and media evidence** for this run. Start with a single visible audio player in the question, positioned where the answer begins. PagePilot attempts a short sample for Whisper, not a full recording. Sampling and transcription can fail if the player is blocked or not loaded.
- **Visual questions:** With evidence enabled, Quest mode can crop a single visible canvas or embedded PDF beside supported answer controls. Bring the entire widget into view first. To read a PDF without a quiz, ask a read-only task such as “Read the visible PDF page using a screenshot.” Chrome’s PDF viewer does not expose document text or controls to the extension. Only the displayed portion is visible, not the full file.

PagePilot checks the answer state, clicks **Check Answer**, **Verify Answer** or **Submit Answer** (not a form submission), then looks for feedback, automatic advancement or **Next** / **Continue**. One approval lasts for this task in this document. It stops on incorrect or unclear results instead of trying again. For a third-party embed, open the question in its own tab and start there. Use **Ask before each action** for unfamiliar widgets, forms or manual steps. Custom games, freehand drawing and controls without observable results aren't guaranteed to work.

Approval covers only the current site (including protocol and port), tab and task. It is not saved. **Stop & revoke** prevents new actions but cannot undo changes. Chrome may separately ask for website access. Sites can save changes immediately, even without a Submit button. The usual step, time and spending limits still apply.

**Clicks and recovery:** Enter a task and enable **Allow browser actions with review**. Debugger access alone does not allow clicks. Standalone buttons can use trusted clicks even when Chrome reports their default type as `submit`. Actual form submissions require a separate submit review. PagePilot still checks for a specific outcome, not just any page change.

If two actions fail or cannot be verified, PagePilot requests a different approach once. Reading the page or a screenshot does not trigger another recovery. If recovery stalls, PagePilot stops early rather than using the rest of your budget. Check **Activity** for the exact reason and the page for any actions that may already have happened. **Debug log** shows the failure stage, category and token counts.

**Chrome Debugger (0.5.3):** Chrome does [not allow the debugger permission to be optional](https://developer.chrome.com/docs/extensions/reference/api/permissions). This build declares it at installation or update. It gives the extension powerful access to inspect and control tabs. Review Chrome's permission warning before enabling the extension. If you do not want to grant the permission, do not install this build.

PagePilot leaves debugger use off by default. In **Settings**, check **Use Chrome Debugger** and click **Save settings**. Saving does not attach to a tab. PagePilot attaches for supported top-page clicks, hovers, page-level deep inspection and as a fallback for permitted screenshots. Chrome shows a banner while attached. Clicking **Cancel** on that banner stops the run. To disable debugger use for future runs, uncheck the setting and save. That stops a debugger-enabled run but does not remove the installation permission.

With that setting enabled, a page-level `deep_inspect` can include visible text and control labels from closed Shadow DOM on the top page (up to 30 entries and 2,000 characters). These summaries are read-only, not actionable element IDs. Ordinary page scripts still see only open components.

**Which model?** Under **Settings & limits**, choose **GPT-5.4 mini** for everyday tasks like summaries or practice questions. For complex work, GPT-5.5 and GPT-5.6 Sol cost more. Model availability depends on your OpenAI account. PagePilot fills in missing [standard rates](https://developers.openai.com/api/docs/pricing) for built-in choices without replacing custom prices. Turn off **Economy mode** and save to use your selected model for every AI step.

**GPT-5 mini (0.5.3):** [OpenAI retired GPT-5 mini on December 11, 2026](https://developers.openai.com/api/docs/deprecations). Its rates are available for historical costs only. PagePilot blocks AI runs with this selection, including in Economy mode. Local workflow replay still works. To use [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini), select it and save. Its estimated rates are $0.75 input, $0.075 cached input and $4.50 output per million tokens. Changing models preserves existing custom rates and spending limits.

**Dictation:** Click **Dictate**, speak, then review the text and press **Start**. If Chrome denies access, open **Set up microphone access** under **Settings**, grant permission, and return to the panel. Chrome's speech recognition may use an online service.

**Attachments:** Attach up to five files totaling 5 MB, then tell PagePilot which one to use. Bytes stay in the extension until you approve attaching a file to a website's native upload field. The model receives file names, not their contents, from the attachment picker.

**Memory:** Use **Memory** to edit personal information, saved instructions or previous notes. PagePilot can ask permission to save a note during a run. To forget data, clear the fields and save, or remove the extension.

**Teach a workflow:** Open **Teach a workflow**, name the task, and click **Record**. Demonstrate the task on normal websites in the current Chrome window, then choose **Stop & save**. Recordings can include clicks, typed text, native selections, Enter presses, and visited page paths (without URL queries or fragments); password forms and recognized secret fields are skipped. Do not demonstrate with sensitive data. Pick a workflow under **Workflow guidance** before starting a task, or use **Delete selected** to remove it. Workflows stay in Chrome until you choose one for a run; the model receives it as an example and decides what makes sense on the current page, rather than blindly replaying it. The extension keeps up to 20 workflows with 30 steps each. This is action recording, not screen or video recording.

**Model compatibility:** Reasoning model presets use the Responses API; non-reasoning models use Chat Completions. Existing model choices are kept. The Activity panel reports provider token usage and cached input. A returned request can exceed the reported-token threshold; further model calls and the pending browser action are then blocked. Unlimited steps still have run-time and call ceilings.

**Reviewed workflow replay:** Select a recording and open **Edit workflow and schedule** to edit, reorder or remove steps. Add an expected check to clicks, key presses and form submissions. Enter `name=value` for named parameters or one line per unnamed text field. Use `""` on a line to clear a field, or leave the whole box empty to keep recorded values. Enable **Replay workflow steps** and **Allow browser actions**, and enter a task. Replay pauses on missing or ambiguous controls, an unmet check or a form submission without an identified button. If recording pauses on an inaccessible tab, return to an accessible website or stop and save.

**Recurring checks:** Save an interval to periodically check visible text, selectors or an exact URL on an already open tab at the first saved URL. Schedules are read-only: they do not open tabs, call OpenAI, or bypass review. Results are stored locally and shown in the editor; use a manual run for actions.

**Spending limits:** Click **Spending limits** beside Start. Choose a pair of dollar amounts or enter your own: **Per task** covers one AI task; **Per day** covers all PagePilot tasks in this browser profile. The preview shows what’s left today and when the daily total resets (midnight UTC, shown in local time). Click **Save settings** to apply. A task stops when it reaches either limit. Recording and local replay do not use OpenAI.

**Advanced limits & model settings:** Adjust steps, tokens, reasoning and prices here. Removing the step limit still leaves spending, time and token limits in place. Prices are in USD per million input, cached input and output tokens. Check the defaults against your provider rates. Estimates use reported usage and a fixed estimate per audio request. A request already in progress can exceed a limit; these are not account billing caps.

## What it can see and do

- Observes the current page and supported same-origin frames without taking a screenshot by default. Deep inspection returns bounded excerpts without raw HTML. With visual evidence enabled, it can request one viewport image, a targeted crop, or media evidence.
- For long tables and virtual lists, enable browser actions and ask “Collect the next rows in this list and return to my position.” `deep_inspect` with `collect_scroll` reads up to 100 distinct text snippets from the page or an identified scroll container over at most six forward scrolls, then restores its position. It may miss slow-loading rows, repeated labels or unrendered records.
- For an inaccessible third-party embed, PagePilot can report the declared origin and a path without credentials, query or fragment. Open the original frame separately and start a new task there. Access and approval do not transfer.
- Operates supported controls after review: click, coordinate click, hover, drag, enter text, select, check, scroll, wait, submit via the selected button, attach files, and manage enrolled tabs. Cross-origin navigation stops observation. Closed shadow components, other origins, restricted pages, and browser UI may not be accessible.
- Uses scoped row, dialog, form, and landmark locators and rejects ambiguous controls. For reviewed page and tab actions it waits for the expected outcome instead of treating arbitrary DOM changes as progress. Condition waits support text, visible/gone/enabled selectors, and exact URLs. It follows a single eligible same-origin popup after a reviewed action and returns to an enrolled parent if the child closes.
- Samples frames from standard HTML videos and reads browser-exposed captions. If a YouTube transcript is available, open **Show transcript** before starting to include it. CORS restrictions may limit video to a viewport screenshot. If explicitly enabled, PagePilot can sample roughly six seconds of audio for OpenAI Whisper where Chrome and the player permit capture. This is not a full-video transcription; DRM, autoplay, video loading and site-specific player restrictions can prevent sampling.

## Data and control

Open PagePilot from the extension toolbar. The panel can stay open while you switch tabs. The `tabs` permission lets PagePilot identify the active site without another toolbar click; it does not grant access to page content. PagePilot retains `activeTab`, requests separate site access at Start, Record or when saving a schedule, and scopes runs to the exact starting origin. Chrome host grants are scheme-and-host scoped and remain until revoked in extension settings. The key is stored in session storage and sent only to `https://api.openai.com`. Input values, raw HTML and URL query/fragment data are omitted from structured observations, but sensitive text can still appear in visible page content or explicitly enabled visual evidence. Video audio is off by default.

By default, browser actions other than scrolling require per-action review. For a manual step, complete it directly on the website and choose **Resume**; do not enter passwords or verification codes in PagePilot. Trusted clicks and hovers are limited to the top document; other supported input uses the page bridge. Editor changes use verified exact-snippet patches for supported Monaco editors. Use **Run again** to restore the previous task for review or **Export answer** to save a Markdown copy.

Answers can link to a verified text fragment on the observed page. A citation preserves the observed URL (including any query) so it can reopen the right results. Review exported links before sharing them.

## Changes in 0.5.2

- Keeps the 0.5.1 active-tab fix. No new permissions. Stop checks for cancellation between moving the pointer and pressing the mouse button.
- Checks Monaco edits against the actual editor text. Field checks now compare full text, including spacing and empty values, and support editable regions.
- Handles native selection and file inputs in same-origin fallback frames. Inspection keeps nested controls, query results and scroll targets. Text checks include visible open shadow components.
- Records native form submissions for review instead of replaying synthetic Enter. Schedules need a valid read-only check on the first saved URL.
- Settings require estimated rates for the selected model and, in Economy mode, `gpt-4.1-mini`. Ordered lists retain their starting number.

## Development check

Run `node --check` on each JavaScript file. In the development checkout only, run `node --test tests/*.test.mjs` with Node 24 and Chrome for Testing (`CHROME_BIN` overrides the executable). The suite uses a disposable profile and pregrants its loopback fixture in a temporary extension copy. It exercises actual debugger attachment, mouse input, screenshot capture and detachment. It mocks OpenAI, Monaco, the banner cancellation event and debugger dispatch for the Stop timing test. It does not test live provider access, microphone dictation or the native permission prompt and banner visually.
