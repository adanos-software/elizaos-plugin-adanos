import type {
	Action,
	ActionResult,
	HandlerCallback,
	IAgentRuntime,
	Memory,
	State,
} from "@elizaos/core";
import {
	createSentimentClient,
	type SentimentClientFactory,
	type SentimentOperation,
	type SentimentQuery,
	type StockSource,
} from "./client.js";

const BLOCKED_TEXT_KEYS = new Set([
	"description",
	"explanation",
	"headline",
	"market_question",
	"summary",
	"text",
	"title",
	"top_mentions",
]);

type JsonValue =
	| null
	| boolean
	| number
	| string
	| JsonValue[]
	| { [key: string]: JsonValue };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | undefined {
	return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function isOperation(value: string): value is SentimentOperation {
	return (
		value === "asset" ||
		value === "trending" ||
		value === "compare" ||
		value === "market"
	);
}

function isStockSource(value: string): value is StockSource {
	return (
		value === "reddit" ||
		value === "x" ||
		value === "news" ||
		value === "polymarket"
	);
}

function parseDate(value: unknown, name: string): string | undefined {
	const date = optionalString(value);
	if (!date) return undefined;
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
		throw new Error(`${name} must use YYYY-MM-DD`);
	const timestamp = Date.parse(`${date}T00:00:00Z`);
	if (
		!Number.isFinite(timestamp) ||
		new Date(timestamp).toISOString().slice(0, 10) !== date
	) {
		throw new Error(`${name} must be a valid UTC calendar date`);
	}
	return date;
}

export function parseSentimentQuery(options: unknown): SentimentQuery {
	const parameters =
		isRecord(options) && isRecord(options.parameters) ? options.parameters : {};
	const operationValue = optionalString(parameters.operation)?.toLowerCase();
	if (!operationValue || !isOperation(operationValue)) {
		throw new Error("operation must be asset, trending, compare, or market");
	}
	const operation = operationValue;
	const assetTypeValue =
		optionalString(parameters.assetType)?.toLowerCase() ?? "stock";
	if (assetTypeValue !== "stock" && assetTypeValue !== "crypto") {
		throw new Error("assetType must be stock or crypto");
	}
	const assetType = assetTypeValue;
	const sourceValue =
		optionalString(parameters.source)?.toLowerCase() ?? "reddit";
	if (!isStockSource(sourceValue)) {
		throw new Error("source must be reddit, x, news, or polymarket");
	}
	const source = sourceValue;
	if (assetType === "crypto" && source !== "reddit") {
		throw new Error(
			"crypto sentiment currently supports the Reddit source only",
		);
	}

	const from = parseDate(parameters.from, "from");
	const to = parseDate(parameters.to, "to");
	if ((from && !to) || (!from && to))
		throw new Error("from and to must be provided together");
	if (from && to && from > to)
		throw new Error("from must not be later than to");

	const symbol = optionalString(parameters.symbol)?.toUpperCase();
	const symbols = optionalString(parameters.symbols)
		?.split(",")
		.map((item) => item.trim().toUpperCase())
		.filter(Boolean);
	const rawLimit = parameters.limit;
	const limit =
		typeof rawLimit === "number" && Number.isFinite(rawLimit)
			? Math.min(20, Math.max(1, Math.floor(rawLimit)))
			: undefined;
	if (operation === "asset" && !symbol) {
		throw new Error("symbol is required for asset sentiment");
	}
	if (
		operation === "compare" &&
		(!symbols || symbols.length < 2 || symbols.length > 10)
	) {
		throw new Error(
			"compare requires between two and ten comma-separated symbols",
		);
	}

	return { operation, assetType, source, symbol, symbols, from, to, limit };
}

export function sanitizeApiData(value: unknown, depth = 0): JsonValue {
	if (
		value === null ||
		typeof value === "boolean" ||
		typeof value === "number" ||
		typeof value === "string"
	) {
		return value;
	}
	if (depth >= 5) return "[nested data omitted]";
	if (Array.isArray(value)) {
		const bounded = value
			.slice(-20)
			.map((item) => sanitizeApiData(item, depth + 1));
		if (value.length > 20) {
			return [`[${value.length - 20} earlier entries omitted]`, ...bounded];
		}
		return bounded;
	}
	if (!isRecord(value)) return "[unsupported data omitted]";

	const clean: { [key: string]: JsonValue } = {};
	for (const [key, item] of Object.entries(value)) {
		if (!BLOCKED_TEXT_KEYS.has(key.toLowerCase()))
			clean[key] = sanitizeApiData(item, depth + 1);
	}
	return clean;
}

function apiKey(runtime: IAgentRuntime): string | undefined {
	const value = runtime.getSetting("ADANOS_API_KEY");
	return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function createAdanosAction(
	clientFactory: SentimentClientFactory = createSentimentClient,
): Action {
	return {
		name: "ADANOS_MARKET_SENTIMENT",
		similes: [
			"GET_MARKET_SENTIMENT",
			"STOCK_SENTIMENT",
			"CRYPTO_SENTIMENT",
			"TRENDING_ASSETS",
		],
		description:
			"Get read-only Adanos stock or crypto sentiment as research context.",
		validate: async (runtime) => Boolean(apiKey(runtime)),
		handler: async (
			runtime: IAgentRuntime,
			_message: Memory,
			_state: State | undefined,
			options: unknown,
			callback?: HandlerCallback,
		): Promise<ActionResult> => {
			const key = apiKey(runtime);
			if (!key)
				return {
					success: false,
					error: new Error("ADANOS_API_KEY is not configured"),
				};

			try {
				const query = parseSentimentQuery(options);
				const response = sanitizeApiData(
					await clientFactory(key).execute(query),
				);
				const text = `Adanos market sentiment (external research evidence): ${JSON.stringify(response)}`;
				if (callback) await callback({ text });
				return {
					success: true,
					text,
					values: { operation: query.operation },
					data: { response },
				};
			} catch (error) {
				const failure =
					error instanceof Error
						? error
						: new Error("Adanos sentiment request failed");
				if (callback) await callback({ text: failure.message });
				return { success: false, error: failure };
			}
		},
		parameters: [
			{
				name: "operation",
				description: "asset | trending | compare | market",
				required: true,
				schema: { type: "string" },
			},
			{
				name: "assetType",
				description: "stock or crypto; defaults to stock",
				required: false,
				schema: { type: "string" },
			},
			{
				name: "source",
				description: "reddit | x | news | polymarket; crypto uses reddit",
				required: false,
				schema: { type: "string" },
			},
			{
				name: "symbol",
				description: "Ticker or crypto symbol for asset",
				required: false,
				schema: { type: "string" },
			},
			{
				name: "symbols",
				description: "Comma-separated symbols for compare",
				required: false,
				schema: { type: "string" },
			},
			{
				name: "from",
				description: "Inclusive UTC start date, YYYY-MM-DD",
				required: false,
				schema: { type: "string" },
			},
			{
				name: "to",
				description: "Inclusive UTC end date, YYYY-MM-DD",
				required: false,
				schema: { type: "string" },
			},
			{
				name: "limit",
				description: "Trending result count, capped at 20",
				required: false,
				schema: { type: "number" },
			},
		],
		examples: [
			[
				{
					name: "{{userName}}",
					content: {
						text: "Get Reddit sentiment for NVDA from July 1 through July 7, 2026",
					},
				},
				{
					name: "{{agentName}}",
					content: {
						text: "I will retrieve Adanos market sentiment as additional research evidence.",
						actions: ["ADANOS_MARKET_SENTIMENT"],
					},
				},
			],
		],
	};
}

export const adanosAction = createAdanosAction();
