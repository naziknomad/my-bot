//настройки чата, которые бот помнит в KV: ключ - id чата, значение - JSON.
//все поля необязательные: можно указать город и не указывать возраст
export interface ChatSettings {
	city?: string;
	name?: string;
	country?: string;
	age?: number;
	language?: Language;
}

export type Language = "ru" | "en";

export const isLanguage = (value: unknown): value is Language => value === "ru" || value === "en";

export const isAge = (value: unknown): value is number =>
	typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 120;

const isText = (value: unknown): value is string =>
	typeof value === "string" && value.trim() !== "";

//interface не проверяет данные во время работы, поэтому проверяем каждое поле сами.
//Берем только правильные поля, а если там не JSON или не объект - настроек нет
export function parseSettings(raw: string | null): ChatSettings {
	let value: unknown;
	try {
		value = JSON.parse(raw ?? "null");
	} catch {
		return {};
	}
	if (typeof value !== "object" || value === null) return {};
	const data = value as Partial<Record<keyof ChatSettings, unknown>>;
	const settings: ChatSettings = {};
	if (isText(data.city)) settings.city = data.city;
	if (isText(data.name)) settings.name = data.name;
	if (isText(data.country)) settings.country = data.country;
	if (isAge(data.age)) settings.age = data.age;
	if (isLanguage(data.language)) settings.language = data.language;
	return settings;
}

export async function loadSettings(kv: KVNamespace, chatId: number): Promise<ChatSettings> {
	//читаем как обычный текст, чтобы самим поймать ошибку разбора JSON
	return parseSettings(await kv.get(String(chatId)));
}

//сохраняем изменения: сначала читаем старые настройки, чтобы не стереть остальные поля
export async function saveSettings(
	kv: KVNamespace,
	chatId: number,
	change: ChatSettings,
): Promise<ChatSettings> {
	const settings = { ...(await loadSettings(kv, chatId)), ...change };
	await kv.put(String(chatId), JSON.stringify(settings));
	return settings;
}
