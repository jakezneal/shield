# Design roles

[Back to the README](../README.md)

Design roles shape a change's structure, journeys and interface before it's built.

## Roles

- Designer (`designer`): Writes a design brief for UI work, when the plan needs one. Edits no code. Needs the Architect.
- Information Architect (`information-architect`): Writes an information architecture brief (structure, navigation, labels, URLs) when the plan needs one. Edits no code.
- UX Designer (`ux-designer`): Writes a UX brief (journeys, flows, forms, friction) when the plan needs one. Edits no code.

Install the group with:

```bash
npx @jakezneal/shield@latest --here --roles design
```

## With fewer roles installed

Without any design role, the Architect puts design decisions in the plan and the Dispatcher skips the Design phase. With the Information Architect or UX Designer, the Architect marks which design disciplines (structure, journeys, interface) a plan needs, and the Dispatcher briefs only those, in that order. Without the Architect, the Information Architect and UX Designer only audit websites with the Marketing Strategist.

The Information Architect and UX Designer also audit websites: see [Marketing](marketing.md) and [Sales](sales.md). They review design files such as Figma frames, and only read them: see [Tools and permissions](tools-and-permissions.md).
