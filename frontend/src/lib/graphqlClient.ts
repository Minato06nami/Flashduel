/**
 * Production-ready GraphQL Client for Linera
 *
 * This client replaces graphql-request which has parsing incompatibilities
 * with Linera's GraphQL response format. Uses native fetch API for direct
 * control over request/response handling.
 */

/**
 * GraphQL error object returned by the server
 */
export interface GraphQLError {
  message: string;
  locations?: Array<{ line: number; column: number }>;
  path?: Array<string | number>;
  extensions?: Record<string, unknown>;
}

/**
 * Standard GraphQL response structure
 */
export interface GraphQLResponse<T> {
  data?: T;
  errors?: GraphQLError[];
}

/**
 * Custom error class for GraphQL operations
 */
export class GraphQLRequestError extends Error {
  public errors?: GraphQLError[];
  public response?: Response;

  constructor(
    message: string,
    errors?: GraphQLError[],
    response?: Response
  ) {
    super(message);
    this.name = 'GraphQLRequestError';
    this.errors = errors;
    this.response = response;
  }
}

/**
 * Executes a GraphQL query or mutation against a Linera endpoint
 *
 * @template T - The expected shape of the response data
 * @param endpoint - The GraphQL endpoint URL
 * @param query - The GraphQL query or mutation string
 * @param variables - Optional variables for the query
 * @returns Promise resolving to the typed response data
 * @throws {GraphQLRequestError} If the request fails or returns errors
 *
 * @example
 * ```typescript
 * interface BattlesData {
 *   battles: Battle[];
 * }
 *
 * const data = await fetchGraphQL<BattlesData>(
 *   'http://localhost:8080/graphql',
 *   'query { battles { id status } }'
 * );
 * console.log(data.battles);
 * ```
 */
export async function fetchGraphQL<T = unknown>(
  endpoint: string,
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  // Validate inputs
  if (!endpoint || typeof endpoint !== 'string') {
    throw new GraphQLRequestError('Invalid endpoint: must be a non-empty string');
  }

  if (!query || typeof query !== 'string') {
    throw new GraphQLRequestError('Invalid query: must be a non-empty string');
  }

  let response: Response;

  try {
    // Execute HTTP POST request
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        query,
        variables: variables || undefined,
      }),
    });
  } catch (error) {
    // Network errors, connection refused, etc.
    const message = error instanceof Error ? error.message : 'Network request failed';
    throw new GraphQLRequestError(
      `Failed to connect to GraphQL endpoint: ${message}`,
      undefined,
      undefined
    );
  }

  // Check HTTP status
  if (!response.ok) {
    throw new GraphQLRequestError(
      `HTTP ${response.status}: ${response.statusText}`,
      undefined,
      response
    );
  }

  let json: GraphQLResponse<T>;

  try {
    // Parse JSON response
    json = await response.json();
  } catch (error) {
    // Invalid JSON in response body
    const message = error instanceof Error ? error.message : 'Invalid JSON';
    throw new GraphQLRequestError(
      `Failed to parse GraphQL response: ${message}`,
      undefined,
      response
    );
  }

  // Check for GraphQL errors
  if (json.errors && json.errors.length > 0) {
    const errorMessages = json.errors.map(e => e.message).join(', ');
    throw new GraphQLRequestError(
      `GraphQL errors: ${errorMessages}`,
      json.errors,
      response
    );
  }

  // Validate that we have data
  if (json.data === undefined || json.data === null) {
    throw new GraphQLRequestError(
      'GraphQL response missing data field',
      undefined,
      response
    );
  }

  return json.data;
}

/**
 * Type-safe wrapper for GraphQL requests with automatic retry
 *
 * @template T - The expected shape of the response data
 * @param endpoint - The GraphQL endpoint URL
 * @param query - The GraphQL query or mutation string
 * @param variables - Optional variables for the query
 * @param maxRetries - Maximum number of retry attempts (default: 0)
 * @param retryDelay - Delay between retries in milliseconds (default: 1000)
 * @returns Promise resolving to the typed response data
 */
export async function fetchGraphQLWithRetry<T = unknown>(
  endpoint: string,
  query: string,
  variables?: Record<string, unknown>,
  maxRetries: number = 0,
  retryDelay: number = 1000
): Promise<T> {
  let lastError: GraphQLRequestError | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fetchGraphQL<T>(endpoint, query, variables);
    } catch (error) {
      lastError = error instanceof GraphQLRequestError
        ? error
        : new GraphQLRequestError(
            error instanceof Error ? error.message : 'Unknown error'
          );

      // Don't retry on GraphQL errors (only network/HTTP errors)
      if (lastError.errors && lastError.errors.length > 0) {
        throw lastError;
      }

      // Don't retry on client errors (4xx)
      if (lastError.response && lastError.response.status >= 400 && lastError.response.status < 500) {
        throw lastError;
      }

      // If we have retries left, wait and try again
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, retryDelay));
        continue;
      }

      // No retries left
      throw lastError;
    }
  }

  // Should never reach here, but TypeScript needs this
  throw lastError || new GraphQLRequestError('Request failed');
}
