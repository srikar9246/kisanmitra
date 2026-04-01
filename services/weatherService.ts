export {
  analyzeWeatherForAlerts,
  getCoordinatesForLocation,
  getIrrigationRecommendation,
  getMicroclimateAnalysis,
  getWeatherForecast,
} from './geminiService';

export const extractJson = (text: string): string => {
  if (!text) {
    return '';
  }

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
};

const getLanguageName = (lang: string = 'en'): string => {
  const names: Record<string, string> = { en: 'English', hi: 'Hindi', te: 'Telugu' };
  return names[lang] || 'English';
};

export const getLanguageInstruction = (lang: string = 'en'): string =>
  `You MUST provide all natural language text (descriptions, titles, instructions, analysis, reasons, etc.) in ${getLanguageName(
    lang,
  )}. Keep JSON keys and structural identifiers in English as per the schema, but translate the values that are shown to the user.`;
