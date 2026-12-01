---
title: 'Obstacles Create Paths'
slug: 'path-by-obstacles'
icon: ''
created_time: '2026-09-01T14:22:00.000Z'
last_edited_time: '2026-09-01T14:22:00.000Z'
tags: []
published: true
locale: 'en'
channels:
  - 'Thought'
notion_url: 'https://app.notion.com/p/3cd3521b014a80ac9006e143997fbdfb'
features:
  katex: false
  mermaid: false
  tweet: false
auto_translated_from: '1be7c695b47be7a27a5b59a5adeb86d953f4d4ab9781cba748734f2859133670'
---

The first time I put the idea that "obstacles create paths" into words was in a talk at an event called Classi Angular Night in 2019. There, I spoke about "what a framework is," something I wanted people to think about when learning Angular. Lately I've been thinking about this again, so I thought I'd write it down here on my blog based on what I talked about back then.

https://docs.google.com/presentation/d/e/2PACX-1vTtm1u1Xgu4gNaVUA_hljHHO6b9ifnDUCz-OshEiDutEyiQzYn9pojorhFAifDEvyiKH_aHpmJRY51t/pub#slide=id.p

## Guidance through Constraints

If we abstract the purpose of what we call a framework, it would probably be to guide users to choose a specific option out of the choices available for solving a problem. While there may be varying degrees of this, I think they all share this same quality. And I think the fact that this guidance takes the form of **guidance through constraints** is the essential part that makes a framework what it is.

If the goal were merely to guide, a guide that teaches "best practices" would suffice. There is also the approach of guiding through knowledge—saying "this is right" or "this is wrong." You could also call it **guidance through education**. On the other hand, what we call frameworks are not like that. A framework makes users choose the option its designer wants them to choose by **making the options they don't want them to choose harder to pick**. By placing users in a special situation where bad patterns are hard to choose and good patterns are easy to choose, it guides them to select specific options. This is guidance through constraints.

## Obstacles Create Paths

A great way to visualize guidance through constraints is city roads. How can you get cars to drive as intended? Should you draw lines on the ground and educate people by saying, "You must drive along these lines"? There is a better way. You can simply make it impossible to take any other route. Place obstacles, and clearly define the areas where one cannot proceed. The road appears there as the "path free of obstacles."

<figure>
  <img src="/images/path-by-obstacles/image.992471eb2cad4e07.png" alt="https://unsplash.com/photos/low-angle-photography-of-vehicles-passing-road-at-daytime-4YdbwhmTMn0">
  <figcaption>https://unsplash.com/photos/low-angle-photography-of-vehicles-passing-road-at-daytime-4YdbwhmTMn0</figcaption>
</figure>

If you look at the Shibuya scramble crossing, you can see that merely educating people on the "ideal form" of a pedestrian crossing isn't effective on its own. If there are no obstacles along the shortest path, it's only natural that it becomes the path. At the same time, this also illustrates the limitations of guidance through constraints. If you want people to walk the shortest path, constraints are nothing but a hindrance. What guidance through constraints can do is deliberately make people walk a "**detour**"—one that isn't the shortest, but has other benefits.

<figure>
  <img src="/images/path-by-obstacles/image.32ae3ecc78c0bcf1.png" alt="https://unsplash.com/photos/shibuya-scramble-intersection-in-tokyo-DGsqL2j028E">
  <figcaption>https://unsplash.com/photos/shibuya-scramble-intersection-in-tokyo-DGsqL2j028E</figcaption>
</figure>

## Frameworks Are Always a "Detour"

When thinking about frameworks in software development, we need to distinguish between the framework itself and the libraries bundled with it. Adopting a framework means accepting some set of constraints. Compared to not adopting a framework, it is always a "detour" in some form.

If adopting a framework feels like a shortcut, that is either because of the benefits of **outsourcing** via the libraries that accompany the framework, or because the constraints have simplified the problem. On a road, while obstacles restrict the routes, they allow the complex problem of "proceeding without crashing" to be systematized through traffic lights, road signs, and the like. Similarly, by accepting certain constraints, the options narrow, simplifying problems in specific areas and making it possible to apply general-purpose solutions provided by libraries.

So it is inevitable that a framework feels roundabout to those who dislike it. Essentially, it is a tool for deliberately taking a detour, not a tool for solving problems via the shortest path. Instead, what a framework provides is a designed path. It may not be the shortest, but there is always an intent behind it from the designer. The values of "**what you want to prioritize while solving the problem**" are embedded in that design. That is why, when adopting a framework, sympathizing with its philosophy and values is important. It is precisely because you feel that it values the same things you care about that you can accept deliberately taking that detour.