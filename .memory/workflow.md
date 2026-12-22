# Workflow

<!-- role: product-owner|product-manager -->
How work reaches shield in this project, and who makes product decisions. The Dispatcher reads this at the start of every shield command. `/shield-init` can fill it in. The defaults below make shield work from plain requests with no tickets and no product roles.
<!-- /role -->
<!-- role: !product-owner !product-manager -->
How work reaches shield in this project. The Dispatcher reads this at the start of every shield command. `/shield-init` can fill it in. The defaults below make shield work from plain requests with no tickets.
<!-- /role -->

## Tickets

- Source: none
  <!-- none: plain requests. local: .tickets/ in this repository. jira: a Jira project.
       github: a GitHub repository's issues.
       After changing it, rerun shield's installer with --update, which adds or removes the ticket files. -->
- Local ticket prefix: T
- Jira site:
  <!-- for example yourteam.atlassian.net -->
- Jira project key:
- Jira ready query:
  <!-- JQL for tickets ready to work on, in priority order. For example:
       project = ABC AND status = "Selected for Development" ORDER BY Rank -->
- Jira status for In progress:
- Jira status for Review:
- Jira updates: ask
  <!-- ask: shield shows each transition, comment or new ticket and waits for your yes.
       off: shield never writes to Jira and gives you text to paste instead. -->
- GitHub repository:
  <!-- owner/repo on github.com, whose issues are the tickets -->
- GitHub queue issue:
  <!-- the number of the open issue whose numbered list is the order of Ready.
       Empty: shield takes the oldest Todo issue. -->
- GitHub updates: ask
  <!-- ask: shield shows each new issue, edit, status, label, comment or close and waits for your yes.
       off: shield never writes to GitHub and gives you the text or status to apply. -->
<!-- role: product-owner|product-manager -->

## Product roles

<!-- /role -->
<!-- role: product-owner -->
- Product Owner: none
<!-- /role -->
<!-- role: product-manager -->
- Product Manager: none
<!-- /role -->
<!-- role: product-owner|product-manager -->
  <!-- none: you make product decisions as they come up.
       human: a person holds the role. Shield labels their decisions and prepares notes for them.
       agent: shield's AI role does the job, escalating to you whenever it can't decide. -->
<!-- /role -->
<!-- role: architect|developer|reviewer|tester|product-owner|product-manager|writer|editor -->

## Memory

- Memory limit: 30
  <!-- most records recall and search list, beyond the critical ones -->
- Memory budget: 3000
  <!-- about how many tokens of listed records; critical records are always printed in full -->
- Module depth: 2
  <!-- how many folders make a module: 2 makes src/api/users.ts part of src/api -->
<!-- /role -->

## Notes

- _Anything else about how this team works that shield should follow. Role titles only; no names or contact details._
