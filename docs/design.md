# Design roles

[Back to the README](../README.md)

Design roles shape a change's structure, journeys and interface before it's built.

## Roles

- Designer (`designer`): Writes a design brief for UI work, when the plan needs one, and fills social post templates in Figma. Edits no code.
- Information Architect (`information-architect`): Writes an information architecture brief (structure, navigation, labels, URLs) when the plan needs one. Edits no code.
- UX Designer (`ux-designer`): Writes a UX brief (journeys, flows, forms, friction) when the plan needs one. Edits no code.

Install the group with:

```bash
npx @jakezneal/shield@latest --here --roles design
```

## With fewer roles installed

Without any design role, the Architect puts design decisions in the plan and the Dispatcher skips the Design phase. With the Information Architect or UX Designer, the Architect marks which design disciplines (structure, journeys, interface) a plan needs, and the Dispatcher briefs only those, in that order. Without the Architect, the Information Architect and UX Designer only audit websites with the Marketing Strategist, and the Designer only fills social post templates, with the Social Writer: see [Social](social.md).

The Information Architect and UX Designer also audit websites: see [Marketing](marketing.md) and [Sales](sales.md). They review design files such as Figma frames, and only read them. The Designer also only reads design files, except when `/shield-social graphics` fills a post template in Figma after your yes: see [Tools and permissions](tools-and-permissions.md).
