import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Let's set a high limit to support uploading larger text representations
  app.use(express.json({ limit: "50mb" }));

  // Dynamic initialization for security, as process.env.GEMINI_API_KEY might be loaded on demand.
  const getAi = () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required");
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  };

  // HEALTH CHECK
  app.get("/api/health", (req, res) => {
    res.json({ status: "healthy", keyExists: !!process.env.GEMINI_API_KEY });
  });

  // 1. EXTRACT SUMMARY
  app.post("/api/summary", async (req, res) => {
    try {
      const { content, docName } = req.body;
      if (!content) {
        return res.status(400).json({ error: "Content is required" });
      }

      console.log(`[MnemoCard Server] Processing summary for: ${docName}`);
      const ai = getAi();
      const prompt = `You are an extremely precise objective study assistant built into MnemoCard.
Your task is to provide a concise yet comprehensive structured summary of the document provided below.

Guidelines:
1. Under no circumstance are you to add facts, opinions, outside details, or trivia that are not present in this document.
2. Stick strictly to the literal facts written in the text.
3. Keep all essential equations, formulas, classifications, definitions, dates, or core academic facts exactly as written.
4. Structure the summary beautifully with headings, lists, and bold text for easy reading on mobile screens.

Document Title: ${docName || "Untitled Material"}
Document Text:
${content}
`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
      });

      res.json({ summary: response.text });
    } catch (error: any) {
      console.error("[MnemoCard Server] Summary error:", error);
      res.status(500).json({ error: error.message || "Failed to generate document summary" });
    }
  });

  // 2. GENERATE ANKI FLASHCARDS
  app.post("/api/generate-cards", async (req, res) => {
    try {
      const { content, docName } = req.body;
      if (!content) {
        return res.status(400).json({ error: "Content is required" });
      }

      console.log(`[MnemoCard Server] Generating study cards for: ${docName}`);
      const ai = getAi();
      const prompt = `You are a world-class Anki flashcard generator.
Your task is to analyze the document content below and output clean, highly effective flashcards to study this material.

Strict Semantic Rules:
1. Do NOT invent, assume, extrapolate, or inject any outside facts or trivia.
2. Do NOT remove or generalize details so much that they lose their original accuracy. Stay completely faithful to standard facts in the text.
3. Format each card as:
   - 'front': A concise, challenging question, conceptual prompt, or active-recall cue.
   - 'back': Active-recall explanation. Make it highly informative and precise, sticking strictly to the document.

Document Title: ${docName || "Untitled Material"}
Document Text:
${content}
`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                front: {
                  type: Type.STRING,
                  description: "The term, question, or conceptual prompt triggering active recall."
                },
                back: {
                  type: Type.STRING,
                  description: "Immediate direct answer. Include precise definitions, facts, or equations from text."
                }
              },
              required: ["front", "back"]
            }
          }
        }
      });

      const textOutput = response.text || "[]";
      let cards = [];
      try {
        cards = JSON.parse(textOutput.trim());
      } catch (e) {
        console.error("[MnemoCard Server] JSON parse error, output was:", textOutput);
        cards = [];
      }

      res.json({ cards });
    } catch (error: any) {
      console.error("[MnemoCard Server] Generate cards error:", error);
      res.status(500).json({ error: error.message || "Failed to generate study cards" });
    }
  });

  // 2B. SCAN CAMERA SNAPSHOT or NOTES IMAGE TO DOCUMENT AND CARDS
  app.post("/api/scan-document", async (req, res) => {
    try {
      const { image, mimeType } = req.body;
      if (!image) {
        return res.status(400).json({ error: "Image base64 data is required" });
      }

      console.log("[MnemoCard Server] Scanning and digesting uploaded educational image...");
      
      // Classify / detect mime-type
      let detectedMimeType = mimeType || "image/jpeg";
      if (image.startsWith("data:")) {
        const match = image.match(/^data:([^;]+);base64,/);
        if (match) {
          detectedMimeType = match[1];
        }
      }

      // Safe base64 stripping
      let base64Data = image;
      if (image.includes("base64,")) {
        base64Data = image.split("base64,")[1];
      }

      const ai = getAi();
      const imagePart = {
        inlineData: {
          mimeType: detectedMimeType,
          data: base64Data,
        },
      };

      const promptPart = {
        text: `You are an expert academic scanner, digitizer, and study assistant.
Analyze the provided image of study materials, whiteboard notes, diagrams, handwritten charts, or textbook pages.
Your direct assignment is to:
1. Reconstruct, transcribe, and format the entire content cleanly in structural Markdown text with headings, bold text, definitions, bullet points, and equations/formulas.
2. Select a fitting, scholastic short title (under 5 words) for these notes. E.g. "Linear Regression Principles" or "Photosynthesis Lecture".
3. Extract and draft a set of at least 3 to 10 highly effective study flashcards (conceptual question + informative visual/formulaic answer) specifically tailored to the written information in the image.

Strict semantic rules:
- Stick strictly to the facts present in the scanned image. Do not invent details or refer to unrelated outside knowledge.
- Format the final output precisely to match the requested JSON schema.`
      };

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: { parts: [imagePart, promptPart] },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: "Short academic title (under 5 words) of the scanned notes."
              },
              content: {
                type: Type.STRING,
                description: "Beautifully formatted Markdown transcription of all notes, math, definitions, or printed text in the image."
              },
              cards: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    front: {
                      type: Type.STRING,
                      description: "Active-recall query or prompt concept."
                    },
                    back: {
                      type: Type.STRING,
                      description: "Precise informative answer sticking strictly to scanned content."
                    }
                  },
                  required: ["front", "back"]
                },
                description: "Anki flashcards created straight from the scanned image content."
              }
            },
            required: ["title", "content", "cards"]
          }
        }
      });

      const parsedResponse = JSON.parse((response.text || "").trim());
      res.json(parsedResponse);
    } catch (error: any) {
      console.error("[MnemoCard Server] Scanning and parsing error:", error);
      res.status(500).json({ error: error.message || "Failed to scan and convert the study material" });
    }
  });

  // 3. ASK PRECISE DOCUMENT QUESTIONS
  app.post("/api/ask-question", async (req, res) => {
    try {
      const { content, question, docName } = req.body;
      if (!content || !question) {
        return res.status(400).json({ error: "Content and question are required" });
      }

      console.log(`[MnemoCard Server] Replying to question about: ${docName}`);
      const ai = getAi();
      const prompt = `You are the MnemoCard AI Study Agent. Your assignment is to answer the user's specific questions regarding the document text provided below.

Strict Constraints:
1. Answer the question using ONLY the facts and data layout present in the document.
2. Do NOT use outside general knowledge, outside facts, or speculation.
3. If the answer is not present in the document text, reply exactly: "I am sorry, but the provided document does not contain this information." Do not provide any other reasoning or guessed facts.

Document Title: ${docName || "Untitled Material"}
Document Text:
${content}

User Question: ${question}
`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
      });

      res.json({ answer: response.text });
    } catch (error: any) {
      console.error("[MnemoCard Server] Ask question error:", error);
      res.status(500).json({ error: error.message || "Failed to process question" });
    }
  });

  // Mounting Vite Dev Server Middleware or Static Bundles for production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[MnemoCard Server] Listening at http://localhost:${PORT} in ${process.env.NODE_ENV || "development"} mode`);
  });
}

startServer();
