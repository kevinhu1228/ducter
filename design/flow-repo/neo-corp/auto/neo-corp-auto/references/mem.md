# Mem, and what to do without it

Mem (Nowledge Mem) is reached through its MCP tools only, never a command line. Their names end in
`artifact_add`, `artifact_read`, `artifact_search`, `artifact_update`, `memory_search`, `memory_add`,
`list_spaces`, `read_working_memory`, whatever prefix the connector gives them.

- **Rules** are artifacts in a rules folder; cite them as `mem:artifact/<id>` and their revision.
- **Records** are artifacts in the ledger folder, one per outcome, fields in front matter (Mem has no
  fields yet).
- **Memories** hold what the team knows and the owner's "needs you" lines.

When something is missing, say it in one line only if the person must act:

| Missing | Do |
|---|---|
| A folder you can't create | Pass the folder path as `folder_id` and put it at the front of the filename (`财务/报销记录/2026-12-05-R-1101.md`). Say nothing |
| Mem's tools altogether | "Mem isn't connected, so I'll keep the rules and records in this repository for now; connect Nowledge Mem to me (its MCP server; in Claude, Customize → Connectors) and I'll move them." Use `rules/<name>.md` and `records/<title>/<date>-<item>.md` in the repository |
| Mem and a repository both | "To keep this running when you're away I need one place to keep it: connect Mem (about a minute) or a GitHub repository. Which?" |
