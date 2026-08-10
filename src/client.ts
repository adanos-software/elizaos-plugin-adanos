import { AdanosClient } from "finance-sentiment";

export type AssetType = "stock" | "crypto";
export type SentimentOperation = "asset" | "trending" | "compare" | "market";
export type StockSource = "reddit" | "x" | "news" | "polymarket";

export interface SentimentQuery {
	operation: SentimentOperation;
	assetType: AssetType;
	source: StockSource;
	symbol?: string;
	symbols?: string[];
	from?: string;
	to?: string;
	limit?: number;
}

export interface SentimentClient {
	execute(query: SentimentQuery): Promise<unknown>;
}

export type SentimentClientFactory = (apiKey: string) => SentimentClient;

function period(query: SentimentQuery): { from?: string; to?: string } {
	return { from: query.from, to: query.to };
}

function stockNamespace(client: AdanosClient, source: StockSource) {
	switch (source) {
		case "reddit":
			return client.reddit;
		case "x":
			return client.x;
		case "news":
			return client.news;
		case "polymarket":
			return client.polymarket;
	}
}

export class AdanosSentimentClient implements SentimentClient {
	readonly #client: AdanosClient;

	constructor(apiKey: string) {
		this.#client = new AdanosClient({ apiKey });
	}

	async execute(query: SentimentQuery): Promise<unknown> {
		const window = period(query);
		if (query.assetType === "crypto") {
			switch (query.operation) {
				case "asset":
					return this.#client.crypto.token(requiredSymbol(query), window);
				case "trending":
					return this.#client.crypto.trending({
						...window,
						limit: query.limit,
					});
				case "compare":
					return this.#client.crypto.compare(requiredSymbols(query), window);
				case "market":
					return this.#client.crypto.marketSentiment(window);
			}
		}

		const namespace = stockNamespace(this.#client, query.source);
		switch (query.operation) {
			case "asset":
				return namespace.stock(requiredSymbol(query), window);
			case "trending":
				return namespace.trending({ ...window, limit: query.limit });
			case "compare":
				return namespace.compare(requiredSymbols(query), window);
			case "market":
				return namespace.marketSentiment(window);
		}
	}
}

function requiredSymbol(query: SentimentQuery): string {
	if (!query.symbol) throw new Error("symbol is required for asset sentiment");
	return query.symbol;
}

function requiredSymbols(query: SentimentQuery): string[] {
	if (!query.symbols || query.symbols.length < 2) {
		throw new Error("at least two symbols are required for comparison");
	}
	return query.symbols;
}

export const createSentimentClient: SentimentClientFactory = (apiKey) =>
	new AdanosSentimentClient(apiKey);
