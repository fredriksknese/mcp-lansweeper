import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { LansweeperClient } from "../lansweeper-client.js";

function toolResult(text: string, isError = false) {
  return { content: [{ type: "text" as const, text }], isError };
}

export function registerReportTools(
  server: McpServer,
  client: LansweeperClient,
) {
  // ── List Asset Types ────────────────────────────────────────────────
  server.tool(
    "list_asset_types",
    "List all asset type categories with their asset counts in Lansweeper. Provides an overview of the types of devices in the environment.",
    {
      site_id: z
        .string()
        .optional()
        .describe(
          "Site ID to query (overrides LANSWEEPER_SITE_ID environment variable)",
        ),
    },
    async ({ site_id }) => {
      const siteId = site_id || client.getSiteId();

      const variables: Record<string, unknown> = {};
      if (siteId) variables.siteId = siteId;

      const query = siteId
        ? `query ListAssetTypes($siteId: ID!) {
            site(id: $siteId) {
              assetTypeGroups {
                name
                count
                assetTypes {
                  name
                  count
                }
              }
            }
          }`
        : `query ListAssetTypes {
            assetTypeGroups {
              name
              count
              assetTypes {
                name
                count
              }
            }
          }`;

      try {
        const data = await client.query<Record<string, unknown>>(
          query,
          Object.keys(variables).length > 0 ? variables : undefined,
        );
        const result = siteId
          ? (
              data as {
                site: { assetTypeGroups: unknown };
              }
            ).site.assetTypeGroups
          : (data as { assetTypeGroups: unknown }).assetTypeGroups;
        return toolResult(JSON.stringify(result, null, 2));
      } catch (error) {
        return toolResult(`Error fetching asset types: ${error}`, true);
      }
    },
  );

  // ── Get Scan Summary ────────────────────────────────────────────────
  server.tool(
    "get_scan_summary",
    "Get an overview of the Lansweeper scanning status including total asset counts, recently scanned assets, and asset breakdown by type.",
    {
      site_id: z
        .string()
        .optional()
        .describe(
          "Site ID to query (overrides LANSWEEPER_SITE_ID environment variable)",
        ),
    },
    async ({ site_id }) => {
      const siteId = site_id || client.getSiteId();

      const variables: Record<string, unknown> = {};
      if (siteId) variables.siteId = siteId;

      const query = siteId
        ? `query GetScanSummary($siteId: ID!) {
            site(id: $siteId) {
              id
              name
              assetResources(pagination: { page: 1, limit: 1 }) {
                total
              }
              assetTypeGroups {
                name
                count
                assetTypes {
                  name
                  count
                }
              }
              scanners {
                id
                name
                enabled
                lastScanDate
                assetCount
              }
            }
          }`
        : `query GetScanSummary {
            me {
              sites {
                id
                name
                assetResources(pagination: { page: 1, limit: 1 }) {
                  total
                }
                assetTypeGroups {
                  name
                  count
                  assetTypes {
                    name
                    count
                  }
                }
                scanners {
                  id
                  name
                  enabled
                  lastScanDate
                  assetCount
                }
              }
            }
          }`;

      try {
        const data = await client.query<Record<string, unknown>>(
          query,
          Object.keys(variables).length > 0 ? variables : undefined,
        );
        const result = siteId
          ? (data as { site: unknown }).site
          : (data as { me: unknown }).me;
        return toolResult(JSON.stringify(result, null, 2));
      } catch (error) {
        return toolResult(`Error fetching scan summary: ${error}`, true);
      }
    },
  );

  // ── List Sites ──────────────────────────────────────────────────────
  server.tool(
    "list_sites",
    "List all Lansweeper sites accessible with the configured application ID. Use the site IDs with other tools to query site-specific data.",
    {},
    async () => {
      const query = `query ListSites {
        me {
          sites {
            id
            name
            timezone
            assetResources(pagination: { page: 1, limit: 1 }) {
              total
            }
          }
        }
      }`;

      try {
        const data = await client.query<{ me: { sites: unknown } }>(
          query,
        );
        return toolResult(JSON.stringify(data.me.sites, null, 2));
      } catch (error) {
        return toolResult(`Error listing sites: ${error}`, true);
      }
    },
  );

  // ── Get Recently Scanned Assets ─────────────────────────────────────
  server.tool(
    "get_recently_scanned_assets",
    "Get assets that were most recently scanned or updated by Lansweeper.",
    {
      limit: z
        .number()
        .optional()
        .default(25)
        .describe("Number of recently scanned assets to return"),
      site_id: z
        .string()
        .optional()
        .describe(
          "Site ID to query (overrides LANSWEEPER_SITE_ID environment variable)",
        ),
    },
    async ({ limit, site_id }) => {
      const siteId = site_id || client.getSiteId();

      const variables: Record<string, unknown> = {
        pagination: { page: 1, limit },
        sort: [{ field: "lastSeen", order: "desc" }],
      };
      if (siteId) variables.siteId = siteId;

      const query = siteId
        ? `query GetRecentlyScannedAssets($siteId: ID!, $pagination: PaginationInput, $sort: [AssetSort]) {
            site(id: $siteId) {
              assetResources(pagination: $pagination, sort: $sort) {
                total
                items {
                  id
                  name
                  assetTypeName
                  ipAddress
                  lastSeen
                  userName
                  operatingSystem {
                    name
                    version
                  }
                }
              }
            }
          }`
        : `query GetRecentlyScannedAssets($pagination: PaginationInput, $sort: [AssetSort]) {
            assetResources(pagination: $pagination, sort: $sort) {
              total
              items {
                id
                name
                assetTypeName
                ipAddress
                lastSeen
                userName
                operatingSystem {
                  name
                  version
                }
              }
            }
          }`;

      try {
        const data = await client.query<Record<string, unknown>>(
          query,
          variables,
        );
        const result = siteId
          ? (
              data as {
                site: { assetResources: unknown };
              }
            ).site.assetResources
          : (data as { assetResources: unknown }).assetResources;
        return toolResult(JSON.stringify(result, null, 2));
      } catch (error) {
        return toolResult(
          `Error fetching recently scanned assets: ${error}`,
          true,
        );
      }
    },
  );
}
