export interface LansweeperConfig {
  applicationId: string;
  siteId?: string;
}

export interface GraphQLResponse<T> {
  data?: T;
  errors?: Array<{ message: string; locations?: unknown; path?: unknown }>;
}

export class LansweeperClient {
  private readonly endpoint = "https://api.lansweeper.com/api/v2/graphql";
  private authHeader: string;

  constructor(private config: LansweeperConfig) {
    this.authHeader = `Token ${config.applicationId}`;
  }

  async query<T>(
    query: string,
    variables?: Record<string, unknown>,
  ): Promise<T> {
    const body: Record<string, unknown> = { query };
    if (variables) {
      body.variables = variables;
    }

    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        Authorization: this.authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Lansweeper API error (${response.status}): ${errorText}`,
      );
    }

    const result = (await response.json()) as GraphQLResponse<T>;

    if (result.errors && result.errors.length > 0) {
      const messages = result.errors.map((e) => e.message).join("; ");
      throw new Error(`Lansweeper GraphQL error: ${messages}`);
    }

    if (result.data === undefined) {
      throw new Error("Lansweeper API returned no data");
    }

    return result.data;
  }

  getSiteId(): string | undefined {
    return this.config.siteId;
  }
}
