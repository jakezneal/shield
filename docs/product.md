# Product roles

[Back to the README](../README.md)

Product roles write and order tickets, answer product questions and accept finished work.

## Roles

- Product Owner (`product-owner`): Writes tickets, answers product questions and accepts finished work. Edits no code.
- Product Manager (`product-manager`): Shapes larger ideas into a brief and ordered tickets, and proposes priorities. Edits no code.

Install the group with:

```bash
npx @jakezneal/shield@latest --here --roles product
```

## With fewer roles installed

Without a Product Owner there are no product-question answers or acceptance phase; without a Product Manager there is no breakdown or prioritising. Ticket drafting then falls to the Architect, and you reorder tickets yourself.

## Without a ticket source

With `Source: none`, the default, the Product Manager has no tickets to shape or order. Set a source as in [Ways of working](engineering.md#ways-of-working) to use it. Its audits of a client's backlog don't need one.

How tickets reach a run, and how each role can be a person or an agent, is in [Ways of working](engineering.md#ways-of-working). The Product Manager also audits a client's backlog: see [Sales](sales.md).
