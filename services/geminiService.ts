import { GoogleGenAI, Type } from "@google/genai";
import { Product } from "../types";

// In a real scenario, this comes strictly from env. 
// For this specific request, we assume process.env.API_KEY is available.
const API_KEY = process.env.API_KEY || ''; 

let aiClient: GoogleGenAI | null = null;

if (API_KEY) {
  aiClient = new GoogleGenAI({ apiKey: API_KEY });
}

export interface EstimatedItem {
  productName: string;
  estimatedQuantity: number;
}

export const analyzeInventoryImage = async (
  base64Image: string, 
  products: Product[]
): Promise<EstimatedItem[]> => {
  if (!aiClient) {
    console.warn("Gemini API Key missing");
    return [];
  }

  // Remove data URI scheme if present
  const base64Data = base64Image.includes('base64,') 
    ? base64Image.split('base64,')[1] 
    : base64Image;

  const productList = products.map(p => p.name).join(', ');

  const prompt = `
    Analyze this image of a storage shelf. 
    Identify the quantity of the following specific products: ${productList}.
    Return a JSON array where each object has "productName" and "estimatedQuantity".
    Only include items you can see. If unsure, do not include.
  `;

  try {
    const response = await aiClient.models.generateContent({
      model: 'gemini-2.5-flash-image', // Optimized for speed and image tasks
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: base64Data
            }
          },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              productName: { type: Type.STRING },
              estimatedQuantity: { type: Type.NUMBER }
            }
          }
        }
      }
    });

    if (response.text) {
      return JSON.parse(response.text) as EstimatedItem[];
    }
    return [];
  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    return [];
  }
};
