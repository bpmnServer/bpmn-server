# The short loop: a host on this checkout

To change OWF while an application runs on it, do not pack and install. From the checkout:

```
npm run dev:host -- ../owf-integration-demo/hr.net/owf-app2
```

It rebuilds `bpmn-server` and `bpmn-web` as you save (`tsc --watch`), and runs the host (a folder with `index.ts` and its own `.env`) with `tsx watch`, with `bpmn-server`, `bpmn-web`, `bpmn-client` and `bpmn-mcp` resolved to this checkout's `packages/` by `scripts/dev-host-loader.mjs`. A change to a package restarts the host; a change to a page (`views/`) shows on reload. Nothing is copied, linked or installed in the host, so the host's `node_modules` is not touched.

The packed install (`init --local`) is for testing the install itself, once, at the end. The host's own port is its `PORT`, so a second one runs beside the first with `PORT=3399`.
