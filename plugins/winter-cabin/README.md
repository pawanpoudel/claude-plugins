# winter-cabin

A snowy-night theme for the Claude desktop app's Code tab (and the mobile app), with a few live readouts drawn into the scene:

- **Left:** a robin in a winter hat sits on a hanging wooden sign showing how full the context window is. Below it, a candle counts down the minutes left on the prompt cache; when the cache expires the flame goes out and the sign reads `cold`. Under the signs is a snow-laden tree with slowly twinkling lights.
- **Right:** hanging signs show plan usage, as the app's Settings → Usage card has it:
  - Pro, Max and Team plans: the 5-hour session and weekly limits, with when each resets.
  - Enterprise plans: the month's extra-usage spend and the share of its monthly limit.
- A log cabin with a warm window and smoke from the chimney, and slow snowfall over everything.

It has two looks and follows the app's light or dark mode:

- **Dark:** a starry night with a moon, and the app in deep navy.
- **Light:** a bright winter day with a low sun, and the app in frosty pale blue.

With the app's appearance set to match the system and the Mac set to Auto (System Settings → Appearance), it turns to night at sunset and back to day at sunrise.

The signs sit near the window's edges so the conversation column doesn't cover them at larger text sizes.

## In the terminal

The terminal draws no app theme, so in a terminal session the same readings go in the status line under the prompt:

```
❄ context 25% · cache 42m · session 34% (resets 2h) · week 12% (resets 4d)
```

`cache` turns amber while the cache is warm and reads `cold` once it expires. If your settings name a `statusLine` command, its output stays, on the row below.

### Winter cabin in iTerm2

`terminal/iterm2/` carries matching terminal colors, the app theme's frosty day and deep-navy night:

- `Winter Cabin.json`: a dynamic profile with day colors in light mode and night colors in dark mode. It inherits fonts and settings from the profile named `Default`. Copy it to `~/Library/Application Support/iTerm2/DynamicProfiles/`, then in iTerm2 **Settings → Profiles** select **Winter Cabin** and choose **Other Actions… → Set as Default**.
- `Winter Cabin Day.itermcolors` and `Winter Cabin Night.itermcolors`: the same colors as presets, for any profile (**Settings → Profiles → Colors → Color Presets… → Import…**).

Every text color reads at 4.5:1 or better on its background. In Claude Code, `/theme` with an "ANSI colors only" option makes its interface use these colors.

## Usage readings cost no tokens

Nothing here calls the model. Context fill, the cache countdown and the 5-hour and weekly limits come from figures Claude Code already has from its own replies. Enterprise spend comes from the desktop app's own read-only usage lookup, asked at the start of a session, after a reply (at most every 3 minutes) and every 10 minutes. The cache countdown is an estimate, timed from the last request.

After the app restarts, the signs start from what each session last showed, and the spend from the last figures any session read, until fresh ones arrive. If the app hasn't answered with figures a few minutes after a session starts, the usage sign reads `usage unavailable` and a dim line in that session's transcript says why. The mod keeps asking after each reply.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install winter-cabin --marketplace pawanpoudel/claude-plugins
```

From a shell:

```bash
claude plugin install winter-cabin --marketplace pawanpoudel/claude-plugins
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `pawanpoudel/claude-plugins`, then Add plugin.

The repository is private, so installing needs a git credential on that machine that can read it.

## Files

- `hooks/register.tsx`: sets the theme, keeps the readings current, draws the backdrop and the terminal status line.
- `hooks/scene.ts`: the scene, as SVG built from code.
- `hooks/board.ts`: turns the readings into the signs' words.
- `hooks/make-colors.js`: the design system's color builder, copied as is.
- `hooks/winter-cabin.test.tsx`: tests, run with `claude plugin test .`
- `terminal/iterm2/`: matching iTerm2 colors, a dynamic profile and two presets.
