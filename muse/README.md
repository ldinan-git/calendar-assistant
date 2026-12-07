# Muse (simulated)

A stand-in for a personal AI agent. It is its own module on purpose: it must read as a different product from the calendar tool, and it must not be able to cheat.

**What it is:** a chat page and a small server. The replies are scripted (`server/scripted.js`). There is no model, no key, and no connection to the real Muse.

**What it knows about the tool:** nothing except an address. It signs in by exchanging a one-time code at `<base>/oauth/token`, then speaks MCP over HTTP at `<base>/mcp` with the token it was given. Before that it has no tools, and its replies illustrate what an agent can't do alone.

**The rule:** nothing in `muse/` imports anything outside `muse/`. `npm run check:demo` fails if that changes.

```
server/agent.js         session, sign-in, MCP client, the loop that runs the scripted brain
server/scripted.js      the replies: LIMITED (before connecting) and CONNECTED (after)
server/own-calendar.js  what Muse can see of the calendar by itself (a static snapshot)
server/routes.js        /api/muse/*
ui/                     the chat page (own dark theme, nothing shared with the tool)
```

**Swapping in a real model later:** `scripted.js` is a generator (`yield {tool, args}`, then `return {text}`). A model-backed brain would keep the same contract. That swap has not been done.
