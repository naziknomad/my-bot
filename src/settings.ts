//настройки чата, которые бот помнит в KV: ключ - id чата, значение - JSON
export interface ChatSettings {
	city: string;
}

//interface не проверяет данные во время работы, поэтому проверяем сами:
//это объект, в нем есть поле city, это непустой текст
function isChatSettings(value: unknown): value is ChatSettings {
	return (
		typeof value === "object" &&
		value !== null &&
		"city" in value &&
		typeof value.city === "string" &&
		value.city.trim() !== ""
	);
}

//читаем город этого чата. Если записи нет или в ней не то, что обещает ChatSettings, - вернется undefined
export async function loadCity(kv: KVNamespace, chatId: number): Promise<string | undefined> {
	//читаем как обычный текст, чтобы самим поймать ошибку разбора JSON
	const raw = await kv.get(String(chatId));
	if (raw === null) return undefined;
	try {
		const value: unknown = JSON.parse(raw);
		return isChatSettings(value) ? value.city : undefined;
	} catch {
		return undefined;
	}
}

//сохраняем настройки этого чата (старые значения заменяются)
export async function saveSettings(
	kv: KVNamespace,
	chatId: number,
	settings: ChatSettings,
): Promise<void> {
	await kv.put(String(chatId), JSON.stringify(settings));
}
