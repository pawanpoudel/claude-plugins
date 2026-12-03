# claude-plugins

Pawan's plugins and mods for Claude Code and the Claude apps, published as one marketplace named `pawanpoudel`.

## Plugins

| Plugin | What it does |
| --- | --- |
| [`winter-cabin`](plugins/winter-cabin) | A snowy-cabin theme for the desktop and mobile apps, light and dark, with live signs in the scene: a robin shows context fill, a candle counts down the prompt cache, hanging signs show plan usage. In the terminal, which draws no app theme, the same readings show in a winter-colored status line under the prompt, and matching iTerm2 colors come with it. |

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install <plugin> --marketplace pawanpoudel/claude-plugins
```

For example, `/plugin install winter-cabin --marketplace pawanpoudel/claude-plugins`. Answer `y` to add the marketplace, then pick a scope (user scope is first; press Enter).

From a shell:

```bash
claude plugin install winter-cabin --marketplace pawanpoudel/claude-plugins
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `pawanpoudel/claude-plugins`, then **Add plugin**.

This repository is private: installing needs read access on GitHub and a git credential for github.com on your machine (an SSH key, or `gh auth login` then `gh auth setup-git`). The install never prompts for one.

## Adding a plugin

Put it in its own folder under `plugins/`, then add an entry to `.claude-plugin/marketplace.json`:

```json
{ "name": "<plugin>", "source": "./plugins/<plugin>", "description": "<one line>" }
```
