//настройки чата, которые бот помнит в KV: ключ - id чата, значение - JSON
export interface ChatSettings {
	city: string;
}

//читаем город этого чата, если его еще не сохраняли - вернется undefined
export async function loadCity(kv: KVNamespace, chatId: number): Promise<string | undefined> {
	const settings = await kv.get<ChatSettings>(String(chatId), "json");
	return settings?.city;
}

//сохраняем настройки этого чата (старые значения заменяются)
export async function saveSettings(
	kv: KVNamespace,
	chatId: number,
	settings: ChatSettings,
): Promise<void> {
	await kv.put(String(chatId), JSON.stringify(settings));
}
