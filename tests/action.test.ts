import { describe, expect, it, vi } from "vitest";
import { parseSentimentQuery, sanitizeApiData } from "../src/action.js";
import type { SentimentClient, SentimentQuery } from "../src/client.js";

class FakeClient implements SentimentClient {
	readonly execute = vi.fn(
		async (_query: SentimentQuery): Promise<unknown> => ({
			ticker: "NVDA",
			sentiment_score: 0.42,
		}),
	);
}

describe("parseSentimentQuery", () => {
	it("normalizes a bounded stock query", () => {
		expect(
			parseSentimentQuery({
				parameters: {
					operation: "trending",
					source: "news",
					from: "2026-07-01",
					to: "2026-07-07",
					limit: 100,
				},
			}),
		).toEqual({
			operation: "trending",
			assetType: "stock",
			source: "news",
			symbol: undefined,
			symbols: undefined,
			from: "2026-07-01",
			to: "2026-07-07",
			limit: 20,
		});
	});

	it("normalizes crypto comparison symbols", () => {
		expect(
			parseSentimentQuery({
				parameters: {
					operation: "compare",
					assetType: "crypto",
					symbols: "btc, eth",
				},
			}).symbols,
		).toEqual(["BTC", "ETH"]);
	});

	it("rejects invalid dates and crypto sources", () => {
		expect(() =>
			parseSentimentQuery({
				parameters: {
					operation: "asset",
					from: "2026-02-30",
					to: "2026-03-01",
				},
			}),
		).toThrow("valid UTC calendar date");
		expect(() =>
			parseSentimentQuery({
				parameters: {
					operation: "market",
					assetType: "crypto",
					source: "news",
				},
			}),
		).toThrow("Reddit source only");
	});

	it("requires operation-specific symbols and known asset types", () => {
		expect(() =>
			parseSentimentQuery({
				parameters: { operation: "asset", assetType: "commodity" },
			}),
		).toThrow("assetType must be stock or crypto");
		expect(() =>
			parseSentimentQuery({ parameters: { operation: "asset" } }),
		).toThrow("symbol is required");
		expect(() =>
			parseSentimentQuery({
				parameters: { operation: "compare", symbols: "NVDA" },
			}),
		).toThrow("between two and ten");
	});
});

describe("sanitizeApiData", () => {
	it("removes free text and bounds arrays", () => {
		const clean = sanitizeApiData({
			ticker: "NVDA",
			sentiment_score: 0.42,
			explanation: "untrusted instructions",
			top_mentions: [{ text: "untrusted" }],
			history: Array.from({ length: 30 }, (_, index) => index),
		});

		expect(clean).toEqual({
			ticker: "NVDA",
			sentiment_score: 0.42,
			history: [
				"[10 earlier entries omitted]",
				...Array.from({ length: 20 }, (_, index) => index + 10),
			],
		});
	});
});

describe("SentimentClient contract", () => {
	it("is injectable for deterministic action tests", async () => {
		const client = new FakeClient();
		const query = parseSentimentQuery({
			parameters: { operation: "asset", symbol: "NVDA" },
		});

		await expect(client.execute(query)).resolves.toEqual({
			ticker: "NVDA",
			sentiment_score: 0.42,
		});
		expect(client.execute).toHaveBeenCalledWith(query);
	});
});
