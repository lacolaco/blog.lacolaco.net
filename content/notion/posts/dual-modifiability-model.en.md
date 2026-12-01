---
title: 'Dual Model of Modifiability'
slug: 'dual-modifiability-model'
icon: ''
created_time: '2026-09-12T02:43:00.000Z'
last_edited_time: '2026-09-12T02:53:00.000Z'
tags:
  - 'Testing'
  - '変更容易性'
  - 'Software Design'
published: true
locale: 'en'
channels:
  - 'Thought'
notion_url: 'https://app.notion.com/p/3d83521b014a80e8bd7add61e3a40a2a'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: '7f48706a55c4dd051d38c9ccaebae44868f2556f8fb59813fe5118e0733f32b7'
---

A little while ago, I wrote a blog post about the idea of a "Two-Layer Model of Modifiability." After thinking about it further, a different view began to emerge. I'd like to write about the "**Dual Model of Modifiability**," which reflects this update.

https://blog.lacolaco.net/posts/two-layer-modifiability-model

## Challenges with the Layer Model

The two-layer model explains modifiability as being composed of two layers. I don't think this view was entirely wrong, but it had a shortcoming: it didn't adequately express the relationship between the two types of modifiability.

A layer model implies a **one-way dependency**. Just like frontend and backend, the higher layer depends on the lower layer, but not vice versa. In the two-layer modifiability model, the explanation was that anticipatory modifiability was the lower layer and empirical modifiability was the upper layer, but this doesn't match reality.

The two types of modifiability influence each other. One can imagine that reducing fear and anxiety around making changes could lead to an increased frequency of changes. However, if the frequency of changes increases while the structure remains unchanged, maintenance costs will rise—because the structure hasn't been adjusted to adapt to the new volatility. Conversely, when the cost of making changes is low, anxiety toward changes also decreases. The relationship between anticipatory modifiability and empirical modifiability is bidirectional.

Fundamentally, I think the concept of breaking down the factors inhibiting modifiability into two perspectives—fear/anxiety and the effort/cost of changes—was on point, so the issue mentioned above is merely at the level of the model's naming and framing. That is how I arrived at the **Dual Model of Modifiability**.

## The Dual Model of Modifiability

In the new model, the division is based on the **factors that inhibit modifiability**. These are **psychological modifiability** and **physical modifiability**.

### **Psychological Modifiability**

Psychological modifiability is the **lack of psychological resistance toward making changes**. The lower the anxiety, the higher the psychological modifiability. However, anxiety isn't the only thing that creates psychological resistance. Typically, situations like the following will increase psychological resistance:

- High complexity makes the blast radius of changes unpredictable
- A lack of knowledge or experience obscures the procedure for making changes
- The risk if a change fails is high
- The work is cumbersome with high cognitive load, causing significant stress

While the definition is almost identical to anticipatory modifiability, psychological modifiability carries no temporal implication. In reality, **anxiety doesn't just exist before making a change—it continues after you start**. Developers make changes hesitantly, terrified of regressions. In addition, there was a need to capture psychological resistance not just in terms of anxiety, but also cognitive load. Therefore, I redefined this perspective as **psychological** modifiability.

### **Physical Modifiability**

Physical modifiability is the **degree of effort required for changes**. You could simply rephrase it as **change cost**. The lower the change cost, the higher the physical modifiability. Effort is the resistance to change that developers experience from software. Typically, factors like the following drive up the cost of changes:

- The volume of code being changed is large
- The blast radius of the change is wide (increasing verification costs)
- Fixing bugs caused by unsafe changes (additional costs)

This definition is also similar to empirical modifiability, but it shifts the weight toward the **physical costs** that arise as a result of resistance—human, financial, and time costs. Even with a legacy system that has high change costs, people who maintain it over a long period become somewhat accustomed to that reality. Because this dimension focuses on objective economics rather than subjective resistance, I redefined it as **physical** modifiability.

## The Four Quadrants of Modifiability

By moving from a layer model to a dual model, we can now understand the state of modifiability across four quadrants.

<figure>
  <img src="/images/dual-modifiability-model/psychological-physical-modifiability.f23f0ad47337060e.png" alt="変更容易性の四象限">
  <figcaption>変更容易性の四象限</figcaption>
</figure>

A state where both psychological modifiability and physical modifiability are high is, needless to say, the ideal state for software. Developers welcome making changes, and the effort to do so is low. This is the state that most embodies software's raison d'être.

Conversely, a state where both are low represents software that can no longer be changed—what Peter Naur called "the death of a program." Nobody wants to change this software, and if changes are forced, hell awaits.

What does a state where only psychological modifiability is low mean? The change itself is simple, but the developers involved feel anxiety and stress. For example, a state where tests are scarce, or where developers know that tight, complex coupling tends to broaden the blast radius. You can do it, but you'd rather not touch it—that's the relationship this quadrant represents.

What does a state where only physical modifiability is low mean? Changes aren't feared, but they don't proceed smoothly. There are plenty of tests so things don't break easily, but the cost required to make changes is high. It's a state that lacks flexibility. Yet developers have given up on the software's design issues, accepting them as "just the way it is." What this quadrant represents is stalled refactoring and fossilized design.

## How to Use the Model

Using this dual model and the four-quadrant diagram should help when a team senses issues with modifiability. If psychological modifiability feels low, you need to identify where that anxiety or avoidance comes from. If physical modifiability feels low, you need to identify the architectural distortions that are driving up the cost of changes. It helps you focus on and address bottlenecks.

Of course, the two types of modifiability influence each other, and they may ultimately trace back to the same root cause. Being overly defensive due to anxiety can drive up change costs, and untangling complex code can deepen understanding, easing the anxiety around changing it. It's rare for only one to be an issue; it's more of a gradation of which one is felt more strongly.

Modifiability isn't a binary presence or absence, nor is it determined solely by structure. It is a relationship between developers and software, not something where checking off a list gets you a 100% score. What matters, I think, is the stance of constantly asking "Is this software soft enough?" and the habit of putting that into practice. One such form for doing so, perhaps, is test-driven development.