import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "my-bot",
		compatibilityDate: "2026-11-23",
		entrypoint,
		env: {
			// Токен от BotFather. Значение НЕ хранится в коде: его добавляют секретом в dash.cloudflare.com
			BOT_TOKEN: bindings.secret(),
			// Любая случайная строка (a-z, A-Z, 0-9, _ и -). Telegram присылает её в заголовке каждого
			// запроса, так мы отличаем настоящий webhook от чужих запросов. Тоже секрет.
			WEBHOOK_SECRET: bindings.secret(),
			// KV namespace my-bot-memory: здесь бот помнит город каждого чата. id - не секрет
			CITY_KV: bindings.kv({ id: "81b9db439add42f4bbad35981a13783d" }),
		},
		// Логи запросов и ошибок: Cloudflare → Workers & Pages → my-bot → Observability
		observability: {
			logs: {
				enabled: true,
				headSamplingRate: 1, // сохранять 100% запросов
				invocationLogs: true,
				persist: true,
			},
			traces: {
				enabled: false,
				headSamplingRate: 1,
				persist: true,
			},
			issues: { enabled: false },
		},
	},
});
