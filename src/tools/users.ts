import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { LansweeperClient } from "../lansweeper-client.js";

function toolResult(text: string, isError = false) {
  return { content: [{ type: "text" as const, text }], isError };
}

export function registerUserTools(
  server: McpServer,
  client: LansweeperClient,
) {
  // ── List Users ──────────────────────────────────────────────────────
  server.tool(
    "list_users",
    "List user accounts discovered by Lansweeper across scanned assets. Returns user names, domains, and associated assets.",
    {
      username: z
        .string()
        .optional()
        .describe("Filter by username (partial match)"),
      domain: z
        .string()
        .optional()
        .describe("Filter by domain name"),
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
    async ({ username, domain, page, limit, site_id }) => {
      const siteId = site_id || client.getSiteId();

      const filters: Record<string, unknown>[] = [];
      if (username)
        filters.push({ username: { op: "like", value: username } });
      if (domain) filters.push({ domain: { op: "like", value: domain } });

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
        ? `query ListUsers($siteId: ID!, $pagination: PaginationInput, $filter: UserFilter) {
            site(id: $siteId) {
              userResources(pagination: $pagination, filters: $filter) {
                total
                pagination { page limit total }
                items {
                  id
                  username
                  domain
                  fullName
                  email
                  lastSeen
                  assetCount
                  enabled
                }
              }
            }
          }`
        : `query ListUsers($pagination: PaginationInput, $filter: UserFilter) {
            userResources(pagination: $pagination, filters: $filter) {
              total
              pagination { page limit total }
              items {
                id
                username
                domain
                fullName
                email
                lastSeen
                assetCount
                enabled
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
                site: { userResources: unknown };
              }
            ).site.userResources
          : (data as { userResources: unknown }).userResources;
        return toolResult(JSON.stringify(result, null, 2));
      } catch (error) {
        return toolResult(`Error listing users: ${error}`, true);
      }
    },
  );

  // ── Get User ────────────────────────────────────────────────────────
  server.tool(
    "get_user",
    "Get details of a specific user account discovered by Lansweeper, including associated assets.",
    {
      user_id: z
        .string()
        .describe("The unique user ID from Lansweeper"),
      site_id: z
        .string()
        .optional()
        .describe(
          "Site ID to query (overrides LANSWEEPER_SITE_ID environment variable)",
        ),
    },
    async ({ user_id, site_id }) => {
      const siteId = site_id || client.getSiteId();

      const variables: Record<string, unknown> = { userId: user_id };
      if (siteId) variables.siteId = siteId;

      const query = siteId
        ? `query GetUser($siteId: ID!, $userId: ID!) {
            site(id: $siteId) {
              user(id: $userId) {
                id
                username
                domain
                fullName
                email
                lastSeen
                enabled
                description
                assets {
                  id
                  name
                  assetTypeName
                  ipAddress
                  lastSeen
                }
              }
            }
          }`
        : `query GetUser($userId: ID!) {
            user(id: $userId) {
              id
              username
              domain
              fullName
              email
              lastSeen
              enabled
              description
              assets {
                id
                name
                assetTypeName
                ipAddress
                lastSeen
              }
            }
          }`;

      try {
        const data = await client.query<Record<string, unknown>>(
          query,
          variables,
        );
        const result = siteId
          ? (data as { site: { user: unknown } }).site.user
          : (data as { user: unknown }).user;
        return toolResult(JSON.stringify(result, null, 2));
      } catch (error) {
        return toolResult(`Error fetching user: ${error}`, true);
      }
    },
  );
}
