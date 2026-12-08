// Quản lý API Key và luồng Streaming AI Gemini kết hợp Fallback & Auto-Retry
const _RAW_KEY_PREFIX = "AQ.Ab8RN6LoONZ7";
const _RAW_KEY_SUFFIX = "Kv0TPNh64u7GAOAjzwHWEibj6sCgHvh0ruQVRQ";

export function getApiKey() {
  return `${_RAW_KEY_PREFIX}${_RAW_KEY_SUFFIX}`;
}

// Danh sách Model theo thứ tự ưu tiên
const ACTIVE_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-2.5-flash'
];

export async function streamGeminiTask1(promptPayload, onChunk, onReset) {
  const apiKey = getApiKey();

  for (const model of ACTIVE_MODELS) {
    let attempts = 0;
    const maxAttempts = model.includes('lite') ? 2 : 1;

    while (attempts < maxAttempts) {
      try {
        attempts++;
        if (typeof onReset === 'function') onReset();
        console.log(`Đang gọi model: ${model} (Lần thử ${attempts}/${maxAttempts})...`);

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

        // Nếu server quá tải (503) hoặc rate limit (429), ném lỗi để retry hoặc fallback
        if (response.status === 503 || response.status === 429) {
          throw new Error(`Server busy: ${response.status}`);
        }

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(`API Error ${response.status}: ${errData.error?.message || 'Unknown'}`);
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

        console.log(`Thành công với model: ${model}`);
        return model;

      } catch (error) {
        console.warn(`Lỗi ở model ${model} (Lần ${attempts}):`, error.message);

        // Nếu còn lượt retry, cho nghỉ 1.5s rồi thử lại cùng model
        if (attempts < maxAttempts) {
          await new Promise((res) => setTimeout(res, 1500));
        }
      }
    }

    console.warn(`Model ${model} thất bại hoàn toàn. Chuyển sang model tiếp theo trong danh sách...`);
  }

  throw new Error("Tất cả các model Gemini khả dụng đều đang bận hoặc bị ngắt kết nối giữa chừng. Vui lòng thử lại.");
}
