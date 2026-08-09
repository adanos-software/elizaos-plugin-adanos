import type { Plugin } from "@elizaos/core";
import { adanosAction } from "./action.js";

export const adanosPlugin: Plugin = {
	name: "elizaos-plugin-adanos",
	description:
		"Read-only Adanos stock and crypto market sentiment for elizaOS agents.",
	actions: [adanosAction],
};

export {
	adanosAction,
	createAdanosAction,
	parseSentimentQuery,
	sanitizeApiData,
} from "./action.js";
export type {
	AssetType,
	SentimentClient,
	SentimentClientFactory,
	SentimentOperation,
	SentimentQuery,
	StockSource,
} from "./client.js";
export { AdanosSentimentClient, createSentimentClient } from "./client.js";

export default adanosPlugin;
