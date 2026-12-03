import type { Language } from "./settings.ts";

//город, найденный поиском: номер в справочнике, правильное название и координаты
export interface Place {
	id: number;
	name: string;
	latitude: number;
	longitude: number;
}

//ищем город по названию, если такого нет - вернется undefined
export async function findPlace(city: string): Promise<Place | undefined> {
	const query = new URLSearchParams({ name: city, count: "1", language: "ru" });
	const response = await fetch(
		`https://geocoding-api.open-meteo.com/v1/search?${query.toString()}`,
	);
	if (!response.ok) {
		throw new Error(`open-meteo geocoding: HTTP ${response.status}`);
	}
	const data = (await response.json()) as { results?: Place[] };
	return data.results?.[0];
}

//поиск понимает названия по-русски только с language=ru,
//поэтому английское название спрашиваем отдельно по номеру города
export async function localName(place: Place, language: Language): Promise<string> {
	if (language === "ru") return place.name;
	try {
		const url = `https://geocoding-api.open-meteo.com/v1/get?id=${place.id}&language=${language}`;
		const response = await fetch(url);
		const data = (await response.json()) as Partial<Place>;
		return (response.ok && data.name) || place.name;
	} catch {
		//не получилось перевести - покажем название как есть
		return place.name;
	}
}
