//все, что бот говорит пользователю, на двух языках

import type { Language } from "./settings.ts";

const ru = {
	greeting:
		"Я показываю погоду и курсы валют.\n\n" +
		"/city Астана — запомнить ваш город\n" +
		"/name Анна — запомнить имя\n" +
		"/country Казахстан — запомнить страну\n" +
		"/age 25 — запомнить возраст\n" +
		"/lang en — переключить на английский\n" +
		"/me — что я о вас помню\n" +
		"/weather — погода\n" +
		"/rates — курсы валют\n" +
		"/all — Promise.all\n" +
		"/settled — Promise.allSettled\n" +
		"/race — Promise.race\n" +
		"/any — Promise.any\n" +
		"/chain — then/catch/finally\n\n" +
		"Можно и без команд написать: «погода», «курс доллара», «всё сразу» или нажать кнопку.",
	hello: (name: string) => `Привет, ${name}!`,
	commands: [
		{ command: "city", description: "Запомнить город: /city Астана" },
		{ command: "weather", description: "Погода в вашем городе" },
		{ command: "rates", description: "Курсы валют к тенге" },
		{ command: "name", description: "Запомнить имя: /name Анна" },
		{ command: "country", description: "Запомнить страну: /country Казахстан" },
		{ command: "age", description: "Запомнить возраст: /age 25" },
		{ command: "lang", description: "Сменить язык: /lang en" },
		{ command: "me", description: "Что я о вас помню" },
		{ command: "all", description: "Promise.all" },
		{ command: "settled", description: "Promise.allSettled" },
		{ command: "race", description: "Promise.race" },
		{ command: "any", description: "Promise.any" },
		{ command: "chain", description: "then/catch/finally" },
	],
	weatherButton: "⛅ Погода",
	ratesButton: "💱 Курсы",
	meButton: "👤 Обо мне",

	weather: (city: string, temperature: number, wind: number) =>
		`${city}: сейчас ${temperature} °C\nВетер ${wind} км/ч`,
	weatherFailed: "Не удалось получить погоду",
	weatherTimeout: "Сервис погоды отвечает слишком долго, попробуйте позже",
	rates: (usd: string, eur: string, cny: string, cross: string) =>
		`Курс USD к KZT: ${usd}\nКурс EUR к KZT: ${eur}\nКурс CNY к KZT: ${cny}\nКросс-курс EUR/USD через KZT: ${cross}`,
	ratesFailed: "Не удалось получить курс валют",
	ratesFromCache: "(сервис недоступен, показаны сохраненные курсы)",
	allDone: "Promise.all: оба запроса выполнены",
	allRejected: "Promise.all отклонен: один из запросов не удался, поэтому результата нет",
	settled: (weather: string, rates: string) =>
		`Promise.allSettled: погода - ${weather}, курсы - ${rates}`,
	raceWeatherFirst: "первой ответила погода",
	raceRatesFirst: "первыми ответили курсы",
	race: (winner: string, ms: number) => `Promise.race: ${winner} (${ms} мс)`,
	raceFailed: "Promise.race: первым завершился запрос с ошибкой",
	any: (source: string) => `Promise.any: быстрее ответил ${source}`,
	anyFailed: "Promise.any: оба источника курсов недоступны",
	chainThen: "then: данные получены",
	chainCatch: "catch: запрос завершился ошибкой",
	chainFinally: "finally: запрос завершен",
	chain: "Цепочка:",

	noCity: "Напиши /city и свой город",
	cityExample: "например: /city Астана",
	cityNotFound: (city: string) => `Город «${city}» не найден, проверьте название`,
	citySaved: (city: string) => `Запомнил город: ${city}`,
	askName: "Напиши /name и свое имя, например: /name Анна",
	nameSaved: (name: string) => `Запомнил имя: ${name}`,
	askCountry: "Напиши /country и свою страну, например: /country Казахстан",
	countrySaved: (country: string) => `Запомнил страну: ${country}`,
	askAge: "Напиши возраст числом от 1 до 120, например: /age 25",
	ageSaved: (age: number) => `Запомнил возраст: ${age}`,
	askLanguage: "Выбери язык: /lang ru или /lang en",
	languageSaved: "Язык: русский",

	meTitle: "Вот что я помню:",
	meName: "Имя",
	meCountry: "Страна",
	meAge: "Возраст",
	meCity: "Город",
	meLanguage: "Язык",
	languageName: "русский",
	notSet: "не указано",
	saveFailed: "Не удалось сохранить, попробуйте позже",
	failed: "Что-то пошло не так, попробуйте еще раз",
};

export type Texts = typeof ru;

const en: Texts = {
	greeting:
		"I show the weather and exchange rates.\n\n" +
		"/city Astana — remember your city\n" +
		"/name Anna — remember your name\n" +
		"/country Kazakhstan — remember your country\n" +
		"/age 25 — remember your age\n" +
		"/lang ru — switch to Russian\n" +
		"/me — what I remember about you\n" +
		"/weather — weather\n" +
		"/rates — exchange rates\n" +
		"/all — Promise.all\n" +
		"/settled — Promise.allSettled\n" +
		"/race — Promise.race\n" +
		"/any — Promise.any\n" +
		"/chain — then/catch/finally\n\n" +
		"You can also just type “weather”, “dollar rate”, “all at once” or press a button.",
	hello: (name) => `Hi, ${name}!`,
	commands: [
		{ command: "city", description: "Remember city: /city Astana" },
		{ command: "weather", description: "Weather in your city" },
		{ command: "rates", description: "Exchange rates to tenge" },
		{ command: "name", description: "Remember name: /name Anna" },
		{ command: "country", description: "Remember country: /country Kazakhstan" },
		{ command: "age", description: "Remember age: /age 25" },
		{ command: "lang", description: "Change language: /lang ru" },
		{ command: "me", description: "What I remember about you" },
		{ command: "all", description: "Promise.all" },
		{ command: "settled", description: "Promise.allSettled" },
		{ command: "race", description: "Promise.race" },
		{ command: "any", description: "Promise.any" },
		{ command: "chain", description: "then/catch/finally" },
	],
	weatherButton: "⛅ Weather",
	ratesButton: "💱 Rates",
	meButton: "👤 About me",

	weather: (city, temperature, wind) => `${city}: now ${temperature} °C\nWind ${wind} km/h`,
	weatherFailed: "Could not get the weather",
	weatherTimeout: "The weather service is too slow, please try later",
	rates: (usd, eur, cny, cross) =>
		`USD to KZT: ${usd}\nEUR to KZT: ${eur}\nCNY to KZT: ${cny}\nEUR/USD cross rate via KZT: ${cross}`,
	ratesFailed: "Could not get the exchange rates",
	ratesFromCache: "(the service is unavailable, showing saved rates)",
	allDone: "Promise.all: both requests succeeded",
	allRejected: "Promise.all rejected: one of the requests failed, so there is no result",
	settled: (weather, rates) => `Promise.allSettled: weather - ${weather}, rates - ${rates}`,
	raceWeatherFirst: "the weather answered first",
	raceRatesFirst: "the rates answered first",
	race: (winner, ms) => `Promise.race: ${winner} (${ms} ms)`,
	raceFailed: "Promise.race: the first request to finish failed",
	any: (source) => `Promise.any: ${source} answered faster`,
	anyFailed: "Promise.any: both rate sources are unavailable",
	chainThen: "then: data received",
	chainCatch: "catch: the request failed",
	chainFinally: "finally: the request is finished",
	chain: "Chain:",

	noCity: "Send /city and your city",
	cityExample: "for example: /city Astana",
	cityNotFound: (city) => `City “${city}” not found, please check the name`,
	citySaved: (city) => `City saved: ${city}`,
	askName: "Send /name and your name, for example: /name Anna",
	nameSaved: (name) => `Name saved: ${name}`,
	askCountry: "Send /country and your country, for example: /country Kazakhstan",
	countrySaved: (country) => `Country saved: ${country}`,
	askAge: "Send your age as a number from 1 to 120, for example: /age 25",
	ageSaved: (age) => `Age saved: ${age}`,
	askLanguage: "Choose a language: /lang ru or /lang en",
	languageSaved: "Language set: English",

	meTitle: "Here is what I remember:",
	meName: "Name",
	meCountry: "Country",
	meAge: "Age",
	meCity: "City",
	meLanguage: "Language",
	languageName: "English",
	notSet: "not set",
	saveFailed: "Could not save, please try later",
	failed: "Something went wrong, please try again",
};

export const TEXTS: Record<Language, Texts> = { ru, en };
