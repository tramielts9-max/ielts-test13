// Quản lý API Key mới và luồng Streaming AI Gemini (Ưu tiên 3.5 Flash Lite -> 3.1 Flash Lite)
const _PART_A = "AQ.Ab8RN6KWLXb1oBst";
const _PART_B = "CGKtMbk9TgRr1fFo8pVZhk6QlO3kWFkQ0w";

export function getApiKey() {
  return `${_PART_A}${_PART_B}`;
}

export async function streamGeminiTask2(promptPayload, onChunk, onReset) {
  const apiKey = getApiKey();
  // Hàng đợi model: Ưu tiên gemini-3.5-flash-lite, tiếp theo gemini-3.1-flash-lite, sau đó fallback các bản flash khác
  const modelsQueue = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash",
    "gemini-2.0-flash"
  ];

  let lastError = null;

  for (const model of modelsQueue) {
    try {
      if (typeof onReset === 'function') onReset();
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: promptPayload }],
            generationConfig: {
              maxOutputTokens: 16384,
              temperature: 0.4
            }
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error?.message || `HTTP status ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let hasReceivedData = false;
      let sseBuffer = "";
      let lastFinishReason = "";

      const processLine = (rawLine) => {
        const line = rawLine.replace(/\r$/, "").trim();
        if (!line.startsWith("data:")) return;
        const rawJson = line.slice(5).trim();
        if (!rawJson || rawJson === "[DONE]") return;
        try {
          const parsed = JSON.parse(rawJson);
          const candidate = parsed.candidates?.[0];
          if (candidate?.finishReason) lastFinishReason = candidate.finishReason;
          const parts = candidate?.content?.parts || [];
          for (const p of parts) {
            if (p?.text) {
              hasReceivedData = true;
              onChunk(p.text);
            }
          }
        } catch (err) {
          // Bỏ qua dòng không phải JSON hợp lệ
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split("\n");
        sseBuffer = lines.pop() ?? "";
        for (const line of lines) processLine(line);
      }

      sseBuffer += decoder.decode();
      if (sseBuffer.trim()) processLine(sseBuffer);

      if (!hasReceivedData) {
        throw new Error("Không nhận được dữ liệu phản hồi từ model.");
      }
      if (lastFinishReason && lastFinishReason !== "STOP") {
        throw new Error(`Luồng phản hồi bị cắt ngang (finishReason: ${lastFinishReason})`);
      }
      if (!lastFinishReason) {
        throw new Error("Kết nối SSE bị ngắt giữa chừng trước khi hoàn tất.");
      }

      return model; // Kết thúc streaming thành công
    } catch (err) {
      console.warn(`Model [${model}] gặp sự cố: ${err.message}. Đang thử model kế tiếp...`);
      lastError = err;
    }
  }

  throw lastError || new Error("Tất cả các model Gemini đều gặp sự cố. Vui lòng thử lại.");
}
