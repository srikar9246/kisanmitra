import { callAiApi } from './aiApiClient';
import type {
  Alert,
  ChatMessage,
  CropPricePrediction,
  CropYieldRequest,
  CropYieldResponse,
  CSATier,
  CuratedItem,
  DiseaseReport,
  DynamicSubscriptionPreferences,
  IndianAgriNewsResponse,
  Livestock,
  LivestockHealthAnalysis,
  MicroclimateAnalysis,
  NegotiationResponse,
  NegotiationTerms,
  ParsedCommand,
  ParsedListItem,
  PlantingRecommendationResponse,
  PlantingRequest,
  PriceBrokerAnalysis,
  ProfitForecastRequest,
  ProfitForecastResponse,
  RecipeResponse,
  SoilHealthReport,
  WeatherData,
  WeeklyProduceItem,
  Zone,
} from '../types';

type AlertDraft = Omit<Alert, 'id' | 'uid' | 'status' | 'createdAt' | 'relatedView' | 'relatedEntityId'>;

export const getRecipesForIngredients = async (
  ingredients: string[],
  availableCrops: string[],
  dietaryPrefs: string[] = [],
  recipeCount: number = 3,
  language: string = 'en',
): Promise<RecipeResponse> =>
  callAiApi<
    RecipeResponse,
    {
      ingredients: string[];
      availableCrops: string[];
      dietaryPrefs: string[];
      recipeCount: number;
      language: string;
    }
  >({
    action: 'getRecipesForIngredients',
    payload: { ingredients, availableCrops, dietaryPrefs, recipeCount, language },
  });

export const getWeatherForecast = async (location: string): Promise<WeatherData> =>
  callAiApi<WeatherData, { location: string }>({
    action: 'getWeatherForecast',
    payload: { location },
  });

export const getCoordinatesForLocation = async (locationName: string): Promise<{ lat: number; lng: number }> =>
  callAiApi<{ lat: number; lng: number }, { locationName: string }>({
    action: 'getCoordinatesForLocation',
    payload: { locationName },
  });

export const detectCropDisease = async (
  imageBase64: string,
  mimeType: string,
  language: string = 'en',
): Promise<DiseaseReport> =>
  callAiApi<DiseaseReport, { imageBase64: string; mimeType: string; language: string }>({
    action: 'detectCropDisease',
    payload: { imageBase64, mimeType, language },
  });

export const analyzeSoilHealth = async (
  imageBase64: string,
  mimeType: string,
  language: string = 'en',
): Promise<SoilHealthReport> =>
  callAiApi<SoilHealthReport, { imageBase64: string; mimeType: string; language: string }>({
    action: 'analyzeSoilHealth',
    payload: { imageBase64, mimeType, language },
  });

export const getLivestockHealthAnalysis = async (
  animal: Livestock,
  language: string = 'en',
): Promise<LivestockHealthAnalysis> =>
  callAiApi<LivestockHealthAnalysis, { animal: Livestock; language: string }>({
    action: 'getLivestockHealthAnalysis',
    payload: { animal, language },
  });

export const getPlantingRecommendations = async (
  request: PlantingRequest,
  language: string = 'en',
): Promise<PlantingRecommendationResponse> =>
  callAiApi<PlantingRecommendationResponse, { request: PlantingRequest; language: string }>({
    action: 'getPlantingRecommendations',
    payload: { request, language },
  });

export const getMarketPricePrediction = async (
  cropName: string,
  location: string,
  startDate: string,
  endDate: string,
  language: string = 'en',
): Promise<CropPricePrediction> =>
  callAiApi<
    CropPricePrediction,
    { cropName: string; location: string; startDate: string; endDate: string; language: string }
  >({
    action: 'getMarketPricePrediction',
    payload: { cropName, location, startDate, endDate, language },
  });

export const getProfitForecast = async (
  request: ProfitForecastRequest,
  language: string = 'en',
): Promise<ProfitForecastResponse> =>
  callAiApi<ProfitForecastResponse, { request: ProfitForecastRequest; language: string }>({
    action: 'getProfitForecast',
    payload: { request, language },
  });

export const getIndianAgriNews = async (
  location?: string,
  topic?: string,
  timeFilter?: string,
  language: string = 'en',
): Promise<IndianAgriNewsResponse> =>
  callAiApi<IndianAgriNewsResponse, { location?: string; topic?: string; timeFilter?: string; language: string }>({
    action: 'getIndianAgriNews',
    payload: { location, topic, timeFilter, language },
  });

export const getChatbotResponse = async (history: ChatMessage[], language: string = 'en'): Promise<string> =>
  callAiApi<string, { history: ChatMessage[]; language: string }>({
    action: 'getChatbotResponse',
    payload: { history, language },
  });

export const getOpeningOffer = async (terms: NegotiationTerms, language: string = 'en'): Promise<string> =>
  callAiApi<string, { terms: NegotiationTerms; language: string }>({
    action: 'getOpeningOffer',
    payload: { terms, language },
  });

export const getNextNegotiationStep = async (
  terms: NegotiationTerms,
  history: ChatMessage[],
  language: string = 'en',
): Promise<NegotiationResponse> =>
  callAiApi<NegotiationResponse, { terms: NegotiationTerms; history: ChatMessage[]; language: string }>({
    action: 'getNextNegotiationStep',
    payload: { terms, history, language },
  });

export const getCropYieldPrediction = async (
  request: CropYieldRequest,
  language: string = 'en',
): Promise<CropYieldResponse> =>
  callAiApi<CropYieldResponse, { request: CropYieldRequest; language: string }>({
    action: 'getCropYieldPrediction',
    payload: { request, language },
  });

export const getPriceBrokerAnalysis = async (
  cropName: string,
  location: string,
  language: string = 'en',
): Promise<PriceBrokerAnalysis> =>
  callAiApi<PriceBrokerAnalysis, { cropName: string; location: string; language: string }>({
    action: 'getPriceBrokerAnalysis',
    payload: { cropName, location, language },
  });

export const getMicroclimateAnalysis = async (
  coords: { lat: number; lng: number },
  weatherData: WeatherData,
  language: string = 'en',
): Promise<MicroclimateAnalysis> =>
  callAiApi<MicroclimateAnalysis, { coords: { lat: number; lng: number }; weatherData: WeatherData; language: string }>(
    {
      action: 'getMicroclimateAnalysis',
      payload: { coords, weatherData, language },
    },
  );

export const analyzeWeatherForAlerts = async (
  weatherData: WeatherData,
  language: string = 'en',
): Promise<AlertDraft | null> =>
  callAiApi<AlertDraft | null, { weatherData: WeatherData; language: string }>({
    action: 'analyzeWeatherForAlerts',
    payload: { weatherData, language },
  });

export const analyzeMarketPredictionForAlerts = async (
  prediction: CropPricePrediction,
  language: string = 'en',
): Promise<AlertDraft | null> =>
  callAiApi<AlertDraft | null, { prediction: CropPricePrediction; language: string }>({
    action: 'analyzeMarketPredictionForAlerts',
    payload: { prediction, language },
  });

export const parseShoppingList = async (listContent: {
  text?: string;
  imageBase64?: string;
  mimeType?: string;
}): Promise<ParsedListItem[]> =>
  callAiApi<ParsedListItem[], { text?: string; imageBase64?: string; mimeType?: string }>({
    action: 'parseShoppingList',
    payload: listContent,
  });

export const curateDynamicBox = async (
  preferences: DynamicSubscriptionPreferences,
  availableProduce: WeeklyProduceItem[],
  tier: CSATier,
): Promise<CuratedItem[]> =>
  callAiApi<
    CuratedItem[],
    {
      preferences: DynamicSubscriptionPreferences;
      availableProduce: WeeklyProduceItem[];
      tier: CSATier;
    }
  >({
    action: 'curateDynamicBox',
    payload: { preferences, availableProduce, tier },
  });

export const getIrrigationRecommendation = async (
  zone: Zone,
  weather: WeatherData,
  language: string = 'en',
): Promise<string> =>
  callAiApi<string, { zone: Zone; weather: WeatherData; language: string }>({
    action: 'getIrrigationRecommendation',
    payload: { zone, weather, language },
  });

export const parseUserCommand = async (command: string): Promise<ParsedCommand> =>
  callAiApi<ParsedCommand, { command: string }>({
    action: 'parseUserCommand',
    payload: { command },
  });
