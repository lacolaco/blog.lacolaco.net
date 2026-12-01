---
title: 'Software Must Be Soft'
slug: 'software-must-be-soft'
icon: ''
created_time: '2026-06-07T08:28:00.000Z'
last_edited_time: '2026-06-15T06:26:00.000Z'
tags:
  - 'Software Design'
published: true
locale: 'en'
channels:
  - 'Thought'
notion_url: 'https://app.notion.com/p/3773521b014a80a1866bc7418afaa21e'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: '9bb2781ff39010e3c62ef6b323e9d64cc33700ebd55bf672ce4c405fdf8a0029'
---

From TSKaigi 2026, "When Should You Write Tests?".

https://blog.lacolaco.net/posts/tskaigi-2026-deck

---

## What Does It Mean for Software to Be "Soft"?

If you work with software, you may have wondered about this at least once. What does it actually mean for software to be "soft"?

Robert C. Martin has mentioned this multiple times across his writings.

> Software was invented to be “soft.” It was intended to be a way to easily change the behavior of machines. If we had wanted the behavior of machines to be hard to change, we would have called it hardware.
> — Robert C. Martin, *Clean Architecture*, translated by Masanori Kado and Masahiro Takagi, KADOKAWA, 2018, p. 42

> The first word in software is **soft**. Software is supposed to be soft. It is supposed to be easy to change. If you don't want it to be easy to change, you should call it **hard**ware.
>
> It's important to remember the raison d'être of software. Software was invented so that the behavior of machines could be easily changed. If software cannot be easily changed, you are thwarting software's raison d'être.
> — Robert C. Martin, *Clean Craftsmanship: Disciplines, Standards, and Ethics*, translated by Masanori Kado, KADOKAWA, 2022, p. 270

## Software and Modifiability

Based on Martin's argument, for software to be "soft" means, in short, that **it is easy to change**. Ease of change is an indispensable essence of software.

Conversely, software that has lost its ease of change and become difficult to change is no longer "soft." I will refer to this state as software "hardening." **Software that has become difficult to change has "hardened."**

"Hardening" is, in other words, the loss of its raison d'être as software.

## Peter Naur's "The Death of a Program"

By the way, regarding a state similar to this "hardening," Peter Naur noted the following back in 1985:

> ...building the program is the same as building the theory of it by and in the team of programmers. ... The death of a program happens when the programmer team possessing its theory is dissolved. A dead program may continue to be used for execution in a computer and to produce useful results. The actual state of death becomes visible when demands for modifications of the program cannot be intelligently responded to.
> — Peter Naur, "Programming as Theory Building" (1985)

For Naur, "the death of a program" refers to a state where requests to modify the program can no longer be answered. This is precisely the loss of that program's modifiability.

As Naur himself points out, just because it has become difficult to modify does not mean the program stops running. It has merely become unchangeable. However, that program has undeniably lost its raison d'être as software.

## Modifiability Is a Relationship Between Humans and Software

What we can also see from Naur's insight is that **modifiability is not an intrinsic property of software**. In other words, modifiability is not determined solely by the structure of the software. There is no such thing as code that is absolutely easy or difficult to change; it is the relationship with the human trying to change the software that determines modifiability.

In the first place, ease and difficulty are human perceptions. Moreover, one cannot evaluate modifiability without the premise of "for what kind of change." On top of that, what is easy is also influenced by the developer's knowledge and experience.

When thinking about software modifiability, we also need to think about the people in the position of modifying that software—the developers.

## Summary

- For software to be "soft" means that it is easy to change
- Loss of modifiability = **Software "hardening"**
  - Loss of its raison d'être as software
  - "The death of a program" according to Naur
- Modifiability is a relationship between humans and software