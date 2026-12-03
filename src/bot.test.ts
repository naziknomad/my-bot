import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { GREETING, NO_CITY, reply, resolveCommand } from "./bot.ts";
import { fakeKv } from "./fake-kv.ts";

const CHAT = 42;
/** KV, в котором этот чат уже сохранил город. */
const savedCity = () => fakeKv({ [CHAT]: JSON.stringify({ city: "Астана" }) }).kv;
const ask = (input: string) => reply(input, CHAT, savedCity());

const weatherBody = { current: { time: "2026-11-26T10:00", temperature_2m: 5, wind_speed_10m: 3 } };
const usdBody = { base_code: "USD", rates: { KZT: 500, CNY: 7.25 } };
const eurBody = { base_code: "EUR", rates: { KZT: 580 } };

/** Подменяем fetch: какой сервис отвечает, какой падает. */
function stubServices(opts: { weather?: boolean; rates?: boolean; backup?: boolean } = {}) {
	const { weather = true, rates = true, backup = true } = opts;
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string) => {
			if (url.includes("geocoding-api")) {
				const name = new URL(url).searchParams.get("name");
				return Response.json(
					name === "Астана" ? { results: [{ name, latitude: 51.18, longitude: 71.45 }] } : {},
				);
			}
			if (url.includes("open-meteo")) {
				return weather ? Response.json(weatherBody) : new Response("x", { status: 500 });
			}
			if (url.includes("open.er-api.com")) {
				if (!rates) return new Response("x", { status: 500 });
				return Response.json(url.endsWith("/USD") ? usdBody : eurBody);
			}
			if (url.includes("currency-api")) {
				if (!backup) return new Response("x", { status: 500 });
				const base = url.includes("/usd.json") ? "usd" : "eur";
				const table = base === "usd" ? { kzt: 500, cny: 7.25 } : { kzt: 580 };
				return Response.json({ [base]: table });
			}
			return new Response("unexpected", { status: 404 });
		}),
	);
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("resolveCommand", () => {
	it("keeps slash commands and strips the bot name", () => {
		expect(resolveCommand("/weather")).toBe("/weather");
		expect(resolveCommand("/weather@my_bot")).toBe("/weather");
		expect(resolveCommand("  /RATES  ")).toBe("/rates");
	});

	it("understands plain words", () => {
		expect(resolveCommand("Погода")).toBe("/weather");
		expect(resolveCommand("какой курс доллара?")).toBe("/rates");
		expect(resolveCommand("всё сразу")).toBe("/all");
		expect(resolveCommand("все сразу")).toBe("/all");
	});

	it("returns an empty string for unknown text", () => {
		expect(resolveCommand("привет")).toBe("");
	});
});

describe("reply", () => {
	it("greets with buttons on unknown input", async () => {
		expect(await ask("привет")).toEqual({ text: GREETING, withButtons: true });
	});

	it("/weather shows the temperature", async () => {
		stubServices();
		const { text } = await ask("/weather");
		expect(text).toBe("Астана: сейчас 5 °C\nВетер 3 км/ч");
	});

	it("/weather reports a failure in plain words", async () => {
		stubServices({ weather: false });
		expect((await ask("/weather")).text).toBe("Не удалось получить погоду");
	});

	it("/rates shows rates and the cross rate", async () => {
		stubServices();
		const { text } = await ask("/rates");
		expect(text).toContain("Курс USD к KZT: 500.00");
		expect(text).toContain("Курс EUR к KZT: 580.00");
		expect(text).toContain("Курс CNY к KZT: 68.97");
		expect(text).toContain("Кросс-курс EUR/USD через KZT: 1.1600");
	});

	it("/all (Promise.all) succeeds when both requests succeed", async () => {
		stubServices();
		const { text } = await ask("/all");
		expect(text).toContain("Астана: сейчас 5 °C");
		expect(text).toContain("Курс USD к KZT");
		expect(text).toContain("Promise.all: оба запроса выполнены");
	});

	it("/all (Promise.all) gives nothing if one request fails", async () => {
		stubServices({ weather: false });
		const { text } = await ask("/all");
		expect(text).toContain("Promise.all отклонен");
		expect(text).not.toContain("Курс USD");
	});

	it("/settled (allSettled) still shows rates when weather fails", async () => {
		stubServices({ weather: false });
		const { text } = await ask("/settled");
		expect(text).toContain("Не удалось получить погоду");
		expect(text).toContain("Курс USD к KZT: 500.00");
		expect(text).toContain("погода - rejected, курсы - fulfilled");
	});

	it("/any (Promise.any) falls back to the second source", async () => {
		stubServices({ rates: false });
		const { text } = await ask("/any");
		expect(text).toContain("Курс USD к KZT: 500.00");
		expect(text).toContain("currency-api");
	});

	it("/any (Promise.any) reports when both sources are down", async () => {
		stubServices({ rates: false, backup: false });
		expect((await ask("/any")).text).toBe("Promise.any: оба источника курсов недоступны");
	});

	it("/chain lists then and finally steps on success", async () => {
		stubServices();
		const { text } = await ask("/chain");
		expect(text).toContain("then: данные получены");
		expect(text).toContain("finally: запрос завершен");
		expect(text).not.toContain("catch:");
	});

	it("/chain lists catch and finally steps on failure", async () => {
		stubServices({ weather: false });
		const { text } = await ask("/chain");
		expect(text).toContain("catch: запрос завершился ошибкой");
		expect(text).toContain("finally: запрос завершен");
	});
});

describe("/city", () => {
	it("saves the city as ChatSettings under the chat id", async () => {
		stubServices();
		const { kv, store } = fakeKv();
		expect((await reply("/city Астана", CHAT, kv)).text).toBe("Запомнил город: Астана");
		expect(store.get("42")).toBe('{"city":"Астана"}');
		expect((await reply("/weather", CHAT, kv)).text).toBe("Астана: сейчас 5 °C\nВетер 3 км/ч");
	});

	it("accepts the command with the bot name", async () => {
		stubServices();
		const { kv, store } = fakeKv();
		await reply("/city@my_bot   Астана ", CHAT, kv);
		expect(store.get("42")).toBe('{"city":"Астана"}');
	});

	it("keeps cities of different chats apart", async () => {
		stubServices();
		expect((await reply("/weather", 7, savedCity())).text).toBe(NO_CITY);
	});

	it("asks for the city in every weather command when none is saved", async () => {
		const calls = vi.fn();
		vi.stubGlobal("fetch", calls);
		for (const command of ["/weather", "погода", "/all", "/settled", "/race", "/chain"]) {
			expect((await reply(command, CHAT, fakeKv().kv)).text).toBe("Напиши /city и свой город");
		}
		expect(calls).not.toHaveBeenCalled();
	});

	it("shows an example when the city is missing", async () => {
		const { kv, store } = fakeKv();
		expect((await reply("/city", CHAT, kv)).text).toContain("/city Астана");
		expect(store.size).toBe(0);
	});

	it("does not save an unknown city", async () => {
		stubServices();
		const { kv, store } = fakeKv();
		expect((await reply("/city Ыыы", CHAT, kv)).text).toContain("не найден");
		expect(store.size).toBe(0);
	});
});

describe("broken data in KV", () => {
	const broken = [
		"это не JSON",
		"{city: Астана}",
		"",
		"null",
		"[]",
		'"Астана"',
		'{"town":"Астана"}',
		'{"city":5}',
		'{"city":null}',
		'{"city":"  "}',
	];

	it.each(broken)("asks for the city when the value is %j", async (value) => {
		const calls = vi.fn();
		vi.stubGlobal("fetch", calls);
		const { kv } = fakeKv({ [CHAT]: value });
		expect((await reply("/weather", CHAT, kv)).text).toBe(NO_CITY);
		expect(calls).not.toHaveBeenCalled();
	});

	it("/city replaces a broken value with a correct one", async () => {
		stubServices();
		const { kv, store } = fakeKv({ [CHAT]: "это не JSON" });
		await reply("/city Астана", CHAT, kv);
		expect(store.get("42")).toBe('{"city":"Астана"}');
		expect((await reply("/weather", CHAT, kv)).text).toContain("Астана: сейчас");
	});
});
