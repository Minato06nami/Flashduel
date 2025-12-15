/**
 * Linera Web Client Adapter for FlashDuel
 * Singleton pattern for managing Linera wallet and application connections
 */

export interface LineraProvider {
  client: any;
  wallet: any;
  faucet: any;
  chainId: string;
  address: string;
}

export class LineraAdapter {
  private static instance: LineraAdapter | null = null;
  private provider: LineraProvider | null = null;
  private applications: Map<string, any> = new Map();
  private wasmInitPromise: Promise<unknown> | null = null;
  private connectPromise: Promise<LineraProvider> | null = null;

  private constructor() {}

  static getInstance(): LineraAdapter {
    if (!LineraAdapter.instance) {
      LineraAdapter.instance = new LineraAdapter();
    }
    return LineraAdapter.instance;
  }

  isConnected(): boolean {
    return this.provider !== null;
  }

  getProvider(): LineraProvider | null {
    return this.provider;
  }

  async connect(faucetUrl: string): Promise<LineraProvider> {
    // Return existing provider if connected
    if (this.provider) {
      return this.provider;
    }

    // Return existing connection promise if in progress
    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.connectPromise = this.doConnect(faucetUrl);

    try {
      const provider = await this.connectPromise;
      return provider;
    } finally {
      this.connectPromise = null;
    }
  }

  private async doConnect(faucetUrl: string): Promise<LineraProvider> {
    try {
      // Dynamic import of @linera/client
      const lineraModule = await import('@linera/client');
      const { default: initLinera, Faucet, Client } = lineraModule;

      // Initialize WASM (only once)
      if (!this.wasmInitPromise) {
        this.wasmInitPromise = initLinera();
      }
      await this.wasmInitPromise;

      // Create wallet via faucet
      const faucet = new Faucet(faucetUrl);
      const wallet = await faucet.createWallet();

      // Claim a chain (type assertion for @linera/client API)
      const chainId = await (faucet.claimChain as any)(wallet);

      // Create client (type assertion for @linera/client API)
      const client = new (Client as any)(wallet);

      this.provider = {
        client,
        wallet,
        faucet,
        chainId,
        address: chainId,
      };

      console.log('[LineraAdapter] Connected successfully', { chainId });
      return this.provider;
    } catch (error) {
      console.error('[LineraAdapter] Connection failed:', error);
      throw error;
    }
  }

  async getApplication(appId: string): Promise<any> {
    if (!this.provider) {
      throw new Error('Not connected. Call connect() first.');
    }

    // Return cached application if available
    if (this.applications.has(appId)) {
      return this.applications.get(appId);
    }

    // Get application from client
    const app = await this.provider.client.application(appId);
    this.applications.set(appId, app);
    return app;
  }

  async query<T = any>(appId: string, query: string): Promise<T> {
    const app = await this.getApplication(appId);
    const result = await app.query(query);
    return JSON.parse(result) as T;
  }

  async mutate(appId: string, mutation: string): Promise<any> {
    const app = await this.getApplication(appId);
    return app.query(mutation);
  }

  disconnect(): void {
    this.provider = null;
    this.applications.clear();
    console.log('[LineraAdapter] Disconnected');
  }
}

export const lineraAdapter = LineraAdapter.getInstance();
