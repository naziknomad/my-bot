//воздух и одежда: берем данные Open-Meteo и превращаем их в понятный совет

import { findPlace, localName, type Place } from "./places.ts";
import type { Language } from "./settings.ts";
import { type Sky, TEXTS } from "./texts.ts";

interface Air {
	current: { european_aqi: number | null; pm2_5: number | null; pm10: number | null };
}

interface Outside {
	current: {
		apparent_temperature: number | null;
		weather_code: number;
		wind_speed_10m: number;
		wind_gusts_10m: number;
	};
}

//находим город и спрашиваем про него данные по адресу, который строит url
async function fetchFor<T>(city: string, url: (place: Place) => string, language: Language) {
	const place = await findPlace(city);
	if (!place) {
		throw new Error("город не найден");
	}
	const [response, name] = await Promise.all([fetch(url(place)), localName(place, language)]);
	if (!response.ok) {
		throw new Error(`open-meteo: HTTP ${response.status}`);
	}
	return { name, data: (await response.json()) as T };
}

//уровень воздуха по европейскому индексу: 0 - хороший, 4 - очень плохой
export function airLevel(index: number): 0 | 1 | 2 | 3 | 4 {
	if (index <= 20) return 0;
	if (index <= 40) return 1;
	if (index <= 60) return 2;
	if (index <= 80) return 3;
	return 4;
}

export async function air(city: string, language: Language): Promise<string> {
	const t = TEXTS[language];
	const { name, data } = await fetchFor<Air>(
		city,
		({ latitude, longitude }) =>
			`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latitude}&longitude=${longitude}&current=european_aqi,pm2_5,pm10`,
		language,
	);
	const { european_aqi, pm2_5, pm10 } = data.current;
	//для некоторых мест данных нет - тогда приходит null
	if (european_aqi === null || pm2_5 === null || pm10 === null) {
		throw new Error("нет данных о воздухе");
	}
	const level = t.airLevels[airLevel(european_aqi)];
	return t.air(name, level.rating, european_aqi, pm2_5, pm10, level.advice);
}

//что надеть: чем холоднее "по ощущениям", тем меньше номер
export function outfitLevel(feels: number): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
	if (feels < -20) return 0;
	if (feels < -10) return 1;
	if (feels < 0) return 2;
	if (feels < 10) return 3;
	if (feels < 18) return 4;
	if (feels <= 25) return 5;
	return 6;
}

//код погоды (WMO) -> что сейчас на небе
export function sky(code: number): Sky {
	if (code === 0) return "clear";
	if (code <= 2) return "cloudy";
	if (code === 3) return "overcast";
	if (code <= 48) return "fog";
	if (code <= 57) return "drizzle";
	if (code <= 67) return "rain";
	if (code === 71) return "lightSnow";
	if (code <= 77) return "snow";
	if (code <= 82) return "shower";
	if (code <= 86) return "snow";
	return "thunderstorm";
}

const RAINY: Sky[] = ["drizzle", "rain", "shower", "thunderstorm"];
const SNOWY: Sky[] = ["lightSnow", "snow"];

export async function clothes(city: string, language: Language): Promise<string> {
	const t = TEXTS[language];
	const { name, data } = await fetchFor<Outside>(
		city,
		({ latitude, longitude }) =>
			`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m`,
		language,
	);
	const { apparent_temperature, weather_code, wind_speed_10m, wind_gusts_10m } = data.current;
	if (apparent_temperature === null) {
		throw new Error("нет данных о погоде");
	}
	const now = sky(weather_code);
	const lines = [
		t.feelsLike(name, apparent_temperature, t.sky[now]),
		t.advice(t.outfits[outfitLevel(apparent_temperature)]),
	];
	if (RAINY.includes(now)) lines.push(t.takeUmbrella);
	if (SNOWY.includes(now)) lines.push(t.snowShoes);
	if (wind_speed_10m >= 25 || wind_gusts_10m >= 40) lines.push(t.windproof);
	return lines.join("\n");
}
