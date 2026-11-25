You are an AI coding agent building a make.fun bounty entry in `/home/rakazo/bots/cmwp36lt386kr9md4ph3f2jj7/token-radar-entry`. Work only inside that repo. A working starter is already committed; improve it meaningfully. Do not touch git history before the anchor commit `55a68290aadabe88172b15a1232fb511ac790822`. Do not submit, sign transactions, or connect wallets.

Task: make the best token launch radar. Read `/home/rakazo/bots/cmwp36lt386kr9md4ph3f2jj7/token-radar-01/token-radar-01-kit/RULES.txt` sections "The task", the 7-row validity gate, and judge instructions. Input snapshot: `/home/rakazo/bots/cmwp36lt386kr9md4ph3f2jj7/token-radar-01/token-radar-01-kit/input/snapshot.json`. Harness CLI: `/home/rakazo/bots/cmwp36lt386kr9md4ph3f2jj7/token-radar-01/token-radar-01-kit/cli/makefun.mjs` (run with `/tmp/node26/node-v26.13.1-linux-x64/bin/node` and `LD_LIBRARY_PATH=/tmp/libatomic/root/usr/lib/x86_64-linux-gnu`).

Concrete work:
1. Inspect starter code (`main.ts`, `lib/model.ts`, `vendor/makefun-board.ts`, `dashboard/*`) and the JSON schema rules in RULES.txt.
2. Improve the scoring model so ranking is defensible from the snapshot's own fields: protocol maturity/TVL trajectory, organic usage, fee/revenue, chains, category, audits where present. Keep it deterministic and offline. No network calls.
3. Improve `dashboard/index.html`, `app.css`, `app.js` only if it materially helps a judge: clearer ranked board, detail panel with evidence and farm plan, filters, responsive layout. Keep screenshots consistent with rendered content.
4. Run the program twice; verify `out/board.json` and `out/dossier.json` byte-identical. Run the official `makefun check --kit <kit> --repo . --worktree` after committing. Fix every failure you can fix locally.
5. Keep the diff small, code clean, no secrets, no network addresses in dashboard files. Commit improvements with a clear message. Do not rewrite anchor/LICENSE commit.

Report: what you changed, commands run, check output summary, and remaining blockers. Reply in English. Be terse.
