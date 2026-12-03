//Логика бота из ДЗ 9: погода в городе пользователя и курсы валют. Здесь нет Телеграма и токена - только "что ответить на команду".

import {
	type ChatSettings,
	isAge,
	isLanguage,
	type Language,
	loadSettings,
	saveSettings,
} from "./settings.ts";
import { TEXTS, type Texts } from "./texts.ts";

interface Weather {
	current: {
		time: string;
		temperature_2m: number;
		wind_speed_10m: number;
	};
}

interface Rates {
	base_code: string;
	rates: Record<string, number>;
}

//город, найденный поиском: номер в справочнике, правильное название и координаты
interface Place {
	id: number;
	name: string;
	latitude: number;
	longitude: number;
}

//погода вместе с названием города, для которого ее спросили
interface CityWeather extends Weather {
	name: string;
}

//ответ бота: текст, язык, нужно ли прикрепить кнопки и обновить меню команд
export interface Reply {
	text: string;
	language: Language;
	withButtons?: boolean;
	updateMenu?: boolean;
}

//---------- погода и курсы (то же самое, что в weather-currency.ts) ----------

//ищем город по названию, если такого нет - вернется undefined
async function findPlace(city: string): Promise<Place | undefined> {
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
async function localName(place: Place, language: Language): Promise<string> {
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

async function getWeather(city: string, language: Language): Promise<CityWeather> {
	const place = await findPlace(city);
	if (!place) {
		throw new Error("город не найден");
	}
	const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,wind_speed_10m`;
	const [response, name] = await Promise.all([fetch(url), localName(place, language)]);
	if (!response.ok) {
		throw new Error(`open-meteo: HTTP ${response.status}`);
	}
	const data: Weather = await response.json();
	return { ...data, name };
}

interface UsdEurRates {
	usd: Rates;
	eur: Rates;
}

async function getRates(base: string): Promise<Rates> {
	const response = await fetch(`https://open.er-api.com/v6/latest/${base}`);
	const data: Rates = await response.json();
	//если сервис ответил ошибкой, курсов в ответе не будет - кидаем ошибку
	if (!response.ok || !data.rates) {
		throw new Error(`open.er-api.com не вернул курсы для ${base}`);
	}
	return data;
}

//второй источник курсов (другой сервис, нужен для Promise.any)
async function getRatesBackup(base: string): Promise<Rates> {
	const lower = base.toLowerCase();
	const response = await fetch(
		`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/${lower}.json`,
	);
	const data = (await response.json()) as Record<string, Record<string, number> | undefined>;
	const table = data[lower];
	if (!response.ok || !table) {
		throw new Error(`currency-api не вернул курсы для ${base}`);
	}
	//у этого сервиса коды валют в нижнем регистре (kzt), приводим к привычному виду (KZT)
	const rates: Record<string, number> = {};
	for (const [code, value] of Object.entries(table)) {
		rates[code.toUpperCase()] = value;
	}
	return { base_code: base, rates };
}

//последние удачно полученные курсы (используем, когда сервис недоступен).
//В Worker эта переменная живет, пока жив экземпляр (изолят): после перезапуска она пустая, и это нормально.
let lastRates: UsdEurRates | undefined;

//нужны оба курса сразу, поэтому Promise.all
async function getUsdEurRates(): Promise<UsdEurRates> {
	const [usd, eur] = await Promise.all([getRates("USD"), getRates("EUR")]);
	lastRates = { usd, eur };
	return lastRates;
}

async function getUsdEurRatesBackup(): Promise<UsdEurRates> {
	const [usd, eur] = await Promise.all([getRatesBackup("USD"), getRatesBackup("EUR")]);
	return { usd, eur };
}

//курсы из памяти: если они есть - уже выполненный промис (resolve), если нет - уже отклоненный (reject)
function cachedRates(): Promise<UsdEurRates> {
	return lastRates ? Promise.resolve(lastRates) : Promise.reject(new Error("в кеше пусто"));
}

//ограничение по времени: промис-таймер собираем через withResolvers,
//race выбирает, кто завершится первым - запрос или таймер
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
	const timer = Promise.withResolvers<never>();
	const id = setTimeout(() => timer.reject(new Error("timeout")), ms);
	return Promise.race([promise, timer.promise]).finally(() => clearTimeout(id));
}

//достаем курс валюты, а если ее нет в ответе - кидаем ошибку
function rate(data: Rates, code: string): number {
	const value = data.rates[code];
	if (value === undefined) {
		throw new Error(`Нет курса ${code}`);
	}
	return value;
}

//превращаем данные в текст для сообщения
function formatWeather(weather: CityWeather, t: Texts): string {
	const { temperature_2m, wind_speed_10m } = weather.current;
	return t.weather(weather.name, temperature_2m, wind_speed_10m);
}

function formatRates({ usd, eur }: UsdEurRates, t: Texts): string {
	const usdKzt = rate(usd, "KZT");
	const eurKzt = rate(eur, "KZT");
	return t.rates(
		usdKzt.toFixed(2),
		eurKzt.toFixed(2),
		(usdKzt / rate(usd, "CNY")).toFixed(2),
		(eurKzt / usdKzt).toFixed(4),
	);
}

//команда /weather - только погода (ждем не дольше 5 секунд)
async function weatherReport(city: string, language: Language): Promise<string> {
	const t = TEXTS[language];
	try {
		return formatWeather(await withTimeout(getWeather(city, language), 5000), t);
	} catch (error) {
		if (error instanceof Error && error.message === "timeout") {
			return t.weatherTimeout;
		}
		return t.weatherFailed;
	}
}

//команда /rates - только курсы валют, а если сервис упал - последние сохраненные
async function ratesReport(language: Language): Promise<string> {
	const t = TEXTS[language];
	try {
		let fromCache = false;
		const data = await getUsdEurRates().catch(() => {
			fromCache = true;
			return cachedRates();
		});
		return formatRates(data, t) + (fromCache ? `\n\n${t.ratesFromCache}` : "");
	} catch {
		return t.ratesFailed;
	}
}

//команда /all - Promise.all: ждем оба запроса, а если упал хотя бы один - не получаем ничего
async function allReport(city: string, language: Language): Promise<string> {
	const t = TEXTS[language];
	try {
		const [weather, rates] = await Promise.all([getWeather(city, language), getUsdEurRates()]);
		return `${formatWeather(weather, t)}\n\n${formatRates(rates, t)}\n\n${t.allDone}`;
	} catch {
		return t.allRejected;
	}
}

//команда /settled - Promise.allSettled: ждем оба запроса, даже если один из них упал
async function settledReport(city: string, language: Language): Promise<string> {
	const t = TEXTS[language];
	const [weatherResult, currencyResult] = await Promise.allSettled([
		getWeather(city, language),
		getUsdEurRates(),
	]);
	const weatherText =
		weatherResult.status === "fulfilled" ? formatWeather(weatherResult.value, t) : t.weatherFailed;

	let ratesText = t.ratesFailed;
	if (currencyResult.status === "fulfilled") {
		try {
			ratesText = formatRates(currencyResult.value, t);
		} catch {
			//в ответе не оказалось нужной валюты - оставляем сообщение об ошибке
		}
	}

	return `${weatherText}\n\n${ratesText}\n\n${t.settled(weatherResult.status, currencyResult.status)}`;
}

//команда /race - Promise.race: погода и курсы бегут наперегонки, показываем того, кто пришел первым
async function raceReport(city: string, language: Language): Promise<string> {
	const t = TEXTS[language];
	const started = Date.now();
	try {
		const winner = await Promise.race([
			getWeather(city, language).then((weather) => ({
				who: t.raceWeatherFirst,
				text: formatWeather(weather, t),
			})),
			getUsdEurRates().then((rates) => ({
				who: t.raceRatesFirst,
				text: formatRates(rates, t),
			})),
		]);
		return `${winner.text}\n\n${t.race(winner.who, Date.now() - started)}`;
	} catch {
		return t.raceFailed;
	}
}

//команда /any - Promise.any: курсы из двух источников, берем первый удачный ответ
async function anyReport(language: Language): Promise<string> {
	const t = TEXTS[language];
	try {
		const winner = await Promise.any([
			getUsdEurRates().then((data) => ({ data, source: "open.er-api.com" })),
			getUsdEurRatesBackup().then((data) => ({ data, source: "currency-api" })),
		]);
		lastRates = winner.data;
		return `${formatRates(winner.data, t)}\n\n${t.any(winner.source)}`;
	} catch (error) {
		//AggregateError значит, что отклонились оба источника
		return error instanceof AggregateError ? t.anyFailed : t.ratesFailed;
	}
}

//команда /chain - цепочка then / catch / finally, внизу показываем какие шаги сработали
async function chainReport(city: string, language: Language): Promise<string> {
	const t = TEXTS[language];
	const steps: string[] = [];
	const text = await getWeather(city, language)
		.then((weather) => {
			steps.push(t.chainThen);
			return formatWeather(weather, t);
		})
		.catch(() => {
			steps.push(t.chainCatch);
			return t.weatherFailed;
		})
		.finally(() => {
			steps.push(t.chainFinally);
		});
	return `${text}\n\n${t.chain}\n${steps.join("\n")}`;
}

//---------- настройки пользователя ----------

export const NO_CITY = TEXTS.ru.noCity;

//самое длинное имя, город или страна, которые мы соглашаемся запомнить
const MAX_LENGTH = 100;

//убираем саму команду (и имя бота после @), остается то, что написали после нее
const argument = (input: string): string =>
	input
		.trim()
		.replace(/^\/\S+/, "")
		.trim();

const fits = (value: string): boolean => value !== "" && value.length <= MAX_LENGTH;

//команда /city Астана - проверяем, что такой город есть, и запоминаем его для этого чата
async function cityReport(
	city: string,
	language: Language,
	chatId: number,
	kv: KVNamespace,
): Promise<string> {
	const t = TEXTS[language];
	if (!fits(city)) return `${t.noCity}, ${t.cityExample}`;
	try {
		const place = await withTimeout(findPlace(city), 5000);
		if (!place) return t.cityNotFound(city);
		await saveSettings(kv, chatId, { city });
		return t.citySaved(await localName(place, language));
	} catch {
		return t.saveFailed;
	}
}

//команды /name, /country, /age: проверяем, что написали, и запоминаем
async function profileReport(
	command: "/name" | "/country" | "/age",
	value: string,
	t: Texts,
	chatId: number,
	kv: KVNamespace,
): Promise<string> {
	if (command === "/age") {
		const age = /^\d{1,3}$/.test(value) ? Number(value) : undefined;
		if (!isAge(age)) return t.askAge;
		await saveSettings(kv, chatId, { age });
		return t.ageSaved(age);
	}
	if (command === "/name") {
		if (!fits(value)) return t.askName;
		await saveSettings(kv, chatId, { name: value });
		return t.nameSaved(value);
	}
	if (!fits(value)) return t.askCountry;
	await saveSettings(kv, chatId, { country: value });
	return t.countrySaved(value);
}

//команда /lang en - меняем язык, дальше бот отвечает на нем
async function languageReply(
	value: string,
	current: Language,
	chatId: number,
	kv: KVNamespace,
): Promise<Reply> {
	const language = value.toLowerCase();
	if (!isLanguage(language)) return { text: TEXTS[current].askLanguage, language: current };
	await saveSettings(kv, chatId, { language });
	return { text: TEXTS[language].languageSaved, language, updateMenu: true };
}

//команда /me - показываем все, что бот помнит об этом чате
function profile(settings: ChatSettings, t: Texts): string {
	const show = (value: string | number | undefined) => value ?? t.notSet;
	return [
		t.meTitle,
		`${t.meName}: ${show(settings.name)}`,
		`${t.meCountry}: ${show(settings.country)}`,
		`${t.meAge}: ${show(settings.age)}`,
		`${t.meCity}: ${show(settings.city)}`,
		`${t.meLanguage}: ${t.languageName}`,
	].join("\n");
}

//---------- что показываем пользователю ----------

export const GREETING = TEXTS.ru.greeting;

//это список команд для выпадающего меню (кнопка "Меню" слева от поля ввода)
export const commands = (language: Language) => TEXTS[language].commands;
export const COMMANDS = commands("ru");

//кнопки под приветствием. callback_data - то, что придет боту при нажатии (та же команда)
export function keyboard(language: Language) {
	const t = TEXTS[language];
	return {
		inline_keyboard: [
			[
				{ text: t.weatherButton, callback_data: "/weather" },
				{ text: t.ratesButton, callback_data: "/rates" },
			],
			[
				{ text: "👥 Promise.all", callback_data: "/all" },
				{ text: "📋 allSettled", callback_data: "/settled" },
			],
			[
				{ text: "🏁 Promise.race", callback_data: "/race" },
				{ text: "🥇 Promise.any", callback_data: "/any" },
			],
			[{ text: "🔗 then/catch/finally", callback_data: "/chain" }],
			[{ text: t.meButton, callback_data: "/me" }],
			[
				{ text: "🇷🇺 Русский", callback_data: "/lang ru" },
				{ text: "🇬🇧 English", callback_data: "/lang en" },
			],
		],
	};
}

//превращаем текст пользователя в команду: "погода" -> "/weather", "dollar rate" -> "/rates"
//"/weather@имя_бота" в группах приводим к "/weather"
export function resolveCommand(input: string): string {
	const text = input.trim().toLowerCase();
	if (text.startsWith("/")) return text.split(/[\s@]/)[0] ?? "";
	if (text.includes("всё сразу") || text.includes("все сразу") || text.includes("all at once")) {
		return "/all";
	}
	if (text.includes("погод") || /\bweather\b/.test(text)) return "/weather";
	if (text.includes("курс") || text.includes("доллар") || /\b(rates?|dollar)\b/.test(text)) {
		return "/rates";
	}
	return "";
}

//выбираем ответ по команде, на языке этого чата
export async function reply(input: string, chatId: number, kv: KVNamespace): Promise<Reply> {
	const settings = await loadSettings(kv, chatId);
	const language = settings.language ?? "ru";
	const t = TEXTS[language];
	const answer = (text: string): Reply => ({ text, language });
	//для команд с погодой: берем город из KV, а если его нет - просим назвать
	const withCity = async (report: (city: string, language: Language) => Promise<string>) =>
		answer(settings.city ? await report(settings.city, language) : t.noCity);

	try {
		const command = resolveCommand(input);
		switch (command) {
			case "/city":
				return answer(await cityReport(argument(input), language, chatId, kv));
			case "/name":
			case "/country":
			case "/age":
				return answer(await profileReport(command, argument(input), t, chatId, kv));
			case "/lang":
				return await languageReply(argument(input), language, chatId, kv);
			case "/me":
				return answer(profile(settings, t));
			case "/weather":
				return await withCity(weatherReport);
			case "/rates":
				return answer(await ratesReport(language));
			case "/all":
				return await withCity(allReport);
			case "/settled":
				return await withCity(settledReport);
			case "/race":
				return await withCity(raceReport);
			case "/any":
				return answer(await anyReport(language));
			case "/chain":
				return await withCity(chainReport);
			default: {
				const hello = settings.name ? `${t.hello(settings.name)}\n\n` : "";
				return { ...answer(hello + t.greeting), withButtons: true };
			}
		}
	} catch {
		return answer(t.failed);
	}
}
