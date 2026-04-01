interface AiApiRequest<TPayload> {
  action: string;
  payload: TPayload;
}

interface AiApiResponse<TResult> {
  data?: TResult;
  error?: string;
}

const DEFAULT_AI_API_BASE = '/api';

const getAiApiBase = (): string => {
  const configuredBase = import.meta.env.VITE_AI_API_BASE_URL;
  if (!configuredBase) return DEFAULT_AI_API_BASE;
  return configuredBase.endsWith('/') ? configuredBase.slice(0, -1) : configuredBase;
};

export const callAiApi = async <TResult, TPayload>(request: AiApiRequest<TPayload>): Promise<TResult> => {
  const response = await fetch(`${getAiApiBase()}/ai`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  });

  const result = (await response.json()) as AiApiResponse<TResult>;

  if (!response.ok || result.error) {
    throw new Error(result.error || `AI API request failed with status ${response.status}`);
  }

  if (result.data === undefined) {
    throw new Error('AI API returned an empty response.');
  }

  return result.data;
};
