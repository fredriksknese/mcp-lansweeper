import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { LansweeperClient } from "../lansweeper-client.js";

function toolResult(text: string, isError = false) {
  return { content: [{ type: "text" as const, text }], isError };
}

export function registerSoftwareTools(
  server: McpServer,
  client: LansweeperClient,
) {
  // ── List Software ───────────────────────────────────────────────────
  server.tool(
    "list_software",
    "List installed software discovered across all assets in Lansweeper. Filter by software name to find specific applications.",
    {
      software_name: z
        .string()
        .optional()
        .describe(
          "Filter by software name (partial match, e.g., 'Chrome', 'Microsoft Office')",
        ),
      publisher: z
        .string()
        .optional()
        .describe("Filter by software publisher/vendor name"),
      page: z
        .number()
        .optional()
        .default(1)
        .describe("Page number for pagination (1-based)"),
      limit: z
        .number()
        .optional()
        .default(50)
        .describe("Number of results per page"),
      site_id: z
        .string()
        .optional()
        .describe(
          "Site ID to query (overrides LANSWEEPER_SITE_ID environment variable)",
        ),
    },
    async ({ software_name, publisher, page, limit, site_id }) => {
      const siteId = site_id || client.getSiteId();

      const filters: Record<string, unknown>[] = [];
      if (software_name)
        filters.push({ name: { op: "like", value: software_name } });
      if (publisher)
        filters.push({ publisher: { op: "like", value: publisher } });

      const filter =
        filters.length > 1
          ? { conjunction: "and", filters }
          : filters.length === 1
            ? filters[0]
            : undefined;

      const variables: Record<string, unknown> = {
        pagination: { page, limit },
      };
      if (filter) variables.filter = filter;
      if (siteId) variables.siteId = siteId;

      const query = siteId
        ? `query ListSoftware($siteId: ID!, $pagination: PaginationInput, $filter: SoftwareFilter) {
            site(id: $siteId) {
              softwareResources(pagination: $pagination, filters: $filter) {
                total
                pagination { page limit total }
                items {
                  name
                  version
                  publisher
                  installDate
                  assetCount
                }
              }
            }
          }`
        : `query ListSoftware($pagination: PaginationInput, $filter: SoftwareFilter) {
            softwareResources(pagination: $pagination, filters: $filter) {
              total
              pagination { page limit total }
              items {
                name
                version
                publisher
                installDate
                assetCount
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
                site: { softwareResources: unknown };
              }
            ).site.softwareResources
          : (data as { softwareResources: unknown }).softwareResources;
        return toolResult(JSON.stringify(result, null, 2));
      } catch (error) {
        return toolResult(`Error listing software: ${error}`, true);
      }
    },
  );

  // ── Get Asset Software ──────────────────────────────────────────────
  server.tool(
    "get_asset_software",
    "Get all software installed on a specific asset identified by its asset ID.",
    {
      asset_id: z
        .string()
        .describe("The unique asset ID to retrieve software for"),
      software_name: z
        .string()
        .optional()
        .describe("Filter by software name (partial match)"),
      page: z
        .number()
        .optional()
        .default(1)
        .describe("Page number for pagination"),
      limit: z
        .number()
        .optional()
        .default(100)
        .describe("Number of results per page"),
      site_id: z
        .string()
        .optional()
        .describe(
          "Site ID to query (overrides LANSWEEPER_SITE_ID environment variable)",
        ),
    },
    async ({ asset_id, software_name, page, limit, site_id }) => {
      const siteId = site_id || client.getSiteId();

      const filters: Record<string, unknown>[] = [];
      if (software_name)
        filters.push({ name: { op: "like", value: software_name } });

      const filter =
        filters.length > 0 ? filters[0] : undefined;

      const variables: Record<string, unknown> = {
        assetId: asset_id,
        pagination: { page, limit },
      };
      if (filter) variables.filter = filter;
      if (siteId) variables.siteId = siteId;

      const query = siteId
        ? `query GetAssetSoftware($siteId: ID!, $assetId: ID!, $pagination: PaginationInput, $filter: SoftwareFilter) {
            site(id: $siteId) {
              asset(id: $assetId) {
                id
                name
                softwarePackages(pagination: $pagination, filters: $filter) {
                  total
                  pagination { page limit total }
                  items {
                    name
                    version
                    publisher
                    installDate
                    installLocation
                  }
                }
              }
            }
          }`
        : `query GetAssetSoftware($assetId: ID!, $pagination: PaginationInput, $filter: SoftwareFilter) {
            asset(id: $assetId) {
              id
              name
              softwarePackages(pagination: $pagination, filters: $filter) {
                total
                pagination { page limit total }
                items {
                  name
                  version
                  publisher
                  installDate
                  installLocation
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
          ? (data as { site: { asset: unknown } }).site.asset
          : (data as { asset: unknown }).asset;
        return toolResult(JSON.stringify(result, null, 2));
      } catch (error) {
        return toolResult(
          `Error fetching asset software: ${error}`,
          true,
        );
      }
    },
  );
}
