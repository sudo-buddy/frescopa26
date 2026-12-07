---
name: contextual-experiment-create
description: Create a page-level A/B experiment (Contextual Experimentation) on the current page. Copies the page into one or more challenger pages, applies the change the author wants to test, and adds inactive experiment metadata so the experiment appears in the Contextual Experimentation panel. Use when the author asks to A/B test, experiment with, or try a variant of a page, headline, image, CTA or section.
version: 5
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
  - start and end dates: none (the experiment can run as soon as it is activated)
  - requires consent: `true`

## Paths and identity

- Control path: the page path without `.html`, e.g. `/demos/coworker-personalization`.
  The site root page is `/index`.
- Refuse controls under `/experiments/`, `/fragments/`, `/.da/` or `/docs/`.
- Experiment id: a short slug of the change, lowercase letters, digits and hyphens,
  at most 30 characters, e.g. `hero-holiday-blend`. List `/experiments<control path>`
  with `content_list`; if that folder already exists, append `-2`, `-3`, … until it
  doesn't. Never reuse an existing folder.
- Dates: you don't know today's date, so never guess one and never put a date in the
  id. Set start or end dates only when the author gives an absolute date
  (`YYYY-MM-DD`). If they give a relative date ("today", "next Monday"), ask for the
  absolute date.
- Challenger `k`: `/experiments<control path>/<experiment id>/challenger-<k>`.
- Variant URL in metadata: `https://main--<site>--<org>.preview.da.live<challenger path>`.

## Workflow

The assistant stops after 5 tool calls per turn (reading this skill is one), so the
work is split into two turns with as few calls as possible. Never spend calls on
optional re-reads.

**Turn 1: plan (no writes).**

1. `content_read` the control page. Find its `metadata` block
   (`<div class="metadata">`, usually the last block). If it has an `experiment` row,
   stop: say which experiment the page already has and its `experiment-status`, and
   offer to create the experiment on another page. Never overwrite or pause an
   existing experiment.
2. `content_list` `/experiments<control path>` to choose a free experiment id.
3. Show the author, in a short list: experiment id, each challenger path and its exact
   change (before → after text), split (and the control's remaining share), optimizing
   target, audiences, dates (if any), status `inactive`, requires consent. Ask for one
   confirmation covering all writes, and end the turn. Do not write anything yet.

**Turn 2: write (after the author confirms).**

The page open in the canvas is read from the live editor, whose HTML serialization
differs from the stored file (for example it puts links outside `<strong>`). Never
build a challenger from that HTML: copy the control on the server and edit the copy.

1. In one step, call both `content_read` on the control (it may have changed since
   turn 1) and `content_copy` from the control to each challenger path (`.html`).
   Create at most two challengers in this turn; if there are more, finish the rest
   after the author says "continue".
2. `content_read` each challenger (the copy, not the control).
3. In one step, call `content_update` on each challenger and on the control:
   - Challenger: the HTML you just read for that challenger, with only the requested
     change (see "Editing rules"). In its `metadata` block keep the other rows but
     drop every row whose key starts with `experiment`, `campaign` or `audience`.
   - Control: add these rows to the end of its `metadata` block, creating the block
     as a last section (`<div><div class="metadata">…</div></div>`) if it has none.
     Each row is `<div><div><p>key</p></div><div><p>value</p></div></div>`:

   | key | value |
   |-----|-------|
   | `experiment` | the experiment id |
   | `experiment-variants` | variant URLs, comma + space separated, challenger order |
   | `experiment-split` | challenger percentages, comma + space separated, same order |
   | `experiment-optimizing-target` | e.g. `conversion` |
   | `experiment-audiences` | only when audiences were requested, e.g. `mobile` |
   | `experiment-start-date` | only when the author gave one, `YYYY-MM-DD` |
   | `experiment-end-date` | only when the author gave one, `YYYY-MM-DD` |
   | `experiment-status` | `inactive` |
   | `experiment-requires-consent` | `true` or `false` |

   Change nothing else on the control.
4. Check each tool result. If a write failed, say exactly which one and stop.

**Resuming.** If a turn ended before all writes (or the author says "continue"), first
`content_read` the control and the existing challengers of this experiment, then do
only what is missing: `content_update` a challenger that lacks the change, copy a
missing challenger, or add the missing rows to the control. Never create a second
experiment or a new id for the same request, and never delete pages.

## Editing rules

The challenger must differ from the control only in what is being tested, or the
test result is meaningless.

- Start from the exact HTML that `content_read` returned for the challenger copy. Do
  not re-serialize, reformat or "clean up" it.
- Change only the text inside the elements being tested. Never add, remove, reorder or
  re-nest tags, attributes or classes unless the author asked for that change.
- Buttons are formatting-sensitive: `<p><strong><a href="…">Text</a></strong></p>` is a
  primary button and `<p><em><a href="…">Text</a></em></p>` a secondary one. To change
  a button's label, replace only `Text`. `<a><strong>Text</strong></a>` renders as a
  plain link, so never swap the nesting.
- Leave every other heading, paragraph, link, image and block exactly as it is.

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
