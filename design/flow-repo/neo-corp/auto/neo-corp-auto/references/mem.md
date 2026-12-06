# Where things are kept, with Mem and without

Nowledge Mem's documents, records and memories are reached through its MCP tools (whatever prefix the
connector gives them). Two things go through the `nmem` command line instead: Bridge mail for an `inbox:`
Auto ([`inbox.md`](inbox.md)), and listing folders by name when the MCP tools can't (below). Without Mem,
the repository and the signed-in accounts do the job for one owner's own work.

| What you need | With Mem | Without Mem |
|---|---|---|
| The owner's pin | Not in Mem: the gate reads it from `~/.config/neo-corp/pins` or `NEO_CORP_PINS` | The same |
| The document | In the repository (`policy: rules/<name>.md`), so the gate pins it; or `policy: mem:<id>@<revision>`, pinned by that revision | `rules/<name>.md`, versions by `git log` |
| Records | `records: mem:<folder-id>`, the default with Mem. It is a **folder id**, never a document: list it with `artifact_search {folder: <id>, space_id}`, write with `artifact_add {folder_id: <id>}`, never `artifact_read` it | `records/<title>/…`, committed and pushed each round on the branch `records/<title>` (never the default branch), read back with `git fetch` |
| Who owns this, and how to reach them | Mem's answer, with the address | No real substitute: ask the owner |
| What the team knows | `memory_search` in the team Space, with source and date | No real substitute: the repository's docs only |
| A "needs you" line | `memory_add` in the owner's own Space, titled "<title>: needs you" | The run's own report, or an issue they watch |

- **A folder the person names** ("the receipts are in 报销 in Mem"): the MCP tools take only a folder id,
  never a name (`artifact_search {folder: "<name>"}` is refused). Search the items by their content
  (`artifact_search {query: "receipt"}` or words from one) and take `folder_id` from the hits. If `nmem`
  is installed, `nmem --json artifacts folders ls --space-id <space>` lists every folder with its name and
  id. Ask the person once only if neither finds it.
- A new folder: `nmem artifacts folders mk` when the command line is there; if you can't create one, put
  the folder path at the front of the file name and say nothing.
- Mem missing: "Mem isn't connected, so I'll keep the rules and records in this repository for now." Never
  move them anywhere wider than where they were without asking.
