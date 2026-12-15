const { GoogleGenAI } = require('@google/genai');

const embeddingModel = process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001';
const textModel = process.env.GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite';
const embeddingDimensions = Number(process.env.GEMINI_EMBEDDING_DIMENSIONS || 768);

let client;

const getClient = () => {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not configured.');
  client ||= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
};

const embedText = async (text, taskType = 'RETRIEVAL_DOCUMENT') => {
  const response = await getClient().models.embedContent({
    model: embeddingModel,
    contents: text,
    config: { taskType, outputDimensionality: embeddingDimensions },
  });
  const values = response.embeddings?.[0]?.values;
  if (!Array.isArray(values) || values.length !== embeddingDimensions) {
    throw new Error('Gemini returned an invalid embedding vector.');
  }
  return values;
};

const generateJson = async (prompt) => {
  const response = await getClient().models.generateContent({
    model: textModel,
    contents: prompt,
    config: { responseMimeType: 'application/json' },
  });
  const text = response.text?.trim();
  if (!text) throw new Error('Gemini returned an empty response.');
  return JSON.parse(text.replace(/^```json\s*|\s*```$/g, ''));
};

module.exports = { embedText, generateJson, embeddingModel, embeddingDimensions };
