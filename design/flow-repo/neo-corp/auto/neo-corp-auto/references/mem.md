# Where things are kept, with Mem and without

Nowledge Mem is reached through its MCP tools (whatever prefix the connector gives them), never a command
line. Without Mem, the repository and the signed-in accounts do the job for one owner's own work.

| What you need | With Mem | Without Mem |
|---|---|---|
| The owner's pin | A private memory in their own Space (`memory_add`, never a team Space); its id goes in `NEO_CORP_PIN_MEM` | `~/.config/neo-corp/pins`, or `NEO_CORP_PINS` in their own scheduler or cloud environment |
| The documents | Kept in the repository (`rules/<name>.md`) so the gate can check them; Mem keeps the team's copy and history if they like | `rules/<name>.md`, versions by `git log` |
| Records | `artifact_add` in the records folder; `artifact_search` to read them | `records/<title>/…` files, found with grep |
| Who owns this, and how to reach them | Mem's answer, with the address | No real substitute: ask the owner |
| What the team knows | `memory_search` in the team Space, with source and date | No real substitute: the repository's docs only |
| A "needs you" line | `memory_add` in the owner's own Space, titled "<title>: needs you" | The run's own report, or an issue they watch |

- A folder: use Mem's folder id when it has one; if you can't create one, put the folder path at the
  front of the file name and say nothing.
- Mem missing: "Mem isn't connected, so I'll keep the rules and records in this repository for now." Never
  move them anywhere wider than where they were without asking.
