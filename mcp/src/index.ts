#!/usr/bin/env node
/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 *
 * Dental Production MCP Server — deterministic production tooling for
 * Antigravity's dental-production-suite plugin.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SERVER_NAME, SERVER_VERSION } from "./constants.js";
import { registerCorpusTools } from "./tools/registerCorpusTools.js";
import { registerProjectCardTools } from "./tools/registerProjectCardTools.js";
import { registerQcTools } from "./tools/registerQcTools.js";
import { registerTimecodeTools } from "./tools/registerTimecodeTools.js";
import { registerTranscriptTools } from "./tools/registerTranscriptTools.js";

export function createDentalProductionServer(): McpServer {
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  registerTranscriptTools(server);
  registerTimecodeTools(server);
  registerCorpusTools(server);
  registerProjectCardTools(server);
  registerQcTools(server);

  return server;
}

async function runStdio(): Promise<void> {
  const server = createDentalProductionServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`${SERVER_NAME} v${SERVER_VERSION} running via stdio`);
}

// Run automatically when executed as the CLI entrypoint (CJS bundle or ESM)
const isDirectExecution =
  typeof require !== "undefined"
    ? require.main === module
    : process.argv[1]?.endsWith("index.js") ||
      process.argv[1]?.endsWith("index.ts") ||
      process.argv[1]?.endsWith("bundle.cjs");

if (isDirectExecution) {
  runStdio().catch((error) => {
    console.error("Fatal MCP server error:", error);
    process.exit(1);
  });
}
