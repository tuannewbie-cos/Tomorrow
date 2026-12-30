# TOMORROW (PROTO-JARVIS) — 90-DAY EXECUTION ROADMAP & STATUS TRACKER
> **File quy chuẩn:** `PLANNING.md` | **Phiên bản hiện tại:** `v4.42` | **Trạng thái:** 🚀 MỞ MÀN GIAI ĐOẠN 4: THỊ GIÁC MÁY TÍNH — VISION LAB (Ngày 46: `Online • v4.42` — Smart Homework & Diagram OCR cục bộ 1-Worker Tesseract.js + Phân loại ảnh 6 nhóm + Tiết kiệm Token có rào chắn độ chính xác + Vision OCR Studio 0-Token, 244/244 test PASS)

Tài liệu này theo dõi toàn bộ tiến trình phát triển 90 ngày của dự án **Tomorrow (Proto-Jarvis)**, bảo đảm mọi phiên làm việc duy trì tính nhất quán kiến trúc, không suy giảm hiệu năng và bám sát lộ trình từ Core Chatbot đến Trợ lý Cá nhân AI Đa phương tiện thế hệ mới.

---

## 1. TỔNG QUAN DỰ ÁN & KIẾN TRÚC MỤC TIÊU
- **Tên dự án:** Tomorrow (Proto-Jarvis)
- **Môi trường hoạt động:** macOS (`/Applications/Tomorrow.app` qua Expo Web & WebKit Wrapper) đồng bộ Vercel Serverless Proxy.
- **Tech Stack:** React Native (Expo SDK, TypeScript strict mode), NativeWind / React Native StyleSheets, AsyncStorage, Vercel Serverless Functions (`/api/search.js`), Gemini API & OpenAI API.
- **Quy tắc bảo toàn kiến trúc:** Bắt buộc tuân thủ [.antigravity/rules.md](file:///.antigravity/rules.md) (và đồng bộ tại [.cursorrules](file:///.cursorrules), [SKILL.md](file:///SKILL.md)).

---

## 2. BẢNG TIẾN ĐỘ TỔNG QUAN (90 NGÀY - 6 GIAI ĐOẠN)

| Giai đoạn | Nội dung trọng tâm | Thời gian | Trạng thái |
| :--- | :--- | :--- | :--- |
| **Phase 1** | **Core Foundation, 3-Layer Reflex, Quota Shield & Vision Lab** | Ngày 1 – 15 | ✅ HOÀN THÀNH 100% (Mốc `Online • v4.11`) |
| **Phase 2** | **Tin tức Thực & Tài chính Định lượng (Finance & Intel)** | Ngày 16 – 30 | ✅ HOÀN THÀNH 100% (Mốc `Online • v4.26` — Audit 100/100) |
| **Phase 3** | **Phòng Lab STEM 6 Môn & Tối ưu RAM Pyodide WASM** | Ngày 31 – 45 | ✅ HOÀN THÀNH 100% (Mốc `Online • v4.41` — Audit 100/100, 237/237 PASS) |
| **Phase 4** | **Thị giác Máy tính: Vision Lab & Camera Bảo mật 0-Cloud Video Call** | Ngày 46 – 60 | 🟡 Đang triển khai — Đã xong Ngày 46 (`Online • v4.42`: 244/244 PASS, Prompt 440 từ < 450, Cap <= 4800c, 5 keys, 0 gói npm mới, 0 slot Vercel mới) |
| **Phase 5** | **Autonomous Local Memory & Knowledge Synthesis** | Ngày 61 – 75 | ⚪ Chưa bắt đầu |
| **Phase 6** | **Multi-Provider Gateway & Desktop Native Matrix** | Ngày 76 – 90 | ⚪ Đã khởi tạo cổng nền tảng `types/providers.ts` |

---

## 3. CHI TIẾT TRẠNG THÁI TỪNG GIAI ĐOẠN

### GIAI ĐOẠN 1: CORE FOUNDATION & BỘ NÃO PHẢN XẠ 3 LỚP (NGÀY 1 – 15)

#### ✅ Đã hoàn thành (Ngày 1 đến Ngày 3 + Nâng cấp vượt cấp v3.8 / v3.9):
- [x] **Core UI & Navigation:**
  - Layout Split-View tối ưu cho macOS Desktop (`width >= 768px`, Sidebar `280px`) và Mobile Drawer.
  - Đồng bộ kép giữa `App.tsx` và `components/SidebarDrawer.tsx` (nút New Chat `+`, hàm lọc tiêu đề `isPlaceholderOrNoiseTitle`).
  - Giao diện Dark/Light mode thích ứng, phông chữ `Plus Jakarta Sans` / `Inter` chuẩn Retina.
- [x] **Lưu trữ Cục bộ Bền vững (AsyncStorage):**
  - Khóa `CHAT_SESSIONS_V2`: Lịch sử các phiên hội thoại kèm lọc tiêu đề rác tự động.
  - Khóa `USER_MEMORY_PROFILE_V1`: `UserMemoryVault` lưu đa chiều (đại từ, sở thích, dự án, thói quen).
  - Khóa `TOMORROW_THEME_MODE`: Quản lý theme độc lập.
- [x] **Bộ não Phản xạ 3 Lớp (3-Layer Reflex Brain) trong `services/aiService.ts`:**
  - **Lớp 1 (Local Reflex):** Hàm `buildLocalReflexDirective` nhận diện tín hiệu 0ms:
    + `STOP_SIGNAL` (`okk`, `sybau`, `cook`, `cút`, `pp`): Trả lời 1 bong bóng <= 4 chữ, cấm hỏi lại.
    + `PING` (`yo`, `ê`, `hello`): 1-2 bong bóng ngắn, không đổi tiêu đề rác.
    + `WEB_INTEL`: Quét và đưa nguồn thật kèm URL trực tiếp, 0% hứa suông câu giờ.
    + `EXPERT_JARVIS` & `CASUAL_FRIEND`: Chuyển đổi linh hoạt giữa trí tuệ kỹ thuật sâu và trò chuyện tự nhiên.
  - **Luật Đại từ:** Khóa cứng `t - m` khi người dùng xưng hô, triệt tiêu 100% từ `"bro"` tự ý.
  - **Lớp 2 (Memory Vault Context):** Tối ưu giới hạn 5 mục/mảng, token budget < 120 tokens.
  - **Lớp 3 (System Prompt Tinh gọn):** Dưới 450 từ kèm 6 Few-Shot chuẩn.
- [x] **Web Search Grounding & Serverless Proxy:**
  - Route `/api/search.js` chạy trên Vercel Serverless Function, tích hợp fallback chống timeout.
  - Xử lý xung đột Gemini API giữa grounding search và `responseMimeType: "application/json"`.
- [x] **Bộ Tự Luyện & Kiểm Chứng Tự Động (`train_simulator.js`):**
  - Đạt 8/8 kịch bản kiểm thử (Pronoun, Stop Signal, Web No Stalling, Memory Recall, Title Clean, Jarvis Expert, Jarvis No Web Trigger, Emotional Empathy).
  - Đánh dấu phiên bản kiểm chứng: `Online • v3.9` trên Header.

---

#### 🎯 Các bước nâng cấp đã hoàn thành:

- [x] **Ngày 4: `perf/hybrid-ai-router` (Tomorrow v4.0 - Hybrid AI Router, 7s OpenAI Timeout & Silent Circuit Breaker)**
  - Tích hợp chuỗi xoay vòng Model tự động:
    1. Ưu tiên `callOpenAI` (`gpt-4o-mini`, max_tokens: 250, timeout cứng 7000ms AbortController).
    2. Tự động kích hoạt mạch ngắt `isOpenAIUnavailable = true` khi gặp lỗi 401/402/403/429 mà không văng lỗi đỏ ra UI.
    3. Chuyển ngầm sang chuỗi 3 tầng Gemini: `gemini-3.8-flash` / `gemini-2.5-flash` -> `gemini-3.5-flash-lite` -> `gemma-4-31b-it`.
  - Bộ Auto-Repair JSON vá chuỗi JSON cắt cụt 250 tokens thành công 100%.

- [x] **Ngày 5: `feat/streaming` (Tomorrow v4.1 - Real-time Streaming Response & Smart Multi-Bubble Sequencing)**
  - Kích hoạt stream dữ liệu từng phần qua `ReadableStream` (`res.body.getReader()`) với TextDecoder cho cả OpenAI (`stream: true`) và Gemini.
  - Bộ phân tích cú pháp an toàn `safeParseAIJson` tự động trích xuất cấu trúc dữ liệu hoàn chỉnh.
  - Cơ chế tách bong bóng thông minh (Multi-Bubble Sequencing) trong `App.tsx`: hiển thị câu đầu tức thì, các câu tiếp theo xuất hiện theo nhịp người gõ với độ trễ tối ưu `300ms - 450ms` (`Math.min(Math.max(replyText.length * 8, 300), 450)`).
  - Duy trì bong bóng chờ gõ (`• • •` / `TypingIndicator`) giữa các nhịp bong bóng như người thật gõ phím trên Messenger.
  - Cập nhật phiên bản Header: `Online • v4.1`. Hoàn thành bộ kiểm thử 19/19 tiêu chí và simulator 8/8 kịch bản.

- [x] **Ngày 6: `ui/rich-markdown-and-code` (Tomorrow v4.2 - Rich Markdown Engine, 1-Click Copy Code/Table HUD, Scientific Math Formatter & Dynamic Token Budgeting)**
  - Cơ chế cấp phát Token & Timeout động (`dynamicMaxTokens`: 250 tokens / 7s cho chat ngắn, 1200 tokens / 12s cho `EXPERT_JARVIS` / `WEB_INTEL` / code blocks / bảng biểu).
  - Bộ ghép nối an toàn `sanitizeAndMergeBrokenBlocks` bảo vệ 100% khối code không bao giờ bị cắt cụt hay gãy đôi sang hai bong bóng khác nhau.
  - Bộ Render Rich Markdown tự chủ `RichMarkdownView.tsx` thuần TypeScript/React Native:
    + Khung Code macOS Terminal (3 chấm tròn macOS, nhãn ngôn ngữ + số dòng, cuộn ngang, syntax highlighting, số dòng mờ).
    + Nút Copy 1 chạm cho khối code (`📋 Sao chép` -> `✓ Đã chép` trong 2000ms).
    + Bảng biểu Grid chuẩn Markdown kèm nút `📋 Copy bảng` xuất dữ liệu TSV dán ngay vào Excel, Google Sheets, Notion.
    + Bộ định dạng toán học LaTeX Unicode (`convertLatexToUnicode`) hiển thị công thức sắc nét cho cả khối `$$...$$` (hộp căn giữa viền Indigo `#6366F1`) và `$..$` nội dòng.
    + Định dạng văn bản phong phú: H1, H2, H3, bold, italic, inline code pill `#F472B6`, blockquote thanh dọc `#3B82F6`, bullet & numbered lists, clickable links.
  - Bố cục Bong bóng Thích ứng Kép (Dual-Width Bubble): Gọn gàng 75% cho casual chat, mở rộng 760px (92% trên mobile) cho Rich HUD.
  - Nút Quick Copy phản hồi ở góc dưới bên phải cho tin nhắn AI >120 ký tự hoặc có rich block.
  - Khung nhập liệu co giãn đa dòng tự động `44px - 160px` (`FloatingInputBar.tsx`), phím `Enter` gửi ngay thu về `44px`, `Shift + Enter` xuống dòng.
  - Cập nhật phiên bản Header: `Online • v4.2`. Bộ kiểm thử 8/8 kịch bản đạt 80/80 điểm tuyệt đối.

- [x] **Ngày 7: `feat/clean-consecutive-history-and-code-streaming` (Tomorrow v4.3 - Consecutive Model Turn Merging & Markdown Code Streaming Guard)**
  - Cơ chế gộp các tin nhắn `role: 'model'` liên tiếp trong lịch sử hội thoại gửi lên Gemini/OpenAI để triệt tiêu vĩnh viễn lỗi 400 Bad Request.
  - Bảo vệ khối code và bảng biểu trong luồng phân tách bong bóng streaming, loại trừ hoàn toàn hiện tượng vỡ thẻ Markdown khi hiển thị đa bong bóng.

- [x] **Ngày 8: `ai/realtime-chrono-context` (Tomorrow v4.4 & v4.4.1 - Realtime Chrono Pro, Circadian Rhythms & VS Code Split Chat Panes Cmd+↑ with Background Cmd+N Continuity)**
  - Hoàn thiện hệ thống thời gian thực `buildChronoContext(now, lastTimestamp)`: 6 khung nhịp sinh học (`EARLY_MORNING`, `MORNING`, `NOON`, `AFTERNOON`, `EVENING`, `LATE_NIGHT`), tính `gapType` (`CONTINUOUS`, `SAME_DAY_RETURN`, `NEXT_DAY`, `MULTI_DAY_GAP`, `FIRST_INTERACTION`), và nhãn `[CHRONO: ... | ALLOW_LATE_NIGHT_REMARK=...]`.
  - Khóa chặt guard chống hỏi "thức khuya" / "chưa ngủ à" khi không phải khung `LATE_NIGHT`.
  - Tự động gắn mốc ngày cho Web Search (`resolveTemporalSearchQuery`), dọn sạch ghi chú thức khuya lệch pha trong `UserMemoryVault`, gắn nhãn ngày `(DD/MM)` cho `recentContext`.
  - Cô lập trạng thái gõ theo từng `sessionId` (`typingSessionIds`), hỗ trợ Background Continuity: AI tiếp tục trả lời và lưu bền vững khi người dùng bấm `Cmd+N` hoặc chuyển chat.
  - Bắt phím toàn cục `Cmd/Ctrl + N` với `{ capture: true }`, mở phiên mới trên pane đang active và focus ô nhập sau 50ms.
  - Chia đôi cửa sổ chat song song kiểu VS Code bằng `Cmd/Ctrl + ArrowUp` (`panes`, `activePaneId`), hỗ trợ tối đa 3 pane trên Desktop, độc lập ô nhập, cuộn và thanh công cụ.

- [x] **Ngày 9: `ai/micro-psychology-profiler` (Tomorrow v4.5 - On-Device Micro-Psychology Profiler, Keystroke Telemetry & Emotional Cadence Mirroring)**
  - Bộ đo nhịp gõ cục bộ `KeystrokeTelemetry` (`typingDurationMs`, `charsPerSecond`, `backspaceRatio`, `burstCount`) qua `useRef` trong `FloatingInputBar.tsx` / `App.tsx` (không re-render, bảo mật 100%).
  - Module `services/microPsychProfiler.ts` thực thi < 1ms:
    + Giải mã DNA ngôn ngữ: `caseStyle`, `punctuationStyle`, `diacriticsMode`, `hasSlang`, `brevityLevel`.
    + 7 trạng thái tâm lý ngầm: `STRESSED_OVERWHELMED`, `MASKED_SADNESS`, `LOW_DOWN_DEFLATED`, `IRRITATED_BLUNT`, `EXCITED_HYPED`, `FOCUSED_ANALYTICAL`, `NEUTRAL_CASUAL`.
    + Đo lường độ ngập ngừng `hesitationLevel` (`HIGH`, `MEDIUM`, `LOW`).
    + Định dạng nhãn chỉ đạo: `[PSYCH: STATE=... | STYLE=... | CADENCE=... | HINT=...]`.
  - Tích hợp vào `buildLocalReflexDirective`, `SYSTEM_INSTRUCTION` (442 từ < 450 từ), `localResilientFallback`, và cập nhật `recentContext` trong `UserMemoryVault`.
  - Cập nhật live badge header: `Online • v4.5`. Bộ kiểm thử 13/13 scenarios đạt 130/130 điểm hoàn hảo.

- [x] **Ngày 9+ (Foundation 90 Ngày): `feat/day9-plus-90d-foundation` (Tomorrow v4.5.1 — 90-Day Jarvis Foundation: Domain Sub-Router (STEM/Finance/Code/Vision), Student Quota Shield & Instant Vision Paste)**
  - **Bộ định tuyến chuyên môn con cục bộ (`detectExpertDomain` trong `services/aiService.ts`):** Chạy trong `< 1ms`, phân loại 7 nhánh: `VISION_LAB`, `STEM_PHYSICS_MECH`, `STEM_CHEM_BIO`, `STEM_ELECTRONICS`, `CODE_CS`, `FINANCE_QUANT`, `GENERAL`.
  - **Chỉ đạo chuyên môn con 1 dòng tinh gọn:** Gắn đúng 1 dòng chỉ đạo đặc thù vào `buildLocalReflexDirective` (công thức LaTeX cho Lý/Hóa, an toàn điện áp/chân pin cho Điện tử, code sạch cho CS, bảng số liệu & cảnh báo rủi ro cho Tài chính, đọc chữ viết tay/linh kiện cho Vision Lab), giữ nguyên 100% quyền ưu tiên của `STOP_SIGNAL` và `CASUAL_FRIEND`.
  - **Cấp phát token động & nhiệt độ chính xác:** `dynamicMaxTokens` 2000 / 15s (`temperature: 0.35`) cho STEM/Code/Vision; 1200 / 12s (`temperature: 0.35`) cho Tài chính; giữ nguyên 250 tokens (`temperature: 0.75`) cho chat bạn bè. Ưu tiên chuỗi Smart Flash Models (`gemini-2.5-flash`, `gemini-2.0-flash`) cho STEM/Vision.
  - **Lá chắn Quota sinh viên (`services/quotaShield.ts`):** Quản lý lưu trữ AsyncStorage khóa `TOMORROW_QUOTA_STATS_V1`, tự động reset theo ngày `YYYY-MM-DD`, theo dõi độc lập 2 key OpenAI & Gemini, ước lượng token an toàn `tokens ≈ Math.ceil(chars / 3.5)`, hiển thị dòng trạng thái tinh gọn ở footer của `CommandPalette` (`Cmd+K`) kèm tùy chọn nhanh `"Reset cờ OpenAI (Thử kết nối lại)"`.
  - **Nâng cấp Vision Lab trên MacBook:** Bộ nén Canvas `utils/imageOptimizer.ts` tự động thu phóng giữ nguyên tỷ lệ <= 1024px JPEG 0.82 (giảm 60–80% dung lượng base64); hỗ trợ dán ảnh `Cmd+V`, kéo-thả (Drag & Drop) trực tiếp với viền sáng macOS; gửi ảnh độc lập tự động gán ngữ cảnh phân tích.
  - **Cổng Provider tương lai:** Tạo file chuẩn `types/providers.ts` sẵn sàng mở rộng cho Claude, DeepSeek, Local Ollama.
  - Cập nhật live badge header: **`Online • v4.5.1`**. Bộ kiểm thử tự luyện 17/17 scenarios đạt 170/170 điểm hoàn hảo.

- [x] **Ngày 9++: `fix/v4.5.2-vision-stem-dynamic-timeout-and-image-carry-over` (Tomorrow v4.5.2 - Dynamic Timeout for Vision/STEM, Vision Image Carry-Over & Clean History Normalization)**
  - **Dynamic Timeout 30s:** Cấp phát `dynamicTimeout = 30000ms` (30s) cho các bài toán phức tạp (`VISION_LAB`, `STEM_*`, `CODE_CS`, `EXPERT_JARVIS`, `WEB_INTEL`); 8s (`8000ms`) cho nhánh chat nhanh. Cởi bỏ hoàn toàn giới hạn cứng 5s trong `callOpenAI` và nâng watchdog `App.tsx` lên 35s.
  - **Silent Circuit Breaker chuẩn xác:** Chỉ khóa cờ `isOpenAIUnavailable = true` khi gặp lỗi 401, 402, 403, 429; nếu chỉ bị AbortError (timeout) thì trượt êm sang chuỗi Gemini dự phòng mà không khóa vĩnh viễn OpenAI ở các lượt chat sau.
  - **Chuẩn hóa Payload ảnh Vision (`normalizeVisionImage`):** Bóc tách chính xác `mimeType` và `pureBase64` (loại bỏ sạch tiền tố `data:image/...;base64,`); gửi `image_url` với `detail: 'high'` cho OpenAI và `inlineData: { mimeType, data: pureBase64 }` cho Gemini.
  - **Tự động kế thừa ảnh nối tiếp (`resolveCarriedOverVisionImage`):** Tự động phát hiện các câu hỏi nối tiếp mang tính tham chiếu (`"bài trên"`, `"câu 2"`, `"giải lại"`, `"làm lại"`, `"tiếp đi"`) hoặc khi lượt trước bị lỗi/timeout để nạp lại ảnh từ 2 tin nhắn gần nhất của user.
  - **Làm sạch lịch sử API (`normalizeHistoryForAPI`):** Lọc bỏ 100% bong bóng lỗi mạng cũ/offline/timeout (`isNetworkErrorMessage`), gộp các tin nhắn cùng role liên tiếp, đảm bảo lịch sử luôn luân phiên chuẩn xác `user <-> model` (loại trừ vĩnh viễn lỗi HTTP 400 Bad Request từ Gemini).
  - **Failover Logging:** Bổ sung `console.warn('[AI Router Failover]:', ...)` minh bạch mọi sự cố trượt model.
  - Cập nhật live badge header: **`Online • v4.5.2`**. Toàn bộ 17/17 scenarios kiểm thử đạt 170/170 điểm hoàn hảo.

- [x] **Ngày 9+++: `fix/v4.5.3-vision-payload-blind-force-expert-and-diagnostic-trace` (Tomorrow v4.5.3 — Fix Blind Vision Payload, Force Vision Expert Mode & Diagnostic Error Code)**
  - **Khóa chặt đường truyền ảnh Base64 từ `Cmd+V` & Picker đến API (`utils/imageOptimizer.ts`, `FloatingInputBar.tsx`, `App.tsx`):**
    + Bộ nén Canvas hỗ trợ triệt để URL `blob:...` qua fetch và `FileReader.readAsDataURL`, trả về Data URL chuẩn (`> 200` ký tự, không bao giờ chứa chuỗi rỗng hay `"blob:"`).
    + Giữ chặt `imagePayload` trước khi `setSelectedImage(null)` để loại trừ hoàn toàn race condition mất payload ảnh khi gửi tin nhắn.
    + Lưu trữ Data URL / pureBase64 đầy đủ vào `ChatMessage` và truyền thẳng vào `sendMessageToTomorrow`.
  - **Chuẩn hóa Payload Đa phương thức (`resolveValidVisionImage` trong `services/aiService.ts`):**
    + Hàm bất đồng bộ phân giải mọi dạng đầu vào (Data URL, pure base64, blob URL, object `{ uri, base64 }`), kiểm tra `pureBase64.length > 100 && !includes('blob:')`.
    + Đính kèm ảnh chuẩn xác vào Turn cuối cùng của Payload API: OpenAI (`image_url` với `detail: 'high'`, cấm stream khi có ảnh); Gemini (`inlineData: { mimeType, data: pureBase64 }`, tắt hoàn toàn `google_search` grounding để triệt tiêu lỗi 400 Bad Request).
    + Danh sách model Vision chuyên dụng: `VISION_MODEL_CHAIN` (`gemini-2.5-flash`, `gemini-2.0-flash`, `gemini-2.0-flash-lite`, `gemini-1.5-flash`, `gemini-1.5-pro`), tuyệt đối cấm gọi các model chỉ nhận text thuần.
  - **Ép chế độ Vision Expert Mode (`buildLocalReflexDirective`):**
    + Khi `hasImage === true` (hoặc có ảnh kế thừa `effectiveImage`), ưu tiên tuyệt đối cấp 0: ép `intentMode = 'EXPERT_JARVIS'`, `domain = 'VISION_LAB'`, ngân sách `dynamicMaxTokens = 2500`, `dynamicTimeout = 35000ms`, `temperature = 0.25` (không bị rơi nhầm vào `CASUAL_FRIEND`, `PING` hay `STOP_SIGNAL`).
    + Mở rộng `resolveCarriedOverVisionImage` quét 3 tin nhắn gần nhất với bộ từ khóa tham chiếu toàn diện (`bài 1`, `bài tập`, `làm hộ`, `giải hộ`, `câu 1`, etc.) hoặc khi bot vừa hỏi lại/báo lỗi.
  - **Bảo vệ phản hồi & Mã chẩn đoán Fallback (Diagnostic Trace):**
    + Khi AI sinh cú pháp C/C++ có ký tự đặc biệt (`*q`, `*r`, nháy kép chưa escape) khiến `safeParseAIJson` thất bại: bọc trực tiếp toàn bộ chuỗi text thô của AI vào cấu trúc `replies: [rawClean]` với trạng thái `expert_guidance`, không làm rơi vào màn hình lỗi.
    + Khi tất cả các tầng API đều thất bại: ghi nhận `failoverTrace`, log `[Vision/AI Failover Trace]:`, và đính kèm `[Debug: Failover All Models - {mã lỗi}]` vào cuối câu trả lời fallback.
    + Khi có ảnh đề bài/học tập, `localResilientFallback` trả lời nghiêm túc, chu đáo, không trả lời ngây ngô "ảnh gì đây / giao diện hay bug cần soi à :3".
  - Cập nhật live badge header: **`Online • v4.5.3`**. Nâng cấp bộ kiểm thử lên 19/19 scenarios đạt 190/190 điểm hoàn hảo.

- [x] **Ngày 9++++: `fix/v4.5.4-openai-400-gemini-404-routing-and-image-carry-over` (Tomorrow v4.5.4 — Live Diagnose & Fix OpenAI HTTP 400, Gemini HTTP 404 & Stop Sticky Image Carry-Over)**
  - **Khắc phục triệt để OpenAI HTTP 400:**
    + Chuẩn hóa nghiêm ngặt mảng messages gửi OpenAI: chỉ cho phép role `'system' | 'user' | 'assistant'`.
    + Toàn bộ tin nhắn lịch sử gửi dưới dạng `content: string` thuần túy (không rỗng), loại bỏ hoàn toàn việc nhồi object `image_url` vào các turn lịch sử (đặc biệt role `assistant`) gây lỗi OpenAI 400.
    + Chỉ tin nhắn user cuối cùng mới gắn mảng đa phương thức `image_url` với `detail: 'auto'` và clean base64.
    + Đảm bảo system prompt gửi OpenAI luôn có từ khóa `"JSON"` để tương thích với `response_format: { type: 'json_object' }`.
  - **Khắc phục dứt điểm Gemini HTTP 404 (AI Studio vs Vertex AI Express Mode):**
    + Thay thế toàn bộ các model đã bị Google khai tử (`gemini-2.5-flash`, `gemini-2.0-flash`, `gemini-1.5-flash`) bằng các model đang hoạt động 100%: `gemini-3.8-flash`, `gemini-3.5-flash`, `gemini-3.5-flash-lite`, `gemini-flash-lite-latest`, `gemini-flash-latest`.
    + Tự động nhận diện định dạng API key: Nếu tiền tố `AQ.` định tuyến sang Vertex AI Express endpoint (`aiplatform.googleapis.com`); nếu tiền tố `AIza` định tuyến sang Google AI Studio endpoint (`generativelanguage.googleapis.com`).
  - **Chấm dứt hiện tượng dính ảnh thừa (Sticky Image Carry-Over):**
    + Loại bỏ hoàn toàn cờ `wasLastError` trong `resolveCarriedOverVisionImage`, tránh việc một câu hỏi thuần văn bản (như "giải thích cho tôi về nhiệt học") bị ép gán ảnh cũ chỉ vì lượt trước bot báo lỗi.
    + Chỉ kế thừa ảnh khi người dùng thật sự dùng từ khóa tham chiếu (`bài trên`, `bài 1`, `câu 1`, `làm hộ bài trên`, etc.).
  - **Chuẩn hóa thông điệp lỗi (Diagnostic Trace):**
    + Bổ sung `extractApiErrorMessage` phân giải trực tiếp `parsed?.error?.message` trong 140 ký tự, chấm dứt việc cắt chuỗi JSON `errText.slice(0, 45)` gây ra chữ `error: message`.
  - Cập nhật live badge header: **`Online • v4.5.4`**. Nâng cấp bộ kiểm thử lên 19/19 scenarios đạt 190/190 điểm hoàn hảo.

- [x] **Ngày 9+++++: `fix/v4.5.5-eliminate-object-object-in-structured-json-replies` (Tomorrow v4.5.5 — Eliminate [object Object] in Structured JSON Replies)**
  - **Làm phẳng triệt để Object lồng nhau thành Markdown (`flattenReplyToMarkdown`):**
    + Hàm đệ quy thông minh tự động trích xuất các object cấu trúc (như `{ title, code, complexity, explanation }`) thành chuỗi Markdown hoàn chỉnh, đóng gói khối mã C/C++ chuẩn ```` ```cpp\n...\n``` ````, in đậm tiêu đề `**...**`, và loại bỏ vĩnh viễn chuỗi `"[object Object]"`.
    + Tự động làm phẳng JSON ngay cả khi AI trả về thiếu key `replies` (như `{ solution: ..., code: ... }`).
  - **Khóa định dạng `string[]` trong `[DIRECTIVE]`:**
    + Yêu cầu rõ ràng LLM chỉ xuất mảng `string[]` thuần, không lồng object `{}` bên trong `replies`.
  - **Chốt chặn an toàn đa tầng (UI & History Filter):**
    + Tại `App.tsx`: lọc bỏ toàn bộ `"[object Object]"` và sanitize từng bong bóng với `flattenReplyToMarkdown`.
    + Tại `ChatBubble.tsx`: ép chuẩn `safeText` với `JSON.stringify` an toàn, ngăn chặn hiển thị `[object Object]`.
    + Tại `normalizeHistoryForAPI`: lọc bỏ hoàn toàn các bong bóng lỗi cũ chứa `"[object Object]"` trước khi gửi lên API.
  - Cập nhật live badge header: **`Online • v4.5.5`**. Nâng cấp bộ kiểm thử lên 20/20 scenarios đạt 200/200 điểm hoàn hảo.

- [x] **Ngày 10 (`ai/proto-jarvis-dual-persona` — Phiên bản `v4.6`): Bộ điều phối Nhân cách Kép Cục bộ & Domain Playbooks**
  - **Mô-đun `services/personaRouter.ts` chạy 100% cục bộ (< 1ms):**
    + Điều phối 2 chế độ nhân cách cốt lõi: `COMPANION_MIRROR` (tri kỷ đời thường, xưng hô đồng điệu, 1-2 bong bóng ngắn) vs `JARVIS_LAB` (J.A.R.V.I.S. phòng lab, điềm tĩnh, chính xác, Markdown/LaTeX).
    + Bộ điều tiết độ hóm hỉnh ngầm `dryWitLevel`: Bắt buộc tắt (`OFF`) khi user gặp stress, buồn ngầm, ngập ngừng cao (`hesitation === 'HIGH'`) hoặc stop signal; đặt `SUBTLE` ở Jarvis Lab; `SHARP` khi hào hứng / vui vẻ.
  - **Kho chiến thuật `DOMAIN_PLAYBOOKS` độc lập:**
    + Nạp đúng 1 playbook chuyên môn tương ứng cho các nhánh: `STEM_CODE`, `STEM_PHYSICS_MECHANICS`, `STEM_ELECTRONICS`, `STEM_CHEM_BIO`, `STEM_MATH`, `FINANCE_QUANT`, `VISION_LAB`. Không chèn khi chat đời thường để tối ưu token và tốc độ.
  - **Tái cấu trúc `SYSTEM_INSTRUCTION` & Rào chắn `stripRoboticClosings`:**
    + Rút gọn `SYSTEM_INSTRUCTION` đạt chuẩn 412 từ (< 450 từ), tuân thủ 4 thẻ đầu lượt `[DIRECTIVE]`, `[PERSONA]`, `[CHRONO]`, `[PSYCH]`.
    + Hàm `stripRoboticClosings` tự động gọt sạch các câu kết rập khuôn vô nghĩa ("Hy vọng giúp ích...", "Nếu bạn cần gì thêm...", "Chúc bạn học tốt...") nhưng bảo toàn 100% code blocks và công thức.
  - **Phản hồi trạng thái chuyên môn tinh tế trên UI:**
    + `TypingIndicator`: COMPANION_MIRROR chỉ hiện bong bóng 3 chấm `• • •` mượt mà như Messenger; JARVIS_LAB hiển thị nhãn nhánh (`⚡ J.A.R.V.I.S. • Code`, `⚡ J.A.R.V.I.S. • STEM`, `⚡ J.A.R.V.I.S. • Finance`, `👁️ Vision Lab đang đọc ảnh...`, `🌐 Đang quét web...`).
  - **Bộ kiểm thử tự động `train_simulator.js`:**
    + Bổ sung 4 scenarios Ngày 10: `Test_Day10_Instant_Persona_Switch`, `Test_Day10_Finance_DualSide`, `Test_Day10_Stress_Disable_Wit`, `Test_Day10_SystemPrompt_Budget`.
    + Đạt điểm tuyệt đối 24/24 scenarios (240/240 điểm). Header cập nhật **`Online • v4.6`**.

- [x] **Ngày 11 (`memory/structured-knowledge-vault` — Phiên bản `v4.7`): Hồ sơ Tri thức Đa chiều (Structured Knowledge Vault) & Cmd+K Vault Manager**
  - **Mô-đun `services/memoryVaultService.ts` quản lý tập trung trên khóa `USER_MEMORY_PROFILE_V1`:**
    + Schema v2 đa chiều cho sinh viên: `studySubjects` (môn học, trình độ strong/weak/learning, focusTopic), `financeGoals` (mục tiêu tài chính, targetAmount, horizon short/mid/long), `moodHistory` (mốc tâm lý theo ngày), `favorites`, `activeProjects`, `habits`, `recentContext`.
    + Hàm `migrateAndNormalizeVault`: Nâng cấp mượt mà từ v3.8/v4.6, bảo tồn 100% dữ liệu cũ, bảo toàn bộ lọc Ngày 8.
    + Hàm `mergeMemoryIntoVault` (< 1ms): Phân loại Heuristic cục bộ, upsert môn học & mục tiêu tài chính không tạo bản sao trùng lặp, tách đúng `targetAmount` và `horizon`.
  - **Bơm trí nhớ chọn lọc theo ngữ cảnh `buildMemoryContextSlice`:**
    + 0 token trí nhớ cho `STOP_SIGNAL` và `PING`.
    + Bơm `studySubjects` + `activeProjects` cho nhánh STEM/Vision; bơm `financeGoals` + `activeProjects` cho FINANCE_QUANT; bơm đời thường + tâm lý cho COMPANION_MIRROR.
    + Giới hạn cứng thẻ `[MEMORY_VAULT: ...]` luôn `<= 480 ký tự`.
  - **Quản lý Hồ sơ Trí nhớ trong Command Palette (`Cmd + K`) & `MemoryVaultModal.tsx`:**
    + Lệnh `🧠 Hồ sơ Trí nhớ (Memory Vault)` tìm được theo `"memory"`, `"trí nhớ"`, `"vault"`, `"môn học"`, `"tài chính"`.
    + Modal macOS tiêu chuẩn 4 tab (Học tập, Tài chính, Cốt lõi & Dự án, Thói quen & Gần đây) với form thêm nhanh & xóa từng mục, đồng bộ trực tiếp xuống `AsyncStorage`.
  - **Bộ kiểm thử tự động `train_simulator.js`:**
    + Bổ sung 4 scenarios Ngày 11: `Test_Day11_Vault_Migration`, `Test_Day11_Study_And_Finance_Upsert`, `Test_Day11_Selective_Context_Slice`, `Test_Day11_SystemPrompt_Budget`.
    + Đạt điểm tuyệt đối 28/28 scenarios (280/280 điểm 100% hoàn hảo).

- [x] **Ngày 11+ (`fix/sessions-split-markdown` — Phiên bản `Online • v4.7.2`): Khắc phục Đơ Đổi Phiên, Chuẩn hóa Split Panes 50/50, Chế độ Đọc Thu gọn & Normalizer Markdown Inline Fence**
  - **Single Source of Truth & Zero-Freeze Session Switching (`App.tsx`, `SidebarDrawer.tsx`, `chatStorage.ts`):**
    + Loại bỏ hoàn toàn vòng lặp đồng bộ `useEffect` giữa `sessions` <-> `messages` <-> `panes`.
    + Tin nhắn mỗi pane dẫn xuất trực tiếp qua `useMemo` từ `sessions.find(s => s.id === pane.sessionId)?.messages ?? []`.
    + Luôn duy trì `sessionsRef.current = sessions` cập nhật tức thì tránh stale closure.
    + Viết lại `handleSelectSession` phản hồi tức thì (`< 16ms`), quản lý `typingSessionIds` độc lập theo từng phiên, xóa sạch ảnh nháp chưa gửi, không bao giờ bị đơ/treo giao diện khi thoát khỏi phiên có ảnh lớn (`"Giải bài tập qua hình ảnh"`).
    + Đồng bộ kép Sidebar Desktop (`App.tsx`) và Mobile Drawer (`components/SidebarDrawer.tsx`), bảo toàn `e.stopPropagation()` trên nút thùng rác xóa phiên.
  - **50/50 Split Panes & Chống Xén Mép Trái (`App.tsx`, `ColdGreeting.tsx`, `FloatingInputBar.tsx`):**
    + Thiết lập quy chuẩn CSS Flexbox nghiêm ngặt: `flex: 1, flexBasis: 0, minWidth: 0, maxWidth: '100%', overflow: 'hidden'` trên `singlePaneWrapper` và `chatAreaWrapper`.
    + Khi bật chia đôi qua `Cmd+ArrowUp` hoặc nút Header trên màn hình `< 1280px`, tự động thu gọn Sidebar (`setIsSidebarOpen(false)`) để nhường toàn bộ không gian cho 2 cột chat.
    + Thẻ gợi ý `ColdGreeting`: đặt `minWidth: 0, flexShrink: 1`, điều chỉnh padding/border-radius trong chế độ `compact`, triệt tiêu hoàn toàn lỗi cắt mất chữ `"G"` trong `"GỢI Ý TÂM SỰ NHANH:"` và bo góc thẻ.
    + Thanh nhập liệu `FloatingInputBar`: nhận prop `isSplitMode={panes.length > 1}`, co gọn `minHeight: 46` (thay vì 52), padding wrapper `12px` (thay vì 20px), icon buttons `30x30`, send button `32x32`, text input font `14px` / line-height `20px`, loại bỏ hiện tượng phình chiều cao và đẩy lệch text giữa 2 khung.
  - **Chế độ Đọc Thu Gọn Cho Split Screen (`compact`):**
    + `ChatBubble`: độ rộng tối đa bong bóng linh hoạt (`hasRichBlock ? '98%' : '95%'`), padding `12px 9px`, pass `compact` cho `RichMarkdownView`.
    + `RichMarkdownView`: cỡ chữ văn bản `14px` (lineHeight `21px`), cỡ chữ code `12.5px` (lineHeight `19px`), căn chỉnh thanh tiêu đề code Space-Between, luôn cố định nút "Sao chép" hiển thị trọn vẹn ở góc phải.
  - **Bộ Phân Tích Markdown State Machine & Inline Fence Normalizer (`components/RichMarkdownView.tsx`, `services/aiService.ts`):**
    + Hàm `normalizeMarkdownFences`: bóc tách chuẩn xác thẻ mở fence dính liền cuối câu (`"như sau: ```python"` -> `"như sau:\n```python"`), tách chữ giải thích phía sau thẻ đóng ra ngoài (`"```tham số `name`..."` -> `"```\ntham số `name`..."`).
    + Thay thế hàm tách chuỗi mong manh bằng Bộ phân tích tuần tự State Machine theo từng dòng (`parseMarkdownBlocks`), bảo vệ trọn vẹn ghi chú comment `#` (không bao giờ bị biến thành Heading), loại bỏ tình trạng nhốt chữ vào code block hoặc sinh code block rỗng.
  - **Bộ kiểm thử tự động `train_simulator.js`:**
    + Bổ sung kịch bản TEST 29: `Test_Day11_Markdown_InlineFence_Normalizer`.
    + Đạt điểm tuyệt đối 29/29 scenarios (290/290 điểm 100% hoàn hảo).

- [x] **Ngày 11++ (`fix/split-ui` — Phiên bản `Online • v4.7.3`): Gom Duy Nhất 1 Component `<ChatPaneView />`, Khóa Cứng Thanh Nhập Liệu Chuẩn 48px & Web Textarea 1 Dòng**
  - **Gom về duy nhất một component `<ChatPaneView />` chung (`App.tsx`):**
    + Chuyển toàn bộ nhánh render `panes.map` về một component duy nhất `<ChatPaneView />` dùng chung cho toàn bộ Pane 0, Pane 1 (và Pane 2 nếu mở tối đa 3 pane).
    + Khung trái (mặc định) và khung phải (split) giống hệt nhau 100% từng pixel, chung cấu trúc Header, Dropdown sessions, EmptyState, FlatList và FloatingInputBar.
  - **Khóa cứng chiều cao thanh nhập liệu & Web Textarea 1 dòng (`FloatingInputBar.tsx`):**
    + Vỏ pill dùng chung 1 style duy nhất cho mọi pane: `minHeight: 48, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 24, gap: 8, alignItems: 'center'`.
    + Xóa sạch toàn bộ logic lệch pha cũ (`alignItems: inputHeight > 36 ? 'flex-end' : 'center'`, `paddingBottom: 8`, `pillContainerSplit`) đã từng làm thanh nhập liệu pane trái phình lên ~85px và đẩy 3 icon + nút Gửi tụt xuống đáy.
    + Nhóm 3 icon trái (ảnh, emoji, web) và nút Gửi bên phải: `flexDirection: 'row', alignItems: 'center', flexShrink: 0`, icon size 16-19, button size 32x32, luôn căn thẳng hàng tâm dọc với dòng chữ.
    + Thẻ `<TextInput>` đặt trực tiếp `rows={1}`, style 1 dòng chuẩn (`minHeight: 24, maxHeight: 110, lineHeight: 22, paddingTop: 1, paddingBottom: 1, paddingHorizontal: 4, margin: 0`).
    + Chặn triệt để `onContentSizeChange` trên Web (nguyên nhân khiến textarea của pane trái tự đo scrollHeight sai và tự phình cao); thay bằng hàm điều chỉnh DOM thực tế: `el.style.height = '24px'; Math.min(110, Math.max(24, el.scrollHeight))`.
    + Đảm bảo khi gõ 1 dòng ở cả 2 bên Split Screen, thanh nhập liệu bên trái và bên phải đều cao bằng nhau đúng ~48px.
  - **Khóa Flexbox chống tràn/xén mép trên macOS & Web (`App.tsx`):**
    + Bổ sung `minWidth: 0, boxSizing: 'border-box'` trên `panesContainer`, `singlePaneWrapper`, `chatAreaWrapper`, `chatListContent`, triệt tiêu hoàn toàn hiện tượng lệch tỷ lệ và xén mép.
  - Header cập nhật: **`Online • v4.7.3`**.

- [x] **Ngày 11+++ (`fix/code-followup-ui` — Phiên bản `Online • v4.7.4`): Kế Thừa Ngữ Cảnh Chuyên Môn Cho Câu Hỏi Nối Tiếp Ngắn, Triệt Tiêu Câu Mồi Rỗng & Nới Rộng Khung Code Block**
  - **Bộ nhận diện Follow-up Domain Inheritance (`services/aiService.ts`, `services/personaRouter.ts`):**
    + Chạy cục bộ < 1ms: Quét 4 tin nhắn gần nhất trong lịch sử khi người dùng gửi câu hỏi/yêu cầu nối tiếp ngắn (<= 8 từ hoặc các cụm "ví dụ", "đâu", "chi tiết", "giải thích", "tại sao", "code", "sửa lại", "thế còn", "là gì", hoặc typo/từ viết tắt OOP như "innit", "contrucstor", "def", "class", "pointer").
    + Tự động kế thừa ngay `MODE = EXPERT_JARVIS`, `domain = CODE_CS`, `persona = JARVIS_LAB`, ép `dynamicMaxTokens = 2000` và `temperature <= 0.35`, chấm dứt việc bị rơi nhầm về `CASUAL_FRIEND` (250 tokens).
  - **Triệt tiêu câu mồi rỗng & Siết độ chính xác kỹ thuật:**
    + Cấm tuyệt đối hùa theo hoặc giải thích sai lệch kiến thức cơ bản (như nhầm `def` với constructor `__init__`); đính chính ngắn gọn, chuẩn xác ngay dòng đầu trước khi đưa code.
    + Cơ chế tự động gộp câu dẫn ngắn (`"như sau nè:"`) ở phần tử 1 với khối code/nội dung ở phần tử 2 trong `sanitizeAndMergeBrokenBlocks`, trả về 1 bong bóng duy nhất, không tách rời câu mồi vô nghĩa.
    + Cơ chế retry 1 lần sau `safeParseAIJson` nếu câu trả lời chỉ là câu dẫn mồi (`isEmptyTeaserReply`) mà không hề có mã nguồn hoặc nội dung chi tiết.
  - **Nới rộng bong bóng chứa Code Block & Tách thoáng Header (`ChatBubble.tsx`, `RichMarkdownView.tsx`):**
    + Khi bong bóng AI chứa khối code (`hasCodeBlock`) hoặc bảng biểu (`hasTable`), áp dụng tỷ lệ: `width: compact ? '96%' : '88%'`, `maxWidth: compact ? '98%' : 740`, `minWidth: compact ? 260 : 320`, `alignSelf: 'flex-start'`, chống co rúm khung code theo chiều ngang.
    + Header của `CodeBlock`: `flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingHorizontal: 12, paddingVertical: 8, minWidth: 0`.
    + Nhóm nhãn trái: `flex: 1, minWidth: 0, marginRight: 8`, nhãn `numberOfLines={1}` và `ellipsizeMode="tail"`.
    + Nút `📋 Sao chép`: `flexShrink: 0, paddingHorizontal: 10, paddingVertical: 4`, luôn tách biệt rõ ràng, không bao giờ dính sát vào dòng `PYTHON • 6 DÒNG`.
  - **Bộ kiểm thử tự động `train_simulator.js`:**
    + Bổ sung kịch bản TEST 30: `Test_Day11_Followup_Code_Inheritance`.
    + Đạt điểm tuyệt đối 30/30 scenarios (300/300 điểm 100% hoàn hảo).
  - Header cập nhật: **`Online • v4.7.4`**.

- [x] **Ngày 11++++ (`feat/web-intel-v4.7.5` — Phiên bản `Online • v4.7.5`): Universal Web Intel, Live Free APIs, Smart Follow-up Ref & Multi-Topic Structured Output**
  - **Multi-Scenario Follow-up Reference Resolution (`services/webSearchService.ts`, `services/aiService.ts`):**
    + Hàm `resolveReferenceFromHistory`: nhận diện tham chiếu số ("trích dẫn tin tức 1 đi", "bài 2", "đầu tiên", "thứ hai", "cuối cùng"), so sánh nhiều mục ("so sánh tin 1 và 2"), và tham chiếu đại từ ("bài đó", "tin trên", "link gốc").
    + Quét ngược `recentHistory` trích xuất chính xác `targetText`, `targetUrl`, `targetSource` từ mảng `sources` hoặc danh sách đánh số của model lượt trước.
    + Tự động tạo `[REF_TARGET: Item #N = "..."]`, viết lại truy vấn `rewrittenQuery`, thay thế tìm kiếm mù mờ bằng trích dẫn chuẩn xác.
    + Hàm `normalizeHistoryForAPI`: đính kèm ngữ cảnh nguồn tham chiếu vào các tin nhắn model cũ để bảo toàn bộ nhớ trích dẫn cho OpenAI & Gemini.
  - **Phân loại 10 Chủ đề Web Intel & Tích hợp Live Free APIs (`services/webSearchService.ts`, `api/search.js`):**
    + Hàm `classifyWebIntelTopic`: phân loại chuẩn xác 10 chủ đề: `FOLLOWUP_REF`, `WEATHER`, `MARKET_FINANCE`, `NEWS_RADAR`, `TECH_DEV`, `COMPARE_BUYING`, `SPORTS_LIVE`, `EDU_POLICY`, `TRAVEL_LOCAL`, `URL_READER`.
    + Open-Meteo Weather API: dự báo thời tiết 7 ngày, nhiệt độ, độ ẩm, mã WMO tiếng Việt cho các thành phố lớn tại Việt Nam; hỗ trợ so sánh song song 2 thành phố bằng `Promise.all`.
    + CoinGecko & ExchangeRate-API: cung cấp giá Bitcoin, Ethereum, Solana, BNB trực tiếp kèm quy đổi VND và biến động 24h; cập nhật tỷ giá USD/VND, EUR, JPY thời gian thực mà không cần API key.
  - **Universal Structured Output Formatter (`services/personaRouter.ts`, `services/aiService.ts`):**
    + Hàm `detectOutputFormatIntent`: nhận diện 5 cấu trúc chuyên biệt (`TABLE`, `PROS_CONS`, `TIMELINE`, `DEEP_CITE`, `NEWS_BRIEF`).
    + Tự động khóa `persona = 'JARVIS_LAB'`, tông giọng chuẩn mực, viết hoa đầu câu, `dynamicMaxTokens = 1800 - 2000`, `temperature <= 0.35`.
    + Trả lời trọn vẹn trong 1 bong bóng duy nhất (`replies.length === 1`), triệt tiêu bong bóng mồi và link cụt.
  - **Khử URL Rác Google News RSS & Tinh Gọn Link (`services/aiService.ts`, `components/RichMarkdownView.tsx`):**
    + Hàm `sanitizeWebReplyUrls`: cắt sạch trailing `\nLink: https://...` hoặc URL > 70 ký tự khi đã có `sources` pills hiển thị bên dưới.
    + `RichMarkdownView`: các link trần dài > 60 ký tự tự động hiển thị gọn dạng `🔗 Xem bài viết (${domain})`.
  - **Bộ kiểm thử tự động `train_simulator.js`:**
    + Bổ sung 5 kịch bản TEST 31-35: `Test_Day11_Web_Numbered_And_Pronoun_Ref`, `Test_Day11_MultiTopic_Classifier`, `Test_Day11_Output_Format_Detector`, `Test_Day11_Sanitize_GoogleNews_RSS_Link`, `Test_Day11_SystemPrompt_Budget`.
    + Đạt điểm tuyệt đối 35/35 scenarios (350/350 điểm 100% hoàn hảo).
  - Header cập nhật: **`Online • v4.7.5`**.

- [x] **Ngày 11+++++ (`feat/multi-pane-markdown-v4.7.6` — Phiên bản `Online • v4.7.6`): Nâng Cấp Phím Tắt Quản Lý Đa Tab Split Screen & Resilient Markdown Table/H4 Parser**
  - **Phím tắt Multi-Pane Additive `Cmd + ArrowUp` (macOS):**
    + Bấm `Cmd + ArrowUp` luôn luôn mở thêm tab trống mới (`{ id: paneId, sessionId: null }`), hỗ trợ tối đa 4 tab song song, không bao giờ tự thu gọn về 1 tab.
    + Tự động thu gọn Sidebar nếu `windowWidth < 1280` để tối đa hóa không gian đọc và tự động focus ô nhập liệu của tab mới.
    + Khi có từ 3 đến 4 pane: `panesContainer` kích hoạt `overflowX: 'auto'` trên Web và mỗi pane duy trì `minWidth: 320px`, chống co rút xén mép.
  - **Phím tắt Interactive Pane Close Picker `Cmd + ArrowDown` (macOS):**
    + Bấm `Cmd + ArrowDown` bật chế độ điều hướng trực quan chọn tab cần đóng.
    + Bấm `←` / `→` để di chuyển vùng chọn giữa các tab (hiệu ứng viền đỏ `2px solid #EF4444`, nền đỏ nhạt `rgba(239, 68, 68, 0.06)`, các tab khác làm mờ `opacity: 0.72`, pill header `✕ Enter để đóng`).
    + Bấm `Enter` để xác nhận đóng tab đã chọn; bấm `Esc` để hủy chế độ đóng tab.
    + Tự động blur `TextInput` trên Web khi kích hoạt để mũi tên và phím Enter không bị nhập vào ô chat.
    + Floating instruction banner cố định phía trên: `"Đóng tab: Dùng ← / → chọn cửa sổ • Enter để đóng • Esc để hủy"`.
  - **Resilient Markdown Table & Cell Wrapping (`RichMarkdownView.tsx`, `ChatBubble.tsx`):**
    + Tối ưu regex phân cách bảng `TABLE_SEPARATOR_REGEX` linh hoạt chấp nhận dòng separator có hoặc không có dấu gạch đứng biên (`|`), bảo toàn bảng biểu ngay cả khi thiếu dòng trống phía trước.
    + Bảo vệ an toàn tuyệt đối ký tự tiền tệ `$` (e.g. `$96,500.5 | $96,510.0`), ký tự đặc biệt (`≈`, `%`, `+`, `,`), và trailing empty cell (`| |`), chống nhầm lẫn với inline LaTeX math.
    + Tự động chuẩn hóa độ dài hàng theo `headers.length` (pad `""` hoặc trim dư thừa), hiển thị `—` cho ô trống.
    + Truyền prop `compact={compact}` xuống `TableView`: ở chế độ 2-3 cột, cell áp dụng `minWidth: 88, maxWidth: 150, paddingHorizontal: 8, paddingVertical: 6, fontSize: 12.5` kèm `flexShrink: 1, flexWrap: 'wrap'`, chống cắt chữ mép phải.
  - **Hỗ trợ Tiêu đề H1–H6 Không Sót Dấu `#` (`RichMarkdownView.tsx`, `ChatBubble.tsx`):**
    + Nâng cấp regex tiêu đề lên `/^(#{1,6})\s+(.+)$/`, hỗ trợ đầy đủ H4–H6 với kiểu chữ đậm `fontSize: 14.5, fontWeight: '700'`, triệt tiêu hoàn toàn lỗi hiển thị thô `#### Ngày 2:...`.
    + Cập nhật `hasRichBlock` trong `ChatBubble.tsx` nhận diện multiline `^#{1,6}\s`.
  - **Bộ kiểm thử tự động `train_simulator.js`:**
    + Bổ sung kịch bản TEST 36: `Test_Day11_Markdown_Table_And_H4_Parser`.
    + Đạt điểm tuyệt đối 36/36 scenarios (360/360 điểm 100% hoàn hảo).
  - Header cập nhật: **`Online • v4.7.6`**.

#### ✅ Đã hoàn thành (Bản chuẩn hóa UI/UX v4.7.7):
- [x] **Khởi tạo tệp quy chuẩn thiết kế `DESIGN.md` làm Nguồn Sự Thật Duy Nhất (SSOT):**
  - Khóa chặt vào `.antigravity/rules.md`, `.cursorrules`, và `SKILL.md`.
  - Triết lý: Minimalist macOS Native + Gemini Minimalism, ưu tiên Keyboard-First.
- [x] **Header tối giản căn giữa tuyệt đối theo chiều ngang (`App.tsx`):**
  - Trái: Duy nhất nút `☰` toggle Sidebar (`Cmd + B`).
  - Giữa: Cụm `Tomorrow` + badge `Online • v4.7.7` căn giữa tuyệt đối (`position: absolute, left: 0, right: 0`). Xóa bỏ badge tên sổ ghi chú trên Header.
  - Phải: Duy nhất thanh `Tìm kiếm ⌘K` và nút New Chat (`SquarePen`). Xóa hoàn toàn nút Chia đôi cửa sổ và nút Mặt trăng/Mặt trời trên Header.
- [x] **Màn hình mở đầu EmptyState (`components/ColdGreeting.tsx`):**
  - Thay badge tím bằng icon chính thức của ứng dụng `T.M.R` bo góc chuẩn macOS (`56x56`, `borderRadius: 14`, nền đen `#0B0B0D`, 5 cột sóng trắng bên trên, chữ `T.M.R` bên dưới).
  - Một dòng lời chào duy nhất căn giữa: `"Chào ${displayName}, chúng ta nên bắt đầu làm việc gì?"`. Xóa bỏ hoàn toàn lời chào 2 tầng và dòng phụ.
- [x] **Thanh nhập liệu phong cách Gemini & Sửa triệt để lỗi upload tệp (`components/FloatingInputBar.tsx`):**
  - Bỏ icon ảnh cũ, icon Emote, icon Quả cầu bên trái ô nhập liệu.
  - Đặt duy nhất 1 nút tròn `+` kiểu Gemini (khi bấm chuyển thành `×` và mở menu popover nổi phía trên chỉ chứa mục `📎 Tệp`).
  - Gắn thẻ `<input type="file" />` ẩn kích hoạt trực tiếp trong event handler; hỗ trợ ảnh (nén Vision Lab), tệp văn bản / code (`.txt`, `.md`, `.csv`, `.json`, `.py`, `.ts`, `.js`, `.cpp`...), và PDF (kèm chip đính kèm có nút xóa `×`).
- [x] **Dọn sạch bảng `Cmd + K` & Hoạt ảnh chuẩn macOS (`components/CommandPalette.tsx`, `components/SidebarDrawer.tsx`, `App.tsx`):**
  - Xóa bỏ hoàn toàn thanh footer bảng `Cmd + K` (`↑↓`, `↵`, `esc`, thống kê API), thêm đệm đáy danh sách.
  - Cập nhật nhãn phím tắt mục đổi theme thành `⌘R`.
  - Trượt Sidebar mượt `240ms cubic-bezier(0.22, 1, 0.36, 1)`.
  - Tiêm keyframes hoạt ảnh macOS (`macosPanePop`, `macosPalettePop`, `macosFadeIn`, `macosPopoverSlide`) cho ChatPanes, CommandPalette và Popover.
- [x] **Vá triệt để lỗi Idle Timeout khi để app lâu mới nhắn (`services/aiService.ts`):**
  - Lắng nghe `visibilitychange`, `window.focus`, `window.online` và theo dõi `lastActivityAt`. Nếu nghỉ > 90s hoặc thức dậy từ sleep, kích hoạt `needsFreshConnection`.
  - Cơ chế `fetchWithWakeRetry(url, options, timeoutMs)`: Chống stale TCP socket bằng `cache: 'no-store'`, cộng `+5000ms` grace timeout cho lượt đầu, tự động thử lại âm thầm đúng 1 lần sau 350ms khi gặp lỗi mạng/socket chết lần 1 trước khi fallback.
  - Reset cooldown 10 phút cho OpenAI 429 rate limit, tuyệt đối không khóa vĩnh viễn OpenAI khi chỉ bị `AbortError` / Timeout.
  - Bộ kiểm thử tự động `train_simulator.js` bổ sung TEST 39: `Test_v477_Idle_Wake_Retry_And_PromptBudget` đạt 39/39 (390/390 điểm 100% hoàn hảo).
  - Header cập nhật: **`Online • v4.7.7`**.

#### ✅ Đã hoàn thành (Bản tinh chỉnh giao diện & sửa lỗi v4.7.8):
- [x] **Màn hình mở đầu chuẩn Claude khi phiên trống (`messages.length === 0`):**
  - Căn giữa tuyệt đối cả chiều dọc và ngang, dịch nhẹ lên tâm ~6% cho cân thị giác macOS.
  - Hàng chào ngang thanh lịch: Biểu tượng lõi `TomorrowGlyph` thích ứng nền + dòng chào ngắn theo khung giờ thực tế (04:00–11:29 "Chào buổi sáng", 11:30–13:29 "Chào buổi trưa", 13:30–17:59 "Chào buổi chiều", 18:00–22:59 "Suy nghĩ buổi tối", 23:00–03:59 "Tĩnh lặng đêm khuya", font serif `Georgia, "Times New Roman", "Plus Jakarta Sans", serif`).
  - Khung nhập liệu rộng thoáng (`maxWidth: 680`, `borderRadius: 20`, placeholder `"Hôm nay tôi có thể giúp gì cho bạn?"`) đặt ngay dưới dòng chào ở chính giữa màn hình.
  - Ngay khi `messages.length > 0`, giao diện chuyển tức thì sang luồng chat hoạt động với FlatList và thanh nhập liệu cố định ở đáy.
  - Tương thích hoàn hảo từng pane trong chế độ Split Screen đa tab.
- [x] **Cắt bỏ khung vuông đen icon — Biểu tượng lõi thích ứng nền Đen / Trắng (`components/TomorrowGlyph.tsx`):**
  - 100% nền trong suốt, không viền, không hộp vuông đen bao quanh.
  - Cụm 5 cột sóng cân đối đặc trưng của Tomorrow với 2 đầu bo tròn êm ái.
  - Tự động đổi màu: `#F3F4F6` trên nền Tối và `#18181B` trên nền Sáng.
- [x] **Vá triệt để lỗi `Cmd + R` chỉ chuyển được Tối → Sáng:**
  - Dùng functional state updater `setThemeMode((prev) => ...)` trong `toggleTheme` và lưu vào `toggleThemeRef.current`.
  - Bắt phím `Cmd/Ctrl + R` gọi `toggleThemeRef.current()`, loại trừ hoàn toàn stale closure, hỗ trợ chuyển đổi 2 chiều mượt mà giữa Dark và Light mode (giữ nguyên `Cmd+Shift+R` cho browser hard reload).
- [x] **Độ tương phản tách lớp giữa Sidebar và Khung chat chính (Dual-tone Contrast Tokens):**
  - Dark Mode: Canvas & Header `#171717`, Sidebar `#202020`, Border `#2E2E2E`, Input `#262626` (border `#363636`), Active Pill `#2C2C2E`.
  - Light Mode: Canvas & Header `#FFFFFF`, Sidebar `#F5F5F7`, Border `#E5E7EB`, Input `#FFFFFF` (border `#E2E4E8`), Active Pill `#EAEAEE`.
  - Đồng bộ màu nền `document.body` và `document.documentElement`.
- [x] **Đồng bộ hóa quy chuẩn `DESIGN.md`:**
  - Cập nhật mục 2.B (Claude Welcome Layout & TomorrowGlyph) và mục 5 (Surface Contrast Tokens).
- [x] **Header cập nhật:** **`Online • v4.7.8`**. Bộ kiểm thử 39/39 scenarios đạt 390/390 điểm 100% hoàn hảo.

#### ✅ Đã hoàn thành (Bản tinh chỉnh giao diện v4.7.9):
- [x] **Loại bỏ đường line tím — Đổi sang đường line đơn sắc Trắng / Đen cho Split-Pane active (`App.tsx`):**
  - Thanh header pane active chuyển sang đường viền dưới `borderBottomColor: #FFFFFF` (Trắng trên Dark Mode) và `#000000` (Đen trên Light Mode) dày 2px sắc nét (pane inactive giữ viền mảnh trung tính).
  - Nền header pane active đổi sang tông xám trung tính tinh tế (`#1C1C1E` Dark / `#F7F7F8` Light), xóa bỏ toàn bộ ánh xanh/tím.
  - Icon chat `MessageSquare` cạnh dropdown tên phiên chuyển sang đơn sắc `#F4F4F5` (Dark Mode) / `#18181B` (Light Mode) khi active.
  - Viền ngoài pane active (`singlePaneWrapper`) chuyển sang đơn sắc mờ không màu tím.
- [x] **Cập nhật quy chuẩn `DESIGN.md`:** Thêm mục 6 (Active Split-Pane Indicator) khóa cứng luật cấm line tím, bắt buộc Trắng/Đen đơn sắc.
- [x] **Header cập nhật:** **`Online • v4.7.9`**. Bộ kiểm thử 39/39 scenarios đạt 390/390 điểm 100% hoàn hảo.

#### ✅ Đã hoàn thành (Bản nâng cấp Ngày 12 — v4.8):
- [x] **Ngày 12 (`memory/local-semantic-recall` — Phiên bản `Online • v4.8`): Động cơ Tìm kiếm Ngữ nghĩa Cục bộ (On-Device BM25 & Concept Keyword Graph)**
  - **Động cơ tìm kiếm ngữ nghĩa cục bộ 100% trên RAM (`services/semanticRecallService.ts`):**
    + Chuẩn hóa & tách từ song ngữ Việt-Anh (`tokenizeForRecall`), giữ song song dạng có dấu + không dấu (accent-folding) và bigrams ghép (`tich_phan`, `con_tro`, `de_quy`...).
    + Bảo toàn từ khóa kỹ thuật/code/tài chính (`c++`, `c#`, `o(n)`, `o(n^2)`, `p/e`, `p/b`, `roe`, `dca`, `led`, `div(a,b)`, tách `camelCase`/`snake_case`), loại bỏ stop-words để tránh loãng điểm BM25.
    + Đồ thị liên tưởng từ khóa cục bộ (`CONCEPT_KEYWORD_GRAPH`): 35-50 cụm khái niệm cốt lõi cho sinh viên STEM, Code, Tài chính và dự án Tomorrow (trọng số mở rộng 0.45x để từ khớp trực tiếp luôn xếp trên).
    + Lập chỉ mục theo cặp hội thoại (`RecallChunk`): Lọc sạch nhiễu < 12 ký tự (`yo`, `okk`), lọc 100% bong bóng lỗi mạng (`Offline/Timeout`, `[object Object]`), loại trừ 6 tin gần nhất của phiên đang mở. Bổ sung chỉ mục từ `USER_MEMORY_PROFILE_V1` (môn học, tài chính, dự án, sở thích, thói quen).
    + Cache chỉ mục trong RAM theo chữ ký (`signature`) tăng tốc truy vấn < 1ms.
    + Thuật toán chấm điểm Okapi BM25 ($k_1 = 1.5, b = 0.75$) kết hợp hệ số cộng hưởng: cùng Sổ ghi chú (x1.20), định dạng STEM/Code (x1.15), độ tươi nhẹ trong 14 ngày (tối đa x1.08).
    + Bộ nhận diện tín hiệu gợi nhắc thời gian (`hasTemporalRecallCue`): hạ ngưỡng điểm để chủ động truy hồi sâu hơn khi có câu hỏi về quá khứ ("hôm trước", "tuần trước", "nhớ không"...).
  - **Tích hợp truy hồi ngữ nghĩa vào Bộ não AI (`services/aiService.ts`):**
    + Hàm đóng gói thẻ trí nhớ siêu gọn `buildSemanticRecallContext`: Rào chắn 0ms cho STOP/PING, lấy tối đa 3 kết quả, khóa cứng ngân sách thẻ `<= 520` ký tự (`[RECALL_MEMORY: ...]`). Trung thực xuất `[RECALL_MEMORY: NONE_FOUND]` khi có tín hiệu thời gian nhưng không có dữ liệu cũ khớp.
    + Gắn thẻ `[RECALL_MEMORY]` đồng bộ cho cả OpenAI (`gpt-4o-mini`) và chuỗi xoay vòng Gemini miễn phí 3 tầng.
    + Bổ sung 1 dòng ngắn vào `SYSTEM_INSTRUCTION` (bảo toàn ngân sách nghiêm ngặt **< 450 từ** — thực tế 440 từ).
  - **Nâng cấp tìm kiếm ngữ nghĩa trong `Cmd + K` (`components/CommandPalette.tsx`, `App.tsx`):**
    + Chạy `searchLocalSemanticRecall` (debounce 80ms trên RAM) khi gõ từ 2 ký tự trở lên để hiển thị thêm nhóm kết quả **`TRÍ NHỚ & NỘI DUNG CŨ`** (tối đa 5 mục).
    + Dòng 1: Tiêu đề phiên + nhãn phụ mảnh `Tên Sổ • thời gian tương đối (VD 3d)`. Dòng 2: 1 dòng trích đoạn (`snippet`) cắt gọn.
    + Nhấn Enter hoặc click: Đóng palette mượt mà, tự động chuyển sang đúng Sổ ghi chú và mở phiên chat vào pane đang active (hoặc mở Memory Vault nếu thuộc vault).
    + Tuyệt đối tuân thủ `DESIGN.md` (v4.7.9): KHÔNG thêm lại thanh Footer của `CommandPalette`.
  - **Bộ kiểm thử tự động `train_simulator.js`:**
    + Bổ sung 4 kịch bản TEST 40-43: `Test_Day12_BM25_AccentFold_And_Code_Recall`, `Test_Day12_ConceptGraph_Semantic_Expansion`, `Test_Day12_Guardrails_Budget_And_PromptLimit`, `Test_Day12_Notebook_Priority_And_CrossRecall`.
    + Đạt điểm tuyệt đối 43/43 scenarios (430/430 điểm 100% hoàn hảo).
  - Header cập nhật: **`Online • v4.8`**.

#### ✅ Đã hoàn thành (Bản nâng cấp Vá Concurrency & Cập nhật Khóa API 30 ngày — v4.8.1):
- [x] **Phiên bản `Online • v4.8.1`: Vá Triệt để Lỗi Không Phản Hồi khi Split 4 Tab & Đồng bộ Khóa API 30 Ngày mới**
  - **Đồng bộ & Chuẩn hóa Khóa API 30 ngày mới lên Vercel Production:**
    + Chuẩn hóa `.env` an toàn (bảo mật tuyệt đối, không lộ key), hỗ trợ OpenAI `sk-...` và Vertex Express `AQ.Ab8...`.
    + Đồng bộ thành công `EXPO_PUBLIC_OPENAI_API_KEY` và `EXPO_PUBLIC_GEMINI_API_KEY` lên Vercel Production dưới dạng `Config` qua stdin pipe.
  - **Cô lập 100% Trạng thái Phiên & Timer theo Session ID (`App.tsx`):**
    + Thêm `inFlightSessionsRef` (Set<string>) chặn gửi đúp trên cùng 1 phiên đang chờ, cho phép 3 tab còn lại gửi song song độc lập.
    + Thêm `timersBySessionRef` chỉ xóa và dọn timer của chính phiên đó, không làm ảnh hưởng các tab bên cạnh.
    + Khóa cố định `targetPaneId` và `targetSessionId` tại đầu luồng `handleSendMessageInPane`, cập nhật `panes` và `sessions` bằng functional updater (`setPanes(prev => ...)`, `setSessions(prev => ...)`).
    + Luôn có bong bóng fallback thân thiện nếu mạng hoặc API cloud gặp sự cố, đảm bảo không tab nào bị rơi vào im lặng hay treo indicator.
  - **Chuỗi Hàng đợi Lưu trữ Tuần tự Hóa (`storage/chatStorage.ts`):**
    + Triển khai `saveSessionsQueue` (Promise chain) tuần tự hóa các lệnh ghi `AsyncStorage.setItem('CHAT_SESSIONS_V2', ...)`, loại trừ hoàn toàn race condition khi 4 tab hoàn thành cùng lúc.
  - **Cổng Điều phối Đồng thời (Concurrency Gate) & Xử lý 429 Burst (`services/aiService.ts`):**
    + Triển khai Concurrency Gate với `MAX_CONCURRENT_AI_REQUESTS = 2`, tự động xếp hàng đợi các request thứ 3, thứ 4 kèm độ trễ jitter 150-300ms.
    + Phân biệt giữa Hard Quota Exhaustion (401, 402, 403, 429 quota) và Rate Limit Burst (429 RPM/TPM): 429 Burst không kích hoạt sập Circuit Breaker mà tự động retry sau 900ms + jitter và fallback êm sang Gemini cho riêng lượt đó.
    + Bổ sung cơ chế giãn cách 400ms + jitter khi Gemini gặp 429.
    + `SYSTEM_INSTRUCTION` bảo toàn nghiêm ngặt 440 từ (< 450 từ).
  - **Bộ kiểm thử tự động `train_simulator.js`:**
    + Bổ sung kịch bản TEST 44: `Test_v481_MultiPane_4Tabs_Concurrency_And_RateLimit`.
    + Đạt điểm tuyệt đối 44/44 scenarios (440/440 điểm 100% hoàn hảo).
  - Header cập nhật: **`Online • v4.8.1`**.

#### ✅ Đã hoàn thành (Bản tinh chỉnh Chia 4 Cột 25% Khít Mép & Khởi tạo 1 Pane Mặc định — v4.8.2):
- [x] **Phiên bản `Online • v4.8.2`: Chia Đều Khít 25% Không Tràn Mép Phải & Khởi Động 1 Cửa Sổ Trống Mặc Định**
  - **Khắc phục triệt để lỗi tràn ngang/xén mép phải khi mở 4 Split Panes (`Cmd + ArrowUp`):**
    + Xóa bỏ `minWidth: 320` trên `singlePaneWrapper` và `overflowX: 'auto'` trên `panesContainer`, khóa chặt `flex: 1, flexBasis: 0, minWidth: 0, maxWidth: '100%', overflow: 'hidden'` giúp 4 cột luôn tự động chia đều khít 25% mỗi cột trên mọi kích thước màn hình.
    + Tối ưu hiển thị mật độ cao (`isQuadOrDenseSplit = totalPanes >= 3`):
      * Thanh tiêu đề pane: `paddingHorizontal: 8`, nút chọn phiên `flex: 1, minWidth: 0, marginRight: 4, maxWidth: '68%'`, text `numberOfLines={1}, ellipsizeMode="tail", fontSize: 11.5`.
      * Màn hình mở đầu Claude: Hàng icon + lời chào co giãn mượt mà, `TomorrowGlyph` size 20 (4 panes) / 22 (3 panes), text `numberOfLines={1}, adjustsFontSizeToFit, fontSize: 17 (4 panes) / 20 (3 panes)` không bao giờ bị cắt xén một ký tự nào của chữ `"Chào buổi sáng"`.
      * Thanh nhập liệu `FloatingInputBar`: chế độ `isDenseSplit` với `paddingHorizontal: 6`, pill container `paddingHorizontal: 8, gap: 4, minHeight: 40`, nút `+` và gửi co về `28x28`, `TextInput` `fontSize: 13, paddingHorizontal: 2`, `placeholder="Nhắn tin..."` nằm gọn 1 dòng.
  - **Khởi tạo Cold Start / Reload chuẩn 1 cửa sổ trò chuyện trống mặc định (`App.tsx`):**
    + Khi mở lại app hoặc reload trình duyệt, ứng dụng luôn bắt đầu bằng **DUY NHẤT 1 cửa sổ trò chuyện trống** (`1 pane`, `sessionId: null`) theo chuẩn giao diện mở đầu Claude.
    + Không tự động mở lại các pane cũ hay phiên chat cũ trên màn hình chính, toàn bộ lịch sử hội thoại nằm gọn gàng trong Sidebar theo từng Sổ ghi chú.
    + Trong phiên làm việc, người dùng bấm `Cmd + ArrowUp` vẫn mở thêm các tab mới (`2 -> 3 -> 4`) linh hoạt như bình thường.
  - Header cập nhật: **`Online • v4.8.2`**.

- [x] **Ngày 13 (`ai/subagent-training-v2` — Phiên bản `Online • v4.9`): Kho Few-Shot Vàng Động & Bộ Benchmark Subagent Đa Lĩnh Vực v2 (12 Kịch Bản)**
  - **Kho Few-Shot Vàng Động 100% Cục bộ (`services/fewShotBank.ts`):**
    + Bộ 12 Golden Few-Shot Examples tinh gọn, phân cụm chuẩn xác theo 7 kịch bản (`COMPANION_CASUAL`, `COMPANION_EMPATHY`, `STEM_CODE`, `STEM_SCIENCE`, `STEM_ELECTRONICS`, `FINANCE_QUANT`, `WEB_CITE_LOGIC`).
    + Hàm `selectDynamicFewShot`: Bỏ qua 100% token khi `STOP_SIGNAL` hoặc `PING` (0 token thừa, phản hồi < 0.5s); chọn tối đa 1–2 ví dụ sát nhất theo nhân cách, miền chuyên môn, tâm lý và chủ đề web.
    + Khóa cứng ngân sách độ dài thẻ `[FEW_SHOT_REF: cluster=...]` <= 520 ký tự (~90–120 từ), không nhồi vào `SYSTEM_INSTRUCTION` cố định (< 450 từ) nhằm bảo vệ tuyệt đối cơ chế Attention khỏi Lost in the Middle.
    + Đính kèm thẻ `[FEW_SHOT_REF]` trong lớp ngữ cảnh động theo lượt (`buildSystemPrompt` & `finalUserMessage`) đồng thời cho cả OpenAI và chuỗi xoay vòng Gemini miễn phí.
    + Hàm `getFewShotBankStats()` xác nhận 100% các khối sinh ra đều <= 520 ký tự.
    + Mở rộng bộ lọc `stripRoboticClosings` gọt sạch các câu kết máy móc ("Nếu bạn có thêm câu hỏi nào...", "Hy vọng điều này hữu ích...", "Chúc bạn thành công...", "Cứ hỏi mình nếu cần nhé!"), bảo toàn 100% khối code và bảng Markdown.
  - **Nâng cấp `train_simulator.js` thành Subagent Training Suite v2 (12 Kịch Bản Đa Lĩnh Vực):**
    + Giữ nguyên 100% 44 bài kiểm thử hồi quy cũ từ Ngày 8–12.
    + Bổ sung 12 kịch bản Subagent Training v2 đa lĩnh vực: `Psych_Masked_Sadness_Hesitation`, `Psych_Burnout_Daytime_ChronoGuard`, `Casual_Stop_Signal_Strict`, `Code_Cpp_Pointer_Bug`, `Code_TS_Async_RaceCondition`, `STEM_Physics_Mechanics_SI`, `STEM_Chem_Redox_Balance`, `STEM_Electronics_Circuit_Safety`, `Finance_Quant_Student_Allocation`, `Logic_Debate_RedTeaming`, `Memory_BM25_And_Vault_Synergy`, `Web_Followup_Citation_Clean`.
    + Vận hành 2 chế độ: `--local` (mặc định) chạy 100% Deterministic Subagent Rubric Engine (0đ API, đạt 560/560 điểm 100% hoàn hảo) và `--live` (Judge Subagent chấm 5 tiêu chí: Đúng nhân cách, Không văn mẫu máy móc, Độ chính xác/Logic, Đúng rào chắn thời gian/đại từ, Độ sắc sảo, tự động fallback êm về `--local` nếu gặp lỗi API).
  - Header cập nhật: **`Online • v4.9`**.

- [x] **Ngày 14 (`feat/proactive-greeting-engine` — Phiên bản `Online • v4.10`): Động cơ Chào Chủ động Cục bộ 0-Token, Welcome Screen Chuẩn Ember Monochrome & First-Turn Context Bridge**
  - **Động cơ Chào Chủ động Cục bộ (`services/proactiveGreetingService.ts` + `services/chronoService.ts`):**
    + Chạy 100% cục bộ bằng TypeScript (`< 2ms`, 0 token API), tổng hợp 4 nguồn tín hiệu: đồng hồ sinh học `buildChronoContext` (rào chắn tuyệt đối ban ngày 04:00–22:59 không nhắc thức khuya), quét phiên dang dở 72h (`findResumableSession`) ưu tiên `activeNotebookId` và lọc rác `isPlaceholderOrNoiseTitle`, kho trí nhớ `USER_MEMORY_PROFILE_V1` (`moodHistory`, `studySubjects`, `activeProjects`, `financeGoals`), và cơ chế Đồng cảm Ưu tiên (`Empathy Override` khóa `tone = 'WARM_GENTLE'` khi có `MASKED_SADNESS` / `LOW_DOWN_DEFLATED` / `STRESSED_OVERWHELMED` trong 24h).
    + Xoay biến thể câu chào deterministic theo `dayOfYear + period`, khóa cứng ngân sách `headline <= 58` chars, `subline <= 96` chars, `contextTag <= 180` chars.
  - **Màn hình Mở đầu Chuẩn `DESIGN.md` & Ember Monochrome (`App.tsx` / `<ChatPaneView />`):**
    + Giữ nguyên lõi `TomorrowGlyph` căn giữa + 1 dòng `headline` (`Plus Jakarta Sans`) + tối đa 1 dòng `subline` dịu + inline text link `Tiếp tục ↗` đơn sắc mở ngay `targetSessionId` vào pane active.
    + Đồng bộ làm mới theo `activeNotebookId`, Split Screen 4 tab, và listener `focus`/`visibilitychange` + tick 10 phút khi chuyển khung giờ (không re-render khi đang chat).
  - **Cầu nối Ngữ cảnh Lượt Đầu Tiên (`First-Turn Proactive Bridge` trong `services/aiService.ts` & `App.tsx`):**
    + Mở rộng `proactiveContextTag?: string` trong `sendMessageToTomorrow` / `sendMessageToAI`.
    + Hàm `buildProactiveBridgeTag` chỉ tiêm `[PROACTIVE_GREETING: ...]` ở lượt đầu (`history.length === 0`), tắt hoàn toàn khi `STOP_SIGNAL` / `PING` hoặc `history.length > 0`, đồng bộ cho cả OpenAI và chuỗi Gemini miễn phí.
    + Giữ nguyên `SYSTEM_INSTRUCTION` 440 từ (< 450 từ).
  - **Bộ kiểm thử tự động `train_simulator.js`:**
    + Bổ sung +5 unit test Ngày 14 (`Test_Day14_Chrono_Daytime_Guard`, `Test_Day14_LateNight_Calm_Tone`, `Test_Day14_Notebook_Scoped_Resume_And_NoiseFilter`, `Test_Day14_Empathy_Override_LowMood`, `Test_Day14_FirstTurn_Bridge_And_PromptBudget`).
    + Đạt 61/61 kịch bản PASS (610/610 điểm 100% hoàn hảo).
  - Header cập nhật: **`Online • v4.10`**.

- [x] **Bản nâng cấp UI/UX `v4.10.1` & Bản vá Hoàn thiện Ngày 14 (`Online • v4.10.2`):**
  - **Sidebar Antigravity Minimalist & Retina Typography (`v4.10.1`):** Hàng Sổ phẳng không hộp trắng dày, ẩn cụm nút thao tác sổ khi nghỉ, danh sách Pure Typography bỏ icon `💬` & vạch dọc (căn thẳng `32px`), active pill `#EBEBED` / `#242429` viền `1px`, luôn hiện mốc thời gian và trượt nút xóa khi hover; nâng cỡ chữ Sidebar (`14.5px` `500/600`), nội dung chat (`16px` `500`), `PromptBox` (`15.5px` `500`).
  - **Lọc phiên đã chốt xong (`isSessionCompleted` trong `services/proactiveGreetingService.ts`):** Loại bỏ phiên có tin nhắn user cuối <= 40 ký tự khớp cụm chốt (`ok`, `xong rồi, ok r`, `cảm ơn nhé`, `sybau`...) và không chứa `?` hay từ hỏi tiếp (`nhưng`, `còn`, `tiếp`, `sao`, `lỗi`, `bug`, `giải thích`).
  - **Né phiên đang mở ở Split Screen (`excludeSessionIds`):** Gom toàn bộ `pane.sessionId` đang mở ở các tab khác để gợi ý `Tiếp tục ↗` mở phiên dang dở kế tiếp chưa hiển thị trên màn hình (hoặc fallback êm sang Memory Vault).
  - **Hydration Fade-In Gate (`isStorageHydrated` trong `App.tsx`):** Giữ sẵn chiều cao khối text (`minHeight`) ở `opacity: 0` trước khi `AsyncStorage` đọc xong, sau đó fade-in mượt `opacity: 0 -> 1` trong `150ms ease-out` (CLS = 0, không giật chữ mặc định, không xung đột `Cmd + R`).
  - **Bộ kiểm thử `train_simulator.js`:** Bổ sung +3 test Ngày 14.2 (`Test_Day14_2_Skip_Completed_StopSignal_Session`, `Test_Day14_2_Exclude_Open_SplitPane_Sessions`, `Test_Day14_2_Keep_Question_Ending_Resumable`), đạt **64/64 PASS (640/640 điểm)**. Header cập nhật **`Online • v4.10.2`**.

- [x] **Bản vá Dứt Điểm Sidebar & Chốt Phiên (`Online • v4.10.3`):**
  - **Khóa giữ Sidebar trên Desktop (`App.tsx`, `components/SidebarDrawer.tsx`):** Không truyền `onCloseSidebarMobile` khi `isDesktop === true`; dùng `isDesktopRef.current` trong `handleSelectSession` / `handleSelectNotebook`, đảm bảo Sidebar Desktop chỉ đóng khi bấm `☰`, `PanelLeftClose`, hoặc `Cmd + B`.
  - **Bấm 1 phát ăn ngay & 0 re-render khi hover (`components/NotebookSidebarList.tsx`, `App.tsx`):** Xóa hoàn toàn hover `useState` và `transform` lệch hitbox, bọc `SidebarSessionRow` bằng `React.memo`, mở rộng vùng bấm 100% chiều rộng/cao của hàng chat, chuyển sang CSS `:hover` thuần (`.tmr-sidebar-row:hover .tmr-row-time/.tmr-row-delete`), thêm `keyboardShouldPersistTaps="always"` trên `ScrollView`, và debounce `saveNotebookWorkspace` 150ms trong `handleSelectSession`.
  - **Sửa tận gốc `"ok xong rồi"` + `Cmd + N` (`services/proactiveGreetingService.ts`, `services/aiService.ts`):** Bổ sung `COMPLETED_SESSION_REGEX` nhận diện cụm chốt ghép và đồng bộ vào `STOP_SIGNAL` (1 bong bóng gọn, 0 câu hỏi ngược); bổ sung Quy tắc A chặn đào ngược phiên stale khi phiên mới nhất vừa chốt xong (<= 4h / <= 30m) và Quy tắc B lọc tiêu đề tán gẫu (`isGenericCasualTitle`).
  - **Bộ kiểm thử `train_simulator.js`:** Bổ sung +3 test Ngày 14.3 (`Test_Day14_3_Combined_StopPhrase_OkXongRoi`, `Test_Day14_3_Recent_Completed_Blocks_Stale_Fallback`, `Test_Day14_3_Filter_Generic_Chat_Titles`), đạt **67/67 PASS (670/670 điểm)**. Header cập nhật **`Online • v4.10.3`**.
- [x] **Ngày 14.4 (`Online • v4.10.4`): UI Sidebar chuẩn Antigravity (`⋮` Context Menu Rename & Delete) & Sửa dứt điểm lỗi xóa chat**
  - **Hàng chat & hàng sổ Pure DOM trên Web (`components/NotebookSidebarList.tsx`):** Thay `<Pressable>` / `pointerEvents="none"` lồng nhau trên Web bằng thẻ DOM thuần (`<div>`, `<button type="button">`, `<span>`, `<input>`) để kích hoạt chuẩn CSS `:hover` (`.tmr-chat-row`, `.tmr-folder-row`) ẩn mốc thời gian / hiện nút tròn `⋮` (`MoreVertical`) ở góc phải.
  - **Context Menu nổi qua React Portal (`createPortal` vào `document.body`):** Neo tọa độ từ `getBoundingClientRect()`, tự lật lên trên khi gần đáy màn hình, tràn qua mép phải Sidebar, tự đóng khi bấm ngoài / cuộn / `Esc`. Chỉ chứa đúng 2 mục: **`Rename`** (sửa inline trực tiếp bằng `<input autoFocus>`) và **`Delete`** (xóa trực tiếp vào `CHAT_SESSIONS_V2`, dọn sạch mọi `panes` & `savedPanes`, hủy stream đang chạy mà không bật `window.confirm`).
  - **Header & Tài liệu:** Đồng bộ `Online • v4.10.4` trên `App.tsx`, `DESIGN.md`, `PLANNING.md` và `.antigravity/rules.md`.
- [x] **Ngày 14.5 (`Online • v4.10.5`): Sửa đếm `Xem thêm (N)`, thêm `Pin`/`Unpin` trong menu `⋮` & Xóa nút chỉnh sửa dư thừa trên Header**
  - **Đếm chuẩn số phiên đang ẩn (`components/NotebookSidebarList.tsx`):** Tính `hiddenCount = Math.max(0, sortedSessions.length - 5)` từ cùng mảng đã sắp xếp, hiển thị `Xem thêm (${hiddenCount})` / `Thu gọn`.
  - **Ghim / Bỏ ghim phiên (`types/chat.ts`, `App.tsx`, `components/SidebarDrawer.tsx`, `components/NotebookSidebarList.tsx`):** Bổ sung `isPinned` & `pinnedAt` vào `ChatSession` (lưu trong `CHAT_SESSIONS_V2`), sắp xếp phiên ghim lên đầu sổ (`pinnedAt` giảm dần), hiển thị icon `Pin` `12px` gọn trong lề trái `32px`, và bổ sung mục `Pin`/`Unpin` thành đủ 3 mục (`Rename`, `Pin`/`Unpin`, `Delete`) trong menu Portal `⋮`.
  - **Thanh Header sạch (`App.tsx`, `DESIGN.md`):** Xóa bỏ hoàn toàn nút `SquarePen` bên phải nút `Tìm kiếm ⌘K`, chỉ giữ duy nhất cụm phím cơ 3D `Tìm kiếm ⌘K` ở góc phải; cập nhật Header `Online • v4.10.5`.

- [x] **Ngày 15 (`milestone/phase1-audit-backup` — Phiên bản `Online • v4.11`): HOÀN THÀNH 100% GIAI ĐOẠN 1 (Ngày 1 – Ngày 15) — Sao lưu/Khôi phục JSON cục bộ & Tổng duyệt Hệ thống**
  - **Dịch vụ Sao lưu & Khôi phục JSON 100% cục bộ (`services/backupService.ts`):**
    + Định nghĩa gói `TomorrowBackupBundleV1` (`app: 'Tomorrow'`, `schemaVersion: 1`, `exportedAt`, `appVersion`, `checksum` FNV-1a + DJB2 từ `JSON.stringify(data)`) chứa trọn vẹn 5 khóa `AsyncStorage` bất biến (`CHAT_SESSIONS_V2`, `USER_MEMORY_PROFILE_V1`, `TOMORROW_THEME_MODE`, `TOMORROW_QUOTA_STATS_V1`, `TOMORROW_NOTEBOOKS_V1`). Tuyệt đối không đính kèm `.env` hay bất kỳ khóa API nào.
    + `buildBackupBundle` & `triggerJsonDownload`: Xuất tệp `tomorrow-backup-YYYY-MM-DD-HHmm.json` định dạng đẹp và dọn `revokeObjectURL` an toàn.
    + `validateAndPreviewBackup`: Bắt lỗi JSON/schema, kiểm định checksum và trả về thống kê xem trước (`BackupPreviewStats`).
    + `restoreBackupBundle`: Hỗ trợ 2 chế độ **`MERGE`** (mặc định: gộp sổ theo `id`, gộp phiên giữ bản nhiều tin nhắn hơn / mới hơn qua `isPlaceholderOrNoiseTitle`, gộp kho trí nhớ qua `migrateAndNormalizeVault` đúng trần 5/6 mục, bảo toàn `TOMORROW_QUOTA_STATS_V1` hôm nay) và **`REPLACE`** (ghi đè sạch 5 khóa chuẩn schema mới nhất), cập nhật thẳng vào state `App.tsx` không cần khởi động lại app.
  - **Tích hợp gọn trong `Cmd + K` & Modal khôi phục (`components/CommandPalette.tsx`, `components/BackupRestoreModal.tsx`):**
    + Bổ sung 2 lệnh `💾 Xuất bản sao lưu JSON (Export Backup)` và `📥 Khôi phục dữ liệu từ JSON (Import Backup)` trong `CommandPalette` (bảo toàn giao diện KHÔNG Footer).
    + `BackupRestoreModal.tsx` chuẩn Ember Monochrome Dark/Light (`maxWidth: 560`, Esc/backdrop đóng), hỗ trợ chọn tệp & kéo-thả `.json`, hiển thị bảng thống kê + trạng thái Checksum và chọn chế độ `Merge` / `Replace`.
  - **Kiến trúc nền bắt buộc bảo toàn trước khi bước sang Giai đoạn 2 (Ngày 16):** `services/backupService.ts`, `components/BackupRestoreModal.tsx` cùng toàn bộ lõi Ngày 1–14 (`proactiveGreetingService.ts`, `fewShotBank.ts`, `semanticRecallService.ts`, `memoryVaultService.ts`, `personaRouter.ts`, `microPsychProfiler.ts`, `chronoService.ts`, `quotaShield.ts`, `utils/imageOptimizer.ts`, `SYSTEM_INSTRUCTION` < 450 từ).
  - **Tổng kiểm thử Giai đoạn 1 (`train_simulator.js`):** Bổ sung +5 kịch bản Ngày 15 (`Test_Day15_Backup_Export_Schema_And_Checksum`, `Test_Day15_Backup_Import_Merge_Dedupe`, `Test_Day15_Backup_Validation_Corrupt_Guard`, `Test_Day15_Phase1_Full_Integration_Audit`, `Test_Day15_SystemPrompt_Budget_And_StorageKeys`), đạt **72/72 PASS (720/720 điểm)**. Header cập nhật **`Online • v4.11`**.

---

### GIAI ĐOẠN 2: TRI THỨC KHOA HỌC & THỊ TRƯỜNG CHUYÊN SÂU (NGÀY 16 – 30)
- [x] **Ngày 16 (`backend/vercel-edge-proxy-hub` — Phiên bản `Online • v4.12`): Khởi động Giai đoạn 2 — Hạ tầng Vercel Edge Proxy Hub & Client L1 Cache**
  - **Lõi tiện ích dùng chung `api/_lib/` (0 tốn slot Vercel Function):**
    + `api/_lib/cors.js`: Whitelist CORS an toàn (`*.vercel.app`, `localhost`, `127.0.0.1`, `capacitor://localhost`, native no-origin) không cấp wildcard `*` cho origin lạ, xử lý `OPTIONS` trả HTTP `204`.
    + `api/_lib/security.js`: Rào chắn SSRF chặn tuyệt đối IP nội bộ/private/metadata (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, IPv6 `::1`/`fc00::/7`/`fe80::/10`, `file://`, credentials nhúng), `ALLOWED_PROXY_DOMAINS` cho 5 nhóm (`weather`, `finance`, `news`, `science`, `reader`), và `checkSoftRateLimit` (45 req/phút).
    + `api/_lib/cache.js`: 7 hồ sơ Edge Cache (`MARKET_LIVE` 60s, `NEWS_FEED` 180s, `SEARCH_RESULT` 180s, `WEATHER` 600s, `SCIENCE_STATIC` 1800s, `URL_READER` 600s, `NO_STORE`) + L2 warm RAM cache tối đa 80 mục.
    + `api/_lib/fetcher.js`: `safeUpstreamFetch` dùng `AbortController`, giới hạn dung lượng `<= 1.5MB`, retry tối đa 1 lần khi lỗi mạng/`502`/`503`/`504` (cấm retry `4xx`).
  - **Cổng trung tâm `api/proxy.js` & `vercel.json`:** Hỗ trợ `?action=health` (`200`, `NO_STORE`) và gateway chuẩn hóa envelope JSON + Edge Cache; `vercel.json` loại trừ `/api/` khỏi SPA rewrite (`/((?!api/).*)`), giữ gọn 2 serverless functions (`proxy.js`, `search.js`) trong giới hạn Vercel Hobby.
  - **Nâng cấp `api/search.js` & Client Hub `services/edgeProxyService.ts`:** `api/search.js` dùng chung `api/_lib/*` với cache thông minh theo chủ đề (không cache lỗi lên CDN); `services/edgeProxyService.ts` chuẩn hóa `resolveApiBaseUrl()`, L1 RAM cache (`<= 60` mục) + in-flight deduplication và tích hợp nhẹ vào `services/webSearchService.ts`.
  - **Kiểm thử & Giao diện (`train_simulator.js`, `App.tsx`):** Bổ sung +5 test Ngày 16 (`Test_Day16_Proxy_Allowlist_And_SSRF_Guard`, `Test_Day16_EdgeCache_Headers_And_TTL`, `Test_Day16_CORS_Origin_And_Preflight`, `Test_Day16_Client_L1_Cache_And_Dedup`, `Test_Day16_BackwardCompat_And_PromptBudget`), đạt **77/77 PASS (770/770 điểm)**, giữ nguyên `SYSTEM_INSTRUCTION` < 450 từ, cập nhật Header **`Online • v4.12`**.
- [x] **Ngày 17 (`intel/world-news-radar` — Phiên bản `Online • v4.13`): Trạm Tổng hợp Tin tức Thế giới, Công nghệ, Tài chính & Việt Nam Thời gian Thực**
  - **Bộ đọc XML/RSS 0-dependency & Endpoint `/api/news.js`:** Tạo `api/_lib/rssParser.js` (parse RSS 2.0/Atom, làm sạch CDATA/HTML/entities, cắt `summary <= 180` ký tự, gỡ `utm_*`/`fbclid`/`gclid`, khử trùng URL + Jaccard tiêu đề `>= 0.62`, cân bằng đa nguồn `<= 40%` khi `category=all`) và `api/news.js` hợp nhất BBC, Reuters (Google News), Hacker News (Algolia), VnExpress, CafeF, Tuổi Trẻ với Edge Cache `s-maxage=300, stale-while-revalidate=600`.
  - **Dịch vụ Radar Client & Nối Web Intel (`services/newsRadarService.ts`, `services/webSearchService.ts`, `services/aiService.ts`):** `detectNewsRadarIntent` phân loại 5 nhánh (`all`, `world`, `vietnam`, `tech`, `finance`), `fetchNewsRadar` dùng L1 RAM cache 5 phút + in-flight dedup, `formatNewsContextForAI` khóa ngữ cảnh `<= 1400` ký tự không raw URL và đồng bộ `sources` cho trích dẫn nối tiếp `resolveReferenceFromHistory`; `aiService.ts` khóa `JARVIS_LAB` + `NEWS_BRIEF` (1 bong bóng duy nhất, `temperature <= 0.35`, `dynamicMaxTokens = 1800`).
  - **Lệnh nhanh `Cmd + K` & Kiểm thử (`CommandPalette.tsx`, `App.tsx`, `train_simulator.js`):** Thêm tác vụ `📡 Quét Tin tức Thế giới & VN (News Radar)` trong `Cmd + K`, giữ nguyên khóa giao diện tối giản `DESIGN.md`, bổ sung +5 test Ngày 17 đạt **82/82 PASS (820/820 điểm)**, cập nhật Header **`Online • v4.13`**.
  - **Bổ sung `v4.13.1` (Text Selection `"✦ Hỏi Tomorrow"` + Smart Quote Citation):** Thanh nổi `TextSelectionPopover` khi bôi đen văn bản trong bubble (`✦ Hỏi Tomorrow` / `Giải thích kỹ`), Quote Chip theo từng pane trong `PromptBox`, khớp bài gốc từ `sources` qua `matchQuotedTextToSource`, giữ nguyên Markdown citation link khi user xin link, +4 test mới đạt **86/86 PASS (860/860 điểm)**, Header **`Online • v4.13.1`**.
- [x] **Ngày 18 (`finance/live-market-ticker` — Phiên bản `Online • v4.14`): Trạm Dữ liệu Thị trường Thời gian Thực `/api/market`**
  - **Lõi chuẩn hóa & Endpoint `/api/market.js` (`api/_lib/marketParser.js`, `api/_lib/security.js`, `api/market.js`):** Bổ sung `api.binance.com` và `sjc.com.vn` vào `ALLOWED_PROXY_DOMAINS.finance` giữ nguyên luật chống SSRF; xây dựng `marketParser.js` 0-dependency (ánh xạ mã CK VN `.VN` / Mỹ / chỉ số / crypto CoinGecko+Binance, `parseYahooChartQuote`, `parseSjcGoldXml` an toàn, `computeGoldVndEstimate` `1.20565 oz/lượng`, `convertCurrencyExact` chéo qua USD); triển khai `api/market.js` hỗ trợ `overview|stocks|crypto|fx|gold` với `CACHE_PROFILES.MARKET_LIVE` (`s-maxage=60, stale-while-revalidate=120`) và `Cache-Control: no-store` khi lỗi tổng (tổng **4/12 Vercel Serverless Functions**: `search.js`, `proxy.js`, `news.js`, `market.js`).
  - **Client Service & Tích hợp Web/AI (`services/marketTickerService.ts`, `services/webSearchService.ts`, `services/aiService.ts`):** `detectMarketQuery` (< 1ms) nhận diện 5 nhóm và né câu hỏi lý thuyết thuần túy; `fetchLiveMarketIntel` dùng L1 cache 60s + dedup qua `edgeProxyService`, tính trước quy đổi FX chính xác 100%, nối vào `MARKET_FINANCE` (hỗ trợ chạy song song `/api/search` khi hỏi nguyên nhân biến động, fallback mượt khi lỗi); `aiService.ts` khóa `JARVIS_LAB`, `dynamicMaxTokens = 1600`, bơm thẻ `[LIVE_MARKET_DATA: ...]` cục bộ theo lượt giữ `SYSTEM_INSTRUCTION` < 450 từ.
  - **Lệnh nhanh `Cmd + K` & Kiểm thử (`components/CommandPalette.tsx`, `App.tsx`, `train_simulator.js`):** Thêm duy nhất lệnh nhanh `📈 Quét Thị trường Thực (Live Market Ticker)` trong `Cmd + K` (giữ nguyên khóa giao diện `DESIGN.md`), bổ sung +5 test Ngày 18 đạt **91/91 PASS (910/910 điểm)**, cập nhật Header **`Online • v4.14`**.
- [x] **Ngày 19 (`research/autonomous-web-researcher` — Phiên bản `Online • v4.15`): Autonomous Web Researcher `/api/research` (Deep Research Mode)**
  - **Lõi phân rã truy vấn & đọc sâu (`api/_lib/researchParser.js`, `api/_lib/cache.js`, `api/research.js`):** Phân rã đa bước `planResearchSubQueries` (2–3 hops), khử trùng & chấm điểm đa nguồn `dedupeAndRankSources` (Jaccard `>= 0.62`, giới hạn tối đa 2 bài/domain, gỡ tracking UTM/fbclid/gclid, chặn SSRF `isPrivateOrLocalHost`), chọn tối đa 3 trang trực tiếp an toàn `selectDeepReadTargets` đọc sâu song song qua `r.jina.ai` + fallback HTML `extractKeyPassages`, dùng Edge Cache `RESEARCH_BRIEF` (`s-maxage=300`) và khóa `no-store` khi lỗi (tổng **5/12 Vercel Serverless Functions**).
  - **Dịch vụ Client & Tích hợp Bộ não (`services/webResearcherService.ts`, `services/webSearchService.ts`, `services/personaRouter.ts`, `services/aiService.ts`):** `detectDeepResearchIntent` nhận diện chuẩn yêu cầu nghiên cứu sâu/so sánh đa nguồn và né `STOP_SIGNAL`/`PING`/toán-code thuần/giá đơn lẻ; `runAutonomousWebResearch` dùng L1 RAM cache 180s + dedup + fallback `/api/search`; `formatResearchDossierForAI` đóng gói `[AUTONOMOUS_RESEARCH_DOSSIER]` `<= 3200` ký tự đánh số `[1]..[8]`; `aiService.ts` khóa `JARVIS_LAB` + `DEEP_CITE`, `dynamicMaxTokens = 2400`, giữ `SYSTEM_INSTRUCTION` < 450 từ.
  - **Lệnh nhanh `Cmd + K` & Kiểm thử (`components/CommandPalette.tsx`, `App.tsx`, `train_simulator.js`):** Thêm `🔬 Nghiên cứu Sâu Tự động (Deep Research)` trong `Cmd + K`, trạng thái chờ `🔬 Đang nghiên cứu đa nguồn...`, bổ sung +5 test Ngày 19 đạt **96/96 PASS (960/960 điểm)**, cập nhật Header **`Online • v4.15`**.
- [x] **Ngày 20 (`intel/deep-url-and-pdf-reader` — Phiên bản `Online • v4.16`): Deep URL Reader (`/api/proxy?action=read`) & Local PDF Reader (`pdf.js` + BM25)**
  - **Đọc sâu URL chống SSRF (`api/_lib/urlReader.js`, `api/proxy.js`):** Nối trực tiếp vào nhánh `GET /api/proxy?action=read&url=...` (không tạo thêm serverless function mới, giữ nguyên **5/12 Vercel Functions**), kiểm soát SSRF nghiêm ngặt (`isSafePublicHttpUrl`), ưu tiên đọc mã nguồn sạch GitHub blob -> raw, làm sạch Markdown `r.jina.ai` (`cleanJinaMarkdown`) + fallback HTML, gắn L2 warm cache `URL_READER`.
  - **Bộ đọc PDF 100% cục bộ (`services/pdfReaderService.ts`, `public/pdf.worker.min.mjs`, `services/deepReaderService.ts`):** Lazy-load `pdfjs-dist` + worker cùng origin `/pdf.worker.min.mjs` (fallback main-thread nếu WebView chặn worker), giới hạn `25MB` / `80 trang`, phát hiện PDF scan; bộ chọn ngữ cảnh BM25 tiếng Việt có & không dấu `selectRelevantPdfContext` (<= 14.000 ký tự, giữ Trang 1 + số trang đích danh); kho RAM `sessionDocStore` theo `sessionId` (KHÔNG lưu toàn văn vào `CHAT_SESSIONS_V2`, chỉ lưu `attachmentMeta` gọn).
  - **UX Kéo-Thả PDF, Tích hợp AI & Kiểm thử (`components/PromptBox.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `services/aiService.ts`, `App.tsx`, `train_simulator.js`):** Kéo-thả PDF/Ảnh theo từng pane với `DragOverlay` Ember Monochrome ẩn khi không dùng, mở rộng `📎 Tệp`, thêm lệnh nhanh `📄 Đọc tài liệu PDF cục bộ (pdf.js)` trong `Cmd + K`, bổ sung +5 test Ngày 20 đạt **101/101 PASS (1010/1010 điểm)**, cập nhật Header **`Online • v4.16`** (và Hotfix **`Online • v4.16.1`** link trắng tương phản trong bong bóng User đạt **102/102 PASS**).
- [x] **Ngày 21 (`feat/morning-briefing-hud` — Phiên bản `Online • v4.17`): Morning Briefing HUD 0-Token Song Song (Thời tiết Hà Nội, 3 Tin nóng, Thị trường Cá nhân hóa & Việc Dang dở)**
  - **Bộ tổng hợp song song 0-token (`services/morningBriefingService.ts`):** Gom dữ liệu bằng `Promise.allSettled` (timeout `<= 4500ms`/nguồn, L1 RAM cache 10 phút) tái sử dụng hoàn toàn các endpoint hiện có (`edgeProxyService`, `newsRadarService`, `marketTickerService` — **0 endpoint mới**, giữ nguyên **5/12 Vercel Functions**): thời tiết Hà Nội Open-Meteo + ánh xạ WMO tiếng Việt (`mapWmoCodeToBriefingWeather`), 3 tin Công nghệ & Kinh tế khử trùng Jaccard `>= 0.55` (`selectTopBriefingNews`), 3–4 mã thị trường cá nhân hóa từ `USER_MEMORY_PROFILE_V1` (`deriveTrackedMarketSymbols`), và tối đa 3 việc dang dở/mục tiêu (`extractPendingBriefingTasks`). Lưu gọn `briefingPayload` (`<= 2.5KB`) vào `CHAT_SESSIONS_V2`, trung thực hiển thị `partialWarnings` khi 1 nguồn offline.
  - **Thẻ HUD Ember Monochrome & 3 Điểm Kích hoạt Không Rác UI (`components/MorningBriefingCard.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `App.tsx`):** Giao diện đơn sắc chuẩn `DESIGN.md` thích ứng 1–4 tab, kèm nút `↻` làm mới tại chỗ, `Đọc sâu ↗` nối thẳng Deep URL Reader (`r.jina.ai` Ngày 20), `Tiếp tục ↗` mở phiên dang dở, và `✦ Bình luận nhanh cùng J.A.R.V.I.S.` qua thẻ ngữ cảnh `[MORNING_BRIEFING_CONTEXT]` (`<= 900` ký tự, 0 thêm chữ vào `SYSTEM_INSTRUCTION`). Kích hoạt qua inline link `Báo cáo sáng ↗` khung 05:00–11:59 trên Welcome Screen, lệnh `☀️ Báo cáo Sáng J.A.R.V.I.S.` trong `Cmd + K`, hoặc gõ tự nhiên (`isMorningBriefingIntent`), tránh xung đột Autonomous Researcher (`services/webSearchService.ts`, `services/aiService.ts`). Bổ sung +5 test Ngày 21 đạt **107/107 PASS (1070/1070 điểm)**, cập nhật Header **`Online • v4.17`**.
- [x] **Ngày 22 (`finance/quant-calculator-engine` — Phiên bản `Online • v4.18`): Động cơ Tài chính Định lượng Thuần TypeScript, Định tuyến Chống Ảo giác & Máy tính 0-Token trong `Cmd + K`**
  - **Động cơ Toán Tài chính Thuần TypeScript (`services/quantCalculatorService.ts`):** Chạy 100% cục bộ `< 2ms` (0 thư viện nặng ngoài, kiểm soát sai số dấu phẩy động IEEE-754 `roundTo` + parser tiền Việt `parseVietnameseMoney` hỗ trợ `500k`, `1,5tr`, `2.5 tỷ`, `10.000.000`). Đầy đủ 7 mô hình: Lãi kép (có EAR & lạm phát), DCA (cả nhánh 0%), NPV (PI + hoàn vốn thường/chiết khấu), IRR 2 tầng (Newton-Raphson + Bisection fallback, chặn `NO_SIGN_CHANGE`), DCF (rào chắn `g < WACC` + ma trận độ nhạy 3×3), Lãi vay 3 chế độ (EMI / Dư nợ giảm dần / Lãi phẳng kèm EAR thực qua IRR), và Quy đổi tiền tệ chéo tái sử dụng tỷ giá thực `/api/market` của Ngày 18 (0 endpoint mới, giữ nguyên 5/12 Vercel Functions).
  - **Bộ Định tuyến NL Chống Ảo giác & Modal 0-Token (`services/quantIntentRouter.ts`, `services/aiService.ts`, `services/webSearchService.ts`, `components/QuantCalculatorModal.tsx`, `components/CommandPalette.tsx`, `components/ChatBubble.tsx`, `types/chat.ts`, `App.tsx`):** Tự bóc tham số tiếng Việt tự nhiên, loại trừ câu hỏi khái niệm/code/xã giao, bơm thẻ `[QUANT_ENGINE_RESULT]` (`<= 1400` ký tự, 0 thêm chữ vào `SYSTEM_INSTRUCTION`) đồng bộ OpenAI & Gemini (`JARVIS_LAB` + `FINANCE_QUANT`, `temperature <= 0.25`, không kích hoạt nhầm Web Search). Modal 6 tab Ember Monochrome chuẩn `DESIGN.md` mở qua đúng 1 lệnh `🧮 Máy tính Tài chính Định lượng (Quant Engine)` trong `Cmd + K` kèm nút `Sao chép kết quả` & `Hỏi J.A.R.V.I.S. phân tích ↗`, dấu xác thực siêu mảnh `quantMeta` trong `ChatBubble.tsx` (bảo toàn 5 khóa `AsyncStorage`). Bổ sung +5 test Ngày 22 đạt **112/112 PASS (1120/1120 điểm)**, cập nhật Header **`Online • v4.18`**.
- [x] **Ngày 23 (`finance/financial-statement-analyzer` — Phiên bản `Online • v4.19`): Động cơ Phân tích Báo cáo Tài chính 100% Cục bộ, Trích xuất VN/PDF BCTC & Modal 0-Token `Cmd + K`**
  - **Động cơ Tỷ số Tài chính, Phân rã DuPont & Hệ thống Cờ Theo Ngành (`services/financialStatementService.ts`):** Chạy thuần TypeScript `< 3ms` (0-token AI, 0 endpoint mới — giữ nguyên 5/12 Vercel Functions), chuẩn hóa & suy diễn phương trình kế toán (`Assets = Liabilities + Equity`, `grossProfit`, `marketCap`), tính chính xác 4 nhóm chỉ số (Định giá `P/E`, `P/B`, `EY`, `Graham`; Sinh lời `Biên gộp/EBIT/ròng`, `ROE`, `ROA`, phân rã 3 nhân tố `DuPont` nhận diện `primaryDriver`; Đòn bẩy & Thanh khoản `D/E`, `Nợ vay/VCSH`, `Nợ/TTS`, `Current/Quick Ratio`, `Interest Coverage`; Chất lượng dòng tiền `CFO/LNST`, `FCF`). Chặn xuất `P/E` âm khi lỗ / `P/B` & `ROE` khi âm VCSH, miễn phạt `HIGH_LEVERAGE` cho ngành `banking`, chấm điểm sức khỏe `0–100` trung thực theo độ phủ dữ liệu kèm 2 bộ mẫu 1 chạm (`QUALITY_COMPOUNDER` | `LEVERAGE_RISK_CASE`).
  - **Parser Tiếng Việt/Anh, Quét BCTC PDF Ngày 20 & Tích hợp Live Market Ticker Ngày 18 (`services/financialStatementParser.ts`, `services/aiService.ts`, `components/FinancialAnalyzerModal.tsx`, `components/CommandPalette.tsx`, `components/ChatBubble.tsx`, `types/chat.ts`, `App.tsx`):** `parseVietnameseFinancialNumber` phân biệt chuẩn dấu chấm hàng nghìn vs phẩy/chấm thập phân & số âm kế toán `(1.200)`; `extractStatementFromPdfDoc` tự quét trang KQKD/CĐKT/LCTT trên `ParsedPdfDocument`; `detectFinancialAnalysisIntent` né 100% `STOP_SIGNAL`, câu hỏi khái niệm (`"ROE là gì?"`) và Quant Engine Ngày 22; tự động kéo giá cổ phiếu sống qua `/api/market` khi có `EPS`/`BVPS` + mã CP. Bơm thẻ `[FINANCIAL_ANALYSIS_RESULT: ...]` (`<= 1500` ký tự, giữ `SYSTEM_INSTRUCTION` < 450 từ, bảo toàn 5 khóa `AsyncStorage`) đồng bộ OpenAI & Gemini (`JARVIS_LAB`, `temperature <= 0.25`, `maxTokens = 2000`), gắn dòng xác thực siêu mảnh `✓ Đã kiểm toán cục bộ • Financial Statement Analyzer` qua `financialMeta`. Modal Ember Monochrome chuẩn `DESIGN.md` mở qua đúng 1 lệnh `📊 Phân tích Báo cáo Tài chính (Financial Analyzer)` trong `Cmd + K` (0 rác UI trên Header/Welcome/PromptBox). Bổ sung +5 test Ngày 23 đạt **117/117 PASS (1170/1170 điểm)**, cập nhật Header **`Online • v4.19`**.
- [x] **Ngày 24 (`finance/interactive-chart-cards` — Phiên bản `Online • v4.20`): Thẻ Biểu đồ Thị trường HUD Tương tác SVG, OHLCV `/api/market?action=chart` & Động cơ Chỉ báo Kỹ thuật Cục bộ (MA20 / MA50 / RSI14)**
  - **Mở rộng OHLCV Miễn phí trong `/api/market` (`api/_lib/marketChart.js`, `api/market.js`):** 0 endpoint serverless mới (giữ nguyên slot `./api/`), nối nhánh `GET /api/market?action=chart&symbol=<SYM>&range=<1mo|3mo|6mo|1y>` với `checkSoftRateLimit`, L2 warm cache + Edge Cache `MARKET_LIVE` (`s-maxage=60, stale-while-revalidate=120`). Chuẩn hóa 4 nhóm tài sản (`vn_stock` `.VN` + `^VNINDEX`, `us_stock`, `crypto` Binance/CoinGecko/Yahoo cross-fallback, `commodity` `GC=F`/`CL=F`), lấy thêm vùng đệm warm-up đủ để tính chuẩn `SMA(50)` và `RSI(14)` ngay cả ở khung `1mo`.
  - **Động cơ Chỉ báo Kỹ thuật & Hình học SVG Cục bộ (`services/technicalIndicatorService.ts`, `services/marketChartService.ts`):** Thuần TypeScript `< 2ms` (0-token AI, 0 `AsyncStorage`): `calculateSMA`, `calculateEMA`, `calculateRSI` (Wilder's Smoothing xử lý đủ ca biên `100` / `0` / `50`), `buildChartHudPayload` nén gọn `<= 90` điểm (`JSON < 6KB` an toàn cho `CHAT_SESSIONS_V2`), `buildSvgChartGeometry` chống tuyệt đối `NaN`/`Infinity` kể cả khi giá đi ngang `min === max`, và `buildTechnicalChartContextTag` (`<= 900` ký tự). Bộ định tuyến `detectChartCardIntent` tách bạch luồng 0-token vs bình luận kỹ thuật và loại trừ tuyệt đối câu hỏi khái niệm, Quant Ngày 22, BCTC Ngày 23, Morning Briefing Ngày 21 và `STOP_SIGNAL`.
  - **Giao diện Thẻ HUD Tương tác SVG & Tích hợp (`components/MarketChartCard.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `services/aiService.ts`, `types/chat.ts`, `App.tsx`):** Khóa thẩm mỹ đơn sắc Ember Monochrome `DESIGN.md` (Dark & Light Mode), crosshair 60fps đồng bộ giữa đồ thị giá và khung phụ `RSI(14)`, nút chọn khung `1M · 3M · 6M · 1Y`, thanh chuyển mã inline `⌕` (0-token AI), toggle lớp `MA20`/`MA50`/`RSI(14)`, lưới 4 ô HUD responsive Split Screen 4 tab, và nút `✦ J.A.R.V.I.S. phân tích kỹ thuật` bơm `[MARKET_CHART_HUD: ...]` (0 từ thêm vào `SYSTEM_INSTRUCTION` < 450 từ). Bổ sung đúng 1 lệnh `📈 Biểu đồ Thị trường HUD (MA / RSI SVG)` trong `Cmd + K` (không Footer), +5 test Ngày 24 đạt **122/122 PASS (1220/1220 điểm)**, cập nhật Header **`Online • v4.20`**.
- [x] **Ngày 25 — Student Budget Tracker 0-Token & Inline Receipt HUD (`finance/student-budget-tracker` — `Online • v4.21`):**
  - **Động cơ Tài chính Sinh viên Cục bộ (`services/studentBudgetService.ts`, `services/memoryVaultService.ts`, `services/backupService.ts`):** Chạy 100% cục bộ bằng TypeScript thuần `< 2ms` (`0` API call, `0` Vercel function mới — giữ nguyên `./api/`). Bộ chuẩn hóa số tiền tiếng Việt `parseVietnameseVndAmount` (`45k`, `35k5`, `1tr2`, `1,2tr`, `1 củ 2`, `150.000đ`, `250000 đồng`, bỏ qua giờ giấc/ngày/%/số lượng), phân loại 7 nhóm chi tiêu sinh viên + Thu nhập/Trợ cấp (`classifyBudgetCategory`), bóc tách đa khoản trong 1 câu (`detectAndParseStudentBudget`: `set_limit` | `log_transactions` | `query_summary`) kèm bộ lọc chống xung đột tuyệt đối (STOP/PING, Quant Ngày 22, BCTC Ngày 23, Chart Ngày 24, Market Ngày 18, Savings Goals Ngày 11). Tính tổng hợp tháng, `dailySafeSpendVnd`, 4 ngưỡng cảnh báo nhịp tiêu (`safe` | `pace_fast` | `warning_80` | `exceeded`), khóa trần 250 giao dịch, lưu trực tiếp trong `USER_MEMORY_PROFILE_V1` (`budgetTracker?: StudentBudgetState`) — giữ nguyên 5 khóa `AsyncStorage` bất biến và tự động sao lưu/khôi phục qua Backup JSON Ngày 15; kết nối `financeGoals` và đóng gói `[STUDENT_BUDGET_CONTEXT: ...]` `<= 900` ký tự (0 từ thêm vào `SYSTEM_INSTRUCTION` < 450 từ).
  - **Thẻ Biên lai HUD & Sổ Chi Tiêu 0-Token (`components/StudentBudgetCard.tsx`, `components/StudentBudgetModal.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `services/aiService.ts`, `App.tsx`):** Khóa thẩm mỹ Ember Monochrome `DESIGN.md` (Dark & Light Mode). Thẻ biên lai HUD trong bong bóng AI hiển thị giao dịch vừa ghi (`✓ Đã lưu cục bộ`), thanh tiến độ ngân sách tháng, 3 chỉ số (`Còn lại`, `An toàn/ngày`, `Nhịp tiêu`), nút `Mở Sổ Chi Tiêu ↗` và `Hoàn tác` 1 chạm. Modal `StudentBudgetModal` (`maxWidth: 640`, `Esc` đóng) mở qua đúng 1 lệnh `💸 Quản lý Chi tiêu Sinh viên (Budget Tracker)` trong `Cmd + K` (không Footer): tổng quan tháng, chỉnh nhanh hạn mức, ô nhập ngôn ngữ tự nhiên 0-token, biểu đồ tỷ trọng danh mục, nhật ký giao dịch có xóa từng dòng (`×`), và nút `✦ Nhờ J.A.R.V.I.S. tối ưu ngân sách ↗`. Bổ sung +5 test Ngày 25 đạt **127/127 PASS (1270/1270 điểm)**, cập nhật Header **`Online • v4.21`**.
- [x] **Ngày 26 — Lớp Kiểm chứng Sự thật Tài chính & Khoa học (`science/fact-verification-layer` — `Online • v4.22`):**
  - **Lõi Kiểm chứng Cục bộ & Đối khớp Số liệu (`services/factVerificationService.ts`):** Chạy 100% cục bộ thuần TypeScript (`< 3ms`, `0` token AI, `0` Vercel function mới — giữ nguyên `./api/`). Bộ phân loại `classifyVerificationScope` bỏ qua tức thì chat đời thường/`STOP_SIGNAL`/`PING` (`'SKIP'`, `0ms` overhead) và phân nhánh chính xác `FINANCE` / `SCIENCE` / `HYBRID`. Bảng xếp hạng uy tín 4 tầng (`LOCAL_ENGINE` 98, `TIER_1_PRIMARY` 85–95 cho PubChem/ArXiv/PubMed/Wikipedia/Reuters/Yahoo Finance/CoinGecko, `TIER_2_MAINSTREAM` 72–80, `TIER_3_UNVERIFIED` 45) kèm vệ sinh URL lọc sạch 100% redirect `news.google.com/rss/articles/...`. Bộ trích xuất & đối khớp số liệu hậu kiểm (`extractNumericClaims`, `verifyAssistantResponse`, sai số làm tròn `<= 1.5%`) phát hiện chính xác lệch chỉ số (`NUMERIC_MISMATCH`) và cảnh báo số liệu thị trường chưa kiểm chứng (`UNVERIFIED_LIVE_CLAIM` ép `CAUTION_UNVERIFIED`). Chỉ thị lượt `buildFactVerificationDirective` `<= 220` ký tự (0 từ thêm vào `SYSTEM_INSTRUCTION` < 450 từ, bảo toàn 5 khóa `AsyncStorage`).
  - **Cầu nối Tra cứu Khoa học 0-Phí (`services/scienceReferenceService.ts`):** Tái sử dụng 100% `/api/proxy` + `edgeProxyService.ts` (`SCIENCE_STATIC`, timeout `3500ms`, tận dụng allowlist `api/_lib/security.js`): PubChem PUG-REST (bảng ánh xạ hợp chất Việt-Anh `H2SO4 -> sulfuric acid`...), Wikipedia REST Summary (`vi` -> fallback `en`), và ArXiv Atom API (XML parser nhẹ không thư viện ngoài), suy giảm êm ái khi timeout/offline.
  - **Thẻ Độ tin cậy Ember Monochrome & Tích hợp (`components/FactVerificationBadge.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `services/aiService.ts`, `services/webSearchService.ts`, `types/chat.ts`, `App.tsx`):** Chỉ hiển thị trong bong bóng AI khi có `message.factVerification` (1 dòng thu gọn thân thiện Split Screen 4 tab + inline drawer mở rộng hiển thị cơ sở kiểm chứng, tỷ lệ khớp số liệu, cảnh báo, nguồn gắn tầng `Local`/`Tier 1`/`Tier 2` có link mở trực tiếp và nút 1 chạm `🔍 Đối chiếu lại với nguồn thực`), đồng bộ tương thích 100% với Bôi đen `"✦ Hỏi Tomorrow"` (`v4.13.1`), thêm đúng 1 lệnh `🛡️ Kiểm chứng Nguồn & Độ tin cậy (Fact Check)` (`act-fact-check`) trong `Cmd + K` (không Footer). Bổ sung +5 test Ngày 26 đạt **132/132 PASS (1320/1320 điểm)**, cập nhật Header **`Online • v4.22`**.
- [x] **Ngày 27 — Động cơ Đồ thị Tri thức Cá nhân Cục bộ (`memory/knowledge-graph-builder` — `Online • v4.23`):**
  - **Động cơ Đồ thị Tri thức Cục bộ (`services/knowledgeGraphService.ts`):** Chạy 100% cục bộ bằng TypeScript thuần (`< 3ms`, `0` token AI, `0` endpoint mới trong `./api/` — giữ nguyên slot Vercel Functions). Bộ trích xuất thực thể 4 nhóm (`TICKER`, `MACRO_ECONOMY`, `TECH_DOMAIN`, `SCIENCE_STEM`) có rào chắn chống bắt nhầm tiếng Việt/teencode/xã giao (`extractKnowledgeEntities`), bảng quan hệ nền (`SEMANTIC_PRIOR_RELATIONS`: `SECTOR_OF`, `AFFECTED_BY`, `RELATED_TO`) + đồng xuất hiện `CO_MENTIONED`, cập nhật trọng số theo độ mới (`recency decay`, nút `pinned` sàn `>= 85`), tôn trọng `muted: true`, tự động cắt tỉa `pruneKnowledgeGraph` (`<= 60` nút, `<= 120` cạnh, `<= 12KB` JSON, bảo toàn 100% nút `pinned`). Hỗ trợ lệnh ngôn ngữ tự nhiên cục bộ 0-token (`parseKnowledgeGraphCommand`: `PIN_ADD`, `UNTRACK`, `LIST_GRAPH`), lát cắt ngữ cảnh `[KNOWLEDGE_GRAPH_FOCUS: ...]` `<= 320` ký tự (0 từ thêm vào `SYSTEM_INSTRUCTION` < 450 từ), `getTopTrackedTickers`, `getTopTrackedTopics` và `scoreNewsRelevanceAgainstGraph`.
  - **Tích hợp `USER_MEMORY_PROFILE_V1` & Đa Mô-đun (`services/memoryVaultService.ts`, `services/backupService.ts`, `services/aiService.ts`, `services/morningBriefingService.ts`, `services/newsRadarService.ts`, `services/semanticRecallService.ts`, `services/webSearchService.ts`):** Lưu gọn `knowledgeGraph` ngay trong `USER_MEMORY_PROFILE_V1` (giữ nguyên đúng 5 khóa `AsyncStorage` bất biến, tự động sao lưu/khôi phục JSON Ngày 15), đồng bộ idempotent `studySubjects -> SCIENCE_STEM`, tự động ưu tiên mã ghim lên Morning Briefing HUD, chấm điểm & gắn nhãn `• Theo dõi:` đơn sắc cho tin tức News Radar / Briefing, mở rộng truy hồi 1-hop `expandTermsWithKnowledgeGraph` trong Semantic Recall, và học ngầm không chặn luồng chat chính (bảo toàn 100% Fact Verification Layer Ngày 26).
  - **Trình Khám phá Đồ thị SVG Ember Monochrome (`components/KnowledgeGraphModal.tsx`, `components/CommandPalette.tsx`, `App.tsx`):** Mở qua đúng 1 lệnh `🕸️ Đồ thị Tri thức & Theo dõi (Knowledge Graph)` (`act-knowledge-graph`) trong `Cmd + K` (không Footer, giữ sạch 100% Header/Welcome/PromptBox theo `DESIGN.md`), gồm 2 tab đơn sắc: Đồ thị liên kết SVG phân cụm 4 góc phần tư xác định (chọn nút nổi bật hàng xóm 1-hop, Ghim/Xóa, `Cập nhật tin & dữ liệu ↗`, nạp bộ mẫu khởi đầu) và Danh mục theo dõi (thêm nhanh 1 dòng, lọc nhóm, `Quét tin theo đồ thị ↗`). Bổ sung +5 test Ngày 27 đạt **137/137 PASS (1370/1370 điểm)**, cập nhật Header **`Online • v4.23`**.
- [x] **Ngày 28 (`ai/red-team-strategy-mode` — Phiên bản `Online • v4.24`): Động Cơ Phản Biện Chiến Lược (Red-Team Strategy), Nhận Diện Thiên Kiến, Stress-Test Định Lượng Cục Bộ & Ma Trận Ember Monochrome**
  - **Động cơ Red-Team cục bộ (`services/redTeamStrategyService.ts`, `< 3ms`, 0 endpoint mới):**
    + Nhận diện 3 lớp `detectRedTeamIntent`: Lớp 1 Rào chắn Đồng cảm (`EMPATHY_GUARD` chặn `STOP_SIGNAL`, `PING`, `MASKED_SADNESS` & `DEDICATED_TOOL_ROUTE` chặn ghi chi tiêu/tính toán thuần/hỏi giá thuần); Lớp 2 Tường minh (`EXPLICIT_STRICT` qua `/redteam`, `/phanbien`, cụm kích hoạt rõ hoặc `forceRedTeam`); Lớp 3 Tự động cân bằng (`AUTO_BALANCED` cho quyết định đánh đổi rủi ro cao).
    + Bộ quét 6 nhóm thiên kiến nhận thức `detectCognitiveBiases` (`FOMO_URGENCY`, `SUNK_COST`, `CONFIRMATION_BIAS`, `OVERCONFIDENCE`, `LEVERAGE_TRAP`, `ANCHORING` hỗ trợ tiếng Việt có dấu & không dấu) + trích xuất số vốn (VNĐ/USD) & đòn bẩy (`extractCapitalAndLeverage`).
    + Động cơ `runLocalRedTeamStressTest` 100% chuẩn toán học: tính chính xác `% hòa vốn` `(|r|/(100-|r|))*100` (`-50% -> +100%`, `-35% -> +53.8%`), ngưỡng cháy TK `100 / L` (`5x -> -20%`), và `studentRunwayMonthsAtRisk = capitalVnd / monthlyBudgetVnd`.
  - **Thu thập bằng chứng thực đa nguồn & Tích hợp Đa Mô-đun (`services/aiService.ts`, `services/factVerificationService.ts`, `storage/chatStorage.ts`, `types/chat.ts`):**
    + `gatherRedTeamRealEvidence` chạy song song (`Promise.allSettled`, timeout `<= 4200ms`) tái sử dụng trực tiếp Market Ticker, News Radar, Web Search, Deep Reader `sessionDocStore`, Student Budget & Knowledge Graph (0 endpoint mới, giữ nguyên slot `./api/`).
    + Đóng gói `[RED_TEAM_STRATEGY_CONTEXT: ...]` `<= 2200` ký tự (0 thêm từ vào `SYSTEM_INSTRUCTION` < 450 từ), khóa `JARVIS_LAB` (`maxTokens = 2000`, `temperature <= 0.3`) đồng bộ OpenAI & Gemini, nối trọn bộ với Fact Verification Layer (Ngày 26 — thêm `local:red-team-stress-test`) và Knowledge Graph (Ngày 27), tách `RedTeamMessageMeta` `<= 2048 bytes` lưu gọn trong `CHAT_SESSIONS_V2` (giữ nguyên đúng 5 khóa `AsyncStorage`).
  - **Thẻ Ma trận Ember Monochrome & Modal `Cmd + K` (`components/RedTeamStrategyCard.tsx`, `components/RedTeamModal.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `App.tsx`):**
    + Thẻ `RedTeamStrategyCard` chỉ hiện khi tin nhắn có `redTeamMeta`, bố cục 2 cột Steelman/Red-Team tự xếp dọc khi `< 420px` (Split Screen 4 tab), cảnh báo thiên kiến, khối Stress-Test ngang + 2 nút 1 chạm `🎯 Siết điều kiện dừng` và `🔄 Đảo chiều phản biện`.
    + Modal `RedTeamModal` mở qua đúng 1 lệnh `⚔️ Phản biện Chiến lược (Red-Team Mode)` (`act-red-team`) trong `Cmd + K` (không Footer, giữ sạch 100% Header/Welcome/PromptBox theo `DESIGN.md`), có 0-token Stress-Test Preview tức thì. Bổ sung +5 test Ngày 28 đạt **143/143 PASS (1430/1430 điểm)**, cập nhật Header **`Online • v4.24`**.
- [x] **Ngày 29 — Smart Cache & Local PII Masker (`perf/smart-cache-and-pii-masker` — `Online • v4.25`):**
  + **Lớp Ẩn danh Dữ liệu Nhạy cảm Cục bộ (`services/piiMaskerService.ts`):** Chạy 100% cục bộ bằng TypeScript `< 2ms` (0 token AI, 0 thư viện ngoài), nhận diện 8 nhóm dữ liệu nhạy cảm ngữ cảnh sinh viên/lập trình viên/tài chính Việt Nam (`SECRET_KEY`, `PASSWORD`, `PAYMENT_CARD` có kiểm tra Luhn, `BANK_ACCOUNT`, `NATIONAL_ID`, `VN_PHONE`, `EMAIL`, `CUSTOM_TERM`), tokenization nhất quán `<<PII_...>>` trên RAM, rào chắn chống nhận diện nhầm cho tiền tệ VN/USD, mã CP, P/E, ROE, IP, `O(n^2)` và URL báo công khai (chỉ che query param nhạy cảm như `?api_key=`). Hỗ trợ `maskMessagesForApi`, `rehydratePiiReply` (chỉ khôi phục cục bộ nhóm không bí mật, giữ kín tuyệt đối API Key/Mật khẩu/Số thẻ) và `sanitizeForMemoryStorage` chặn rò rỉ bí mật vào `USER_MEMORY_PROFILE_V1` & Knowledge Graph.
  + **Smart Cache 2 tầng SWR + LRU + Stale Fallback (`services/smartCacheService.ts`, nâng cấp `services/edgeProxyService.ts` & `api/_lib/cache.js`):** Phân tầng TTL `freshMs`/`staleMs` cho 7 namespace (`market`, `news`, `weather`, `briefing`, `science`, `url_reader`, `search`), chuẩn hóa khóa truy vấn đồng bộ Client/L2, gộp yêu cầu song song (In-Flight Coalescing), quản trị RAM LRU (`<= 120` mục, `<= 4MB`), Negative-Cache Shield, `STALE_FALLBACK` khi upstream lỗi, gương nhẹ `sessionStorage` cho `market`/`news` (TUYỆT ĐỐI không chạm `AsyncStorage`), và bổ sung `normalizeServerCacheKey`, LRU 100 mục, `X-Tomorrow-Cache-Age` & `CDN-Cache-Control` (`stale-if-error`) trong `api/_lib/cache.js` (0 endpoint mới trong `./api/`).
  + **Tích hợp & UI Ember Monochrome (`DESIGN.md`):** Lưu gọn `privacySettings` trong `USER_MEMORY_PROFILE_V1` (tự động đi theo Backup/Restore JSON Ngày 15 — giữ nguyên đúng 5 khóa `AsyncStorage` bất biến, 0 thêm từ vào `SYSTEM_INSTRUCTION` < 450 từ). Thêm `components/PiiShieldNotice.tsx` siêu mảnh chỉ hiện khi lượt chat thực sự có ẩn danh PII, và `components/PrivacyCacheModal.tsx` 2 tab (Ẩn danh PII + Live 0-Token Preview / Smart Cache Telemetry & Clear theo nhóm) mở qua đúng 1 lệnh `🛡️ Smart Cache & Bảo mật PII (Privacy Shield)` (`act-privacy-cache`) trong `Cmd + K`. Bổ sung +5 test Ngày 29 đạt **148/148 PASS (1480/1480 điểm)**, cập nhật Header **`Online • v4.25`**.
- [x] **Ngày 30 — CHỐT MỐC HOÀN THÀNH 100% GIAI ĐOẠN 2 (`milestone/phase2-finance-intel-audit` — `Online • v4.26`):**
  + **Gia cố 4 Điểm Giao cắt Liên Mô-đun GĐ 2:**
    1. **Phủ kín 100% Lớp Ẩn danh PII (`services/piiMaskerService.ts` -> `webSearchService.ts`, `webResearcherService.ts`, `redTeamStrategyService.ts`, `edgeProxyService.ts`, `memoryVaultService.ts`):** Mọi truy vấn outbound và sub-query đi qua `maskOutboundQuery` (bảo toàn `15.000.000đ`, `FPT`, `P/E 14.5`, STEM), và `saveStructuredVault` lọc sạch bí mật trên toàn bộ trường Vault (`studySubjects`, `financeGoals`, `budgetTracker`, `knowledgeGraph`).
    2. **Trần Ngữ cảnh Tổng hợp (`composeBoundedPhase2Context(blocks, 4800)` trong `services/aiService.ts`):** Ưu tiên cứng 4 tầng (`CRITICAL_LOCAL_COMPUTE` -> `PRIMARY_EVIDENCE` -> `VERIFICATION_DIRECTIVE <= 220` -> `PERSONAL_MEMORY`), bảo toàn 100% số liệu cục bộ dưới trần `4800` ký tự.
    3. **Sao lưu & Khôi phục Toàn vẹn Schema `v4.26` (`services/backupService.ts`):** Gắn `appVersion: "v4.26"` & `schemaPhase: "phase2-complete"` (tương thích ngược 100% `v4.11`–`v4.25`), lọc sạch bí mật trước khi xuất, khử trùng hoàn hảo giao dịch `budgetTracker` theo `id` & nút/cạnh `knowledgeGraph` (`pinned` + `<= 12000` ký tự) khi Import `MERGE`.
    4. **Ma trận Phân tuyến Không Xung đột (`resolvePhase2PrimaryRoute` trong `services/aiService.ts`):** `STOP_SIGNAL`/`PING`/`MASKED_SADNESS` đi thẳng luồng tâm lý nhanh (bỏ qua 100% Quant, BCTC, Chart, Red-Team, Fact Verification); mở rộng hậu kiểm `LOCAL_COMPUTE` (`fv`, `liquidation_drop`, `recovery_needed`) trong `services/factVerificationService.ts`.
  + **Động cơ Kiểm toán Hệ thống 6 Trụ cột (`services/phase2AuditService.ts`):** Thuần TypeScript `< 15ms`, 0 token AI (12 hạng mục định lượng: Kiến trúc, Lưu trữ & Sao lưu, Phân tuyến, Bảo mật PII, Smart Cache SWR, Kiểm chứng Số liệu) + `buildSafeAuditExportJson` sạch 100% PII/chat/API key.
  + **Bảng Kiểm toán Mốc 30 Ngày 0-Token (`components/Phase2AuditModal.tsx`):** Chuẩn Ember Monochrome `DESIGN.md`, KPI 4 ô, 6 trụ cột kiểm toán, nút `Ping /api/proxy Health` theo yêu cầu (0 gọi mạng tự động), xuất `.json` & nhảy 1 chạm sang `BackupRestoreModal`; mở qua đúng 1 lệnh `✅ Kiểm toán Hệ thống — Mốc 30 Ngày (Phase 2 Audit)` (`act-phase2-audit`) trong `Cmd + K` (0 nút rác lên Header/Welcome/PromptBox).
  + **Danh mục Mô-đun Giai đoạn 2 hoàn tất (`v4.12` → `v4.26`):** `api/_lib/*`, 5/12 Vercel slots (`proxy.js`, `search.js`, `news.js`, `market.js`, `research.js`), `edgeProxyService`, `newsRadarService`, `marketTickerService`, `webResearcherService`, `deepReaderService` & `pdfReaderService`, `morningBriefingService`, `quantCalculatorService` & `quantIntentRouter`, `financialStatementService` & `financialStatementParser`, `technicalIndicatorService` & `marketChartService`, `studentBudgetService`, `factVerificationService` & `scienceReferenceService`, `knowledgeGraphService`, `redTeamStrategyService`, `piiMaskerService`, `smartCacheService`, `phase2AuditService`.
  + **Đường cơ sở Sẵn sàng Giai đoạn 3 (Phòng Lab STEM — từ Ngày 31):** **156/156 test PASS (1560/1560 điểm)**, điểm kiểm toán hệ thống **100/100 (`PASS`, 12/12 hạng mục)**, `SYSTEM_INSTRUCTION = 440` từ (`< 450`), đúng **5 khóa `AsyncStorage`** bất biến, **5/12 Vercel Serverless Functions** (0 endpoint mới ở Ngày 30), khóa cứng UI `DESIGN.md` Ember Monochrome, Header **`Online • v4.26`**.
- [x] **Deep Research Mode:** Khả năng tự động tổng hợp tài liệu nhiều bước (multi-hop web queries + deep page reading `/api/research` — Ngày 19 `Online • v4.15`).
- [x] **Market & Financial Intel:** Tích hợp dữ liệu thời gian thực cho tỷ giá, mã cổ phiếu, crypto, giá vàng qua Serverless API caching (`/api/market` — Ngày 18 `Online • v4.14`).
- [ ] **Code Sandbox & Visual Artifacts:** Hỗ trợ render trực tiếp sơ đồ Mermaid, biểu đồ dữ liệu và khối mã có syntax highlighting chuẩn macOS.

---

- [x] **Ngày 31 (`stem/pyodide-wasm-runtime` — Phiên bản `Online • v4.27` — MỞ MÀN GIAI ĐOẠN 3: PHÒNG LAB STEM):**
  - **Động cơ Pyodide WASM Nạp Lười & Sandbox Guard (`services/pyodideRuntimeService.ts`):** Chạy 100% cục bộ bằng WebAssembly qua Blob Web Worker (tương thích Expo Web + macOS WKWebView, không dùng `new Worker(new URL(...))`), tiêu tốn 0 MB RAM và 0ms khởi động khi `IDLE`. Hỗ trợ single-flight init promise dùng chung giữa các tab Split Screen, nạp sẵn `sympy` & `numpy` theo yêu cầu, hàng đợi tuần tự + hard timeout watchdog (`8000ms` mặc định / trần `15000ms`, tự `worker.terminate()` về `IDLE` nếu gặp vòng lặp vô hạn), tự giải phóng RAM sau 15 phút nhàn rỗi hoặc thủ công (`terminateRuntime()`), kiểm duyệt tĩnh `validatePythonCode` chặn tuyệt đối thoát sandbox (`js`, `pyodide_js`, `pyfetch`, `os`, `subprocess`, `shutil`, `socket`, `urllib`, `http`, `ctypes`, `__import__`, `eval`, `exec`, `compile`, `open`, > 8000 ký tự), và `PyodideExecutorAdapter` cho phép kiểm thử 100% offline.
  - **Cầu nối Tính toán STEM, Định tuyến Không Xung đột & Kiểm chứng Tier 1 (`services/stemComputeBridge.ts`, `services/aiService.ts`, `services/factVerificationService.ts`):** Phân tuyến `< 2ms` (0-token) hỗ trợ lệnh tường minh (`/py`, `/sympy`, `/solve`, khối `python` kèm yêu cầu chạy) và bài toán tiếng Việt tự nhiên độ tin cậy cao (giải phương trình, đạo hàm, tích phân xác định/bất định, giới hạn, rút gọn, khai triển, định thức/nghịch đảo/trị riêng ma trận NumPy) qua trình chuẩn hóa `normalizeMathExpressionToPython`. Miễn nhiễm tuyệt đối với tâm lý/xã giao (`COMPANION_MIRROR`, `MASKED_SADNESS`, `STOP_SIGNAL`, `PING`) và nhánh Tài chính GĐ 2 (Quant, BCTC, Budget, Red-Team). Lệnh `/py` thuần túy chạy nhanh 0 token AI; các bài toán STEM bơm `[PYODIDE_STEM_RESULT: ...]` (`<= 1200` ký tự, tầng `CRITICAL_LOCAL_COMPUTE` trong Compound Context Cap `<= 4800` ký tự, giữ `SYSTEM_INSTRUCTION = 440` từ `< 450`), tự động đăng ký nguồn Tier 1 (`LOCAL_WASM_PYODIDE` / `local:pyodide-wasm`) trong `factVerificationService`, và graceful degradation khi offline.
  - **Thẻ Kết quả Ember Monochrome & Phòng Lab Python WASM trong `Cmd + K` (`components/PyodideResultCard.tsx`, `components/PyodideLabModal.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `types/chat.ts`, `App.tsx`):** Thẻ kết quả gọn dưới bong bóng chat hỗ trợ Split Screen 2–4 tab (nhãn `PYODIDE WASM • SYMPY/NUMPY`, tốc độ `ms`, sao chép 1 chạm, khung kết quả monospace + LaTeX/Numeric, ngăn thu gọn mã Python & stdout/stderr, cảnh báo đơn sắc nếu timeout/chặn sandbox; lưu gọn trong `CHAT_SESSIONS_V2`). Bổ sung đúng 1 lệnh `🧪 Phòng Lab Python WASM (Pyodide • SymPy & NumPy)` trong nhóm `PHÒNG LAB STEM` của `Cmd + K` (KHÔNG Footer, giữ sạch Header/Welcome/PromptBox chuẩn `DESIGN.md`), tích hợp 3 nút điều khiển Runtime + Scratchpad Python cục bộ + 3 mẫu 1 chạm + handoff `Gửi sang J.A.R.V.I.S. giải thích ↗`.
  - **Kết quả Kiểm chứng Giai đoạn 3 — Ngày 31:** **161/161 test PASS (1610/1610 điểm)** (156 hồi quy GĐ 1–2 + 5 kịch bản Ngày 31), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), giữ nguyên **5 khóa `AsyncStorage`** bất biến và **0 endpoint mới trong `./api/`** (`5/12` Vercel slots), Header **`Online • v4.27`**.

- [x] **Ngày 32 (`stem/math-latex-pro-renderer` — Phiên bản `Online • v4.28` — GIAI ĐOẠN 3: PHÒNG LAB STEM):**
  - **Động cơ Toán/Lý/Hóa KaTeX Pro Thuần TypeScript (`services/mathLatexService.ts`, gói `katex` cục bộ 100% offline):**
    + Bộ tách phân đoạn thông minh `tokenizeMarkdownMath` hỗ trợ đủ 4 chuẩn delimiter của OpenAI & Gemini (`$$...$$`, `\[...\]`, `$...$`, `\(...\)`) kèm **Lá chắn Code tuyệt đối** (```` ```...``` ````, `` `...` ``) và **Lá chắn Tiền tệ nghiêm ngặt** (bỏ qua `$10 đến $20`, `$1,500.00 và $2,000.00`, `$10-$20`, `\$`).
    + Bộ chuyển đổi Hóa học & Đơn vị khoa học tương thích `mhchem` thuần TypeScript (`transpileChemistryLatex`) cho `\ce{...}` & `\pu{...}` hỗ trợ ngoặc nhọn lồng nhau, mũi tên phản ứng kèm điều kiện (`->`, `<=>[...]`, `<-`), kết tủa `v` (`\downarrow`), bay hơi `^` (`\uparrow`), chỉ số nguyên tử/nhóm nguyên tử, điện tích ion (`Fe^3+`, `SO4^2-`, `OH^-`), trạng thái vật lý `(s)/(l)/(g)/(aq)` và ký hiệu khoa học SI (`6.022e23 mol^-1`, `9.81 m/s^2`).
    + Chuẩn hóa Unicode toán học (`normalizeLatexExpression`), khóa bảo mật XSS tuyệt đối (`trust: false` + bóc tách macro nguy hiểm `\href`, `\url`, `\htmlStyle`/`\htmlData`), fallback an toàn không crash, và **LRU Memo Cache 250 mục** (`renderMathToHtml`, `getMathCacheStats`, `clearMathCache`) duy trì 60fps.
  - **Tích hợp Hiển thị Chat, Bảng Markdown & Pyodide SymPy (`components/MathFormulaView.tsx`, `components/RichMarkdownView.tsx`, `components/ChatBubble.tsx`, `components/PyodideResultCard.tsx`, `components/PyodideLabModal.tsx`):**
    + `MathFormulaView` chuẩn Ember Monochrome `DESIGN.md` đồng bộ Light/Dark Mode, cuộn ngang mượt bên trong khối công thức cho Split Screen 2–4 tab, nút sao chép 1 chạm kín đáo `TeX` (`✓ Đã chép`), và fallback monospace cho Native.
    + Nâng cấp `RichMarkdownView` & `ChatBubble` dùng `tokenizeMarkdownMath` + `MathFormulaView` cho đoạn văn, danh sách, blockquote và **cả ô trong bảng Markdown** (bảo toàn 100% code highlight, liên kết, `TextSelectionPopover` và các thẻ HUD GĐ 2).
    + Liên thông trực tiếp `PyodideResultCard` & `PyodideLabModal` render chuỗi `result.latex` từ SymPy bằng `<MathFormulaView displayMode label="SymPy" />`.
  - **Trình xem & Kiểm thử Công thức 0-Token trong `Cmd + K` (`components/MathLatexStudioModal.tsx`, `components/CommandPalette.tsx`, `App.tsx`):**
    + Mở qua đúng 1 lệnh `∑ Trình xem & Kiểm thử Công thức (KaTeX Pro • Toán/Lý/Hóa)` (`act-math-latex-studio`) trong nhóm `PHÒNG LAB STEM` của `Cmd + K` (KHÔNG Footer, giữ sạch 100% Header/Welcome/PromptBox chuẩn `DESIGN.md`), gồm 5 mẫu STEM 0-token (`Ma trận`, `Tích phân`, `Hệ PT / Maxwell`, `Hóa học (\ce)`, `Lượng tử`), xem trước KaTeX thời gian thực `< 5ms`, `Sao chép LaTeX` và `Gửi vào khung chat ↗`.
  - **Kết quả Kiểm chứng Giai đoạn 3 — Ngày 32:** **166/166 test PASS (1660/1660 điểm)** (161 hồi quy Ngày 8–31 + 5 kịch bản Ngày 32), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), giữ nguyên **5 khóa `AsyncStorage`** bất biến và **0 endpoint mới trong `./api/`** (`5/12` Vercel slots), Header **`Online • v4.28`**.

- [x] **Ngày 33 (`stem/physics-mechanics-solver` — Phiên bản `Online • v4.29` — GIAI ĐOẠN 3: PHÒNG LAB STEM):**
  - **Động cơ Đổi Đơn vị SI & Giải Cơ học Cục bộ Thuần TypeScript (`services/physicsMechanicsService.ts`, `< 3ms`, 0 token AI):**
    + Hằng số chuẩn CODATA (`PHYSICS_CONSTANTS`: `g = 9.81`, `G`, `c`, `h`, `kB`, `NA`, `R`) và giao diện kết quả thống nhất `PhysicsSolverResult` (kèm `plotSeed` chuẩn bị sẵn cho Ngày 34 Interactive Plotter).
    + Bộ chuyển đổi đơn vị SI 2 chiều trên 12 thứ nguyên vật lý (`length`, `time`, `mass`, `velocity`, `acceleration`, `force`, `angle`, `energy`, `power`, `angular_velocity`, `torque`, `pressure`), phân biệt chính xác `mN` vs `MN`, `ms` vs `m/s`, kèm **Dimensional Guard** (`DIMENSION_MISMATCH`) và xuất công thức `\pu{...}` chuẩn KaTeX Ngày 32.
    + 5 bộ giải Cơ học cốt lõi tự động chuẩn hóa SI: **SUVAT** (3/5 biến, chọn nghiệm vật lý $t \ge 0$), **Ném xiên / Ném ngang** ($v_{0x}, v_{0y}, H_{\max}, T, L, v_{\text{chạm}}, y(x)$ + `plotSeed`), **Hợp lực 2D & Mặt phẳng nghiêng có ma sát** (xét chính xác điều kiện trượt vs đứng yên cân bằng), **Momen xoắn & Cân bằng Vật rắn** (đơn/đa lực, lực cân bằng $F_{\text{eq}}$, $\alpha, W_{\text{rot}}$), và **Công, Công suất, Động năng & Thế năng** (kèm bảo toàn cơ năng).
    + Bộ sinh script kiểm chứng `buildSymPyVerificationScript` tuân thủ 100% Sandbox Guard (Ngày 31).
  - **Bộ Định tuyến Ý định Vật lý & Tích hợp AI + Tier-1 Fact Verification (`services/physicsIntentRouter.ts`, `services/aiService.ts`, `services/factVerificationService.ts`):**
    + Hỗ trợ lệnh tường minh (`/unit`, `/physics`, `/phys`, `/mech` kèm cờ tùy chọn `--sympy`) và câu hỏi tự nhiên tiếng Việt/Anh có số liệu vật lý (tự nhận diện `g = 10` / `9.8`), đồng thời giữ nguyên nạp lười Pyodide (0 MB RAM).
    + Rào chắn chống xung đột tuyệt đối: miễn nhiễm 100% với `STOP_SIGNAL`, `PING`, `COMPANION_MIRROR`, `MASKED_SADNESS`, câu tâm sự chứa từ trùng mặt chữ (*"áp lực quá"*, *"mất hết động lực"*), Tài chính Ngày 22–25 và `/py`/`/sympy`/`/solve` (Ngày 31).
    + Đóng gói `[PHYSICS_SOLVER_RESULT: ...]` (`<= 1200` ký tự, ưu tiên `CRITICAL_LOCAL_COMPUTE` trong Compound Context Cap `<= 4800` ký tự, giữ `SYSTEM_INSTRUCTION = 440` từ `< 450`), đăng ký nguồn Tier 1 (`LOCAL_PHYSICS_ENGINE` / `local:physics-mechanics`, `trustScore: 98`) trong `factVerificationService` và không bật nhầm Web Search.
  - **Thẻ Kết quả KaTeX & Trạm Giải Vật lý 0-Token trong `Cmd + K` (`components/PhysicsResultCard.tsx`, `components/PhysicsLabModal.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `types/chat.ts`, `App.tsx`):**
    + `PhysicsResultCard` Ember Monochrome (`PHYSICS ENGINE • SI VERIFIED`, dải quy đổi SI, công thức & kết quả render bằng `<MathFormulaView />`, lưới chỉ số SI, ngăn gập `Các bước giải & SymPy` có nút `▶ Kiểm chứng SymPy` & `Sao chép LaTeX`).
    + `PhysicsLabModal` 5 tab 0-token (`Đổi đơn vị SI`, `Chuyển động`, `Lực & MP nghiêng`, `Momen xoắn`, `Năng lượng`) có `Nạp mẫu nhanh`, `▶ Kiểm chứng SymPy (WASM)` và `Gửi vào khung chat ↗`, mở qua đúng 1 lệnh `⚙️ Bộ giải Vật lý & Cơ học (SI • Chuyển động • Lực • Momen • Năng lượng)` (`act-physics-lab`) trong nhóm `PHÒNG LAB STEM` của `Cmd + K` (KHÔNG Footer, giữ sạch 100% Header/Welcome/PromptBox chuẩn `DESIGN.md`).
  - **Kết quả Kiểm chứng Giai đoạn 3 — Ngày 33:** **171/171 test PASS (1710/1710 điểm)** (166 hồi quy Ngày 8–32 + 5 kịch bản Ngày 33), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), giữ nguyên **5 khóa `AsyncStorage`** bất biến và **0 endpoint mới trong `./api/`** (`5/12` Vercel slots), Header **`Online • v4.29`**.

- [x] **Ngày 34 (`stem/physics-interactive-plotter` — Phiên bản `Online • v4.30` — GIAI ĐOẠN 3: PHÒNG LAB STEM):**
  - **Bộ Parser Toán An toàn 0-`eval` & Động cơ Đồ thị Vật lý SVG Cục bộ (`services/physicsPlotterService.ts`, `< 3ms`, 0 token AI):**
    + Tokenizer + Recursive Descent Parser thuần TypeScript không dùng `eval`/`new Function`, hỗ trợ nhân ngầm (`2x`, `3sin(x)`, `(x+1)(x-1)`, `2pi`), lũy thừa kết hợp phải, dấu âm một ngôi (`-x^2`), 16 hàm toán học an toàn, hằng số `pi`/`π`/`e` và khóa bảo mật chặn 100% payload nguy hiểm (`process`, `window`, `constructor`, `__proto__`, `eval`).
    + Kiểu dữ liệu `PhysicsPlotSpec` siêu gọn (`<= 1500` byte trong `CHAT_SESSIONS_V2`, tuyệt đối không lưu mảng điểm lấy mẫu).
    + 4 bộ lấy mẫu & phân tích đặc trưng: **Hàm số 1 biến** (tối đa 3 đường, tách nhánh tiệm cận đứng thông minh trên `1/x` / `tan(x)`, tự tìm nghiệm bisection 12 bước, cực trị, giao điểm Oy), **Quỹ đạo Ném xiên / Ném ngang** (liên thông 1-1 `buildPlotSpecFromPhysicsSeed` từ `plotSeed` Ngày 33, điểm đỉnh/chạm đất, tùy chọn quỹ đạo tối ưu $45^\circ$), **Dao động điều hòa & tắt dần SHM** (`evaluateShmAtTime` tính $x, v, a$ & tỷ lệ Động/Thế năng), và **Sóng cơ** (Sóng truyền & Sóng dừng giao thoa đánh dấu Nút/Bụng sóng).
    + Bộ dựng hình `buildSvgPlotGeometry` chống `NaN`/`Infinity` (kể cả hàm hằng phẳng $y = 5$) & bộ xuất tệp `.SVG` độc lập `buildStandaloneSvgMarkup`.
  - **Bộ Định tuyến Ý định Vẽ Đồ thị & Liên thông 2 chiều với Ngày 33 (`services/physicsPlotRouter.ts`, `services/aiService.ts`, `services/factVerificationService.ts`):**
    + Hỗ trợ lệnh `/plot`, `/graph` và câu hỏi tự nhiên tiếng Việt/Anh cho 4 chế độ; rào chắn chống xung đột tuyệt đối với `STOP_SIGNAL`, `PING`, tâm sự ẩn dụ (*"cuộc đời lên xuống như đồ thị hình sin"*, *"sóng gió"*), Biểu đồ Tài chính Ngày 24 (`FPT`, `BTC`, `giá vàng`, `MA20`, `RSI`) và `/py`/`/solve`/`/unit`/`/physics`.
    + Liên thông tự động 2 chiều với Ngày 33: giải bài toán Ném xiên tự sinh kèm `physicsPlotMeta` ngay bên dưới `PhysicsResultCard`; giữ nguyên nạp lười Pyodide (0 MB RAM), bơm `[PHYSICS_PLOT_SPEC: ...]` (`<= 900` ký tự, tầng `CRITICAL_LOCAL_COMPUTE` trong Compound Context Cap `<= 4800`, giữ `SYSTEM_INSTRUCTION = 440` từ `< 450`), đăng ký nguồn Tier 1 (`LOCAL_PLOTTER_ENGINE` / `local:physics-plotter`, `trustScore: 98`) trong `factVerificationService` và không bật nhầm Web Search.
  - **Thẻ Đồ thị Tương tác SVG 60fps & Studio 0-Token trong `Cmd + K` (`components/PhysicsPlotCard.tsx`, `components/PhysicsPlotStudioModal.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `types/chat.ts`, `App.tsx`):**
    + `PhysicsPlotCard` Ember Monochrome `DESIGN.md` (`INTERACTIVE PLOTTER • SVG`, phương trình KaTeX `<MathFormulaView />`, crosshair 60fps, thanh trượt 0-token thay đổi tham số trực tiếp, mô phỏng bay/pha/sóng dùng `requestAnimationFrame` có `cancelAnimationFrame` sạch sẽ, nút `Đặt lại • Xuất .SVG • Mở Studio ↗`).
    + `PhysicsPlotStudioModal` 4 tab 0-token (`Hàm số`, `Ném xiên`, `Dao động (SHM)`, `Sóng cơ`) kèm mẫu nhanh, xem trước trực tiếp `<PhysicsPlotCard />`, `Xuất ảnh .SVG` và `Chèn vào khung chat ↗`, mở qua đúng 1 lệnh `📈 Đồ thị Vật lý & Hàm số Tương tác (Hàm số • Ném xiên • Dao động • Sóng)` (`act-physics-plot-studio`) trong nhóm `PHÒNG LAB STEM` của `Cmd + K` (KHÔNG Footer, giữ sạch 100% Header/Welcome/PromptBox).
  - **Kết quả Kiểm chứng Giai đoạn 3 — Ngày 34:** **176/176 test PASS (1760/1760 điểm)** (171 hồi quy Ngày 8–33 + 5 kịch bản Ngày 34), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), giữ nguyên **5 khóa `AsyncStorage`** bất biến và **0 endpoint mới trong `./api/`** (`5/12` Vercel slots), Header **`Online • v4.30`**.

- [x] **Ngày 35 (`stem/chemistry-engine-and-pubchem` — Phiên bản `Online • v4.31` — GIAI ĐOẠN 3: PHÒNG LAB STEM):**
  - **Động cơ Hóa học Cục bộ Thuần TypeScript (`services/chemistryEngineService.ts`, `< 5ms`, 0 token AI, 0 `eval`):**
    + Bảng nguyên tử khối chuẩn IUPAC đầy đủ **118 nguyên tố** (`ELEMENTS_BASIC_TABLE` sẵn sàng tái sử dụng ở Ngày 36) + hằng số chuẩn `AVOGADRO_NA`, `MOLAR_VOLUME_DKC = 24.79` (GDPT 2018 VN), `MOLAR_VOLUME_DKTC = 22.4`, `WATER_KW = 1e-14`.
    + Bộ phân tích công thức phân tử đệ quy & khối lượng mol (`parseChemicalFormula`, `calculateMolarMass`): hỗ trợ ngoặc lồng nhiều tầng (`Fe2(SO4)3`, `K4[Fe(CN)6]`), muối ngậm nước (`CuSO4.5H2O`, `CuSO4·5H2O`), điện tích ion (`SO4^2-`, `Fe^3+`, `MnO4^-`), tính `%` khối lượng từng nguyên tố, số mol, số phân tử & thể tích khí đkc/đktc, từ chối nghiêm ngặt công thức sai (`Xx2`, `Ca(OH2`).
    + Bộ cân bằng phương trình hóa học chính xác bằng **khử Gauss–Jordan số hữu tỷ `BigInt`** (`balanceChemicalEquation`): hỗ trợ cả phản ứng phân tử, thuận nghịch (`<=>`/`⇌`) và phương trình ion/oxi hóa–khử có hàng bảo toàn điện tích (`Fe^2+ + MnO4^- + H^+ -> Fe^3+ + Mn^2+ + H2O`), kiểm chứng ngược 100% nguyên tử & điện tích, xuất chuẩn `\ce{...}` cho KaTeX Pro.
    + Bộ tính **Nồng độ** ($C_M$, $C\%$ kèm đổi $D$, pha loãng $C_1 V_1 = C_2 V_2$ + $\Delta V$), **pH dung dịch** (axit/bazơ mạnh có giải bậc hai bù tự điện li của nước $K_w = 10^{-14}$ cho `HCl 10^-8 M -> pH ≈ 6.98`, axit/bazơ yếu bậc hai chính xác + $\alpha\%$, đệm Henderson–Hasselbalch), và **Hiệu suất / Chất hết–Chất dư** (`calculateReactionYield`).
    + Bộ định tuyến ý định `analyzeChemistryIntent` hỗ trợ `/balance`, `/canbang`, `/pubchem`, `/chem` (lộ trình 0-token tiết kiệm quota khi thuần tính/tra) & NL độ tin cậy cao, có tường lửa miễn nhiễm tuyệt đối với tâm sự/ẩn dụ (*"phản ứng hóa học"*, *"nồng độ drama"*), `/plot`, `/physics`, `/py`, và Tài chính (`P/E`, `FPT`).
  - **Cầu nối PubChem PUG-REST Miễn phí qua `/api/proxy` (`services/pubchemService.ts`, 0 slot Vercel mới):**
    + Từ điển **50+ tên hóa chất Việt Nam → PubChem** (`VI_CHEM_NAME_MAP` & `normalizePubChemQuery`), hỗ trợ tra theo tên Việt/Anh/IUPAC, công thức (`fastformula` fallback) hoặc `CID`, định tuyến 100% qua `edgeProxyService` (`SCIENCE_STATIC` + SmartCache SWR) với domain `pubchem.ncbi.nlm.nih.gov` đã whitelist trong `api/_lib/security.js`, trả về `PubChemCompoundResult` kèm `pubchemUrl` & `structureImage2DUrl` (dùng tiếp Ngày 36) và graceful `LOCAL_FALLBACK` khi offline.
  - **Tích hợp `services/aiService.ts`, `services/factVerificationService.ts` & Giao diện Ember Monochrome (`components/ChemistryResultCard.tsx`, `components/ChemistryLabModal.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `types/chat.ts`, `App.tsx`):**
    + Đăng ký nguồn Tier 1 **`LOCAL_CHEM_ENGINE`** (`local:chemistry-engine`, 98 điểm, `"Động cơ Hóa học Cục bộ"`) & PubChem (`pubchem.ncbi.nlm.nih.gov`), bơm `[CHEM_LAB_RESULT]` (`<= 1100` ký tự, tầng `CRITICAL_LOCAL_COMPUTE` trong Compound Cap `<= 4800`, không gọi trùng `scienceReferenceService`, giữ `SYSTEM_INSTRUCTION = 440` từ `< 450`), metadata `chemistryResult` gọn `<= 2.5KB` tương thích ngược `CHAT_SESSIONS_V2`.
    + `ChemistryResultCard` đơn sắc Ember Monochrome tái sử dụng `<MathFormulaView />` (KaTeX `\ce{}`), nút `Chép \ce` / `Chép SMILES` / `Mở PubChem ↗`, thanh `%` nguyên tố đơn sắc & mục thu gọn `Xem bước tính ▸`; `ChemistryLabModal` 5 tab (`Cân bằng PT`, `Khối lượng Mol`, `Nồng độ`, `Tính pH` có thước pH 0–14, `Hiệu suất & PubChem`) mở qua đúng 1 lệnh `⚗️ Phòng Lab Hóa học & Tra cứu PubChem (Cân bằng • Mol • pH)` (`act-chemistry-lab`) trong nhóm `PHÒNG LAB STEM` của `Cmd + K` (KHÔNG Footer, giữ sạch 100% Header/Welcome/PromptBox).
  - **Kết quả Kiểm chứng Giai đoạn 3 — Ngày 35:** **181/181 test PASS (1810/1810 điểm)** (176 hồi quy Ngày 8–34 + 5 kịch bản Ngày 35), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), giữ nguyên **5 khóa `AsyncStorage`** bất biến và **0 endpoint mới trong `./api/`** (`5/12` Vercel slots), Header **`Online • v4.31`**.

- [x] **Ngày 36 (`stem/periodic-table-and-molecule-view` — Phiên bản `Online • v4.32` — GIAI ĐOẠN 3: PHÒNG LAB STEM):**
  - **Bảng Tuần Hoàn 118 Nguyên Tố Chuẩn IUPAC Thuần TypeScript (`services/periodicTableService.ts`, `< 1ms`):**
    + Đồng bộ 100% `atomicMass`, `symbol`, `Z`, `nameVi`, `nameEn` từ `ELEMENTS_BASIC_TABLE` (Ngày 35); bổ sung đầy đủ chu kỳ, nhóm, tọa độ lưới 18 cột × 7 chu kỳ + 2 hàng Lanthanide (57–71) & Actinide (89–103), khối `s/p/d/f`, phân loại 10 nhóm, trạng thái STP, độ âm điện Pauling và số oxi hóa.
    + Động cơ tính cấu hình electron Aufbau (`computeElectronConfig`) tích hợp bảng hiệu chỉnh chính xác **20 ngoại lệ thực nghiệm** (`Cr, Cu, Nb, Mo, Ru, Rh, Pd, Ag, La, Ce, Gd, Pt, Au, Ac, Th, Pa, U, Np, Cm, Lr`), xuất chuẩn KaTeX & phân bố vỏ Bohr (`shells`, tổng luôn bằng `Z` cho 118/118 nguyên tố).
    + Tra cứu đa ngôn ngữ (`findElementByQuery`: `26`, `Fe`, `"sắt"`, `"sat"`, `"iron"`), lọc nhóm/khối/trạng thái (`filterElements`) và so sánh độ âm điện / phân loại liên kết hóa học $\Delta\chi$ (`compareElementBonding`).
  - **Động cơ Phân tử 2D/3D Lai Cục bộ + PubChem (`services/moleculeStructureService.ts`, 0 thư viện WebGL nặng):**
    + **12 phân tử 3D học thuật offline 0ms** (`LOCAL_3D_MOLECULES`: `water`, `methane`, `ammonia`, `co2`, `ethanol`, `benzene`, `acetic_acid`, `acetone`, `sulfuric_acid`, `glucose`, `aspirin`, `caffeine`) kèm từ điển đồng nghĩa Việt/Anh/công thức.
    + **Parser `SMILES → 2D` thuần TypeScript (`parseSmilesTo2DGraph`)** có khóa bảo mật đầu vào (`<= 256` ký tự, `<= 120` nguyên tử, 0 throw crash), hỗ trợ hữu cơ/thơm/ngoặc vuông điện tích (`[Na+].[Cl-]`), nhánh lồng, liên kết đơn/đôi/ba/thơm, khép vòng `1..9`/`%NN`, trải đa giác đều cho vòng 3–8 cạnh & chống chồng lấn.
    + **Giải mã PubChem 3D/2D Conformer (`parsePubChemConformerJson`) & `fetchMoleculeStructure`** nối `/api/proxy` (ưu tiên `record_type=3d` → fallback `2d` → fallback `SMILES 2D`) kèm RAM LRU Cache `<= 60` phân tử (tuyệt đối không lưu tọa độ thô vào `AsyncStorage`).
    + **Động cơ chiếu 3D Euler + Painter's Algorithm (`projectMoleculeView`) & xuất SVG sạch (`buildMoleculeSvgString`)** đảm bảo tọa độ 100% hữu hạn và 0 `<script>` / XSS.
  - **Định tuyến 0-Xung đột & Giao diện Ember Monochrome (`services/moleculeViewRouter.ts`, `components/ElementDetailCard.tsx`, `components/MoleculeViewerCard.tsx`, `components/PeriodicMoleculeModal.tsx`, `components/ChemistryResultCard.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `services/aiService.ts`, `services/factVerificationService.ts`, `App.tsx`):**
    + `analyzeMoleculeViewIntent` hỗ trợ `/ptable`, `/element`, `/mol`, `/molecule`, `/smiles` (lộ trình 0-token) & NL độ tin cậy cao, tường lửa miễn nhiễm 100% với Ngày 35 tính toán/cân bằng, Ngày 34 Plotter, Tài chính và tâm sự/ẩn dụ. Metadata `moleculeViewMeta` gọn `<= 1200B`, thẻ `[MOLECULE_PTABLE_CONTEXT]` `<= 900` ký tự qua Compound Cap `<= 4800`, đăng ký Tier 1 (`local_periodic_engine` / `pubchem_3d_structure`) vào `factVerificationService`.
    + `ElementDetailCard` (KaTeX electron config + sơ đồ vỏ Bohr mini SVG + đối chiếu $\Delta\chi$), `MoleculeViewerCard` (xoay 360° pointer drag, `Tự xoay` rAF tự dọn sạch, 2D↔3D, ẩn/hiện H, sao chép `SVG` 1 chạm, công thức `\ce{}`), liên thông 1 chạm **`Xem cấu trúc 2D/3D`** ngay trên `ChemistryResultCard` Ngày 35, và Modal 2 tab `PeriodicMoleculeModal` mở qua đúng 1 lệnh `⚛ Bảng Tuần Hoàn 118 Nguyên Tố & Cấu Trúc Phân Tử 2D/3D` (`act-periodic-molecule`) trong `Cmd + K` (KHÔNG Footer, khóa cứng Header/Welcome/PromptBox chuẩn `DESIGN.md`).
  - **Kết quả Kiểm chứng Giai đoạn 3 — Ngày 36:** **186/186 test PASS (1860/1860 điểm)** (181 hồi quy Ngày 8–35 + 5 kịch bản Ngày 36), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), giữ nguyên **5 khóa `AsyncStorage`** bất biến và **0 endpoint mới trong `./api/`** (`5/12` Vercel slots), Header **`Online • v4.32`**.

- [x] **Ngày 37 (`stem/biology-pubmed-ncbi-rag` — Phiên bản `Online • v4.33` — GIAI ĐOẠN 3: PHÒNG LAB STEM):**
  - **Động cơ PubMed / NCBI E-utilities, Wikipedia Science RAG & Sinh học Phân tử Cục bộ (`services/biologyRagService.ts`, thuần TypeScript 0 thư viện XML ngoài):**
    + Giữ nguyên SSRF allowlist `ALLOWED_PROXY_DOMAINS.science` trong `api/_lib/security.js` (`eutils.ncbi.nlm.nih.gov`, `vi.wikipedia.org`, `en.wikipedia.org`, `pubchem.ncbi.nlm.nih.gov`, 0 endpoint mới trong `./api/`).
    + Từ điển **63 thuật ngữ Sinh học Việt–Anh cục bộ 0-token** (`VI_EN_BIO_TERMS` + `normalizeBioSearchQuery` + `getBioQueryMappingHint`), hỗ trợ có dấu & không dấu (`nguyên phân` → `mitosis`, `chu trình krebs` → `citric acid cycle`, `phiên mã ngược` → `reverse transcription`).
    + Bộ giải mã thuần TS chạy được trên Browser & Node: `isValidNcbiId` (`/^\d{1,12}$/`), `decodeXmlEntities`, `stripInlineTags`, `parsePubMedESearchJson`, `parsePubMedESummaryJson`, `parsePubMedEFetchXml` (tách `<AbstractText Label="...">`, MeSH `<= 5`, DOI, tác giả `<= 3` + `et al.`), `formatPubMedCitation` và `parseNcbiGeneESummaryJson`.
    + Kết nối API miễn phí qua `/api/proxy` (`SCIENCE_STATIC`, timeout `4500ms`, pacing `<= 3 req/s` NCBI, RAM LRU Cache `<= 40` mục không chạm `AsyncStorage`): `searchPubMedArticles` (ESearch → ESummary → EFetch top 3 graceful fallback), `fetchNcbiGene` (ưu tiên `Homo sapiens`), `fetchBioWikiSummary` (tự động fallback `vi.wikipedia.org` 404/disambiguation → `en.wikipedia.org`) và `runBiologyRagQuery`.
    + Bộ công cụ Sinh học Phân tử & Di truyền Offline 0ms: `analyzeDnaRnaSequence` (lọc FASTA, giới hạn `<= 2000 nt`, chặn trộn `T`/`U` & ký tự lỗi, tính `%GC`, mạch bổ sung ngược `5'→3'`, mRNA, dịch mã 64 codon chuẩn dừng tại codon kết thúc đầu tiên, ước tính $T_m$) và `computeHardyWeinberg` (tần số alen $p, q$, kỳ vọng kiểu gen & kiểm định $\chi^2$, $df=1$).
  - **Bộ định tuyến 0-Xung đột, An toàn Y khoa & Liên thông Kiểm chứng (`services/biologyRouter.ts`, `services/aiService.ts`, `services/factVerificationService.ts`, `storage/chatStorage.ts`, `types/chat.ts`):**
    + `analyzeBiologyIntent` (`< 2ms`, 0-token) hỗ trợ lệnh tường minh (`/pubmed`, `/ncbi`, `/gene`, `/bio`, `/dna`, `/rna`) và NL độ tin cậy cao, tường lửa miễn nhiễm 100% với tâm sự/ẩn dụ (*"tính lười do di truyền hay sao á"*), Tài chính và Ngày 33–36; cờ an toàn y khoa `isClinicalSafetyNote` (`detectClinicalSafetyNote`) nhắc tham khảo học thuật, không tự chẩn đoán/kê đơn.
    + `BioRagCompactMeta` (`bioRagMeta`) gọn `<= 1200` byte trong `CHAT_SESSIONS_V2`, thẻ `[BIOLOGY_RAG_CONTEXT: ...]` `<= 1100` ký tự đi qua Compound Context Cap (`<= 4800`), đăng ký chuẩn Tier 1 (`local:biology-engine`, `pubmed.ncbi.nlm.nih.gov`, `ncbi.nlm.nih.gov`, `vi.wikipedia.org`, `en.wikipedia.org`) vào `factVerificationService` và đồng bộ nguồn cho `TextSelectionPopover` (`✦ Hỏi Tomorrow`).
  - **Giao diện Ember Monochrome `DESIGN.md` (`components/BioEvidenceCard.tsx`, `components/BioDnaCard.tsx`, `components/BiologyLabModal.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `App.tsx`):**
    + `BioEvidenceCard` (mở/đóng abstract từ RAM LRU hoặc nạp lười 0-token, chép trích dẫn 1 chạm, liên kết `PubMed ↗`/`DOI ↗`/`NCBI Gene ↗`, dòng lưu ý y khoa đơn sắc tinh tế), `BioDnaCard` (thanh `%GC`, mạch ngược, mRNA, chuỗi Protein monospace, bảng Hardy–Weinberg & $\chi^2$), và Modal 2 tab `BiologyLabModal` mở qua đúng 1 lệnh `🧬 Sinh học, PubMed / NCBI & Phân tích DNA` (`act-biology-lab`) trong `Cmd + K` (KHÔNG Footer, khóa cứng Header/Welcome/PromptBox).
  - **Kết quả Kiểm chứng Giai đoạn 3 — Ngày 37:** **191/191 test PASS (1910/1910 điểm)** (186 hồi quy Ngày 8–36 + 5 kịch bản Ngày 37), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), giữ nguyên **5 khóa `AsyncStorage`** bất biến và **0 endpoint mới trong `./api/`** (`5/12` Vercel slots), Header **`Online • v4.33`**.

- [x] **Ngày 38 (`stem/electronics-circuit-calculator` — Phiên bản `Online • v4.34` — GIAI ĐOẠN 3: PHÒNG LAB STEM):**
  - **Động cơ Tính toán Điện tử Cục bộ (`services/electronicsCalculatorService.ts`, thuần TypeScript `< 2ms`, 0-`eval`, 0 thư viện ngoài, offline):**
    + Bộ phân tích & định dạng đơn vị kỹ thuật SI + ký hiệu RKM (`parseEngValue`: `4k7` → `4700`, `2R2` → `2.2`, `0R47` → `0.47`, `1M5` → `1.5e6`, `100n` → `1e-7`, `4u7` → `4.7e-6`, `3V3` → `3.3`, phân biệt chính xác `m`/`M`, chống `NaN`/`Infinity` & chuỗi `> 64` ký tự; `formatEngValue`), chuỗi chuẩn thương mại **E24** (`findNearestE24`), và khuyến nghị công suất an toàn tối thiểu `2×` (`recommendResistorWattage`).
    + 6 bộ giải cốt lõi: `solveOhmLaw` (V/I/R/P + E24 + Wattage), `solveVoltageDivider` (xuôi + có tải `Rload` tính `%` sụt áp + chế độ ngược thiết kế tìm R1/R2 E24), `solveFilterAndResonance` (RC LPF/HPF $\tau, f_c, |H(f)|, \varphi$ & RLC nối tiếp/song song $f_0, \omega_0, X_0, Q, BW, \zeta$ + phân loại tắt dần), `solveLedResistor` (preset $V_f$ 8 màu LED, bảo vệ $V_s \le n V_f$, E24 an toàn, cảnh báo *thermal runaway* khi mắc song song), `decodeResistorColorCode` & `encodeResistorColorCode` (12 màu IEC 60062 Việt/Anh 4–5 vạch), và `decodeCapacitorCode` (mã EIA 3 chữ số + tiền tố điện áp `1C..3A` + hậu tố dung sai `B..Z` + `4R7`, quy đổi song song `pF`/`nF`/`µF`).
  - **Bộ định tuyến 0-Xung đột & Kiểm chứng Tier 1 (`services/electronicsRouter.ts`, `services/aiService.ts`, `services/factVerificationService.ts`, `types/chat.ts`):**
    + `routeElectronicsQuery` (`< 2ms`, 0-token) hỗ trợ lệnh tường minh (`/ohm`, `/divider`, `/phanap`, `/filter`, `/rc`, `/rlc`, `/led`, `/resistor`, `/vachmau`, `/cap`, `/tu`, `/circuit`, `/electronics` — lộ trình 0-token tức thì khi thuần tính toán) và NL Việt/Anh độ tin cậy cao; tường lửa miễn nhiễm 100% với `COMPANION_MIRROR`/`MASKED_SADNESS`/`STOP_SIGNAL`, ẩn dụ tâm lý (*"đầu óc căng như đoản mạch, hết pin quá"*), Tài chính và Ngày 31–37.
    + `sanitizeElectronicsMetadataForStorage` khóa cứng `electronicsResult <= 1200` byte trong `CHAT_SESSIONS_V2`; `buildElectronicsContextTag` (`[ELECTRONICS_CIRCUIT_RESULT]` `<= 1100` ký tự) đi qua Compound Context Cap `<= 4800`, `STEM_ELECTRONICS` (`temperature <= 0.3`); đăng ký chuẩn Tier 1 (`LOCAL_ELECTRONICS_CALC` / `local:electronics-calculator`, `score: 98`) trong `factVerificationService.ts`.
  - **Giao diện Ember Monochrome `DESIGN.md` (`components/ElectronicsCalcCard.tsx`, `components/ElectronicsLabModal.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `App.tsx`):**
    + `ElectronicsCalcCard` (SVG minh họa siêu nhẹ 0 thư viện ngoài: thân điện trở 4–5 vạch màu IEC chuẩn, đường cong đáp ứng tần số Bode/cộng hưởng đơn sắc, sơ đồ mạch nét `1px` cho Phân áp/LED/Tụ/Ohm; lưới 2–4 ô thông số monospace; công thức KaTeX Pro Ngày 32; nút Sao chép 1 chạm & dải cảnh báo đơn sắc).
    + `ElectronicsLabModal` 6 tab real-time 0-token (`Ohm`, `Phân áp`, `Lọc RC/RLC`, `LED`, `Vạch màu R` 2 chiều, `Mã tụ`), mỗi tab 4 preset 1 chạm + nút `Gửi sang J.A.R.V.I.S. phân tích ↗` hỗ trợ Split Screen 1–4 tab, mở qua đúng 1 lệnh `⚡ Phòng Lab Điện tử & Tính Mạch (Ohm • LED • RC/RLC • Mã màu)` (`act-electronics-lab`) trong `Cmd + K` (KHÔNG Footer, khóa cứng Header/Welcome/PromptBox).
  - **Kết quả Kiểm chứng Giai đoạn 3 — Ngày 38:** **197/197 test PASS (1970/1970 điểm)** (192 hồi quy Ngày 8–37 + Hotfix v4.33.1 + 5 kịch bản Ngày 38), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), giữ nguyên **5 khóa `AsyncStorage`** bất biến và **0 endpoint mới trong `./api/`** (`5/12` Vercel slots), Header **`Online • v4.34`**.
- [x] **Ngày 39 — Microcontroller Pinout & Schematics (`stem/microcontroller-pinout-and-schematics` — `Online • v4.35`, Giai đoạn 3: Phòng Lab STEM):**
  - **Kho Pinout 5 Bo mạch, 8 Cảm biến & Động cơ Sơ đồ SVG/Mermaid Cục bộ (`services/mcuPinoutService.ts`):**
    + Thuần TypeScript `< 2ms` (0-`eval`, 0 gói npm ngoài, 100% offline) gồm 5 bo mạch chuẩn datasheet (`Arduino Uno R3`, `ESP32 DevKit V1 30-pin`, `STM32F103C8T6 Blue Pill` kèm cờ chân `5V-FT`, `NodeMCU ESP8266 ESP-12E`, `Arduino Nano` kèm `A6/A7` analog-only) và 8 ngoại vi đồ án (`DHT11/DHT22`, `HC-SR04`, `OLED SSD1306 0x3C`, `MPU6050 0x68`, `L298N`, `Servo SG90`, `RFID MFRC522 3.3V`, `DS18B20`).
    + Tự động nối dây `buildWiringSchematic` kèm **Logic Level & Power Safety Guard** (bắt buộc cảnh báo phân áp `1kΩ + 2kΩ` khi nối `HC-SR04 ECHO 5V` vào MCU `3.3V`, cấp đúng `3.3V` cho `RFID RC522` + cảnh báo chuyển mức SPI `5V → 3.3V` trên Uno/Nano, pull-up `4.7kΩ` cho 1-Wire, nguồn rời + GND chung cho L298N/Servo), sinh chuỗi **Mermaid `flowchart LR`** sạch cú pháp và code mẫu khởi tạo, cùng 4 preset sơ đồ khối `buildBlockDiagramSchematic`.
    + `sanitizeMcuMetadataForStorage` khóa cứng `mcuSchematicResult <= 1200` byte (cắt bỏ chuỗi Mermaid/Code nặng khi lưu `CHAT_SESSIONS_V2`) và `hydrateMcuSchematicResult` tái dựng tức thì `< 1ms` khi render.
  - **Bộ định tuyến 0-Xung đột & Kiểm chứng Tier 1 (`services/mcuRouter.ts`, `services/aiService.ts`, `services/factVerificationService.ts`, `types/chat.ts`):**
    + `routeMcuQuery` (`< 2ms`, 0-token) hỗ trợ lệnh tường minh (`/pinout`, `/wire`, `/wiring`, `/noiday`, `/schematic`, `/block` — lộ trình 0-token tức thì khi không kèm câu hỏi tự luận dài) và NL Việt/Anh; tường lửa miễn nhiễm 100% với Ngày 38 Điện tử (`/ohm`, `/resistor`, bài toán tính mạch thuần), Sinh học Ngày 37, Hóa học Ngày 35–36, Tài chính và ẩn dụ tâm lý (*"mất kết nối với mọi người quá :("*).
    + `buildMcuContextTag` (`[MCU_SCHEMATIC_RESULT]` `<= 1100` ký tự) đi qua Compound Context Cap `<= 4800`, `STEM_ELECTRONICS` (`temperature <= 0.3`), nhãn `TypingIndicator` `🔌 Hardware Lab • Đang dựng sơ đồ chân & nối dây...`; đăng ký Tier 1 (`LOCAL_MCU_PINOUT` / `local:mcu-pinout`, `score: 98`, `VERIFIED_HIGH`) trong `factVerificationService.ts`.
  - **Giao diện Ember Monochrome `DESIGN.md` (`components/McuSchematicCard.tsx`, `components/McuLabModal.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `App.tsx`):**
    + `McuSchematicCard` responsive Split Screen 1–4 tab với thanh tab `Sơ đồ SVG | Mermaid | Code mẫu`, nút `Sao chép` 1 chạm, chip lọc giao thức 0-token (`Tất cả`, `I2C`, `SPI`, `UART`, `PWM`, `ADC`, `Cảnh báo`), sơ đồ 2 dãy chân SVG, sơ đồ nối dây 2 khối SVG, sơ đồ khối SVG và dải cảnh báo an toàn phần cứng tương phản cao.
    + `McuLabModal` 3 tab cục bộ 0-token (`Pinout Bo mạch` + ô tìm nhanh chân, `Ghép nối Cảm biến` 5×8 tức thì, `Sơ đồ khối Mermaid` 4 preset + nhập nhanh `A -> B -> C`) + nút `Gửi sang J.A.R.V.I.S. viết code & giải thích ↗`, mở qua đúng 1 lệnh `🔌 Kho Pinout MCU & Sơ đồ Nối dây (Uno • ESP32 • STM32 • Mermaid)` (`act-mcu-lab`) trong `Cmd + K` (KHÔNG Footer).
  - **Kết quả Kiểm chứng Giai đoạn 3 — Ngày 39:** **202/202 test PASS (2020/2020 điểm)** (197 hồi quy Ngày 8–38 + 5 kịch bản Ngày 39), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), giữ nguyên **5 khóa `AsyncStorage`** bất biến và **0 endpoint mới trong `./api/`** (`5/12` Vercel slots), Header **`Online • v4.35`**.
- [x] **Ngày 40 — Live Code Sandbox (`stem/live-code-sandbox` — `Online • v4.36`, Giai đoạn 3: Phòng Lab STEM):**
  - **Động cơ Live Code Sandbox Kép & Lá chắn Bảo mật 2 Lớp (`services/liveCodeSandboxService.ts`):**
    + Thuần TypeScript chạy 100% cục bộ trên trình duyệt/WKWebView & tương thích Node.js (`LiveCodeSandboxAdapter` tiêm mock test offline): phân loại ngôn ngữ chạy được `classifyRunnableLanguage` (`python`, `javascript`, `html`, `css`, `svg`, trả `null` cho ngôn ngữ tĩnh như `bash`/`cpp`/`arduino`/`mermaid`/`json`/`ts`).
    + Kiểm duyệt tĩnh 2 lớp `validateSandboxCode` (`<= 24000` ký tự): nhánh Python ủy quyền trực tiếp cho `validatePythonCode` (Ngày 31); nhánh JS/Web chặn tuyệt đối `window.parent`/`top`/`frameElement`/`opener`, `document.cookie`/`localStorage`/`sessionStorage`/`indexedDB`/`caches`, `fetch`/`XMLHttpRequest`/`WebSocket`/`EventSource`/`sendBeacon`/`importScripts`, `window.open`/`location.*`, `<iframe`/`<object`/`<embed`/`<base`, `src="http(s)://..."`, `url(http(s)://...)`.
    + `buildSandboxIframeSrcDoc` nhúng CSP cứng `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;`, cầu nối telemetry `__TOMORROW_SB__` (WeakSet chống vòng tròn, khóa trần 80 dòng / 6000 ký tự log, escape sạch `</script>`), thực thi JS qua `<iframe sandbox="allow-scripts">` ẩn (tuyệt đối KHÔNG gắn `allow-same-origin`) kèm đồng hồ ngắt cứng `5000ms` (tối đa `10000ms`), LRU cache trên RAM `<= 20` lần chạy (TUYỆT ĐỐI không ghi vào `AsyncStorage` / `CHAT_SESSIONS_V2`) và `buildSandboxDebugPrompt` (`<= 1200` ký tự).
  - **Bộ định tuyến Lệnh Nhanh 0-Xung đột & Kiểm chứng Tier 1 (`services/liveCodeRouter.ts`, `services/aiService.ts`, `services/factVerificationService.ts`):**
    + `routeLiveCodeQuery` (`< 2ms`, 0-token) hỗ trợ `/js <code>`, `/run <lang> <code>` (hoặc fenced block) và `/sandbox` (mở trực tiếp `LiveCodeSandboxModal` ở mức 0-token); tường lửa chống kích hoạt nhầm trên câu đời thường (*"chạy deadline mệt quá"*, *"đi chạy bộ thử"*) & bảo vệ tuyệt đối lệnh Ngày 31–39.
    + Bơm `[LIVE_SANDBOX_RESULT: ...]` (`<= 1000` ký tự) đi qua Compound Context Cap `<= 4800`, đăng ký bằng chứng Tier 1 `LOCAL_CODE_SANDBOX` (`local:live-code-sandbox`, 98đ, `VERIFIED_HIGH`) vào `factVerificationService.ts`, giữ nguyên `SYSTEM_INSTRUCTION = 440` từ (`< 450`).
  - **Giao diện Ember Monochrome `DESIGN.md` (`components/InlineCodeRunner.tsx`, `components/LiveCodeSandboxModal.tsx`, `components/RichMarkdownView.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `App.tsx`):**
    + Nâng cấp Header `CodeBlockView` (bảo toàn 100% fix `v4.7.4`): chỉ hiện nút `▶ Chạy thử` (compact `▶ Chạy` / đang chạy `■ Dừng`) với ngôn ngữ chạy được; khay `InlineCodeRunner` ẩn mặc định, hỗ trợ trạng thái live Pyodide, Console Output cuộn dọc + Copy 1 chạm, KaTeX Pro (SymPy), Visual Preview `<iframe sandbox="allow-scripts">` 2 tab (`Xem trước | Console (N)`) 2 mức chiều cao (`220px`/`380px`), nút `Mở trong Lab ↗` và nút 1 chạm `✦ Nhờ J.A.R.V.I.S. sửa lỗi` khi chạy lỗi.
    + `LiveCodeSandboxModal` 3 tab 0-token (`Python Pyodide WASM` kèm `Giải phóng RAM WASM`, `JavaScript Sandbox`, `Web Preview HTML | CSS | JS` 3 mẫu nhanh mỗi tab, `Tab` = 2 dấu cách, `Cmd+Enter` chạy ngay, nút chuyển tiếp `✦ Gửi J.A.R.V.I.S. review / tối ưu ↗` / `✦ Sửa lỗi ↗`), mở qua đúng 1 lệnh `▶ Live Code Sandbox (Python / JS / HTML)` (`act-live-code-sandbox`) trong `Cmd + K` (KHÔNG Footer).
  - **Kết quả Kiểm chứng Giai đoạn 3 — Ngày 40:** **207/207 test PASS (2070/2070 điểm)** (202 hồi quy Ngày 8–39 + 5 kịch bản Ngày 40), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), giữ nguyên **5 khóa `AsyncStorage`** bất biến (0 lưu output sandbox) và **0 endpoint mới trong `./api/`** (`5/12` Vercel slots), Header **`Online • v4.36`**.

- [x] **Ngày 41 — Algorithm & Complexity Lab (`stem/algorithm-and-complexity-lab` — `Online • v4.37`, Giai đoạn 3: Phòng Lab STEM):**
  - **Động cơ Phân tích Big-O, Lưu đồ Mermaid/DS & Debug Trace Cục bộ (`services/algorithmLabService.ts`):**
    + Thuần TypeScript (`< 5ms`, 0-`eval`, 0 gói npm ngoài, 100% offline-safe): tiền xử lý giữ số dòng `stripCommentsAndStrings` lọc sạch comment & string literal cho Python/JS/TS/C/C++/Java (`<= 25000` ký tự); phân tích độ sâu vòng lặp tuyến tính & chia đôi/nhân đôi (`O(log n)`), hàm sort chuẩn (`O(n log n)`), đệ quy & Định lý Thợ (cảnh báo bùng nổ mũ `O(2^n)` không Memoization kèm gợi ý DP), không gian phụ `spaceAux`, `evaluateComplexityCurves` xuất đường cong tăng trưởng SVG.
    + Kho tra cứu 14 thuật toán/CTDL nền tảng (`ALGORITHM_CATALOG`), sinh lưu đồ Mermaid `flowchart TD` kèm tọa độ phân tầng SVG (`generateFlowchartMermaid`, escape sạch ký tự đặc biệt, `<= 26` nút) và trực quan hóa 7 cấu trúc dữ liệu (`buildDataStructureVisual`: `array`, `linked_list`, `stack`, `queue`, `bst`, `heap`, `graph`, `<= 15` nút).
    + Bộ Debug Trace từng dòng deterministic (`traceAlgorithmSteps`: `binary_search`, `bubble_sort`, `insertion_sort`, `quick_sort`, `bfs_graph`, `dijkstra`, trần cứng `<= 120` frames trên RAM) + `buildPyodideTraceWrapper` (`sys.settrace`, tối đa `80` bước, kiểm duyệt qua `validatePythonCode` Ngày 31).
  - **Bộ định tuyến 0-Xung đột & Kiểm chứng Tier 1 (`services/algorithmLabRouter.ts`, `services/aiService.ts`, `services/factVerificationService.ts`):**
    + `analyzeAlgorithmLabIntent` (`< 2ms`, 0-token) hỗ trợ `/bigo`, `/trace`, `/flow`, `/ds`, `/algo` (rỗng mở trực tiếp Modal 0-token) và câu hỏi NL độ tin cậy cao kèm khối code/thuật toán; tường lửa miễn nhiễm tuyệt đối tâm sự/STOP/PING/Tài chính và lệnh Ngày 31–40 (`/py`, `/plot`, `/chem`, `/bio`, `/ohm`, `/mcu`, `/js`, `/run`, `/sandbox`).
    + Đóng gói `[ALGORITHM_LAB_RESULT: ...]` (`<= 1100` ký tự) qua Compound Context Cap `<= 4800`, đăng ký nguồn Tier 1 `LOCAL_ALGO_LAB` (`local:algorithm-lab`, 98đ) vào `factVerificationService.ts`, và khóa chặt `serializeAlgorithmLabMeta` `<= 1200` byte trong `ChatMessage.algorithmLabMeta` (TUYỆT ĐỐI không lưu `frames[]` hay chuỗi SVG vào `CHAT_SESSIONS_V2`).
  - **Giao diện Ember Monochrome `DESIGN.md` (`components/AlgorithmLabCard.tsx`, `components/AlgorithmLabModal.tsx`, `components/ChatBubble.tsx`, `components/RichMarkdownView.tsx`, `components/CommandPalette.tsx`, `App.tsx`):**
    + `AlgorithmLabCard` đáp ứng Split Screen 1–4 tab với 3 chế độ (Big-O HUD KaTeX + SVG Growth Curve + Hotspots; Interactive Debug Trace Stepper Play/Pause/Step/Speed + Highlight dòng + Watch Variables + Array Bars / Graph SVG + Call Stack; DS & Flowchart SVG/Mermaid + Copy 1 chạm) + nút `Mở trong Algorithm Lab` & `▶ Chạy trong Sandbox`.
    + Nút nhỏ đơn sắc `O(n)` trên thanh tiêu đề `CodeBlockView` (`python`/`js`/`ts`/`cpp`/`c`/`java`) mở ngay `AlgorithmLabModal` 0-token; thêm đúng 1 lệnh `⚡ Algorithm & Complexity Lab (Big-O • Trace • DS)` (`act-algorithm-lab`) trong `Cmd + K` (KHÔNG Footer).
  - **Kết quả Kiểm chứng Giai đoạn 3 — Ngày 41:** **212/212 test PASS (2120/2120 điểm)** (207 hồi quy Ngày 8–40 + 5 kịch bản Ngày 41), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), giữ nguyên **5 khóa `AsyncStorage`** bất biến và **0 endpoint mới trong `./api/`** (`5/12` Vercel slots), Header **`Online • v4.37`**.

- [x] **Ngày 42 — GitHub Repo & Multi-File Context Reader (`stem/github-repo-context-reader` — `Online • v4.38`, Giai đoạn 3: Phòng Lab STEM):**
  - **Lõi đọc GitHub Repo 0 tốn slot Vercel (`api/_lib/githubReader.js`, `api/_lib/security.js`, `/api/proxy?action=github` & `action=github_file`):**
    + Mở rộng nhóm `code` trong `ALLOWED_PROXY_DOMAINS` (`api.github.com`, `raw.githubusercontent.com`, `github.com`), giữ nguyên rào chắn SSRF tuyệt đối.
    + `parseGitHubRepoUrl` hỗ trợ root repo, `.git`, `/tree/<branch>[/<subPath>]`, `/blob/<branch>/<filePath>` và shorthand `owner/repo` (chỉ khi `allowShorthand=true`), loại sạch `/issues`, `/pull`, `/discussions`, `/releases`, `/actions`, `/wiki`, `/commits`, `/compare`, chặn Path Traversal (`..`, `%2e`, `\0`) & IP nội bộ.
    + `fetchGitHubRepoSnapshot` đọc metadata + cây thư mục đệ quy (`<= 500` đường dẫn sạch, lọc `node_modules/`, `dist/`, lockfiles, binary, `.env`) và tải nội dung song song `4` luồng qua `raw.githubusercontent.com` (`0` tốn hạn mức REST API, trần `<= 16000c/file`, `<= 120000c` tổng, `<= 7000ms`), kèm `raw-fallback` tự động khi gặp 403/429 rate-limit.
  - **Lõi Nạp Đa File/Thư mục Cục bộ, Tường lửa Bí mật & BM25 + 1-Hop Dependency (`services/repoContextService.ts`, `services/repoContextRouter.ts`, `services/aiService.ts`, `services/webSearchService.ts`):**
    + Tường lửa `isSensitiveSecretFile` chặn 100% `.env*`, `*.pem`, `*.key`, `id_rsa`, `credentials.json`, `training_results.json` (0 byte vào RAM); `scrubInlineSecrets` ẩn mọi khóa `sk-...`, `AIza...`, `ghp_...`, `AKIA...`, Private Key thành `[REDACTED_SECRET]`.
    + `ingestLocalCodeFiles` hỗ trợ `25+` định dạng mã nguồn, duyệt thư mục lồng nhau `webkitGetAsEntry()` (độ sâu tối đa 5, bỏ qua `node_modules/.git/dist` trước khi đọc byte), kho RAM LRU `sessionRepoStore` (`<= 12` phiên, TUYỆT ĐỐI không ghi raw code vào `CHAT_SESSIONS_V2`).
    + `selectRelevantRepoContext` kết hợp 4 tín hiệu (nhắc đích danh file `+100`, BM25 + tách camelCase/snake_case/tiếng Việt, 1-Hop Dependency Boost `+35%` theo đồ thị `imports`, Architecture Anchor) đóng gói `[REPO_CONTEXT: ...]` (`<= 14000` ký tự), khóa `JARVIS_LAB` (`dynamicMaxTokens=2000`, `temperature<=0.25`), định tuyến `GITHUB_REPO_READER` ưu tiên cao hơn Day 20 `r.jina.ai` và không kích hoạt nhầm Day 19 Web Researcher, bảo toàn tường lửa tâm sự `isCasualEmotionalChitChat` và 0 xung đột lệnh STEM/Finance.
  - **Giao diện Ember Monochrome `DESIGN.md` (`components/RepoContextCard.tsx`, `components/RepoContextModal.tsx`, `components/PromptBox.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `storage/chatStorage.ts`, `App.tsx`):**
    + Bật `multiple` trên bộ chọn tệp sẵn có `+ → 📎 Tệp` (không thêm nút mới trên `PromptBox`), nâng cấp `DragOverlay` hỗ trợ ảnh/PDF/nhiều file & thư mục code, chip dự án cục bộ ẩn khi không dùng, thẻ `RepoContextCard` thu gọn cây thư mục + 3 nút hành động (`✦ Tóm tắt kiến trúc`, `✦ Soi bug & bảo mật`, `Trình duyệt file`) lưu metadata gọn `repoSummaryCard <= 1.5KB`.
    + Modal 2 tab 0-token `RepoContextModal` (GitHub Repo & Dự án Cục bộ) mở qua đúng 1 lệnh `📂 Đọc Repo GitHub / Nhiều file Code (Project Context)` (`act-repo-context`) trong `Cmd + K` (KHÔNG Footer).
  - **Kết quả Kiểm chứng Giai đoạn 3 — Ngày 42:** **217/217 test PASS (2170/2170 điểm)** (212 hồi quy Ngày 8–41 + 5 kịch bản Ngày 42), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), giữ nguyên **5 khóa `AsyncStorage`** bất biến (0 lưu raw code vào `CHAT_SESSIONS_V2`) và **0 endpoint mới trong `./api/`** (`5/12` Vercel slots), Header **`Online • v4.38`**.

- [x] **Ngày 43 — ArXiv & Semantic Scholar Hybrid Academic RAG (`stem/arxiv-semantic-scholar-rag` — `Online • v4.39`, Giai đoạn 3: Phòng Lab STEM):**
  - **Cầu nối Proxy ArXiv + Semantic Scholar 0 tốn slot Vercel (`api/_lib/paperProxy.js`, `api/_lib/security.js`, `/api/proxy?action=paper`):**
    + Bổ sung `arxiv.org` cạnh `export.arxiv.org` & `api.semanticscholar.org` trong `ALLOWED_PROXY_DOMAINS.science` (giữ nguyên SSRF guard).
    + Nhánh `action === 'paper'` trên `./api/proxy.js` với bộ đệm `CACHE_PROFILES.SCIENCE_STATIC` (`s-maxage=1800, stale-while-revalidate=3600`), `User-Agent: Tomorrow-Academic-RAG/4.39`, timeout cứng `4500ms`/nguồn, gọi song song `Promise.allSettled` ArXiv Atom API + Semantic Scholar Graph API (`mode=search` & `mode=detail`), xử lý `429`/timeout cực êm (trả kết quả ArXiv kèm `s2Status: 'rate_limited' | 'timeout'`, không bao giờ 500), giới hạn tối đa 8 bài và cắt abstract `<= 2200` ký tự.
  - **Lõi Xử lý Học thuật Thuần TypeScript (`services/arxivSemanticScholarService.ts`, 0 gói npm ngoài):**
    + `extractAcademicIdentifiers`: nhận diện `arXiv:1706.03762`, `2303.08774v2`, `hep-th/9901001`, URL `arxiv.org/abs|pdf`, URL `semanticscholar.org/paper/.../<40-hex>`, và `DOI` (`10.xxxx/...`), tách `baseArxivId` chuẩn hóa link chính tắc `absUrl`/`pdfUrl`.
    + `normalizeAcademicQuery`: từ điển ~50 cụm từ nghiên cứu Việt → Anh (`cơ chế chú ý` → `attention mechanism`, `mô hình ngôn ngữ lớn` → `large language model`...) kèm gợi ý danh mục ArXiv.
    + `parseArxivAtomXml`, `normalizeS2Paper`, `mergeAndRankPapers`: phân tích Atom XML thuần TS giải mã thực thể `&amp;`/`&lt;`, khử trùng lặp chéo nguồn theo `baseArxivId` / `DOI` / tương đồng tiêu đề `>= 0.88`, xếp hạng theo `relevance`/`recent`/`citations`, bộ đệm RAM LRU (`40` truy vấn, TTL `20 phút`).
    + `formatPaperCitation`: xuất trích dẫn học thuật 0-token đủ 3 chuẩn `BibTeX` / `APA 7th` / `IEEE`.
  - **Bộ Định tuyến Chống Xung Đột & Kiểm chứng (`services/paperRagRouter.ts`, `services/aiService.ts`, `services/factVerificationService.ts`):**
    + `analyzePaperRagIntent` (`< 2ms`, 0-token): hỗ trợ `/arxiv`, `/paper`, `/s2`, `/scholar`, `/cite`, dán trực tiếp URL/ID ArXiv/S2, và ngôn ngữ tự nhiên tiếng Việt; tường lửa miễn nhiễm 100% với `COMPANION_MIRROR`/`STOP_SIGNAL`, PubMed/NCBI/DNA (Ngày 37), GitHub Repo (Ngày 42), Plotter/Chem/Mol/Elec/MCU/Finance (Ngày 22–41), và ẩn dụ/báo lá cải.
    + Fast-path 0-token cho `/cite`; `PaperRagCompactMeta <= 1400B`, `[ACADEMIC_PAPER_RAG_CONTEXT] <= 1250c` đi qua Compound Context Cap `<= 4800c`, chống ảo giác học thuật & đăng ký nguồn ArXiv đạt Tier 1 (`VERIFIED_HIGH`) trong `factVerificationService` (0 thêm từ vào `SYSTEM_INSTRUCTION = 440` từ `< 450`).
  - **Giao diện Ember Monochrome `DESIGN.md` (`components/PaperEvidenceCard.tsx`, `components/PaperExplorerModal.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `storage/chatStorage.ts`, `App.tsx`):**
    + Thẻ `PaperEvidenceCard`: tối đa 3 bài kèm `TLDR`, mở/đóng `Abstract` 0-token từ RAM cache/proxy, chọn copy 1 chạm `BibTeX | APA | IEEE`, mở `ArXiv ↗` / `PDF ↗` / `S2 ↗` / `DOI ↗`, nút nối tiếp `✦ Giải thích sâu paper này`, ghi chú mảnh khi S2 tạm bận, responsive 2–4 tab Split Screen.
    + Modal 2 tab 0-token `PaperExplorerModal` (Tìm kiếm ArXiv + S2 & Tra ID/DOI + Top References/Citations + Trích dẫn nhanh) mở qua đúng 1 lệnh `📚 Tra cứu Paper ArXiv & Semantic Scholar (0-token)` (`act-paper-explorer`) trong `Cmd + K` (KHÔNG Footer).
  - **Kết quả Kiểm chứng Giai đoạn 3 — Ngày 43:** **222/222 test PASS (2220/2220 điểm)** (217 hồi quy Ngày 8–42 + 5 kịch bản Ngày 43), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), giữ nguyên **5 khóa `AsyncStorage`** bất biến và **0 endpoint mới trong `./api/`** (`5/12` Vercel slots), Header **`Online • v4.39`**.

- [x] **Ngày 44 — Sổ tay Công thức STEM Ngoại tuyến & Flashcards SM-2 (`stem/formula-cheatsheet-and-flashcards` — `Online • v4.40`, Giai đoạn 3: Phòng Lab STEM):**
  - **Lõi Sổ tay Công thức STEM Ngoại tuyến & Động cơ SM-2 (`services/labFormulaNotebookService.ts`, `services/memoryVaultService.ts`, `services/backupService.ts`):**
    + Kho Cheatsheet Cốt lõi Ngoại tuyến `BUILTIN_STEM_CHEATSHEET`: đúng **30 công thức chuẩn xác** (5 công thức/môn × 6 chuyên mục: `physics_mech`, `chemistry`, `biology`, `electronics`, `code_algo`, `math_general`), render sắc nét bằng KaTeX Pro & `\ce{...}` (Ngày 32, 0 gói npm ngoài).
    + Thuật toán Spaced Repetition `reviewFlashcardSM2` thuần cục bộ (`again` 10 phút / `hard` / `good` / `easy`, sàn `easeFactor >= 1.3`), tìm kiếm tiếng Việt không dấu `< 2ms` (`searchLabCheatsheet`), hàng đợi thẻ đến hạn ưu tiên thẻ cá nhân quá hạn (`getDueFlashcards`), khử trùng lặp theo `normalizeFormulaFingerprint` & trần `<= 150` mục cá nhân bảo toàn mục ghim (`upsertLabFormulaEntry`).
    + Bộ trích xuất tự động `extractSaveableFormulaFromMessage` (ưu tiên Pyodide / Chemistry / Electronics / Algorithm / ArXiv / `$$...$$` / `\ce{...}` / code ngắn `<= 16` dòng) & xuất Markdown/LaTeX 0-token (`exportLabCheatsheetMarkdown`).
    + Lưu bền vững `labFormulaVault` trong `USER_MEMORY_PROFILE_V1` (giữ nguyên **5 khóa `AsyncStorage`** bất biến, cách ly 100% khỏi `buildMemoryContextSlice` — 0 token bơm vào chat thường, tự động sao lưu & gộp `MERGE`/`REPLACE` trong `services/backupService.ts`).
  - **Bộ Định tuyến 0-Token & Chống Xung Đột (`services/labNotebookRouter.ts`, `services/aiService.ts`, `storage/chatStorage.ts`):**
    + Hỗ trợ 0-token `< 20ms` cho `/cheatsheet [môn|từ khóa]`, `/formula <từ khóa>`, `/saveformula <tiêu đề> :: <công thức> [:: ghi chú]`, `/flashcards [môn]`, `/quizme [môn]` và NL rõ ràng; nhánh AI tạo bộ Flashcards (`[LAB_FLASHCARD_CONTEXT]` `<= 900c` qua Compound Cap `<= 4800c`); tường lửa Zero-Collision tuyệt đối với tâm sự/STOP/Finance/STEM Ngày 22–43.
    + Metadata siêu gọn `LabNotebookCompactMeta <= 1200B` trong `ChatMessage`.
  - **Giao diện Ember Monochrome `DESIGN.md` (`components/MathFormulaView.tsx`, `components/LabCheatsheetCard.tsx`, `components/LabFormulaNotebookModal.tsx`, `components/ChatBubble.tsx`, `components/CommandPalette.tsx`, `App.tsx`):**
    + Nút `Lưu Lab` (→ `✓ Đã lưu`) kín đáo cạnh nút `TeX` trên `<MathFormulaView displayMode />` và nút `+ Sổ tay Lab` 1 chạm trên 5 thẻ STEM (`PyodideResultCard`, `ChemistryResultCard`, `ElectronicsCalcCard`, `AlgorithmLabCard`, `PaperEvidenceCard`), tuyệt đối không hiện trên chat đời thường.
    + Thẻ `LabCheatsheetCard` responsive 2–4 tab Split Screen (lật giải thích, Copy TeX, lật/chấm nhanh Flashcards SM-2) & Modal 3 tab 0-token `LabFormulaNotebookModal` (Cheatsheet 6 môn + Xuất Markdown, Ôn Flashcards SM-2 phím tắt `Space` / `1–4`, Thêm nhanh có xem trước KaTeX thời gian thực) mở qua đúng 1 lệnh `🗂️ Sổ tay Công thức STEM & Ôn Flashcards (Ngoại tuyến • 0-token)` (`act-lab-formula-notebook`) trong `Cmd + K` (KHÔNG Footer).
  - **Kết quả Kiểm chứng Giai đoạn 3 — Ngày 44:** **227/227 test PASS (2270/2270 điểm)** (222 hồi quy Ngày 8–43 + 5 kịch bản Ngày 44), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), giữ nguyên **5 khóa `AsyncStorage`** bất biến và **0 endpoint mới trong `./api/`** (`5/12` Vercel slots), Header **`Online • v4.40`**.

- [x] **Ngày 45 — CHỐT HOÀN THÀNH 100% GIAI ĐOẠN 3: PHÒNG LAB STEM 6 MÔN & TỐI ƯU HÓA RAM PYODIDE WASM (`milestone/phase3-stem-lab-audit` — `Online • v4.41`):**
  - **Danh mục Đầy đủ Mô-đun Cốt lõi Giai đoạn 3 (Ngày 31 – Ngày 45: `v4.27` → `v4.41`):**
    + `services/pyodideRuntimeService.ts` (v2 RAM-optimized): Single-Worker Serial Queue (`enqueueExecution` + `AbortSignal`), cô lập `exec_ns` + `exec_ns.clear()`, dọn đệm `sympy.core.cache.clear_cache()` + `gc.collect()` định kỳ (`gcEveryNRuns: 3`), cắt trần stdout `16_000` ký tự chống tràn RAM, Auto-Idle Watchdog (`300s`), Tab-Visibility Sleep (`120s`), và tự tái chế Worker sạch giữa lượt (`maxRunsBeforeRecycle: 25`, `softHeapLimitMb: 280 MB`) không gián đoạn kết quả.
    + `services/stemComputeBridge.ts`, `services/mathLatexService.ts` (KaTeX Pro & `\ce`/`\pu`), `services/physicsMechanicsService.ts` & `services/physicsPlotterService.ts` (Vật lý/Cơ học & Đồ thị SVG), `services/chemistryEngineService.ts` & `services/periodicTableService.ts` & `services/moleculeStructureService.ts` (Hóa học, PubChem, 118 Nguyên tố & Phân tử 2D/3D), `services/biologyRagService.ts` (PubMed/NCBI RAG & DNA/RNA/Hardy-Weinberg), `services/electronicsCalculatorService.ts` (Tính mạch Ohm/LED/RC/RLC/E24), `services/mcuPinoutService.ts` (Kho 5 Bo mạch MCU & Auto-Wiring 3.3V/5V), `services/liveCodeSandboxService.ts` (Live Code Sandbox kép Pyodide + Isolated Iframe CSP), `services/algorithmLabService.ts` (Big-O, Mermaid/DS & Debug Trace), `services/repoContextService.ts` (GitHub Repo & Multi-file Context Reader), `services/arxivSemanticScholarService.ts` (ArXiv & Semantic Scholar Hybrid Academic RAG), `services/labFormulaNotebookService.ts` (Sổ tay 30 Công thức STEM Ngoại tuyến & SM-2 Flashcards), và `services/phase3AuditService.ts` (Động cơ Kiểm toán 4 Trụ cột / 12 Hạng mục `< 20ms`, 0-token).
  - **Gia cố 4 Điểm Giao cắt GĐ 1–3:**
    + Ma trận Phân tuyến 4 tầng không xung đột `resolveCrossPhasePrimaryRoute` (GĐ 1 Tâm lý/Buồn ẩn → Lệnh Slash tường minh → URL chuyên ngành → NL Tài chính ↔ 6 Môn STEM).
    + Tổng quát hóa Trần Ngữ cảnh `composeBoundedSystemContext` (`<= 4800` ký tự, bảo vệ toàn bộ `CRITICAL_LOCAL_COMPUTE` GĐ 2 & GĐ 3).
    + Kiểm soát Bảo mật PII toàn diện (`maskOutboundPathQuery` trong `edgeProxyService.ts`, che secret trong `buildSandboxDebugPrompt`, bảo toàn `ESP32`/`10kΩ`/`\ce{H2SO4}`/`2303.08774`/`15.000.000đ`) & chống phình `AsyncStorage` (0 `srcDoc`/raw logs, `labFormulaVault` 0-token cách ly).
    + Phủ kín Tier 1 Kiểm chứng Số liệu (`factVerificationService.ts`) cho cả 6 môn STEM, nâng `semanticscholar.org`/`api.semanticscholar.org` lên Tier 1 và bổ sung nhận diện lệch số STEM (`pH`, `f_c`, `GC%`, `tầm xa`, `molar_mass`).
  - **Giao diện Ember Monochrome `DESIGN.md`:** `components/Phase3AuditModal.tsx` (KPI 4 ô, điều khiển RAM Pyodide GC mềm & Giải phóng RAM 0 MB tại chỗ, lưới 6 môn STEM, 12 kiểm toán định lượng, xuất `.json` sạch PII, mở nhanh `BackupRestoreModal`) + nâng cấp dòng telemetry RAM & nút `GC mềm` trong `PyodideLabModal.tsx` + 1 lệnh duy nhất `act-phase3-audit` trong `Cmd + K` (KHÔNG Footer).
  - **Đường cơ sở Sẵn sàng Giai đoạn 4 (Thị giác Máy tính: Vision Lab + Camera Bảo mật 0-Cloud Video Call — từ Ngày 46):**
    + **237/237 test PASS (2370/2370 điểm)** (227 hồi quy Ngày 8–44 + 10 test E2E Ngày 45).
    + `SYSTEM_INSTRUCTION = 440` từ (`< 450`), **Compound Context Cap `<= 4800`** ký tự.
    + Đúng **5 khóa `AsyncStorage`** bất biến, **5/12 Vercel Serverless Functions** (`0` endpoint mới toàn GĐ 3), khóa cứng giao diện **Ember Monochrome `DESIGN.md`**, Header **`Online • v4.41`**.

### GIAI ĐOẠN 3: VOICE HUD & VOICEPRINT AUDIO INTERFACE (NGÀY 31 – 45)
- [ ] **Realtime Waveform Visualizer:** Hiển thị HUD sóng âm dạng Jarvis động trên Header/Footer khi kích hoạt Micro.
- [ ] **Audio Streaming & Whisper/Gemini Audio:** Chuyển đổi giọng nói thành văn bản cực nhanh (Sub-500ms latency).
- [ ] **Voiceprint Verification:** Nhận diện và xác thực giọng nói của chủ nhân để mở khóa các lệnh hệ thống nhạy cảm.
- [ ] **Text-To-Speech (TTS) Tự nhiên:** Tích hợp giọng đọc AI tiếng Việt tự nhiên, ngắt nghỉ đúng ngữ điệu.

---

### GIAI ĐOẠN 4: THỊ GIÁC MÁY TÍNH — VISION LAB & CAMERA BẢO MẬT 0-CLOUD (NGÀY 46 – 60)
- [x] **Ngày 46 (`vision/smart-homework-and-diagram-ocr` — `Online • v4.42`): Mở màn Giai đoạn 4 — Smart Homework & Diagram OCR Cục bộ:**
  - `services/visionClassifierService.ts`: Bộ phân loại ảnh 6 nhóm cục bộ `< 10ms` (0-token): `HOMEWORK_MATH_STEM`, `CODE_ERROR_SCREENSHOT`, `DATA_TABLE_DOCUMENT`, `CHART_DIAGRAM_GRAPH`, `HANDWRITTEN_NOTE`, `GENERAL_PHOTO`; đo `VisualHeuristics` trên Canvas `<= 160x160`, tự bật `shouldInvertForOcr` cho IDE/Terminal nền tối; ánh xạ `suggestedSubDomain` cho `personaRouter.ts`; chính sách định tuyến tiết kiệm token có rào chắn độ chính xác (`TEXT_FIRST_TOKEN_SAVER` chỉ kích hoạt khi sạch chữ `conf >= 72%`, `>= 60` ký tự và không có hình vẽ/đồ thị; còn biểu đồ/sơ đồ/viết tay/OCR mờ khóa cứng `HYBRID_OCR_PLUS_VISION`).
  - `services/tesseractOcrService.ts`: Động cơ Tesseract.js v5 nạp lười qua CDN (0 gói npm mới trong `package.json`), kiến trúc Singleton 1-Worker FIFO dùng chung cho cả 4 tab Split Screen, Auto-Idle RAM Reclaim (`180s` hiển thị / `90s` ẩn tab về `0 MB`), tái chế sau `20` lượt, timeout cứng `15s`, hỗ trợ `AbortSignal`, tiền xử lý Canvas (xám, đảo màu nền tối, kéo tương phản, scale `1200..2200px`), fallback `vie+eng` → `eng` và degradation êm về `VISION_ONLY_FALLBACK`, kèm `setOcrRuntimeAdapterForTest` chạy 100% offline trên Node.
  - `services/visionOcrRouter.ts` + `services/aiService.ts` + `services/quotaShield.ts` + `services/piiMaskerService.ts`: Lệnh 0-token `/ocr` (`/ocr`, `/ocr vi`, `/ocr en`, `/ocr raw`), miễn nhiễm 0ms với mọi tin nhắn không có ảnh, bắt buộc lọc PII qua `maskSensitiveData` trước khi đóng gói `[VISION_OCR_PREEXTRACT]` (`<= 1600c` trong Compound Cap `<= 4800c`), ghi nhận `visionTokensSavedToday` vào `TOMORROW_QUOTA_STATS_V1` (0 khóa `AsyncStorage` mới), lưu `visionOcrMeta <= 1200B` (0 base64 trùng lặp).
  - Giao diện Ember Monochrome `DESIGN.md`: chip chọn chế độ OCR gọn chỉ hiện khi đang đính ảnh trong `components/PromptBox.tsx`, thẻ thu gọn `components/VisionOcrCard.tsx` (Sao chép OCR, Gửi lại kèm ảnh gốc, Đẩy sang Lab/Sandbox ↗) gắn trên `components/ChatBubble.tsx`, và Modal `components/VisionOcrStudioModal.tsx` (dán `Cmd+V`/kéo-thả cục bộ, chỉnh sửa văn bản OCR, giải phóng RAM Worker `0 MB`) mở qua đúng 1 lệnh `act-vision-ocr-studio` trong `Cmd + K` (KHÔNG Footer).
  - Kiểm chứng: **244/244 test PASS (2440/2440)** (237 hồi quy Ngày 8–45 + 7 test Ngày 46), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), đúng **5 khóa `AsyncStorage`**, **0 gói npm mới**, **0 endpoint mới trong `./api/`**, Header **`Online • v4.42`**.
- [x] **Ngày 47 (`vision/circuit-and-chart-inspector` — `Online • v4.43`): Chế độ Soi Ảnh Chuyên ngành — Circuit Breadboard, Biểu đồ Kỹ thuật & Sơ đồ Cơ học:**
  - `services/visionInspectorService.ts`: Động cơ tiền soi ảnh chuyên ngành 100% cục bộ (`< 15ms`, 0 token AI, fallback an toàn trên Node): đo độ nét `sharpnessScore` (Laplacian/Sobel nhẹ trên canvas `<= 192×192`, phát hiện `isBlurry < 28`, chói/tối thông minh miễn trừ dark-mode UI), quét tín hiệu màu jumper/lưới breadboard, cụm nến xanh/đỏ & khung chỉ báo phụ, mật độ nét vẽ & hệ trục tọa độ; bắt buộc che PII qua `piiMaskerService` (Ngày 29) trước khi trích xuất linh kiện + 7 điểm `CIRCUIT_SAFETY_CHECKLIST`, `detectedTicker`/`detectedTimeframe`/`detectedIndicators`/mốc giá, hoặc đại lượng cơ học & `diagramTypeHint`; bộ `normalizeRoiRect` & `cropImageRegionToDataUrl` (cạnh tối đa 1024px, JPEG 0.86), đóng gói `[VISION_INSPECTOR_PRECHECK]` (`<= 950c`), `parseInspectorFindingsFromReply` (tối đa 6 mục `CRITICAL`/`WARNING`/`INFO`), và `sanitizeInspectorMetadataForStorage` (`<= 1400B`, 0 base64).
  - `services/visionInspectorRouter.ts` + `services/aiService.ts` + `services/factVerificationService.ts`: Bộ định tuyến `< 2ms` (0 token) có tường lửa loại trừ tuyệt đối (không ảnh, `COMPANION_MIRROR`, `STOP_SIGNAL`, `PING`, ẩn dụ tâm sự) và bảo toàn 100% `TEXT_FIRST_TOKEN_SAVER` Ngày 46 cho ảnh Code/Bảng rõ nét (`OCR >= 72%`). Khi kích hoạt, khóa cứng `HYBRID_OCR_PLUS_VISION` (luôn giữ ảnh gốc hoặc ROI crop), hiển thị trạng thái chuyên ngành trên `TypingIndicator`, nạp đúng `expertDomain` (`STEM_ELECTRONICS` / `FINANCE_QUANT` / `STEM_PHYSICS_MECHANICS`), `temperature <= 0.25`, `maxTokens = 2000`, đi qua Compound Context Cap `<= 4800c`, và bổ sung cờ cảnh báo `VISION_LOW_CLARITY_WARNING` trong `factVerificationService.ts` khi ảnh mờ/lóa.
  - Giao diện Ember Monochrome `DESIGN.md`: thẻ `components/VisionInspectorCard.tsx` gắn gọn vào `components/ChatBubble.tsx` (dải tín hiệu monospace, phát hiện phân cấp `●`/`◐`/`○`, liên thông 1 chạm sang `ElectronicsLabModal` Ngày 38 / `McuLabModal` Ngày 39 / `MarketChartCard` Ngày 24 / `RedTeamModal` Ngày 28 / `PhysicsLabModal` & `PhysicsPlotStudioModal` Ngày 33–34); Studio `components/VisionInspectorModal.tsx` (chọn 4 chế độ, kéo chuột khoanh vùng ROI 0-token, dán `Cmd+V`/kéo-thả, tiền quét cục bộ & 3 preset câu hỏi) mở qua lệnh `act-vision-inspector` trong `Cmd + K` (KHÔNG Footer); chip chế độ soi (`Tự động | Soi Mạch | Soi Biểu đồ | Soi Cơ học`) & nút `Khoanh vùng` chỉ hiện trên thẻ preview ảnh của `components/PromptBox.tsx`.
  - Kiểm chứng: **250/250 test PASS (2500/2500)** (244 hồi quy Ngày 8–46 + 6 test Ngày 47), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), đúng **5 khóa `AsyncStorage`**, **0 gói npm mới**, **0 endpoint mới trong `./api/`**, Header **`Online • v4.43`**.
- [x] **Ngày 48 (`vision/screen-copilot-capture` — `Online • v4.44`): Screen Co-Pilot Capture — Chụp Cửa sổ RAM Cục bộ, 4 Workspace & Che Vùng Nhạy cảm:**
  - `services/screenCopilotService.ts`: Động cơ chụp cửa sổ thuần TypeScript (0 gói npm ngoài, fallback sạch trên Node): `detectScreenCaptureCapability` phân biệt trình duyệt hỗ trợ `getDisplayMedia` vs macOS WKWebView (`CLIPBOARD_FALLBACK`), Singleton `ScreenCopilotSessionController` giữ tối đa 1 `MediaStream` trên RAM toàn app (`captureOneShot` luôn gọi `track.stop()` trong `finally` `< 150ms`, `startPinnedWindow` / `snapFromPinnedWindow` / `stopPinnedWindow` gắn `track.onended` + Auto-Idle Watchdog 10 phút + dọn trên `beforeunload`, `importFromClipboardBlob` / `importFromDataUrl`); phân loại 4 không gian làm việc `detectWorkspaceAppContext` (`IDE_CODE`, `EDA_CAD_CIRCUIT`, `SPREADSHEET_FINANCE`, `LECTURE_SLIDE_DOC`, `GENERAL_WINDOW`); lá chắn chống lộ secret/PII `scanTextForSecretLeaks` (OpenAI/Gemini/GitHub/Bearer/`.env` + `piiMaskerService`); `sanitizeNormalizedBox` kẹp `[0, 1]`, `renderProcessedScreenFrame` phủ `#121212 REDACTED` vĩnh viễn ở cấp pixel trước khi cắt ROI (`<= 1600px`), và `computeFrameDeltaScore` trên vector 64 ô grayscale 8×8 (`< 2%` báo khung hình chưa đổi).
  - `services/screenCopilotRouter.ts` + `services/aiService.ts` + `storage/chatStorage.ts`: Bộ định tuyến 0-xung đột `< 2ms` (`detectScreenCopilotIntent`: `/screen`, `/copilot`, `/capture` & NL chụp màn hình → `OPEN_CAPTURE_MODAL` 0-token; miễn nhiễm 100% với `COMPANION_MIRROR`/`MASKED_SADNESS`/`STOP_SIGNAL`/`PING` và mọi lệnh chuyên ngành GĐ 1–3 & Ngày 46–47); cầu nối tự động với Vision OCR Ngày 46 (`shouldInvertForOcr` cho IDE nền tối) và Vision Inspector Ngày 47 (`EDA_CAD_CIRCUIT` / biểu đồ khóa `HYBRID_OCR_PLUS_VISION`, cho phép `TEXT_FIRST_TOKEN_SAVER` tiết kiệm ~600–950 token ở `IDE_CODE` chữ rõ nét); `[SCREEN_COPILOT_CONTEXT] <= 950c` qua Compound Context Cap `<= 4800c`, `ScreenCopilotCompactMeta <= 1200B` (0 base64), và `sanitizeSessionsForStorage` lược bỏ 100% ảnh chụp thô Screen Co-Pilot trước khi lưu `CHAT_SESSIONS_V2`.
  - Giao diện Ember Monochrome `DESIGN.md`: `components/ScreenCopilotModal.tsx` mở qua đúng 1 lệnh `act-screen-copilot` trong `Cmd + K` (KHÔNG Footer, KHÔNG thêm nút lên Header / Welcome Screen / PromptBox rỗng), thanh trạng thái `● RAM cục bộ • 0% ghi nền • Không lưu ảnh thô`, 1-Shot / Ghim cửa sổ / `■ Ngắt chia sẻ ngay` / Clipboard Fallback (`Cmd+Ctrl+Shift+4` → `Cmd+V`), 2 công cụ Canvas đơn sắc (`✂️ Khoanh vùng ROI` & `⬛ Che vùng nhạy cảm`), cảnh báo lộ `.env`/Key/PII, chọn workspace & chế độ gửi, chuyển tiếp 1 chạm sang `VisionInspectorModal` Ngày 47; thẻ gọn `components/ScreenCopilotCard.tsx` gắn vào `components/ChatBubble.tsx` (`↻ Chụp lại bước tiếp theo` & chip hành động theo workspace).
  - Kiểm chứng: **256/256 test PASS (2560/2560)** (250 hồi quy Ngày 8–47 + 6 test Ngày 48), `SYSTEM_INSTRUCTION = 440` từ (`< 450`), đúng **5 khóa `AsyncStorage`**, **0 gói npm mới**, **0 endpoint mới trong `./api/`**, `./macos/TomorrowApp.swift` nguyên vẹn, Header **`Online • v4.44`**.
- [x] **Ngày 49 (`vision/zero-trust-camera-sandbox` — `Online • v4.45`): Zero-Trust Local Camera Sandbox — RAM Cục bộ 100%, Công tắc Ngắt Vật lý 1 Chạm & Tường lửa 0% Cloud:**
  - `services/cameraSandboxService.ts`: Chính sách bảo mật bất biến `CAMERA_ZERO_TRUST_POLICY` (`allowRawVideoUpload: false`, `allowFrameDiskPersistence: false`, `allowSilentAutoStart: false`, `requireExplicitUserGesture: true`, `audioEnabled: false`, `maxConcurrentStreams: 1`, `hiddenTabAutoKillMs: 15s`, `idleAutoKillMs: 5m`); `detectCameraCapability` thăm dò WebRTC/WKWebView/WebGL2/WASM (sẵn sàng hạ tầng MediaPipe Ngày 50); tường lửa chống rò rỉ `assertZeroCloudCameraPayload` quét đệ quy chặn 100% `data:image/`, `data:video/`, `blob:`, base64 `>= 256` ký tự, `MediaStream`/`ImageData`/`Uint8ClampedArray`/`ArrayBuffer`/`Blob`/`HTMLCanvasElement`/`HTMLVideoElement` và tự kiểm thử `runZeroCloudSelfTest()`; động cơ `analyzeLocalFrameMetrics` trên vùng đệm 64×36 `Uint8Array` (`~2.25 KB` RAM, tái sử dụng tại chỗ, xóa về `0` khi đóng màn trập/ngắt cứng); Singleton `CameraSandboxController` (tiêm mock `CameraSandboxAdapter` test 100% offline trên Node) với `startCamera({ userInitiated: true })`, `pauseShutter()`/`resumeShutter()`, công tắc ngắt cứng đồng bộ `killCamera(reason)` gọi `track.stop()` + xóa canvas/RAM/timer, đồng hồ bảo vệ ẩn tab 15s / nhàn rỗi 5 phút / OS `track.onended` / `pagehide` / `app_unmount`, và cổng `subscribeLocalFrameProcessor(id, fn)` sẵn sàng cắm MediaPipe Ngày 50 & Face ID Ngày 51.
  - `services/cameraSandboxRouter.ts` + `services/aiService.ts`: Bộ định tuyến 0-token `< 2ms` `detectCameraSandboxIntent` (`/camera`, `/cam`, `/cam-sandbox`, NL mở Studio → `OPEN_CAMERA_MODAL` với `autoStartHardware: false`, TUYỆT ĐỐI không tự bật phần cứng từ lệnh chat; `/kill-cam`, `/cam-off`, `/stop-cam`, NL ngắt webcam → `KILL_CAMERA_IMMEDIATELY` gọi `killCamera('user_command')`); tường lửa miễn nhiễm 100% với `COMPANION_MIRROR`/`MASKED_SADNESS`/`STOP_SIGNAL`/`PING`, câu đời thường/sản phẩm camera và toàn bộ lệnh Ngày 46–48 & GĐ 2–3; khóa bảo vệ AI Payload không đọc/đính kèm bất kỳ khung hình camera nào (`+0` từ vào `SYSTEM_INSTRUCTION`).
  - Giao diện Ember Monochrome `DESIGN.md`: `components/CameraPrivacyIndicator.tsx` trả về `null` khi Camera `OFF` (giữ giao diện mặc định sạch 100%), CHỈ hiện viên thuốc `● CAM CỤC BỘ • 0% CLOUD` + công tắc ngắt vật lý 1 chạm `■ Ngắt` + phím tắt toàn cục `Cmd + Shift + X` khi luồng đang hoạt động; `components/CameraSandboxModal.tsx` 2 tab (`Camera Cục bộ (RAM)` với `<video>` 16:9 lật gương, HUD gọn, màn trập riêng tư, chọn giới hạn 5/10/15 FPS tiết kiệm pin MacBook, chỉ báo sẵn sàng WebGL2/WASM; và `Kiểm toán Bảo mật (0% Cloud)` với 4 ô số liệu, nút `🛡️ Tự kiểm tra Tường lửa 0% Cloud` `[ĐÃ CHẶN 100%]`, nhật ký phiên RAM); tích hợp đúng 1 lệnh `act-camera-sandbox` trong `CommandPalette.tsx` (KHÔNG Footer) & cleanup `app_unmount` trong `App.tsx`.
  - Kiểm chứng: **262/262 test PASS (2620/2620)** (256 hồi quy Ngày 8–48 + 6 test Ngày 49), `SYSTEM_INSTRUCTION = 440` từ (`< 450`, `+0` từ), đúng **5 khóa `AsyncStorage`** (0 byte dữ liệu camera ghi ổ đĩa), **0 gói npm mới**, **0 endpoint mới trong `./api/`**, `./macos/TomorrowApp.swift` nguyên vẹn, Header **`Online • v4.45`**.
- [ ] **MediaPipe Local Vision Engine:** Nhận diện cử chỉ tay (Hand Gestures) và hướng mắt (Gaze/Attention) trực tiếp trên Client.
- [ ] **Bảo mật tuyệt đối (Zero External Upload):** Khung hình từ webcam xử lý 100% trong bộ nhớ RAM của MacBook, không gửi bất kỳ frame hình ảnh nào lên Vercel hay Cloud API.
- [ ] **Air-Gesture Control:**
  - Đưa tay tạo cử chỉ dừng -> Tomorrow kích hoạt `STOP_SIGNAL`.
  - Vẫy tay chuyển tab / mở Sidebar mà không cần chạm chuột hay bàn phím.
- [ ] **Tối ưu hóa tài nguyên:** Sử dụng WebGL / WebGPU acceleration trên Apple Silicon (M1/M2/M3/M4), CPU usage < 5%.

---

### GIAI ĐOẠN 5: AUTONOMOUS LOCAL MEMORY & KNOWLEDGE SYNTHESIS (NGÀY 61 – 75)
- [ ] **Autonomous Memory Compactor:** Tự động hợp nhất và tối ưu hóa các ghi chú mâu thuẫn trong `UserMemoryVault` trong lúc máy nhàn rỗi (idle state).
- [ ] **Local Vector Store / Semantic Graph:** Tạo đồ thị ngữ nghĩa cục bộ lưu trữ thói quen, bài tập và dự án cá nhân với độ trễ tìm kiếm < 5ms.
- [ ] **Cross-Session Reasoning:** Khả năng kết nối tri thức giữa các phiên làm việc cách xa nhiều ngày mà không làm tràn Context Window.

---

### GIAI ĐOẠN 6: MULTI-PROVIDER GATEWAY & DESKTOP NATIVE MATRIX (NGÀY 76 – 90)
- [ ] **Multi-Provider Dynamic Engine (dựa trên `types/providers.ts`):** Kích hoạt Claude 3.5 Sonnet cho STEM sâu, DeepSeek cho Quant/Code, và Local Ollama khi offline hoàn toàn.
- [ ] **Apple Silicon Hardware Acceleration (CoreML / Metal):** Nhúng model lượng tử hóa (Quantized GGUF/CoreML) chạy trực tiếp trên Neural Engine của Mac (M1/M2/M3/M4).
- [ ] **Full Desktop Native Matrix:** Menu bar tray icon, system global hotkeys, Touch Bar HUD visualizer, và tự khởi động cùng macOS.

---

## 4. QUY TRÌNH KIỂM CHỨNG TRƯỚC MỌI BẢN DEPLOY
Mỗi bước cập nhật tính năng mới phải tuân thủ nghiêm ngặt 3 bước sau:

1. **Kiểm tra TypeScript & Export Web:**
   ```bash
   npm run typecheck
   npx expo export -p web
   ```
2. **Chạy Bộ Giả Lập Tự Luyện (Simulator Suite):**
   ```bash
   node train_simulator.js
   ```
   *Yêu cầu bắt buộc: 176/176 kịch bản phải PASS (1760/1760 điểm) trước khi tạo commit.*
3. **Tăng Version Header & Deploy Production:**
   - Cập nhật số phiên bản trên `App.tsx` (VD: `Online • v4.7.7`).
   - Kiểm tra `.gitignore` đảm bảo không sót `.env` hoặc file nhạy cảm.
   - Deploy Vercel Production:
     ```bash
     npx vercel --prod --yes
     ```
