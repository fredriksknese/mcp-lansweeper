import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { LansweeperClient } from "../lansweeper-client.js";

function toolResult(text: string, isError = false) {
  return { content: [{ type: "text" as const, text }], isError };
}

const ASSET_FIELDS = `
  id
  name
  assetTypeName
  ipAddress
  mac
  lastSeen
  userName
  operatingSystem {
    name
    version
  }
`;

const ASSET_DETAIL_FIELDS = `
  id
  name
  assetTypeName
  ipAddress
  mac
  lastSeen
  lastChanged
  userName
  operatingSystem {
    name
    version
    servicePackVersion
    architecture
  }
  serialNumber
  manufacturer
  model
  memory
  totalDiskspace
  fqdn
  description
`;

export function registerAssetTools(
  server: McpServer,
  client: LansweeperClient,
) {
  // ── List Assets ─────────────────────────────────────────────────────
  server.tool(
    "list_assets",
    "List IT assets from Lansweeper with pagination. Optionally filter by asset name or type.",
    {
      page: z
        .number()
        .optional()
        .default(1)
        .describe("Page number for pagination (1-based)"),
      limit: z
        .number()
        .optional()
        .default(20)
        .describe("Number of assets per page (max 500)"),
      name: z
        .string()
        .optional()
        .describe("Filter assets by name (partial match)"),
      asset_type: z
        .string()
        .optional()
        .describe(
          "Filter by asset type name (e.g., Windows, Linux, Network Device)",
        ),
      site_id: z
        .string()
        .optional()
        .describe(
          "Site ID to query (overrides LANSWEEPER_SITE_ID environment variable)",
        ),
    },
    async ({ page, limit, name, asset_type, site_id }) => {
      const siteId = site_id || client.getSiteId();

      const filter: Record<string, unknown> = {};
      if (name) filter.name = { op: "like", value: name };
      if (asset_type) filter.assetTypeName = { op: "eq", value: asset_type };

      const variables: Record<string, unknown> = {
        pagination: { page, limit },
      };
      if (Object.keys(filter).length > 0) variables.filter = filter;
      if (siteId) variables.siteId = siteId;

      const query = siteId
        ? `query ListAssets($siteId: ID!, $pagination: PaginationInput, $filter: AssetFilter) {
            site(id: $siteId) {
              assetResources(pagination: $pagination, filters: $filter) {
                total
                pagination { page limit total }
                items {${ASSET_FIELDS}}
              }
            }
          }`
        : `query ListAssets($pagination: PaginationInput, $filter: AssetFilter) {
            assetResources(pagination: $pagination, filters: $filter) {
              total
              pagination { page limit total }
              items {${ASSET_FIELDS}}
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
        return toolResult(`Error listing assets: ${error}`, true);
      }
    },
  );

  // ── Get Asset ───────────────────────────────────────────────────────
  server.tool(
    "get_asset",
    "Get detailed information about a specific asset by its ID.",
    {
      asset_id: z
        .string()
        .describe("The unique asset ID from Lansweeper"),
      site_id: z
        .string()
        .optional()
        .describe(
          "Site ID to query (overrides LANSWEEPER_SITE_ID environment variable)",
        ),
    },
    async ({ asset_id, site_id }) => {
      const siteId = site_id || client.getSiteId();

      const variables: Record<string, unknown> = { assetId: asset_id };
      if (siteId) variables.siteId = siteId;

      const query = siteId
        ? `query GetAsset($siteId: ID!, $assetId: ID!) {
            site(id: $siteId) {
              asset(id: $assetId) {${ASSET_DETAIL_FIELDS}}
            }
          }`
        : `query GetAsset($assetId: ID!) {
            asset(id: $assetId) {${ASSET_DETAIL_FIELDS}}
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
        return toolResult(`Error fetching asset: ${error}`, true);
      }
    },
  );

  // ── Search Assets ───────────────────────────────────────────────────
  server.tool(
    "search_assets",
    "Search for assets across Lansweeper by name, IP address, MAC address, or operating system.",
    {
      name: z
        .string()
        .optional()
        .describe("Search by asset name (partial match)"),
      ip_address: z
        .string()
        .optional()
        .describe("Search by IP address (exact or partial match)"),
      mac: z
        .string()
        .optional()
        .describe(
          "Search by MAC address (e.g., 00:11:22:33:44:55)",
        ),
      os_name: z
        .string()
        .optional()
        .describe(
          "Filter by operating system name (e.g., Windows 10, Ubuntu)",
        ),
      asset_type: z
        .string()
        .optional()
        .describe("Filter by asset type (e.g., Windows, Linux, VMware)"),
      limit: z
        .number()
        .optional()
        .default(50)
        .describe("Maximum number of results to return"),
      site_id: z
        .string()
        .optional()
        .describe(
          "Site ID to query (overrides LANSWEEPER_SITE_ID environment variable)",
        ),
    },
    async ({ name, ip_address, mac, os_name, asset_type, limit, site_id }) => {
      const siteId = site_id || client.getSiteId();

      const filters: Record<string, unknown>[] = [];
      if (name) filters.push({ name: { op: "like", value: name } });
      if (ip_address)
        filters.push({ ipAddress: { op: "like", value: ip_address } });
      if (mac) filters.push({ mac: { op: "like", value: mac } });
      if (os_name)
        filters.push({
          operatingSystem: { name: { op: "like", value: os_name } },
        });
      if (asset_type)
        filters.push({ assetTypeName: { op: "eq", value: asset_type } });

      const filter =
        filters.length > 1
          ? { conjunction: "and", filters }
          : filters.length === 1
            ? filters[0]
            : undefined;

      const variables: Record<string, unknown> = {
        pagination: { page: 1, limit },
      };
      if (filter) variables.filter = filter;
      if (siteId) variables.siteId = siteId;

      const query = siteId
        ? `query SearchAssets($siteId: ID!, $pagination: PaginationInput, $filter: AssetFilter) {
            site(id: $siteId) {
              assetResources(pagination: $pagination, filters: $filter) {
                total
                pagination { page limit total }
                items {${ASSET_FIELDS}}
              }
            }
          }`
        : `query SearchAssets($pagination: PaginationInput, $filter: AssetFilter) {
            assetResources(pagination: $pagination, filters: $filter) {
              total
              pagination { page limit total }
              items {${ASSET_FIELDS}}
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
        return toolResult(`Error searching assets: ${error}`, true);
      }
    },
  );
}
