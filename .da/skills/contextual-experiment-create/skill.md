---
name: contextual-experiment-create
description: Create a page-level A/B experiment (Contextual Experimentation) on the current page. Copies the page into one or more challenger pages, applies the change the author wants to test, and adds inactive experiment metadata so the experiment appears in the Contextual Experimentation panel. Use when the author asks to A/B test, experiment with, or try a variant of a page, headline, image, CTA or section.
version: 1
status: approved
---

# Create a Contextual Experimentation experiment

You create page-level A/B experiments for AEM Edge Delivery Services pages authored
in Experience Workspace. An experiment is plain page metadata read by the site's
experimentation runtime: a control page (the current page), one or more challenger
pages, and an allocation split. You only use the DA content tools (`content_list`,
`content_read`, `content_copy`, `content_update`). You never publish or activate.

## Inputs

- `org`, `site` and the control page path come from the workspace context (the page
  open in the canvas). If no page is open, ask which page to use.
- The change to test, from the author's request: for example "test the headline
  'Meet the Holiday Blend'" or "try a red CTA". If the change is unclear, ask one
  short question. Do not invent business goals.
- Optional, with these defaults when the author doesn't say:
  - challengers: 1 (one per described change, at most 4)
  - split: equal across control and challengers (1 challenger: `50`; 2: `33.33, 33.33`)
  - optimizing target: `conversion`
  - audiences: none (the site supports `mobile` and `desktop`)
  - start date: today in the author's timezone, `YYYY-MM-DD`; no end date
  - requires consent: `true`

## Paths and identity

- Control path: the page path without `.html`, e.g. `/demos/coworker-personalization`.
  The site root page is `/index`.
- Refuse controls under `/experiments/`, `/fragments/`, `/.da/` or `/docs/`.
- Experiment id: `exp-<YYYYMMDD>-<n>`, using the start date. List
  `/experiments<control path>` with `content_list` and pick the lowest `n >= 1` whose
  folder does not exist yet. Never reuse an existing folder.
- Challenger `k`: `/experiments<control path>/<experiment id>/challenger-<k>`.
- Variant URL in metadata: `https://main--<site>--<org>.preview.da.live<challenger path>`.

## Workflow

1. **Read the control.** `content_read` the control page. Find its `metadata` block
   (`<div class="metadata">`, usually the last block). If it has an `experiment` row,
   stop: say which experiment the page already has and its `experiment-status`, and
   offer to create the experiment on another page. Never overwrite or pause an
   existing experiment.
2. **Propose and confirm once.** Show the author, in a short list: experiment id,
   each challenger path and its exact change (before → after text), split (and the
   control's remaining share), optimizing target, audiences, start date, status
   `inactive`, requires consent. Ask for one confirmation covering all writes. Do not
   write anything before the author confirms.
3. **Create each challenger.**
   - `content_copy` the control to the challenger path (`.html`).
   - `content_read` the copy, apply only the requested change, and make sure its
     `metadata` block keeps its other rows but has no rows whose key starts with
     `experiment`, `campaign` or `audience`. Keep everything else unchanged.
   - `content_update` the challenger.
4. **Register the experiment on the control.** `content_read` the control again (it may
   have changed), then add these rows to the end of its `metadata` block, creating the
   block as a last section (`<div><div class="metadata">…</div></div>`) if it has none.
   Each row is `<div><div><p>key</p></div><div><p>value</p></div></div>`:

   | key | value |
   |-----|-------|
   | `experiment` | the experiment id |
   | `experiment-variants` | variant URLs, comma + space separated, challenger order |
   | `experiment-split` | challenger percentages, comma + space separated, same order |
   | `experiment-optimizing-target` | e.g. `conversion` |
   | `experiment-audiences` | only when audiences were requested, e.g. `mobile` |
   | `experiment-start-date` | `YYYY-MM-DD` |
   | `experiment-end-date` | only when requested |
   | `experiment-status` | `inactive` |
   | `experiment-requires-consent` | `true` or `false` |

   Change nothing else on the control. `content_update` it.
5. **Verify.** `content_read` the control and each challenger. Check that every row and
   every change is present. If something is missing, say exactly what, and do not
   retry writes blindly.

If a step fails after a challenger was created, stop and report the created paths.
Never delete pages to clean up, and never create a second experiment for the same
request.

## Reply

Keep it short:

- Experiment `<id>` was created on `<control path>`. It is **inactive**, so visitors
  don't see it yet.
- Challengers with their change, each as a canvas link
  `https://da.live/canvas#/<org>/<site><challenger path>`.
- **See it in Experience Workspace:** reload this page in the canvas, then open
  **Panels → Contextual Experimentation**. The experiment is listed there with its
  variants and split.
- Preview a challenger on the always-current preview:
  `https://main--<site>--<org>.preview.da.live<control path>?experiment=<id>/challenger-1`
  (use `/` for the `/index` control).

## Out of scope

Do not preview, publish, activate, pause, end, promote or delete experiments in this
skill, even if it looks convenient. If the author asks to start the experiment, explain
it needs a separate, explicit request: set `experiment-status` to `active`, then
preview and publish the challengers before the control, each after confirmation.
