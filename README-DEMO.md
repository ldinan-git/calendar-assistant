# Run the calendar-agent demo

A short demo of a personal AI agent ("Muse", simulated) connecting to a calendar tool (calendar-agent). It runs entirely on your own computer, in your browser.

**What you will see:** a chat window where Muse can't answer calendar questions; you connect it to the calendar-agent tool and sign in; you set scheduling rules in plain English inside the tool; and when you go back to Muse, it can answer.

Nothing here needs an account, an API key, or a connection to the real Muse. Everything the demo shows is simulated: the calendars, Muse's replies, and the sign-in.

---

## 1. What you need

### Required

| You need | Why | How to check (in PowerShell) | Where to get it |
|---|---|---|---|
| **Windows PowerShell** or **PowerShell 7** | The launcher script is a PowerShell script | Press the Windows key, type `PowerShell`. It is already on Windows 10 and 11 | Built into Windows. PowerShell 7 is optional: https://aka.ms/powershell |
| **Node.js, version 18 or newer** (the LTS version is best) | The demo is a Node.js program | `node --version` should print `v18` or higher | https://nodejs.org (download the **LTS** installer) |
| **npm** | Installs the demo's packages | `npm --version` | Comes with Node.js |
| **A web browser** | The demo is a web page | n/a | Chrome, Edge, Firefox, or Safari, any recent version |
| **Internet, the first time only** | `npm install` downloads about 80 MB | n/a | After that, the demo needs no internet |
| **About 100 MB of free disk space** | The downloaded packages | n/a | n/a |

You do **not** need: an API key, a Meta or Muse account, a Google or Microsoft account, Git, or Docker.

### Optional: Ollama (a local AI)

In the demo, you type rules like *"Jake is a partner, anything with him is high priority"* into the calendar tool. **Ollama** is a free program that runs an AI model on your own computer so it can read those sentences.

- **Without Ollama,** the demo still works. The four example rules, and simple sentences of the same shape (for example *"Priya is my manager"* or *"add a 30 minute buffer around client meetings"*), are handled by built-in fixtures. Anything else, including any sentence with "not" in it, is declined with a message rather than guessed at.
- **With Ollama,** the tool reads any sentence you type, and tells you it was Ollama that read it.

| For Ollama | Details |
|---|---|
| Get it | https://ollama.com (installer for Windows) |
| Model | `llama3.1`, a download of roughly 5 GB the first time |
| Computer | A model this size generally wants around 8 GB of free memory (approximate). On a small machine, skip Ollama and use the fixtures |
| Check | `ollama --version` and `ollama list` |

---

## 2. Quick start

### Step 1. Get the project folder

Download and unzip the project (or clone the repository). You should end up with a folder called `calendar-agent` that contains `package.json` and `run-demo.ps1`.

> **Tip:** put it somewhere that is *not* inside OneDrive, for example `C:\Users\<you>\calendar-agent`. The first run creates thousands of small files that OneDrive will try to sync.

### Step 2. Open PowerShell in that folder

Easiest way: open the folder in File Explorer, click the **address bar**, type `powershell`, and press **Enter**.

You know you are in the right place when this prints `True`:

```powershell
Test-Path .\package.json
```

### Step 3. Run the script

```powershell
powershell -ExecutionPolicy Bypass -File .\run-demo.ps1
```

(If you are using PowerShell 7, you can use `pwsh -File .\run-demo.ps1` instead.)

The first run takes a minute or two while it installs packages. Then your browser opens at **http://localhost:8788** showing Muse. Leave the PowerShell window open: it is running the demo.

**To stop the demo:** click the PowerShell window and press **Ctrl+C**.

That is all. Skip ahead to "3. The demo, step by step".

---

## What the script does

`run-demo.ps1` checks things and tells you plainly if one is missing. In order:

| Step | What it does | If something is wrong |
|---|---|---|
| 1 | Checks the project files are all there | Tells you to run it from the project folder |
| 2 | Checks Node.js is 18 or newer, and npm exists | Tells you what to install |
| 3 | Runs `npm install` if packages are missing (first run only) | Tells you to check your internet |
| 4 | Looks for Ollama and says whether the demo will use it | Never fatal. The demo works without it |
| 5 | Checks the port is free, then starts the demo and opens your browser | Suggests another port |

It changes nothing outside the project folder.

### Script options

| Option | What it does | Example |
|---|---|---|
| `-Port <number>` | Use a different port (default 8788) | `.\run-demo.ps1 -Port 8800` |
| `-NoOpen` | Don't open the browser automatically | `.\run-demo.ps1 -NoOpen` |
| `-PullModel` | Download the Ollama model first (needs Ollama installed) | `.\run-demo.ps1 -PullModel` |
| `-Model <name>` | Use a different Ollama model | `.\run-demo.ps1 -Model qwen2.5` |
| `-SkipInstall` | Never run `npm install` | `.\run-demo.ps1 -SkipInstall` |
| `-RunChecks` | Run the project's automated tests instead of the demo (about 30 seconds) | `.\run-demo.ps1 -RunChecks` |

Options combine, for example `.\run-demo.ps1 -PullModel -Port 8800`. When you use an option, run the script as `powershell -ExecutionPolicy Bypass -File .\run-demo.ps1 -Port 8800`.

---

## 3. The demo, step by step

On the Muse page, the **Demo script** panel on the right lists every prompt below. Click a prompt to send it.

### Part 1. See where Muse runs out
Muse is not connected to anything yet. Click these in turn:
- "What's on my calendar this week?" It lists titles and times, and says that's all it has.
- "When is Jake free on Thursday?" It can't see Jake's calendar.
- "Tell me about my Partner review." It has no notes or context.
- "Who are the important people in my schedule?" It has nothing saved.
- "Can you connect to the Calendar Agent tool?" It says **yes** and asks you to sign in.

These replies are simulated to show the gap. Each one says so.

### Part 2. Sign in, open the tool, set rules
1. Click **Sign in to Calendar Agent**. A pop-up shows the *tool's own* sign-in page. The email and password are **already filled in** (demo account). Click **Sign in and allow**. Muse never sees the password.
2. Click "Pull up the calendar assistant dashboard". The calendar-agent tool slides over the chat.
3. In the tool, under **Tell calendar-agent a rule**, click each example, or type your own:
   - *Jake is a partner, anything with him is high priority*
   - *Josh is a team member who is my friend, anything with him can be rescheduled*
   - *When you see a flight, add an hour buffer warning period*
   - *I try to avoid meetings before 10am*

   After each, the tool shows **which AI read it** (Ollama, or the built-in fixtures) and re-rates your week. Look at the calendar: Jake's meetings turn dark, and a hatched buffer zone appears around the Wednesday flight.
4. Click **Close dashboard**.

### Part 3. Back in Muse, with context
Ask the same questions as Part 1, and a few more. They now get real answers:
- "What rules have I set in Calendar Agent?"
- "What do you know about Jake?"
- "When is Jake free on Thursday?"
- "Tell me about my Partner review." (now includes your notes)
- "Set up 45 minutes with Jake this week." (three verified options)

To book one: click **Choose option 3**, then "Open the dashboard to approve". Click **Approve** in the tool. Close it, and Muse confirms.

**Reset demo** (top right of the Muse page) puts everything back to the start.

---

## 4. Using Ollama (optional)

1. Install Ollama from https://ollama.com and start it (the installer usually does).
2. Download the model, either way:
   ```powershell
   ollama pull llama3.1
   ```
   or let the script do it: `powershell -ExecutionPolicy Bypass -File .\run-demo.ps1 -PullModel`
3. Run the demo. In the PowerShell window it prints one line:
   - `Rule interpretation in the tool: Ollama, model llama3.1:latest` means it will use Ollama.
   - `built-in fixtures (Ollama not detected: ...)` means it won't, and says why.
4. In the tool, the box above the rule input shows the same status, and it refreshes every few seconds. Ollama can be started after the demo.

**Try each example rule once before presenting.** Small local models sometimes answer in the wrong format. When that happens, the tool rejects the answer, uses the fixtures instead, and shows a note saying why, so the demo keeps working.

To use a different model: `.\run-demo.ps1 -Model qwen2.5` (it must be installed: `ollama pull qwen2.5`).

---

## 5. Running it by hand (without the script)

Same thing, three commands, from the project folder:

```powershell
npm install        # first time only
npm run demo       # starts the demo and opens your browser
```

Different port: `$env:PORT = "8800"; npm run demo`. No browser: `npm run demo -- --no-open`.

If PowerShell says `npm.ps1 cannot be loaded because running scripts is disabled`, use `npm.cmd install` and `npm.cmd run demo` instead.

---

## 6. Troubleshooting

| What you see | What to do |
|---|---|
| `running scripts is disabled on this system` | Run it exactly as shown: `powershell -ExecutionPolicy Bypass -File .\run-demo.ps1` |
| `... is not digitally signed` or a security warning about a downloaded file | Same command as above. Or run `Unblock-File .\run-demo.ps1` once |
| `Node.js is not installed` right after you installed it | **Close PowerShell and open a new one.** The old window doesn't see new installs |
| `Node.js ... is too old` | Install the current LTS from https://nodejs.org, then open a new PowerShell |
| `npm install` fails | Check your internet connection or VPN, then run the script again. On a work or school network, npm may need a proxy: ask your IT team. If it fails halfway, delete the `node_modules` folder and run again |
| `Port 8788 is already in use` | A previous copy may still be running: press Ctrl+C in that window. Or use another port: `-Port 8800` |
| `Missing script: "demo"` | You have an older copy of the project. Download the latest and use that folder |
| The browser didn't open | Go to **http://localhost:8788** yourself (use the port you chose) |
| The page is blank for a few seconds the first time | The demo is preparing its packages. Wait a few seconds and refresh |
| A red "Lost connection" banner | The PowerShell window running the demo was closed. Start it again |
| The sign-in pop-up is blank | Open **http://localhost:8788/auth.html** in a browser tab. If that page loads, refresh the Muse page and try again |
| "Pull up the dashboard" only asks you to sign in | That's correct before sign-in. Click **Sign in to Calendar Agent** first |
| Rules always say "built-in fixtures" although Ollama is running | Read the note under the rule: it says why Ollama's answer was rejected. Check `ollama list` shows `llama3.1`, or choose a model with `-Model` |
| Something looks stuck or confusing | Click **Reset demo** |

Still stuck? Run `.\run-demo.ps1 -RunChecks`. If every check passes, the demo's code is fine and the problem is in your environment (the message above the checks says what).

---

## 7. What is real and what is simulated

| Real | Simulated |
|---|---|
| The calendar-agent tool, its connector, and the rules and checks it applies | Muse. Its replies are scripted. There is no AI model behind it |
| The demo's server, running on your computer | The three calendars (made-up data) and the teammates' availability |
| Ollama reading your rules, if you installed it | The sign-in (one demo account; **not real OAuth**) |
| Muse reaching the tool over the same kind of connection a real agent would use | Everything about how a real Muse behaves |

**Privacy:** the demo listens only on your own computer (`localhost`) and sends nothing anywhere. The only downloads are `npm install` and, if you choose it, Ollama's model. Ollama runs locally.

---

## 8. Tested on, and not tested on

- **Tested:** the launcher script ran under PowerShell 7.7 on Linux with Node 22, through its normal path and these failure cases: wrong folder, busy port, Node too old, Node missing, packages missing, Ollama running / stopped / without models / not installed, and a failed model download. All the project's automated checks pass.
- **Not tested:** Windows itself, and Windows PowerShell 5.1 (the one built into Windows). The script avoids syntax that 5.1 doesn't understand, but it hasn't been run there. If it misbehaves, the manual route in section 5 does the same thing.
- **Not tested:** a real Ollama. It was tested against a fake one that mimics its behavior, including bad answers.
- **Not tested:** clicking through the demo in a real browser. The first run is the real test, so try the whole demo script once before showing anyone.

---

## 9. What is in the folder

```
run-demo.ps1        the launcher (this guide's Step 3)
README-DEMO.md      this file
muse/               the simulated personal agent
dashboard/          the calendar-agent tool (its screen, sign-in, and its own AI)
connector/          the connection between them, and the shared calendar data
demo/               the one command that starts everything, and the demo's tests
documentation/      the design notes and the story of how this was built
```

More detail on how it works: `documentation/13-fake-muse-demo.md`.
