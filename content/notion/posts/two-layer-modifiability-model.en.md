---
title: 'A Two-Layer Model of Modifiability'
slug: 'two-layer-modifiability-model'
icon: ''
created_time: '2026-06-15T00:29:00.000Z'
last_edited_time: '2026-06-15T06:26:00.000Z'
tags:
  - 'TSKaigi'
  - 'Software Design'
  - '変更容易性'
published: true
locale: 'en'
channels:
  - 'Thought'
notion_url: 'https://app.notion.com/p/2-37f3521b014a80bb9782f55c614989c2'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: '9542d436ebbf1f08bcdd2a0016590bdce9739b6faa86c92cd293a92b03990052'
---

From TSKaigi 2026, "When Do You Write Tests?"

https://blog.lacolaco.net/posts/tskaigi-2026-deck

---

https://blog.lacolaco.net/posts/software-must-be-soft

So far, we have seen that the essential characteristic of software is modifiability, and that it depends on the relationship between software and humans. But how is that relationship observed? How can it be evaluated?

## A Two-Layer Model of Modifiability

Here, I propose viewing modifiability as consisting of two layers, introducing an original concept:

- **Expected Modifiability**
- **Experienced Modifiability**

### Expected Modifiability

Expected modifiability is the sense of "ease of change" you feel before making a change. When someone imagines making a change to a piece of software, their feelings vary greatly depending on whether it seems easy or not. Specifically, expectations like the following come to mind:

- Expectations regarding the work required for the change
- Expectations regarding the scope of impact of the change
- Expectations regarding the probability that the change will succeed
- Expectations regarding the risk if the change fails

Broadly speaking, these expectations lead to two kinds of outcomes: reassurance, or fear. If it seems easy, you can take it on with peace of mind, but if it seems difficult, you will probably want to avoid taking it on if you can.

In other words, expected modifiability is the **degree of anxiety and fear** that developers feel toward the software. If developers feel confident about modifying that software, expected modifiability can be considered high. Conversely, if they feel anxious about changing the software, that reflects low expected modifiability.

Robert C. Martin wrote this about "fear":

> Fear rots the code. No one cleans it. No one improves it. When forced to make changes, they make them in the safest way for the programmer, not in the best way for the system. The design degrades. The code rots. Team productivity drops to zero.
>
> ― Robert C. Martin, *Clean Craftsmanship* (Japanese translation by Masanori Kado, KADOKAWA, 2022, p. 50)

### Experienced Modifiability

On the other hand, experienced modifiability is the sense of "ease of change" experienced **while making the change**. It is what you feel when you are actually in the middle of modifying it and confronting the source code. Specifically, it relates to experiences such as:

- How much effort the change took
- The scope and magnitude of the change's impact
- Side effects caused by the change

High experienced modifiability is a state where the change requires little effort, the scope of impact is small, and unexpected side effects do not happen. In those moments, changes go smoothly, and developers can work with confidence. In the opposite situation—where changes require immense effort, the impact is wide-reaching, and unforeseen side effects occur—experienced modifiability is low. Developers will likely feel stressed by work not progressing as hoped.

In short, experienced modifiability is the degree of "**resistance to change**" that developers receive from the software. You could also call it friction.

## Balancing Both Types of Modifiability

Thinking of modifiability through a two-layer model means seeing software being "soft" as a state where **both expected modifiability and experienced modifiability coexist**. This implies the necessary conditions for continuing to modify software: **having opportunities to make changes**, and **the changes being reasonable**.

When changes seem easy, opportunities to make changes increase. If expected modifiability is low—meaning you feel anxious about making changes—you become cautious about changing things. Speed drops, and you will likely try to get by with as few changes as possible. When that happens, each change gets packed with more content, making the scope of impact harder to predict. This dynamic makes software harder.

Furthermore, if experienced modifiability is low—meaning resistance to change is high—it requires more effort. That directly affects both human and time costs. The greater the resistance, the more the change loses economic rationality. What lies at the end of that road is the situation where "it would be faster to just rewrite it." That is probably the death of software itself.

These two do not necessarily always go hand in hand. No matter how much you refine the design to make it easy to modify, if it does not look easy to change, it is incomplete. Conversely, you might assume it looks easy to change due to preconceptions or lack of understanding, only to find that it was far harder than you imagined. That experience makes you hesitate on the next change, almost like a trauma. Only when expected modifiability and experienced modifiability work together does software become soft. That is precisely why **software architecture strives for structures that achieve both**.