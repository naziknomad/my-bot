// берет из бота список команд, кнопок и отвечает
import { COMMANDS, commands, keyboard, reply, type Reply } from "./bot.ts";
//tg как курьер для разговора с телеграм, update - сообшение или запрос от пользователя
import { tg, type Update } from "./telegram.ts";

//собирает текстоввй ответ
const text = (body: string, status = 200): Response =>
	new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/** Сравнение строк за одинаковое время (чтобы по скорости ответа нельзя было подбирать секрет). */
function safeEqual(a: string, b: string): boolean {
	// переводчик строк в байты
	const enc = new TextEncoder();
	const x = enc.encode(a);
	const y = enc.encode(b);
	return x.byteLength === y.byteLength && crypto.subtle.timingSafeEqual(x, y);
}

// принимает данные от Telegram: сообщение или нажатие на кнопку. */
export async function handleUpdate(update: Update, token: string, kv: KVNamespace): Promise<void> {
	//запрос приходит либо как сообщение, либо как нажатие на кнопку
	const query = update.callback_query;
	const incoming = update.message?.text ?? query?.data;
	const chatId = update.message?.chat.id ?? query?.message?.chat.id;

	//говорит тг нажатие получено
	//если кнопку нажали давно, Телеграм вернет ошибку - это не страшно
	if (query) {
		await tg(token, "answerCallbackQuery", { callback_query_id: query.id }).catch(() => {});
	}
	// если нет текста, отвечат нечего
	if (!incoming || chatId === undefined) return;

	// спрашивает у reply что ответить, если сломалось пишет "что то не так"
	const answer = await Promise.try(() => reply(incoming, chatId, kv)).catch((): Reply => ({
		text: "Что-то пошло не так, попробуйте еще раз / Something went wrong, please try again",
		language: "ru",
	}));
	// отвправляет ответ в чат, может даже с кнопками
	await tg(token, "sendMessage", {
		chat_id: chatId,
		text: answer.text,
		...(answer.withButtons ? { reply_markup: keyboard(answer.language) } : {}),
	});
	//после смены языка переводим и кнопку "Меню" - только в этом чате
	if (answer.updateMenu) {
		await tg(token, "setMyCommands", {
			commands: commands(answer.language),
			scope: { type: "chat", chat_id: chatId },
		});
	}
}

//главная функция worker, приходят запросы из ТГ
export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		const url = new URL(request.url);

		// запрос пришел на адрес вебхука
		if (url.pathname === "/webhook") {
			if (request.method !== "POST") return text("Method Not Allowed", 405);
			// если секретов нет, работать нельзя
			if (!env.WEBHOOK_SECRET || !env.BOT_TOKEN) return text("Секреты не настроены", 500);

			// достает секрет который тг прислал в заголовке
			const sent = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
			//если секрет не совпал, следовательно запрос не от тг - отказ
			if (!safeEqual(sent, env.WEBHOOK_SECRET)) return text("Forbidden", 403);

			// достает из запроса данные от тг, если не получилось - значит ответ 400
			let update: Update;
			try {
				update = (await request.json()) as Update;
			} catch {
				return text("Bad Request", 400);
			}

			//запуск обработки данных из тг фоново
			ctx.waitUntil(
				handleUpdate(update, env.BOT_TOKEN, env.CITY_KV).catch((error: unknown) => {
					console.error("Ошибка обработки:", error instanceof Error ? error.message : error);
				}),
			);
			//отвечает тг что все ок
			return text("ok");
		}

		//если запрос пришел на адрес register, сначала проверка что у бота есть секрет,
		//токен, если чего то нет- отвечаем ошибкой
		if (url.pathname === "/register") {
			if (!env.WEBHOOK_SECRET || !env.BOT_TOKEN) return text("Секреты не настроены", 500);
			if (!safeEqual(url.searchParams.get("key") ?? "", env.WEBHOOK_SECRET)) {
				return text("Forbidden", 403);
			}
			//попробуй сделать то что внутри
			try {
				// бот собирает свой собственный адрес куда тг будет присылать сообщение
				const webhookUrl = `${url.origin}/webhook`;
				//установи вебхук - подожди ответа
				await tg(env.BOT_TOKEN, "setWebhook", {
					//присылай сообщение на этот адрес
					url: webhookUrl,
					// показывай этот секрет в запросе что это ты, не чужой
					secret_token: env.WEBHOOK_SECRET,
					// присылай только два вида: сообщение и нажатие на кнопки
					allowed_updates: ["message", "callback_query"],
				});
				//поставь меню команд (кнопка "Меню" слева от поля ввода)
				await tg(env.BOT_TOKEN, "setMyCommands", { commands: COMMANDS });
				// бот спращивает кто я
				const me = await tg<{ username: string }>(env.BOT_TOKEN, "getMe", {});
				// если все получилось бот говорит готово вебхук
				return text(`Готово. Webhook: ${webhookUrl}\nБот: @${me.username}`);
				// сюда попадает если внутри try что то сломалось
			} catch (error) {
				// если error настоящая ошибка покажи ее сообщение, если нет - ошибка
				return text(error instanceof Error ? error.message : "Ошибка", 502);
			}
		}
		// если запрос пришел не на вебхук и не на register, а на другой адрес
		return text("my-bot работает. Напишите боту в Telegram.");
	},
	// закрывает фукнцию fetch
} satisfies ExportedHandler<Env>;
