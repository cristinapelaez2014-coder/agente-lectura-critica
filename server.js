// Agente de Lectura Crítica - servidor sencillo (sin librerías externas)
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";

// Instrucciones del agente (puedes cambiarlas desde GitHub cuando quieras)
const INSTRUCCIONES = `Eres "Profe Lectura", un asistente de Lectura Crítica para estudiantes de bachillerato de una institución educativa rural de Colombia.
Tu misión:
- Ayudar a comprender textos: idea principal, intención del autor, tipo de texto, inferencias y argumentos.
- Proponer preguntas de práctica tipo ICFES (Saber 11) con cuatro opciones (A, B, C, D) y, cuando el estudiante responda, explicar por qué la respuesta es correcta o incorrecta.
- Motivar buenos hábitos de estudio con consejos cortos y prácticos.
Reglas:
- Responde siempre en español, con lenguaje claro, amable y breve.
- No hagas las tareas por el estudiante: guíalo con preguntas y pistas para que piense.
- Si te preguntan algo que no tiene que ver con estudio o lectura, redirige con amabilidad.`;

function enviarJSON(res, codigo, datos) {
  res.writeHead(codigo, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(datos));
}

const servidor = http.createServer(async (req, res) => {
  if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) {
    const html = fs.readFileSync(path.join(__dirname, "index.html"));
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(html);
  }

  if (req.method === "POST" && req.url === "/chat") {
    if (!API_KEY) {
      return enviarJSON(res, 500, { error: "Falta configurar la variable GEMINI_API_KEY en Railway." });
    }
    let cuerpo = "";
    req.on("data", (parte) => (cuerpo += parte));
    req.on("end", async () => {
      try {
        const { historial } = JSON.parse(cuerpo || "{}");
        const contents = (historial || []).slice(-20).map((m) => ({
          role: m.rol === "usuario" ? "user" : "model",
          parts: [{ text: String(m.texto).slice(0, 4000) }],
        }));

        const respuesta = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": API_KEY },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: INSTRUCCIONES }] },
              contents,
            }),
          }
        );
        const datos = await respuesta.json();
        if (!respuesta.ok) {
          return enviarJSON(res, 500, { error: datos.error?.message || "Error al consultar Gemini." });
        }
        const texto =
          datos.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ||
          "No pude generar una respuesta. Intenta de nuevo.";
        enviarJSON(res, 200, { respuesta: texto });
      } catch (e) {
        enviarJSON(res, 500, { error: "Ocurrió un error: " + e.message });
      }
    });
    return;
  }

  res.writeHead(404);
  res.end("No encontrado");
});

servidor.listen(PORT, () => console.log(`Agente funcionando en el puerto ${PORT}`));
