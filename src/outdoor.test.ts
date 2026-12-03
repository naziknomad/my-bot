import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { reply, resolveCommand } from "./bot.ts";
import { fakeKv } from "./fake-kv.ts";
import { airLevel, outfitLevel, sky } from "./outdoor.ts";

const CHAT = 42;
const russian = () => fakeKv({ [CHAT]: '{"city":"Астана"}' }).kv;
const english = () => fakeKv({ [CHAT]: '{"city":"Астана","language":"en"}' }).kv;

interface Stub {
	aqi?: number | null;
	feels?: number | null;
	code?: number;
	wind?: number;
	gusts?: number;
	down?: boolean;
}

/** Подменяем поиск города, воздух и погоду. */
function stubOutside({ aqi = 46, feels = -6.5, code = 71, wind = 5, gusts = 13, down }: Stub = {}) {
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string) => {
			if (url.includes("/v1/get")) return Response.json({ id: 1, name: "Astana" });
			if (url.includes("geocoding-api")) {
				return Response.json({ results: [{ id: 1, name: "Астана", latitude: 51, longitude: 71 }] });
			}
			if (down) return new Response("x", { status: 500 });
			if (url.includes("air-quality-api")) {
				return Response.json({ current: { european_aqi: aqi, pm2_5: 9.1, pm10: 9.2 } });
			}
			return Response.json({
				current: {
					apparent_temperature: feels,
					weather_code: code,
					wind_speed_10m: wind,
					wind_gusts_10m: gusts,
				},
			});
		}),
	);
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("levels", () => {
	it.each([
		[0, 0],
		[20, 0],
		[21, 1],
		[40, 1],
		[46, 2],
		[60, 2],
		[61, 3],
		[80, 3],
		[81, 4],
	])("air index %i is level %i", (index, level) => {
		expect(airLevel(index)).toBe(level);
	});

	it.each([
		[-25, 0],
		[-20, 1],
		[-10, 2],
		[-0.1, 2],
		[0, 3],
		[10, 4],
		[18, 5],
		[25, 5],
		[25.1, 6],
	])("feels like %f is outfit %i", (feels, level) => {
		expect(outfitLevel(feels)).toBe(level);
	});

	it.each([
		[0, "clear"],
		[2, "cloudy"],
		[3, "overcast"],
		[45, "fog"],
		[53, "drizzle"],
		[63, "rain"],
		[71, "lightSnow"],
		[75, "snow"],
		[81, "shower"],
		[86, "snow"],
		[95, "thunderstorm"],
	])("weather code %i is %s", (code, expected) => {
		expect(sky(code)).toBe(expected);
	});
});

describe("/air", () => {
	it("shows the index, particles and advice", async () => {
		stubOutside();
		expect((await reply("/air", CHAT, russian())).text).toBe(
			"Астана: воздух средний 🟡 (индекс 46)\nPM2.5: 9.1 мкг/м³\nPM10: 9.2 мкг/м³\nЛюдям с чувствительным дыханием лучше не гулять долго.",
		);
	});

	it("answers in English", async () => {
		stubOutside({ aqi: 90 });
		const { text } = await reply("/air", CHAT, english());
		expect(text).toContain("Astana: air is very poor");
		expect(text).not.toMatch(/[а-яё]/i);
	});

	it.each([{ down: true }, { aqi: null }])("reports missing data: %o", async (stub) => {
		stubOutside(stub);
		expect((await reply("/air", CHAT, russian())).text).toBe(
			"Не удалось получить данные о воздухе",
		);
	});
});

describe("/clothes", () => {
	it("advises by the feels-like temperature and mentions snow", async () => {
		stubOutside();
		expect((await reply("/clothes", CHAT, russian())).text).toBe(
			"Астана: ощущается как -6.5 °C, небольшой снег\nСовет: тёплая куртка, шапка и перчатки.\nИдёт снег: наденьте непромокаемую обувь.",
		);
	});

	it("mentions rain and strong wind, in English", async () => {
		stubOutside({ feels: 12, code: 63, gusts: 55 });
		const { text } = await reply("/clothes", CHAT, english());
		expect(text).toBe(
			"Astana: feels like 12 °C, rain\nAdvice: a light jacket or a sweatshirt.\nTake an umbrella.\nStrong wind: wear something windproof.",
		);
	});

	it("adds nothing extra on a calm clear day", async () => {
		stubOutside({ feels: 22, code: 0 });
		expect((await reply("/clothes", CHAT, russian())).text.split("\n")).toHaveLength(2);
	});

	it.each([{ down: true }, { feels: null }])("reports missing data: %o", async (stub) => {
		stubOutside(stub);
		expect((await reply("/clothes", CHAT, russian())).text).toContain(
			"Не удалось подобрать одежду",
		);
	});
});

describe("both commands", () => {
	it.each(["/air", "/clothes"])("%s asks for the city when none is saved", async (command) => {
		expect((await reply(command, CHAT, fakeKv().kv)).text).toBe("Напиши /city и свой город");
	});

	it("understands plain words", () => {
		expect(resolveCommand("что надеть в такую погоду?")).toBe("/clothes");
		expect(resolveCommand("какой воздух")).toBe("/air");
		expect(resolveCommand("what to wear")).toBe("/clothes");
		expect(resolveCommand("air quality")).toBe("/air");
		expect(resolveCommand("погода")).toBe("/weather");
	});
});
