# neo-corp-auto

Say once what you want done again and again ("每周一帮我核一下上周的报销票据", "keep an eye on my PRs every
hour on weekdays"). Your own agent writes it down, reads your rules back from Nowledge Mem, schedules it and
runs the first round; each outcome is a record in Mem. Only your own yes lets it do more.

It is one plain [Agent Skill](neo-corp-auto/SKILL.md): a folder with `SKILL.md` and its references, for
any agent that reads skills (Claude Code, Codex and others). You never need to say its name; where skills
can be called by name, `/neo-corp-auto` works too.

## Three ways in, lightest first

1. **Your team already has it.** When it's committed in your repository (`.claude/skills/neo-corp-auto/`
   for Claude Code, `.agents/skills/neo-corp-auto/` for Codex and most others), every session on that
   repository has it, cloud runs included. Nothing to install: just say what you want. The first time
   someone sets one up in a repository, the skill commits itself there.
2. **One command.** Install it into the agents you have:

   ```text
   npx skills add https://github.com/nowledge-co/neo-corp/tree/auto/auto/neo-corp-auto
   ```

   Or copy the folder yourself:
   `git clone --depth 1 -b auto https://github.com/nowledge-co/neo-corp /tmp/nc && cp -R /tmp/nc/auto/neo-corp-auto .claude/skills/`
   (use `.agents/skills/` for Codex).
3. **Nothing installed.** Tell an agent that can read the web: "Read and follow
   https://raw.githubusercontent.com/nowledge-co/neo-corp/auto/auto/neo-corp-auto/SKILL.md". This works
   for one conversation only: the agent won't pick it up by itself next time, and a scheduled run won't
   know it until the folder is committed to your repository (way 1), which it offers to do.

## One Mem step

Rules and records live in Nowledge Mem, reached through its MCP server: connect it to your agent once (in
Claude, Customize → Connectors → Nowledge Mem; about a minute with an account). Without it, rules and
records stay in your repository.

The file format: [`spec/1.md`](spec/1.md). MIT.
