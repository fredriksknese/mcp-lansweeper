#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { LansweeperClient } from "./lansweeper-client.js";
import { registerAssetTools } from "./tools/assets.js";
import { registerSoftwareTools } from "./tools/software.js";
import { registerUserTools } from "./tools/users.js";
import { registerReportTools } from "./tools/reports.js";

function getConfig() {
  const applicationId = process.env.LANSWEEPER_APPLICATION_ID;

  if (!applicationId) {
    console.error(
      "Missing required environment variable: LANSWEEPER_APPLICATION_ID",
    );
    process.exit(1);
  }

  return {
    applicationId,
    siteId: process.env.LANSWEEPER_SITE_ID,
  };
}

async function main() {
  const config = getConfig();
  const client = new LansweeperClient(config);

  const server = new McpServer({
    name: "lansweeper",
    version: "1.0.0",
  });

  registerAssetTools(server, client);
  registerSoftwareTools(server, client);
  registerUserTools(server, client);
  registerReportTools(server, client);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error("Lansweeper MCP server running");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
