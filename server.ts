import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "50mb" }));

  app.post("/api/analyze-cube", async (req, res) => {
    try {
      const { imageBase64 } = req.body;

      if (!imageBase64) {
        return res.status(400).json({ error: "No image provided" });
      }

      const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: [
          {
             inlineData: {
                mimeType: "image/jpeg",
                 data: base64Data,
              },
          },
          {
             text: `Você é um especialista em ler cores de cubos mágicos.
Analise esta imagem que contém um ou mais lados/fotos das faces de um cubo mágico. Pode usar sua habilidade para deduzir ou ler as faces mostradas. O usuário pode ter tirado a foto mostrando 3 faces simultaneamente (ex: vista isométrica).
Identifique as cores dos 54 quadrados. Se o usuário só mostrou uma parte do cubo, tente preencher o que conseguir e assinale o restante como "incerto". 
As cores válidas são APENAS estas: "branco", "amarelo", "verde", "azul", "vermelho", "laranja".
Coloque "incerto" para quadrados que você não consegue ver.
A ordem dos 9 quadrados deve ser: de cima para baixo, da esquerda para a direita, linha por linha (linha de cima Esq para Dir, linha do meio Esq para Dir, linha de baixo Esq para Dir).

Atenção especial à interpretação das 6 faces:
U = face de cima (Up)
R = face direita (Right)
F = face frontal (Front)
D = face de baixo (Down)
L = face esquerda (Left)
B = face traseira (Back)

Retorne o JSON estritamente de acordo com o esquema.`,
          },
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              U: { type: Type.ARRAY, items: { type: Type.STRING } },
              R: { type: Type.ARRAY, items: { type: Type.STRING } },
              F: { type: Type.ARRAY, items: { type: Type.STRING } },
              D: { type: Type.ARRAY, items: { type: Type.STRING } },
              L: { type: Type.ARRAY, items: { type: Type.STRING } },
              B: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ["U", "R", "F", "D", "L", "B"],
          },
        },
      });

      const result = response.text ? JSON.parse(response.text) : null;
      res.json({ result });
    } catch (error: any) {
      console.error(error);
      res.status(500).json({ error: error.message });
    }
  });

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
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
