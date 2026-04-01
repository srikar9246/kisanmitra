/* global Buffer, console, process */
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { GoogleGenAI, Type } from '@google/genai';
import Exa from 'exa-js';

const env = loadEnvFile('.env.local');
const port = Number(env.AI_SERVER_PORT || process.env.AI_SERVER_PORT || 8787);
const host = process.env.AI_SERVER_HOST || '127.0.0.1';

const geminiApiKey = env.GEMINI_API_KEY || process.env.GEMINI_API_KEY;
const exaApiKey = env.EXA_API_KEY || process.env.EXA_API_KEY;

if (!geminiApiKey) {
  throw new Error('GEMINI_API_KEY environment variable is required for the AI server.');
}

if (!exaApiKey) {
  throw new Error('EXA_API_KEY environment variable is required for the AI server.');
}

const ai = new GoogleGenAI({ apiKey: geminiApiKey });
const exa = new Exa(exaApiKey);

const diseaseReportCache = new Map();
const soilHealthCache = new Map();
const weatherCache = new Map();
const coordinatesCache = new Map();
const recipeCache = new Map();

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) {
    return {};
  }

  return readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .reduce((accumulator, line) => {
      const trimmedLine = line.trim();
      if (!trimmedLine || trimmedLine.startsWith('#')) {
        return accumulator;
      }

      const separatorIndex = trimmedLine.indexOf('=');
      if (separatorIndex === -1) {
        return accumulator;
      }

      const key = trimmedLine.slice(0, separatorIndex).trim();
      const value = trimmedLine
        .slice(separatorIndex + 1)
        .trim()
        .replace(/^['"]|['"]$/g, '');
      accumulator[key] = value;
      return accumulator;
    }, {});
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  response.end(JSON.stringify(payload));
}

function handleGeminiError(error, context) {
  console.error(`Error ${context}:`, error);
  if (
    error instanceof Error &&
    (error.message.includes('429') || error.message.toUpperCase().includes('RESOURCE_EXHAUSTED'))
  ) {
    throw new Error('API request limit reached. Please try again in a few minutes.');
  }
  if (error instanceof SyntaxError) {
    throw new Error('Failed to parse the data from the AI. The format was unexpected.');
  }
  throw new Error(`An AI error occurred while ${context}.`);
}

function extractJson(text) {
  if (!text) return '';
  const markdownMatch = text.match(/```json\s*([\s\S]*?)\s*```/);
  if (markdownMatch?.[1]) {
    return markdownMatch[1];
  }
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  const firstBracket = text.indexOf('[');
  const lastBracket = text.lastIndexOf(']');
  if (firstBrace !== -1 && lastBrace > firstBrace && (firstBracket === -1 || firstBrace < firstBracket)) {
    return text.substring(firstBrace, lastBrace + 1);
  }
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    return text.substring(firstBracket, lastBracket + 1);
  }
  return text.trim();
}

function getLanguageName(lang = 'en') {
  const names = { en: 'English', hi: 'Hindi', te: 'Telugu' };
  return names[lang] || 'English';
}

function getLanguageInstruction(lang = 'en') {
  return `You MUST provide all natural language text (descriptions, titles, instructions, analysis, reasons, etc.) in ${getLanguageName(
    lang,
  )}. Keep JSON keys and structural identifiers in English as per the schema, but translate the values that are shown to the user.`;
}

function getWeatherConditionFromWMO(code) {
  const wmoMap = {
    0: 'Clear Sky',
    1: 'Mainly Clear',
    2: 'Partly Cloudy',
    3: 'Overcast',
    45: 'Fog',
    48: 'Depositing Rime Fog',
    51: 'Light Drizzle',
    53: 'Moderate Drizzle',
    55: 'Dense Drizzle',
    56: 'Light Freezing Drizzle',
    57: 'Dense Freezing Drizzle',
    61: 'Slight Rain',
    63: 'Moderate Rain',
    65: 'Heavy Rain',
    66: 'Light Freezing Rain',
    67: 'Heavy Freezing Rain',
    71: 'Slight Snow Fall',
    73: 'Moderate Snow Fall',
    75: 'Heavy Snow Fall',
    77: 'Snow Grains',
    80: 'Slight Rain Showers',
    81: 'Moderate Rain Showers',
    82: 'Violent Rain Showers',
    85: 'Slight Snow Showers',
    86: 'Heavy Snow Showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with Hail',
    99: 'Thunderstorm with Heavy Hail',
  };
  return wmoMap[code] || 'Unknown';
}

function getSeasonalContext(latitude, date = new Date()) {
  const month = date.getMonth();
  const isNorthernHemisphere = latitude >= 0;
  let season;

  if (isNorthernHemisphere) {
    if (month >= 2 && month <= 4) season = 'Spring';
    else if (month >= 5 && month <= 7) season = 'Summer';
    else if (month >= 8 && month <= 10) season = 'Autumn';
    else season = 'Winter';
  } else {
    if (month >= 8 && month <= 10) season = 'Spring';
    else if (month >= 11 || month <= 1) season = 'Summer';
    else if (month >= 2 && month <= 4) season = 'Autumn';
    else season = 'Winter';
  }

  switch (season) {
    case 'Spring':
      return `It's ${season}. Expect milder weather with a mix of sun and rain as temperatures rise.`;
    case 'Summer':
      return `It's ${season}. Expect warm to hot temperatures and longer daylight hours.`;
    case 'Autumn':
      return `It's ${season}. Expect cooler temperatures and changing foliage.`;
    case 'Winter':
      return `It's ${season}. Expect cold temperatures, with potential for frost or snow depending on the region.`;
    default:
      return 'Weather conditions are typical for the current season.';
  }
}

async function getCoordinatesForLocation(locationName) {
  const cacheKey = locationName.trim().toLowerCase();
  if (coordinatesCache.has(cacheKey)) return coordinatesCache.get(cacheKey);

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Provide the latitude and longitude for the location: "${locationName}". Respond ONLY with JSON.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            lat: { type: Type.NUMBER },
            lng: { type: Type.NUMBER },
          },
          required: ['lat', 'lng'],
        },
      },
    });
    const coords = JSON.parse(response.text || '{}');
    coordinatesCache.set(cacheKey, coords);
    return coords;
  } catch (error) {
    return handleGeminiError(error, `getting coordinates for "${locationName}"`);
  }
}

async function getWeatherForecast(location) {
  const cacheKey = location.trim().toLowerCase();
  if (weatherCache.has(cacheKey)) return weatherCache.get(cacheKey);

  try {
    const { lat, lng } = await getCoordinatesForLocation(location);
    const params = new globalThis.URLSearchParams({
      latitude: lat.toString(),
      longitude: lng.toString(),
      current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min',
      forecast_days: '5',
      timezone: 'auto',
    });

    const weatherResponse = await globalThis.fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
    if (!weatherResponse.ok) {
      throw new Error(`Failed to fetch weather data: ${weatherResponse.statusText}`);
    }

    const data = await weatherResponse.json();
    if (data.error) {
      throw new Error(`Open-Meteo API Error: ${data.reason}`);
    }

    const weatherData = {
      currentWeather: {
        temperature: Math.round(data.current?.temperature_2m || 0),
        condition: getWeatherConditionFromWMO(data.current?.weather_code || 0),
        humidity: data.current?.relative_humidity_2m || 0,
        windSpeed: Math.round(data.current?.wind_speed_10m || 0),
      },
      dailyForecast: (data.daily?.time || []).map((dateString, index) => ({
        day: new Date(dateString).toLocaleDateString('en-US', { weekday: 'short' }),
        high: Math.round(data.daily.temperature_2m_max[index] || 0),
        low: Math.round(data.daily.temperature_2m_min[index] || 0),
        condition: getWeatherConditionFromWMO(data.daily.weather_code[index] || 0),
      })),
      seasonalContext: getSeasonalContext(lat),
    };

    weatherCache.set(cacheKey, weatherData);
    return weatherData;
  } catch (error) {
    return handleGeminiError(error, `fetching weather forecast for "${location}"`);
  }
}

async function getRecipesForIngredients({
  ingredients,
  availableCrops,
  dietaryPrefs = [],
  recipeCount = 3,
  language = 'en',
}) {
  const cacheKey = `recipes|${[...ingredients].sort().join(',')}|${[...availableCrops]
    .sort()
    .join(',')}|${[...dietaryPrefs].sort().join(',')}|count:${recipeCount}|lang:${language}`;
  if (recipeCache.has(cacheKey)) return recipeCache.get(cacheKey);

  try {
    const cropsListStr = availableCrops.length > 0 ? availableCrops.join(', ') : 'No fresh crops currently listed.';
    const prefsStr = dietaryPrefs.length > 0 ? `Dietary Restrictions: ${dietaryPrefs.join(', ')}.` : '';

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `User has: "${ingredients.join(', ')}". Local Marketplace has: "${cropsListStr}". ${prefsStr} Desired Recipe Count: ${recipeCount}`,
      config: {
        systemInstruction: `You are a creative world-class chef specializing in Indian Cuisine.
ALWAYS generate EXACTLY ${recipeCount} high-quality recipes using the user's pantry items.
Focus on diverse Indian dishes such as Curries, Rice Items (Biryani, Pulao), Dals, and Starters.
STRICTLY adhere to these dietary preferences if provided: ${dietaryPrefs.join(', ')}.
RULES:
1. Provide a FULL list of ingredients for every recipe.
2. For each ingredient, set "availableOnMarket" to true if it matches an item in the 'Local Marketplace' list provided.
3. Assume standard pantry staples like oil, salt, and basic spices are available.
4. ${getLanguageInstruction(language)}
RESPONSE: Return valid JSON with a "recipes" array containing exactly ${recipeCount} items.`,
        thinkingConfig: { thinkingBudget: 0 },
        responseMimeType: 'application/json',
      },
    });

    const data = JSON.parse(extractJson(response.text || ''));
    const result = { recipes: data.recipes };
    recipeCache.set(cacheKey, result);
    return result;
  } catch (error) {
    return handleGeminiError(error, 'generating recipes');
  }
}

async function detectCropDisease({ imageBase64, mimeType, language = 'en' }) {
  const cacheKey = `${imageBase64}|lang:${language}`;
  if (diseaseReportCache.has(cacheKey)) return diseaseReportCache.get(cacheKey);

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: {
        parts: [
          { inlineData: { data: imageBase64, mimeType } },
          { text: `Analyze plant disease. Respond in JSON. ${getLanguageInstruction(language)}` },
        ],
      },
      config: { responseMimeType: 'application/json' },
    });
    const report = JSON.parse(response.text || '{}');
    diseaseReportCache.set(cacheKey, report);
    return report;
  } catch (error) {
    return handleGeminiError(error, 'detecting crop disease');
  }
}

async function analyzeSoilHealth({ imageBase64, mimeType, language = 'en' }) {
  const cacheKey = `${imageBase64}|lang:${language}`;
  if (soilHealthCache.has(cacheKey)) return soilHealthCache.get(cacheKey);

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: {
        parts: [
          { inlineData: { data: imageBase64, mimeType } },
          { text: `Analyze soil health. Respond in JSON. ${getLanguageInstruction(language)}` },
        ],
      },
      config: { responseMimeType: 'application/json' },
    });
    const report = JSON.parse(response.text || '{}');
    soilHealthCache.set(cacheKey, report);
    return report;
  } catch (error) {
    return handleGeminiError(error, 'analyzing soil health');
  }
}

async function getLivestockHealthAnalysis({ animal, language = 'en' }) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Vet analysis for ${animal.type} ${animal.breed}. Health context: ${animal.healthStatus}. Notes: ${
        animal.notes || 'None'
      }. JSON format. ${getLanguageInstruction(language)}`,
      config: { responseMimeType: 'application/json' },
    });
    return JSON.parse(response.text || '{}');
  } catch (error) {
    return handleGeminiError(error, 'getting livestock health analysis');
  }
}

async function getPlantingRecommendations({ request, language = 'en' }) {
  try {
    const currentDate = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Today is ${currentDate}. Provide planting recommendations for ${request.cropType} in ${request.location} considering soil type ${request.soilType}. Previous crop: ${
        request.previousCrop || 'None'
      }. Determine the current growing season (like Zaid/Summer, Kharif, or Rabi) based on this date and location. ${getLanguageInstruction(
        language,
      )}`,
      config: { responseMimeType: 'application/json' },
    });
    return JSON.parse(response.text || '{}');
  } catch (error) {
    return handleGeminiError(error, 'getting planting recommendations');
  }
}

async function getMarketPricePrediction({ cropName, location, startDate, endDate, language = 'en' }) {
  try {
    const exaResults = await exa.searchAndContents(
      `Current market price prediction and trends for ${cropName} in ${location} ${startDate} to ${endDate}`,
      { type: 'auto', numResults: 3, text: { maxCharacters: 5000 } },
    );
    const context = exaResults.results.map((result) => `Source: ${result.title}\n${result.text}`).join('\n\n');

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Using this real-time web context: ${context}\n\nProvide Market price prediction for ${cropName} in ${location}. ${getLanguageInstruction(
        language,
      )} Respond STRICTLY with a valid JSON object matching this schema, no markdown or conversational text:
{
  "cropName": "${cropName}",
  "location": "${location}",
  "currentPrice": number,
  "predictedPriceNextMonth": number,
  "priceUnit": string,
  "trend": "up" | "down" | "stable",
  "analysis": string,
  "historicalData": [{"month": string, "price": number}],
  "predictedData": [{"month": string, "price": number}]
}`,
    });

    const parsed = JSON.parse(extractJson(response.text || '{}'));
    const sources = exaResults.results.map((result) => ({ uri: result.url, title: result.title || 'Source' }));
    return { ...parsed, sources };
  } catch (error) {
    return handleGeminiError(error, 'getting market price prediction');
  }
}

async function getProfitForecast({ request, language = 'en' }) {
  try {
    const exaResults = await exa.searchAndContents(
      `Profit margin forecast, demand, and analysis for ${request.cropName} in ${request.location}`,
      { type: 'auto', numResults: 3, text: { maxCharacters: 5000 } },
    );
    const context = exaResults.results.map((result) => `Source: ${result.title}\n${result.text}`).join('\n\n');

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Using this real-time web context: ${context}\n\nProvide Profit forecast for ${request.cropName} in ${request.location}. ${getLanguageInstruction(
        language,
      )} Respond STRICTLY with a valid JSON object matching this schema, no markdown or conversational text:
{
  "predictedMarketPrice": number,
  "priceUnit": string,
  "totalRevenue": number,
  "netProfitOrLoss": number,
  "returnOnInvestment": number,
  "analysis": string,
  "alternativeCrops": [{"cropName": string, "profitMarginChange": string, "reasoning": string}]
}`,
    });

    const parsed = JSON.parse(extractJson(response.text || '{}'));
    const sources = exaResults.results.map((result) => ({ uri: result.url, title: result.title || 'Source' }));
    return { ...parsed, sources };
  } catch (error) {
    return handleGeminiError(error, 'getting profit forecast');
  }
}

async function getIndianAgriNews({ location, topic, timeFilter, language = 'en' }) {
  try {
    const topicQuery = topic ? ` about ${topic}` : '';
    const exaOptions = { category: 'news', type: 'auto', numResults: 25, text: { maxCharacters: 5000 } };

    if (timeFilter) {
      const now = new Date();
      let daysToSub = 0;
      if (timeFilter === '1d') daysToSub = 1;
      else if (timeFilter === '7d') daysToSub = 7;
      else if (timeFilter === '30d') daysToSub = 30;
      else if (timeFilter === '90d') daysToSub = 90;
      else if (timeFilter === '180d') daysToSub = 180;
      if (daysToSub > 0) {
        now.setDate(now.getDate() - daysToSub);
        exaOptions.startPublishedDate = now.toISOString();
      }
    }

    const exaResults = await exa.searchAndContents(
      `Latest agriculture news ${location || 'national'}${topicQuery}`,
      exaOptions,
    );
    const context = exaResults.results.map((result) => `Source: ${result.title}\n${result.text}`).join('\n\n');

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Using this real-time news context: ${context}\n\nProvide Indian agri news for ${location || 'national'}${
        topic ? ` focused on ${topic}` : ''
      }. ${getLanguageInstruction(
        language,
      )} You MUST extract and return up to 10 distinct news articles, exactly 5 related government schemes, and exactly 5 financial incentives. If the text does not contain enough specific schemes or incentives, use your knowledge base to fill out the remaining slots with highly relevant national or state-level agricultural schemes and incentives. Respond STRICTLY with a valid JSON object matching this schema, no markdown or conversational text:
{
  "news": [{"title": string, "summary": string, "source": string, "url": string, "publishedDate": string}],
  "schemes": [{"name": string, "description": string, "benefits": ["string"], "eligibility": string, "howToApply": string, "officialLink": string}],
  "incentives": [{"name": string, "description": string, "benefitAmount": string, "eligibility": string, "applicationProcess": string, "link": string}]
}`,
    });

    const parsed = JSON.parse(extractJson(response.text || '{}'));
    const sources = exaResults.results.map((result) => ({ uri: result.url, title: result.title || 'Source' }));
    return { ...parsed, sources };
  } catch (error) {
    return handleGeminiError(error, 'getting Indian agri news');
  }
}

async function getChatbotResponse({ history, language = 'en' }) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: history.map((message) => ({ role: message.role, parts: [{ text: message.content }] })),
      config: {
        systemInstruction: `You are AgriGenius AI. Help farmers. 5-6 bullet points. ${getLanguageInstruction(language)}`,
      },
    });
    return response.text || '';
  } catch (error) {
    return handleGeminiError(error, 'getting chatbot response');
  }
}

async function getOpeningOffer({ terms, language = 'en' }) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `You are an AI negotiating for a farmer (${terms.farmerName}). The farmer is selling ${terms.quantity} ${terms.unit} of ${terms.crop}. Target price is ${terms.targetPrice} ${terms.currency}. Write a short, friendly 2-sentence opening message to a potential buyer kicking off the negotiation. ${getLanguageInstruction(
        language,
      )}`,
    });
    return (
      response.text ||
      `Hello! I see you're interested in purchasing ${terms.quantity} ${terms.unit} of ${terms.crop}. My starting offer is ${terms.targetPrice} ${terms.currency} per ${terms.unit}. What do you think?`
    );
  } catch (error) {
    return handleGeminiError(error, 'generating opening offer');
  }
}

async function getNextNegotiationStep({ terms, history, language = 'en' }) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `As an AI agent negotiating for a farmer, generate the next response. Target price is ${
        terms.targetPrice
      }, lowest acceptable is ${terms.lowestPrices[0] || terms.targetPrice}. ${getLanguageInstruction(
        language,
      )} Respond in JSON matching the schema. Crop: ${terms.crop}. Quantity: ${terms.quantity} ${terms.unit}. Currency: ${
        terms.currency
      }. History: ${JSON.stringify(history)}`,
      config: { responseMimeType: 'application/json' },
    });
    return JSON.parse(
      response.text ||
        '{"suggestion":"I am unable to process that rate right now. Let us reconsider.","isDealClose":false}',
    );
  } catch (error) {
    return handleGeminiError(error, 'getting next negotiation step');
  }
}

async function getCropYieldPrediction({ request, language = 'en' }) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Provide a detailed crop yield prediction for ${request.crop} in ${request.location}. Assume cultivation area: ${request.area} ${request.areaUnit}. Soil type: ${request.soilType}. Include historical yield trends and major influencing factors. ${getLanguageInstruction(
        language,
      )}`,
      config: { responseMimeType: 'application/json' },
    });
    return JSON.parse(response.text || '{}');
  } catch (error) {
    return handleGeminiError(error, 'getting yield prediction');
  }
}

async function getPriceBrokerAnalysis({ cropName, location, language = 'en' }) {
  try {
    const exaResults = await exa.searchAndContents(
      `Broker price analysis, trends, and demand for ${cropName} in ${location}`,
      {
        type: 'auto',
        numResults: 3,
        text: { maxCharacters: 5000 },
      },
    );
    const context = exaResults.results.map((result) => `Source: ${result.title}\n${result.text}`).join('\n\n');

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Using this real-time web context: ${context}\n\nProvide Broker price analysis for ${cropName} in ${location}. ${getLanguageInstruction(
        language,
      )} Respond in JSON.`,
    });
    const parsed = JSON.parse(extractJson(response.text || '{}'));
    const sources = exaResults.results.map((result) => ({ uri: result.url, title: result.title || 'Source' }));
    return { ...parsed, sources };
  } catch (error) {
    return handleGeminiError(error, 'getting broker analysis');
  }
}

async function getMicroclimateAnalysis({ coords, weatherData, language = 'en' }) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Microclimate division for farm at ${coords.lat}, ${coords.lng}. Weather: ${JSON.stringify(
        weatherData,
      )}. ${getLanguageInstruction(language)} Respond in JSON.`,
      config: { responseMimeType: 'application/json' },
    });
    return JSON.parse(response.text || '{}');
  } catch (error) {
    return handleGeminiError(error, 'getting microclimate analysis');
  }
}

async function analyzeWeatherForAlerts({ weatherData, language = 'en' }) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Agricultural risk analysis for: ${JSON.stringify(weatherData)}.\n\n${getLanguageInstruction(
        language,
      )} Respond strictly with JSON containing 'severity' and 'message' (in ${getLanguageName(
        language,
      )}) fields if a significant alert should be raised, otherwise respond with {}. Do not include markdown formatting like \`\`\`json.`,
    });
    const data = JSON.parse(extractJson(response.text || '{}') || response.text || '{}');
    return data.severity ? { type: 'weather', ...data } : null;
  } catch (error) {
    return handleGeminiError(error, 'analyzing weather alerts');
  }
}

async function analyzeMarketPredictionForAlerts({ prediction, language = 'en' }) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Market risk analysis for: ${JSON.stringify(prediction)}.\n\n${getLanguageInstruction(
        language,
      )} Respond strictly with JSON containing 'severity' and 'message' (in ${getLanguageName(
        language,
      )}) fields if a significant alert should be raised, otherwise respond with {}. Do not include markdown formatting like \`\`\`json.`,
    });
    const data = JSON.parse(extractJson(response.text || '{}') || response.text || '{}');
    return data.severity ? { type: 'market', ...data } : null;
  } catch (error) {
    return handleGeminiError(error, 'analyzing market alerts');
  }
}

async function parseShoppingList(payload) {
  try {
    const instructionText = payload.text
      ? "Extract list of grocery/produce items. If quantity or unit is not specified, default to 1 'unit'. Respond ONLY with a JSON array."
      : "Extract list of grocery/produce items from the image. If quantity or unit is not specified, default to 1 'unit'. Respond ONLY with a JSON array.";

    const contentParts = [];
    if (payload.text) {
      contentParts.push({ text: payload.text });
    } else if (payload.imageBase64 && payload.mimeType) {
      contentParts.push({ inlineData: { data: payload.imageBase64, mimeType: payload.mimeType } });
    }
    contentParts.push({ text: instructionText });

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: { role: 'user', parts: contentParts },
      config: { responseMimeType: 'application/json' },
    });
    return JSON.parse(extractJson(response.text || '[]'));
  } catch (error) {
    return handleGeminiError(error, 'parsing shopping list');
  }
}

async function curateDynamicBox({ preferences, availableProduce, tier }) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Curate box for tier ${tier.name} (${tier.price} ${tier.currency}). Preferences: ${JSON.stringify(
        preferences,
      )}. Availability: ${JSON.stringify(availableProduce)}. JSON array.`,
      config: { responseMimeType: 'application/json' },
    });
    return JSON.parse(extractJson(response.text || '[]'));
  } catch (error) {
    return handleGeminiError(error, 'curating dynamic box');
  }
}

async function getIrrigationRecommendation({ zone, weather, language = 'en' }) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Irrigation tip for ${zone.crop} at ${zone.soilMoisture}% moisture. Weather: ${JSON.stringify(
        weather,
      )}. ${getLanguageInstruction(language)} Concise.`,
    });
    return (response.text || '').trim();
  } catch (error) {
    return handleGeminiError(error, 'getting irrigation tip');
  }
}

async function parseUserCommand({ command }) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Parse user intent: "${command}". JSON with action and parameters.`,
      config: { responseMimeType: 'application/json' },
    });
    return JSON.parse(extractJson(response.text || '{}'));
  } catch (error) {
    return handleGeminiError(error, 'parsing user command');
  }
}

const actionHandlers = {
  analyzeMarketPredictionForAlerts,
  analyzeSoilHealth,
  analyzeWeatherForAlerts,
  curateDynamicBox,
  detectCropDisease,
  getChatbotResponse,
  getCoordinatesForLocation: async ({ locationName }) => getCoordinatesForLocation(locationName),
  getCropYieldPrediction,
  getIndianAgriNews,
  getIrrigationRecommendation,
  getLivestockHealthAnalysis,
  getMarketPricePrediction,
  getMicroclimateAnalysis,
  getNextNegotiationStep,
  getOpeningOffer,
  getPlantingRecommendations,
  getPriceBrokerAnalysis,
  getProfitForecast,
  getRecipesForIngredients,
  getWeatherForecast: async ({ location }) => getWeatherForecast(location),
  parseShoppingList,
  parseUserCommand,
};

async function readRequestBody(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

const server = createServer(async (request, response) => {
  if (request.method === 'OPTIONS') {
    sendJson(response, 204, {});
    return;
  }

  if (request.method === 'GET' && request.url === '/health') {
    sendJson(response, 200, { status: 'ok' });
    return;
  }

  if (request.method === 'POST' && request.url === '/api/ai') {
    try {
      const rawBody = await readRequestBody(request);
      const { action, payload } = JSON.parse(rawBody || '{}');

      if (!action || !(action in actionHandlers)) {
        sendJson(response, 400, { error: `Unsupported AI action: ${String(action)}` });
        return;
      }

      const data = await actionHandlers[action](payload || {});
      sendJson(response, 200, { data });
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown AI server error.';
      sendJson(response, 500, { error: message });
      return;
    }
  }

  sendJson(response, 404, { error: 'Not found' });
});

server.listen(port, host, () => {
  console.log(`AI server listening on http://${host}:${port}`);
});
