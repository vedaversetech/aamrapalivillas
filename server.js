#!/usr/bin/env node
/**
 * Startup file for hosts that ask for one (Hostinger's Node.js panel does).
 *
 * It simply boots the production Next.js server on the port the host assigns
 * and listens on 0.0.0.0 so the reverse proxy can reach it. Run `npm run build`
 * first — this file never builds.
 *
 *   PORT=3000 node server.js
 */
const { createServer } = require("node:http");
const next = require("next");

const port = Number(process.env.PORT || 3000);
const hostname = process.env.HOSTNAME || "0.0.0.0";

process.env.NODE_ENV = process.env.NODE_ENV || "production";

const app = next({ dev: false, hostname, port });
const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    createServer((req, res) => handle(req, res)).listen(port, hostname, () => {
      console.log(`> Aamrapali portal ready on http://${hostname}:${port}`);
    });
  })
  .catch((error) => {
    console.error("Failed to start the portal:", error);
    process.exit(1);
  });
