## 0. LUẬT BẢO VỆ HỆ THỐNG & PHẠM VI REPO (ƯU TIÊN TUYỆT ĐỐI — CẤM VI PHẠM)

1. **KHÓA PHẠM VI THAO TÁC (STRICT WORKSPACE BOUNDARY):**
   - CHỈ được phép đọc, ghi, chỉnh sửa trong duy nhất thư mục gốc của repo dự án **Tomorrow** (thư mục hiện tại chứa `package.json` và `.git`).
   - **TUYỆT ĐỐI CẤM** truy cập, liệt kê, di chuyển, đổi tên hoặc xóa bất kỳ tệp tin/thư mục nào nằm ngoài repo (đặc biệt là `~/Desktop`, `~/Documents`, `~/Downloads`, `~/Pictures`, `~/Movies`, `~/Music` hoặc bất kỳ đường dẫn tuyệt đối nào bên ngoài thư mục dự án).
   - Ngoại lệ duy nhất được phép chạm ngoài repo là thao tác cập nhật/khởi động lại `/Applications/Tomorrow.app` khi người dùng yêu cầu rõ ràng bằng văn bản.

2. **CẤM TỰ Ý XÓA FILE & LỆNH NGUY HIỂM (ZERO-DELETE POLICY):**
   - **TUYỆT ĐỐI CẤM** tự ý chạy các lệnh xóa hoặc ghi đè phá hủy dữ liệu như: `rm`, `rm -rf`, `unlink`, `rmdir`, `find ... -delete`, `git clean -fd`, `git reset --hard`, `git checkout -- .` (kể cả khi đang bật chế độ Turbo / Auto-run).
   - Nếu thật sự cần xóa bất kỳ file rác hoặc file cũ nào **bên trong repo**, BẮT BUỘC phải dừng lại, liệt kê rõ đường dẫn từng file và chờ người dùng xác nhận đồng ý trước khi thực thi.
   - Không bao giờ suy diễn hoặc tự ý xóa các file ảnh (`.png`, `.jpg`, `.jpeg`, `.webp`, `.heic`) hay tài liệu (`.docx`, `.pdf`, `.txt`, `.md`) chưa rõ nguồn gốc.

3. **KIỂM TRA ĐƯỜNG DẪN TRƯỚC MỌI LỆNH TERMINAL:**
   - Mọi lệnh thao tác tệp trong Terminal phải dùng đường dẫn tương đối (`./...`) xuất phát từ thư mục gốc repo, không dùng `cd ..` thoát ra khỏi thư mục dự án.

# TOMORROW (PROTO-JARVIS) — ARCHITECTURAL RULES & GUARDRAILS (MASTER PLAN 90 NGÀY / v4.23 — KNOWLEDGE GRAPH BUILDER)

## 1. MÔI TRƯỜNG, NỀN TẢNG CỐT LÕI & CÁC KHÓA LƯU TRỮ
- **Hệ điều hành phát triển & vận hành:** macOS (Ứng dụng đích chạy tại `/Applications/Tomorrow.app` kết nối Vercel Production). Mọi script/shell dùng chuẩn Unix/macOS, không dùng cú pháp Windows.
- **Tech Stack:** React Native (Expo, TypeScript strict mode), lưu trữ cục bộ `AsyncStorage`, Backend Serverless Edge Proxy Hub tại `/api/proxy.js`, `/api/search.js`, `/api/news.js`, `/api/market.js`, `/api/research.js` và thư viện dùng chung `api/_lib/` trên Vercel (5/12 slot Vercel Hobby).
- **Đầy đủ 5 khóa `AsyncStorage` cố định (CẤM ĐỔI TÊN làm mất dữ liệu người dùng):**
  1. `CHAT_SESSIONS_V2`: Danh sách lịch sử các phiên trò chuyện (kèm cơ chế tự động migrate từ `CHAT_HISTORY_V1`).
  2. `USER_MEMORY_PROFILE_V1`: Hồ sơ trí nhớ đa chiều (`StructuredMemoryVault` schema v2 - studySubjects, financeGoals, moodHistory, favorites, activeProjects, habits, recentContext).
  3. `TOMORROW_THEME_MODE`: Trạng thái giao diện Sáng / Tối (`dark` | `light`).
  4. `TOMORROW_QUOTA_STATS_V1`: Thống kê hạn mức và lưu lượng gọi API theo ngày của OpenAI và Gemini (`services/quotaShield.ts`).
  5. `TOMORROW_NOTEBOOKS_V1`: Quản lý danh sách Sổ ghi chú và bộ 1..4 panes Split Screen theo từng sổ (`storage/notebookStorage.ts`).
- **Các module nền tảng của Master Plan 90 Ngày:**
  - `services/semanticRecallService.ts`: Động cơ tìm kiếm ngữ nghĩa cục bộ 100% trên RAM (< 5ms, 0 API cost): BM25 Okapi (k1=1.5, b=0.75) + Concept Keyword Graph (trọng số 0.45x) + Bộ tách từ song ngữ Việt-Anh accent-folding + Thẻ `[RECALL_MEMORY]` <= 520 ký tự + Tích hợp Cmd+K "TRÍ NHỚ & NỘI DUNG CŨ".
  - `services/memoryVaultService.ts`: Lõi quản lý tập trung Hồ sơ Tri thức Đa chiều (`StructuredMemoryVault` schema v2), nâng cấp ngược an toàn (`migrateAndNormalizeVault`), phân loại gộp trùng cục bộ (< 1ms `mergeMemoryIntoVault`), và bơm chọn lọc ngữ cảnh (`buildMemoryContextSlice` <= 480 ký tự).
  - `components/MemoryVaultModal.tsx`: Giao diện quản lý Vault 4 tab gọn gàng chuẩn macOS, tích hợp vào `Cmd + K` (`CommandPalette`).
  - `services/personaRouter.ts`: Bộ điều phối nhân cách kép cục bộ (< 1ms): `COMPANION_MIRROR` (tri kỷ đời thường) vs `JARVIS_LAB` (J.A.R.V.I.S. phòng lab), bộ điều tiết độ hóm hỉnh `dryWitLevel` ('OFF' | 'SUBTLE' | 'SHARP'), và kho chiến thuật `DOMAIN_PLAYBOOKS`.
  - `services/quotaShield.ts`: Lá chắn Quota sinh viên, theo dõi 2 API key độc lập, reset theo ngày `YYYY-MM-DD`, cảnh báo quota và hỗ trợ reset cờ OpenAI.
  - `utils/imageOptimizer.ts`: Bộ nén Canvas Web/macOS cho Vision Lab (tối đa 1024px, JPEG 0.82, giảm 60–80% dung lượng base64).
  - `types/providers.ts`: Cổng định nghĩa trừu tượng sẵn sàng mở rộng đa nhà cung cấp (OpenAI, Gemini, Claude, DeepSeek, Local Ollama).
  - `services/microPsychProfiler.ts`: Bộ giải mã DNA phong cách gõ & 7 trạng thái tâm lý ngầm của người dùng.
  - `services/chronoService.ts`: Đồng hồ thời gian thực & 6 khung nhịp sinh học (`buildChronoContext`), khóa rào chắn chống nhắc thức khuya vào ban ngày.
  - `services/proactiveGreetingService.ts`: Động cơ chào chủ động cục bộ 0-token (`< 2ms`), lọc phiên đã chốt xong (`isSessionCompleted`), né các phiên đang mở ở Split Panes (`excludeSessionIds`), Empathy Override, và First-Turn Context Bridge (`[PROACTIVE_GREETING]` <= 180 ký tự).
  - `services/backupService.ts`: Dịch vụ sao lưu & khôi phục JSON cục bộ (Ngày 15 — Mốc hoàn thành Giai đoạn 1 `v4.11`): đóng gói `TomorrowBackupBundleV1` đủ 5 khóa `AsyncStorage` (không kèm `.env`/API key), kiểm định toàn vẹn `FNV-1a + DJB2 checksum` (`validateAndPreviewBackup`), và khôi phục an toàn chế độ `MERGE` / `REPLACE` (`restoreBackupBundle`).
  - `components/BackupRestoreModal.tsx`: Modal khôi phục JSON chuẩn Ember Monochrome Dark/Light (`maxWidth: 560`), chọn/kéo-thả `.json`, xem trước thống kê & checksum, tích hợp qua `Cmd + K` (`CommandPalette.tsx`).
  - `api/_lib/*` (`cors.js`, `security.js`, `cache.js`, `fetcher.js`, `rssParser.js`), `api/proxy.js`, `api/search.js`, `api/news.js`, `services/edgeProxyService.ts` & `services/newsRadarService.ts` (Ngày 16–17 `v4.12` -> `v4.13`): Hạ tầng Vercel Edge Proxy Hub chống SSRF/CORS, phân tầng Edge Cache + L2 warm cache + L1 client cache/dedup, và Trạm tổng hợp Tin tức Thế giới, Công nghệ, Tài chính & Việt Nam `/api/news` (BBC, Reuters, Hacker News, VnExpress, CafeF, Tuổi Trẻ) + lệnh nhanh `Cmd + K`.
  - Bổ sung `v4.13.1` (Text Selection `"✦ Hỏi Tomorrow"` + Smart Quote Citation): `components/TextSelectionPopover.tsx` (chỉ hiện khi bôi đen trong `[data-tomorrow-bubble="true"]`), Quote Chip theo pane trong `PromptBox.tsx`, `matchQuotedTextToSource` (`services/webSearchService.ts`) & thẻ `[QUOTED_SELECTION]` (`services/aiService.ts`).
  - `api/_lib/marketParser.js`, `api/market.js` & `services/marketTickerService.ts` (Ngày 18 `v4.14`): Trạm dữ liệu thị trường thời gian thực miễn phí `/api/market` (Chứng khoán VN `.VN` & Mỹ Yahoo Finance v8, Crypto CoinGecko + Binance fallback, Tỷ giá ExchangeRate-API + quy đổi chéo chính xác `convertCurrencyExact`, Vàng thế giới `GC=F` + SJC XML `parseSjcGoldXml`), L1 RAM cache 60s + dedup, lệnh nhanh `📈 Quét Thị trường Thực (Live Market Ticker)` trong `Cmd + K`, tổng 4/12 Vercel Serverless Functions.
  - `api/_lib/researchParser.js`, `api/research.js` & `services/webResearcherService.ts` (Ngày 19 `v4.15`): Autonomous Web Researcher `/api/research` — phân rã đa bước `planResearchSubQueries` (<= 3 hops), quét song song đa nguồn (Google News, DuckDuckGo, Wikipedia, Hacker News, arXiv), khử trùng & chấm điểm `dedupeAndRankSources`, đọc sâu tối đa 3 trang trực tiếp an toàn SSRF (`selectDeepReadTargets` + `extractKeyPassages`), đóng gói `[AUTONOMOUS_RESEARCH_DOSSIER]` trích dẫn `[1][2]`, L1 cache 180s + lệnh nhanh `🔬 Nghiên cứu Sâu Tự động (Deep Research)` trong `Cmd + K`, tổng 5/12 Vercel Serverless Functions.
  - `api/_lib/urlReader.js`, `/api/proxy?action=read`, `services/pdfReaderService.ts` (`pdfjs-dist` cục bộ + `/public/pdf.worker.min.mjs`) & `services/deepReaderService.ts` (Ngày 20 `v4.16`): Đọc sâu URL chống SSRF (`isSafePublicHttpUrl`, GitHub blob -> raw, `r.jina.ai` + `cleanJinaMarkdown` + HTML fallback) qua nhánh `action=read` của `api/proxy.js` (0 endpoint mới, giữ nguyên 5/12 Vercel Functions); tách chữ PDF 100% cục bộ bằng `pdf.js` lazy-load + bộ cắt trang thông minh BM25 `selectRelevantPdfContext` (<= 14.000 ký tự, ưu tiên số trang đích danh + Trang 1 + nhận diện PDF scan); kho RAM `sessionDocStore` theo `sessionId` (KHÔNG ghi toàn văn vào `CHAT_SESSIONS_V2`, chỉ lưu `attachmentMeta` gọn); Drag & Drop PDF/Ảnh theo pane + `📎 Tệp` + lệnh nhanh `📄 Đọc tài liệu PDF cục bộ (pdf.js)` trong `Cmd + K`.
  - `services/morningBriefingService.ts` & `components/MorningBriefingCard.tsx` (Ngày 21 `v4.17`): Bộ tổng hợp Báo cáo Sáng song song 0-token (`Promise.allSettled`, timeout <= 4500ms/nguồn, L1 RAM cache 10 phút, 0 endpoint mới — giữ nguyên 5/12 Vercel Functions): Thời tiết Hà Nội Open-Meteo WMO tiếng Việt, 3 tin nóng khử trùng Jaccard >= 0.55, 3–4 mã thị trường cá nhân hóa từ `USER_MEMORY_PROFILE_V1`, và tối đa 3 việc dang dở/mục tiêu. Thẻ HUD đơn sắc Ember Monochrome chuẩn `DESIGN.md`, lưu gọn `briefingPayload` <= 2.5KB trong `CHAT_SESSIONS_V2`, kết nối `Đọc sâu ↗` (Deep URL Reader), `Tiếp tục ↗` (session handoff) và `✦ Bình luận nhanh cùng J.A.R.V.I.S.` qua `[MORNING_BRIEFING_CONTEXT]` <= 900 ký tự (0 thêm từ vào `SYSTEM_INSTRUCTION`).
  - `services/quantCalculatorService.ts`, `services/quantIntentRouter.ts` & `components/QuantCalculatorModal.tsx` (Ngày 22 `v4.18`): Động cơ Tài chính Định lượng thuần TypeScript chạy cục bộ `< 2ms` (0-token, kiểm soát sai số IEEE-754 `roundTo`, parser tiền Việt `parseVietnameseMoney`, 7 mô hình: Lãi kép, DCA, NPV, IRR 2 tầng Newton-Raphson/Bisection, DCF kèm ma trận độ nhạy 3×3 & rào chắn `g < WACC`, Lãi vay 3 chế độ EMI/Dư nợ giảm dần/Lãi phẳng có EAR thực, Quy đổi tiền tệ chéo tái sử dụng tỷ giá thực `/api/market` của Ngày 18 — 0 endpoint mới, giữ nguyên 5/12 Vercel Functions). Bộ định tuyến NL `detectAndParseQuantQuery` (chặn câu hỏi khái niệm/code/xã giao) bơm thẻ `[QUANT_ENGINE_RESULT]` <= 1400 ký tự chống ảo giác số học cho OpenAI & Gemini (`JARVIS_LAB` + `FINANCE_QUANT`, `temperature <= 0.25`), Modal 6 tab Ember Monochrome mở qua đúng 1 lệnh trong `Cmd + K` (`act-quant-calculator`), dấu xác thực siêu mảnh `quantMeta` trong `ChatBubble.tsx` (0 thêm từ vào `SYSTEM_INSTRUCTION`, giữ nguyên 5 khóa `AsyncStorage`).
  - `services/financialStatementService.ts`, `services/financialStatementParser.ts` & `components/FinancialAnalyzerModal.tsx` (Ngày 23 `v4.19`): Động cơ phân tích Báo cáo Tài chính 100% cục bộ thuần TypeScript `< 3ms` (0-token, 0 endpoint mới — giữ nguyên slot `./api/`): chuẩn hóa phương trình kế toán (`Assets = Liabilities + Equity`), tính 4 nhóm chỉ số (Định giá `P/E`/`P/B`/`EY`/`Graham` chặn xuất âm khi lỗ hoặc âm VCSH; Sinh lời & phân rã 3 nhân tố `DuPont`; Đòn bẩy & Thanh khoản miễn phạt `HIGH_LEVERAGE` cho ngành `banking`; Chất lượng dòng tiền `CFO/LNST` & `FCF`), hệ thống cờ rủi ro theo ngành & điểm sức khỏe `0–100`. Tích hợp parser tiếng Việt/Anh (`parseVietnameseFinancialNumber`), tự quét trang KQKD/CĐKT từ PDF Ngày 20 (`extractStatementFromPdfDoc`), tự kéo thị giá sống qua Market Ticker Ngày 18 khi có `EPS`/`BVPS` + mã CP, bơm thẻ `[FINANCIAL_ANALYSIS_RESULT]` <= 1500 ký tự (0 thêm từ vào `SYSTEM_INSTRUCTION`, giữ nguyên 5 khóa `AsyncStorage`) đồng bộ OpenAI & Gemini (`JARVIS_LAB`, `temperature <= 0.25`, `maxTokens = 2000`), Modal Ember Monochrome 2 chế độ (Nhập chỉ tiêu / Dán văn bản) mở qua đúng 1 lệnh `act-financial-analyzer` trong `Cmd + K`, dòng xác thực `financialMeta` trong `ChatBubble.tsx`.
  - `api/_lib/marketChart.js`, `/api/market?action=chart`, `services/technicalIndicatorService.ts`, `services/marketChartService.ts` & `components/MarketChartCard.tsx` (Ngày 24 `v4.20`): Mở rộng OHLCV miễn phí (VN/US stocks, Crypto Binance/CoinGecko/Yahoo fallback, Vàng `GC=F`, warm-up đủ cho `MA50` & `RSI14`) ngay trong `/api/market` (0 endpoint mới — giữ nguyên 5/12 Vercel Functions). Động cơ chỉ báo cục bộ thuần TypeScript `< 2ms` (`calculateSMA`, `calculateEMA`, Wilder `calculateRSI`, `buildChartHudPayload` nén `<= 90` điểm `< 6KB` cho `CHAT_SESSIONS_V2`, `buildSvgChartGeometry` chống `NaN`/`Infinity`). Thẻ HUD SVG tương tác Ember Monochrome `DESIGN.md` (crosshair 60fps, khung `1M/3M/6M/1Y`, chọn mã inline `⌕`, toggle `MA20/MA50/RSI(14)`, 4 ô HUD responsive Split Screen, nút `✦ J.A.R.V.I.S. phân tích kỹ thuật` bơm `[MARKET_CHART_HUD]` `<= 900` ký tự — 0 từ thêm vào `SYSTEM_INSTRUCTION` < 450 từ, giữ nguyên 5 khóa `AsyncStorage`), mở nhanh qua đúng 1 lệnh `act-market-chart` trong `Cmd + K`.
  - `services/studentBudgetService.ts`, `components/StudentBudgetCard.tsx` & `components/StudentBudgetModal.tsx` (Ngày 25 `v4.21`): Động cơ Tài chính Sinh viên 100% cục bộ thuần TypeScript `< 2ms` (0 API call, 0 endpoint mới — giữ nguyên `./api/`): parser số tiền tiếng Việt `parseVietnameseVndAmount` (`45k`, `35k5`, `1tr2`, `1,2tr`, `1 củ 2`, `150.000đ`, bỏ qua giờ/ngày/%/số lượng), phân loại 7 nhóm chi tiêu + Thu nhập (`classifyBudgetCategory`), bóc tách đa khoản trong 1 câu (`detectAndParseStudentBudget`: `set_limit` | `log_transactions` | `query_summary`) với bộ lọc chống xung đột Quant/BCTC/Chart/Market/SavingsGoal/STOP. Lưu trữ trực tiếp trong `USER_MEMORY_PROFILE_V1` (`budgetTracker?: StudentBudgetState`, khóa trần 250 giao dịch, tự động sao lưu/khôi phục qua `services/backupService.ts` — giữ nguyên đúng 5 khóa `AsyncStorage` bất biến). Tính tổng hợp tháng, `dailySafeSpendVnd`, 4 ngưỡng cảnh báo nhịp tiêu (`safe`/`pace_fast`/`warning_80`/`exceeded`), liên kết `financeGoals`, đóng gói `[STUDENT_BUDGET_CONTEXT]` `<= 900` ký tự (0 từ thêm vào `SYSTEM_INSTRUCTION` < 450 từ). Thẻ biên lai HUD `StudentBudgetCard` (Ember Monochrome `DESIGN.md`, có `Mở Sổ Chi Tiêu ↗` & `Hoàn tác` 1 chạm) + Modal `StudentBudgetModal` (`maxWidth: 640`, nhập NL 0-token, `Esc` đóng) mở qua đúng 1 lệnh `act-student-budget` trong `Cmd + K`.
  - `services/factVerificationService.ts`, `services/scienceReferenceService.ts` & `components/FactVerificationBadge.tsx` (Ngày 26 `v4.22` — `science/fact-verification-layer`): Lõi kiểm chứng sự thật & đối khớp số liệu cục bộ `< 3ms` (0-token AI, 0 endpoint mới — giữ nguyên `./api/`): phân loại phạm vi `classifyVerificationScope` (`SKIP` 0ms cho chat đời thường/STOP/PING vs `FINANCE`/`SCIENCE`/`HYBRID`), xếp hạng nguồn 4 tầng (`LOCAL_ENGINE` 98, `TIER_1_PRIMARY` 85–95, `TIER_2_MAINSTREAM` 72–80, `TIER_3_UNVERIFIED` 45, lọc sạch 100% URL redirect `news.google.com/rss/articles/...`), hậu kiểm số liệu `extractNumericClaims`/`verifyAssistantResponse` (sai số `<= 1.5%`, phát hiện `NUMERIC_MISMATCH` & `UNVERIFIED_LIVE_CLAIM`), chỉ thị lượt `buildFactVerificationDirective` `<= 220` ký tự (0 từ thêm vào `SYSTEM_INSTRUCTION` < 450 từ, giữ nguyên 5 khóa `AsyncStorage`). Cầu nối tra cứu khoa học 0-phí `scienceReferenceService.ts` (PubChem PUG-REST, Wikipedia REST `vi`->`en`, ArXiv Atom XML) chạy qua `/api/proxy` (`SCIENCE_STATIC`, timeout `3500ms`). Thẻ `FactVerificationBadge.tsx` đơn sắc Ember Monochrome thu gọn 1 dòng + inline drawer + nút 1 chạm `🔍 Đối chiếu lại với nguồn thực`, đồng bộ nguồn cho Bôi đen `"✦ Hỏi Tomorrow"`, mở nhanh qua lệnh `act-fact-check` trong `Cmd + K` (132/132 test PASS).
  - `services/knowledgeGraphService.ts` & `components/KnowledgeGraphModal.tsx` (Ngày 27 `v4.23` — `memory/knowledge-graph-builder`): Động cơ Đồ thị Tri thức cá nhân 100% cục bộ thuần TypeScript `< 3ms` (0-token AI, 0 endpoint mới — giữ nguyên slot `./api/`): từ điển thực thể 4 nhóm (`TICKER`, `MACRO_ECONOMY`, `TECH_DOMAIN`, `SCIENCE_STEM`) có rào chắn chống bắt nhầm tiếng Việt/teencode, quan hệ nền `SEMANTIC_PRIOR_RELATIONS` + đồng xuất hiện `CO_MENTIONED`, trọng số recency decay, tôn trọng `muted: true`, tự động cắt tỉa `pruneKnowledgeGraph` (`<= 60` nút, `<= 120` cạnh, `<= 12KB` JSON, bảo toàn 100% nút `pinned`). Lưu trực tiếp trong trường `knowledgeGraph` của `USER_MEMORY_PROFILE_V1` (giữ nguyên đúng 5 khóa `AsyncStorage`, tự động sao lưu/khôi phục JSON Ngày 15), đồng bộ Morning Briefing Watchlist (`getTopTrackedTickers`), cá nhân hóa News Radar (`scoreNewsRelevanceAgainstGraph`), mở rộng 1-hop Semantic Recall (`expandTermsWithKnowledgeGraph`), bơm lát cắt `[KNOWLEDGE_GRAPH_FOCUS: ...]` `<= 320` ký tự (0 từ thêm vào `SYSTEM_INSTRUCTION` < 450 từ). Trình khám phá đồ thị SVG đơn sắc Ember Monochrome 2 tab mở qua lệnh `act-knowledge-graph` trong `Cmd + K` (137/137 test PASS).

## 2. LUẬT BẢO TOÀN GIAO DIỆN DESKTOP & MOBILE (`DESIGN.md`, `App.tsx`, `SidebarDrawer.tsx`, `ChatBubble.tsx`, `RichMarkdownView.tsx`, `TypingIndicator.tsx`)
- **LUẬT THIẾT KẾ CỨNG (`DESIGN.md`):** Trước mọi thay đổi liên quan đến giao diện, bố cục, nút bấm, phím tắt hay hoạt ảnh, BẮT BUỘC đọc và tuân thủ nghiêm ngặt `DESIGN.md`. Cấm tự ý thêm lại các nút/thẻ đã loại bỏ (nhãn sổ trên Header, nút Split Screen, nút Mặt trăng Sáng/Tối, icon Emote/Ngôn ngữ, Footer `Cmd+K`, thẻ gợi ý màn hình trống).
- **Luật Đồng Bộ Kép Sidebar:** Trên màn hình rộng (`width >= 768px`), bố cục Split-View có thể render Sidebar trong cả `App.tsx` lẫn `components/SidebarDrawer.tsx`. Khi sửa bất kỳ thành phần nào trên Sidebar (như nút `Cuộc trò chuyện mới` chỉ có duy nhất 1 dấu `+`, nút xóa thùng rác, hoặc hàm lọc tiêu đề `isPlaceholderOrNoiseTitle`), BẮT BUỘC phải kiểm tra và cập nhật đồng bộ ở CẢ HAI FILE.
- **Kích thước & Phông chữ:** Sidebar Desktop cố định rộng `280px` (thu gọn về `0px` khi đóng), vùng chat căn giữa `maxWidth: 820px`, phông chữ `Plus Jakarta Sans` / `Inter` làm mịn chuẩn Retina macOS.
- **Hệ thống phím tắt & Tiện ích Desktop:**
  + `Cmd + K`: Mở `CommandPalette` tối giản không footer, có tùy chọn `"Reset cờ OpenAI (Thử kết nối lại)"`.
  + `Cmd + B`: Đóng / mở Sidebar mượt mà (animation trượt 240ms).
  + `Cmd + N`: Mở phiên trò chuyện mới tức thì, giữ phiên cũ chạy ngầm không gián đoạn (`typingSessionIds`).
  + `Cmd + R`: Chuyển đổi giao diện Sáng / Tối (`TOMORROW_THEME_MODE`), giữ `Cmd + Shift + R` cho hard reload trình duyệt.
  + `Cmd + ArrowUp`: Luôn mở thêm cửa sổ chat mới (Split Panes kiểu VS Code, tối đa 4 panes theo sổ), không bao giờ gộp lại.
  + `Cmd + ArrowDown`: Bật chế độ chọn tab cần đóng tương tác bằng phím mũi tên `←` / `→` và bấm `Enter` để đóng (`Esc` để hủy).
  + `Enter`: Gửi tin nhắn ngay; `Shift + Enter`: Xuống dòng.
  + `Cmd + V` & Kéo-thả (Drag & Drop): Dán ảnh trực tiếp từ clipboard hoặc kéo thả file ảnh vào ô chat kèm viền sáng thông minh.
- **Bong bóng đợi chat (`TypingIndicator`):** Bật tức thì (`0ms delay`) ngay khi bấm Gửi (`setIsTomorrowTyping(true)`), hiển thị trạng thái động và tách mảng `replies` thành từng bong bóng rời nhau `300ms - 450ms` (`Math.min(Math.max(replyText.length * 8, 300), 450)`).
- **Bố cục Bong bóng Thích ứng Kép (Dual-Width Bubble):**
  + Chat ngắn đời thường (`hasRichBlock === false`): `maxWidth: '75%'` (Desktop) / `'85%'` (Mobile).
  + Chứa code/bảng/công thức/STEM/Vision (`hasRichBlock === true`): Mở rộng mượt mà `maxWidth: 760px` (Desktop) / `'92%'` (Mobile) chuẩn J.A.R.V.I.S HUD.
- **Rich Markdown, Khung Code macOS & Bảng Dữ Liệu Tự Chủ (`RichMarkdownView.tsx`):**
  + Tuyệt đối không cài thư viện markdown ngoài gây lỗi bundler trên Expo Web.
  + Khung Code macOS Terminal: 3 chấm tròn macOS, nhãn ngôn ngữ + số dòng, ScrollView ngang, số dòng bên trái, syntax highlighting và nút Copy 1 chạm (`📋 Sao chép` -> `✓ Đã chép` trong 2000ms).
  + Bảng biểu Grid kèm nút Copy TSV sang Excel/Notion, zebra striping.
  + Công thức Toán học LaTeX Unicode (`$$...$$` hộp căn giữa viền Indigo `#6366F1`, `$...$` nội dòng).
  + Nút Quick Copy phản hồi ở góc dưới bên phải cho tin nhắn >120 ký tự hoặc có rich block.
- **Thanh Nhập Liệu Prompt Box Lucian #452 1 Hàng Ngang (`components/PromptBox.tsx` — `v4.9.4`):** Thiết kế 1 hàng ngang thẳng tâm tuyệt đối bo góc `28px` (`[+]` — `Ô nhập chữ 34px` — `[↑]`), textarea tự giãn từ `34px` đến `106px` (tối đa 4 dòng); hiệu ứng chữ bay mờ `flyTextAnimation` khi gửi; viền `conic-gradient` xoay sáng khi đang sinh phản hồi; triệt tiêu hoàn toàn độ khựng nút `+` nhờ GPU SVG rotation, keep-mounted popover `📎 Tệp` và `pointerdown` dismiss; nút tròn Gửi / Dừng biến hình; đo đạc nhịp gõ ẩn `KeystrokeTelemetry` bằng `useRef` (zero re-render); TUYỆT ĐỐI CẤM nút chọn model, emote, icon quả cầu.
- **Dấu hiệu kiểm chứng Cache trên Header:** Mọi bản cập nhật giao diện hoặc logic phải tăng số phiên bản trên Header (Hiện tại: `Online • v4.23`) để xác nhận cửa sổ `Tomorrow.app` đã nạp bản build mới.
- **Quy chuẩn Sidebar Desktop Lock & Instant Click (`v4.10.3`):**
  + Trên Desktop (`width >= 768`), TUYỆT ĐỐI KHÔNG đóng Sidebar khi chọn đoạn chat/sổ; chỉ đóng khi ở Mobile (`< 768`) hoặc người dùng bấm `☰` / `PanelLeftClose` / `Cmd + B`.
  + Dùng CSS `:hover` thuần (`.tmr-sidebar-row`, `.tmr-folder-row`) và `React.memo` cho từng dòng chat (0 re-render khi di chuột, `keyboardShouldPersistTaps="always"` trên `ScrollView`, debounce `saveNotebookWorkspace` 150ms).
- **Quy chuẩn Màn hình Chào Chủ động Chuẩn Ember Monochrome (`v4.10.2`):**
  + Tối giản tuyệt đối: giữ `TomorrowGlyph` căn giữa + 1 dòng `headline` (`Plus Jakarta Sans`, `<= 58` ký tự) + tối đa 1 dòng `subline` dịu (`<= 96` ký tự) + inline text link `Tiếp tục ↗` đơn sắc khi có `targetSessionId`, cấm tuyệt đối Card Grid hay nút gợi ý rác.
  + Hydration Gate (`isStorageHydrated`): Giữ chiều cao ổn định `opacity: 0` đến khi `AsyncStorage` nạp xong, fade-in `150ms ease-out` chỉ trên `opacity` khối text chào; lọc phiên đã chốt (`isSessionCompleted`) và né trùng phiên đang mở (`excludeSessionIds`).
  + Cầu nối lượt 1 (`buildProactiveBridgeTag`): Chỉ tiêm `[PROACTIVE_GREETING: ...]` (`<= 180` ký tự) khi `history.length === 0` và `intentMode !== 'STOP_SIGNAL' && intentMode !== 'PING'`, đồng bộ OpenAI & Gemini.
- **Quy chuẩn Thanh Bên Lịch Sử Ember Obsidian Minimal Monochrome (`v4.9.6`):**
  + Tái thiết kế toàn bộ Sidebar bên trái đồng bộ Split-View Desktop và Mobile Drawer theo phong cách Ember Obsidian mờ sâu (Dark `#141416`, viền phải `1px solid rgba(255, 255, 255, 0.07)`) và Architectural Alabaster (Light `#F7F7F8`, viền phải `1px solid #E6E6EA`), loại bỏ hoàn toàn các mảng màu tím/xanh AI slop.
  + Brand Bar `52px` đồng trục Header: biểu tượng lõi đơn sắc `TomorrowGlyph` (`18x18`, trắng `#F4F4F5` / đen `#111113`) + chữ `Tomorrow` (`15px`, `fontWeight: '600'`) + nút đóng `PanelLeftClose` (`16x16`, bấm `28x28`, bo góc `7px`).
  + Thanh 2 nút trên cùng `34px`: nút chính `+ Trò chuyện mới` (giải quyết triệt để lỗi cắt chữ `"Cuộc trò chuyện..."`) và nút phụ `Sổ mới` (`Folder` `13x13`).
  + Phân nhóm Sổ ghi chú với nhãn vi mô `SỔ GHI CHÚ` (`11px`, `fontWeight: '500'`, `letterSpacing: 0.4`), đường guide line dọc `1px solid rgba(255,255,255,0.06)` (Dark) / `rgba(0,0,0,0.06)` (Light) định hướng thị giác danh sách đoạn chat thụt lề, icon `MessageSquare` (`13x13`), chấm tròn đơn sắc trung tính `5px` cho pane phụ Split Screen.
  + Mốc thời gian tương đối `tabular-nums` (`11px`, `#52525B` Dark / `#9CA3AF` Light), tự động hoán đổi êm dịu sang icon thùng rác `Trash2` đỏ khi hover.
  + Chân trang Sticky Footer: nút `Xóa toàn bộ lịch sử & Reset` dạng Ghost (`34px`), chỉ đổi nền đỏ dịu và viền/chữ đỏ khi hover.
  + Tối ưu hoạt ảnh 60fps qua Web CSS: TUYỆT ĐỐI KHÔNG đặt `transition: background-color` trên vỏ Sidebar container để giữ nguyên tốc độ quét sóng tròn không gián đoạn khi bấm `Cmd + R`.
- **Quy chuẩn Chuyển Đổi Theme Sóng Tròn Circular Radial Wave (`v4.9.3`):**
  + Sử dụng Web `View Transitions API` (`document.startViewTransition`) + React 19 `flushSync` (`utils/themeTransition.ts`) loại bỏ hoàn toàn cross-fade mờ chồng hình.
  + Tâm sóng bung tỏa từ góc trên bên phải màn hình (`x = innerWidth - 36`, `y = 28`), bán kính cực đại `endRadius = hypot(...) + 24` quét trọn 100% viewport.
  + Hai chiều đối xứng (Two-Way Symmetry): Cả Tối → Sáng và Sáng → Tối đều bung sóng tròn `600ms cubic-bezier(0.22, 1, 0.36, 1)` đồng bộ clip-path trên `::view-transition-new(root)` và lớp viền sóng mềm phát quang `.tmr-theme-wave-rim`.
  + Nối vào phím tắt toàn cục `Cmd + R` (không giữ Shift) và mục `Chuyển sang giao diện Sáng/Tối ⌘R` trong Command Palette (`Cmd + K`); `Cmd + Shift + R` giữ nguyên cho hard reload trình duyệt.
  + Chống kẹt phím khi bấm liên tục (`skipTransition()`) và fallback tự động cho `prefers-reduced-motion` hoặc môi trường không hỗ trợ.
- **Quy chuẩn Nút Tìm Kiếm ⌘K Phím Cơ 3D Lucian #471 (`v4.9.2`):**
  + Tái thiết kế nút `Tìm kiếm ⌘K` trên Header theo mẫu Lucian #471 (`components/CommandTriggerButton.tsx`).
  + Cụm 2 phím cơ 3D nổi gồm đế phím và nắp phím (`⌘`/`Ctrl` + `K`): lún `2.5px` (`.is-down`), nhún nhẹ gợi ý (`.is-ask`) khi giữ modifier, và phát sóng gợn `tmr-kbtn-rp` từ tâm phím lan tỏa ra thân nút khi kích hoạt.
  + Đồng bộ phím tắt `Cmd/Ctrl + K` toàn cục, bảo vệ 100% các phím tắt hệ thống khác không bị chặn hoặc kẹt phím.
- **Quy chuẩn Prompt Box Lucian #452 & Nút Dừng Thật AbortController (`v4.9.1`):**
  + Tái thiết kế toàn diện Prompt Box theo mẫu Lucian #452 hoàn toàn không có nút chọn model, emote hay quả cầu web.
  + Viền phát sáng xoay Conic Glow Spin qua CSS Web `@property --tmr-glow-a` và `@keyframes tmr-glow-spin` khi `isGenerating === true` của riêng pane đó.
  + Nút tròn Gửi / Dừng `34x34px`: morphing mượt mà giữa mũi tên gửi và ô vuông dừng `11x11px` (`border-radius: 3px`); bấm nút Dừng hoặc nhấn `Esc` ngắt ngay `AbortController` mạng, xóa typing indicator, dừng vòng lặp tách bong bóng mà không in thông báo lỗi đỏ.
- **Quy chuẩn Kho Few-Shot Vàng Động & Subagent Training Suite v2 (`v4.9`):**
  + Kho Few-Shot vàng 100% cục bộ (`services/fewShotBank.ts`): 12 ví dụ chuẩn phân cụm theo 7 nhánh (`COMPANION_CASUAL`, `COMPANION_EMPATHY`, `STEM_CODE`, `STEM_SCIENCE`, `STEM_ELECTRONICS`, `FINANCE_QUANT`, `WEB_CITE_LOGIC`).
  + Rào chắn tốc độ & Token: Bỏ qua 100% token khi `STOP_SIGNAL` hoặc `PING` (0 token thừa, phản hồi < 0.5s); khối thẻ `[FEW_SHOT_REF: cluster=...]` khóa cứng độ dài `<= 520 ký tự` (~90–120 từ), tuyệt đối KHÔNG nhồi vào `SYSTEM_INSTRUCTION` cố định (< 450 từ) để bảo vệ Attention khỏi Lost in the Middle.
  + Đính kèm thẻ ngữ cảnh động theo lượt vào cả OpenAI và chuỗi xoay vòng Gemini miễn phí.
  + Khử mùi trợ lý máy móc (`stripRoboticClosings`): Gọt sạch các câu kết rập khuôn ("Nếu bạn có thêm câu hỏi nào...", "Hy vọng điều này hữu ích...", "Chúc bạn thành công...", "Cứ hỏi mình nếu cần nhé!"), bảo toàn 100% code blocks và bảng Markdown.
  + Bộ Benchmark Subagent 12 Kịch bản (`train_simulator.js`): Giữ nguyên 44 test cũ, chạy 12 kịch bản đa lĩnh vực mới đạt 560/560 điểm tuyệt đối; hỗ trợ chế độ `--live` với Judge Subagent 5 tiêu chí và tự động fallback êm về `--local`.
- **Quy chuẩn Chia đều 4 Cột 25% & Khởi động 1 Pane Mặc định (`v4.8.2`):**
  + Cấm gán `minWidth` cứng (như `minWidth: 320`) trên `singlePaneWrapper` và `overflowX: 'auto'` trên `panesContainer`. Mọi pane luôn tuân thủ `flex: 1, flexBasis: 0, minWidth: 0, maxWidth: '100%', overflow: 'hidden'` để 4 cột chia đều 25% khít mép không tràn ngang.
  + Chế độ hiển thị mật độ cao (`totalPanes >= 3`): header padding 8px, text co giãn mượt, lời chào fontSize 17–20 không xén chữ "Chào buổi sáng", input pill padding 6–8px và placeholder "Nhắn tin..." gọn gàng.
  + Cold Start / Reload: Luôn mở duy nhất 1 pane trò chuyện trống mặc định (sessionId: null), giữ lịch sử an toàn trong Sidebar.
- **Quy chuẩn Cô lập Split Panes & Điều phối Đồng thời Concurrency Gate (`v4.8.1`):**
  + Tuyệt đối cô lập trạng thái theo `sessionId`: `inFlightSessionsRef` (Set<string>) chặn gửi đúp trên cùng một phiên, cho phép các tab khác gửi song song độc lập.
  + Dọn timer theo `sessionId`: `timersBySessionRef` chỉ xóa timer của chính phiên đó, không xóa timer của 3 tab còn lại.
  + Chuỗi lưu trữ tuần tự hóa (`saveSessionsQueue`): Mọi thao tác ghi `CHAT_SESSIONS_V2` phải qua hàng đợi tuần tự Promise chain, ngăn ngừa race condition ghi đè.
  + Cổng Concurrency Gate (`MAX_CONCURRENT_AI_REQUESTS = 2`): Xếp hàng đợi request thứ 3 và thứ 4 với jitter 150-300ms để chống burst 429 trên OpenAI và Gemini.
  + Phân biệt 429 Burst (RPM/TPM) vs Hard Quota (401, 402, 403, 429 quota): 429 Burst tự động retry sau 900ms + jitter và fallback sang Gemini cho riêng lượt đó, KHÔNG được đánh sập Circuit Breaker toàn cục.
- **Quy chuẩn Kế thừa Ngữ cảnh Chuyên môn & Bong bóng Code Nới Rộng (`v4.7.4`):**
  + Tự động kế thừa chuyên môn `CODE_CS` / `JARVIS_LAB` cho câu hỏi/yêu cầu nối tiếp ngắn (<= 8 từ hoặc các cụm "ví dụ", "đâu", "chi tiết", "giải thích", "tại sao", "code", "innit", "constructor") khi lịch sử gần nhất có code hoặc chuyên môn STEM/Finance/Code. Cấp phát `dynamicMaxTokens = 2000`, `temperature <= 0.35`.
  + Triệt tiêu câu mồi rỗng (`isEmptyTeaserReply`): Tự động gộp câu dẫn mồi ngắn ở phần tử 1 với phần tử 2 trong `sanitizeAndMergeBrokenBlocks`, trả lời 1 bong bóng duy nhất. Tự động retry 1 lần nếu câu trả lời không có code/nội dung.
  + Đính chính chuẩn xác kiến thức nền tảng ngay dòng đầu tiên (như `def` vs constructor `__init__`), cấm hùa theo hoặc giải thích sai lệch.
  + Bong bóng chứa Code/Bảng mở rộng đúng tỷ lệ: `width: compact ? '96%' : '88%'`, `maxWidth: compact ? '98%' : 740`, `minWidth: compact ? 260 : 320`.
  + Header của `CodeBlock`: `flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingHorizontal: 12, paddingVertical: 8`. Nút `📋 Sao chép` tách biệt rõ ràng, không bao giờ dính sát dòng ngôn ngữ code.
- **Quy chuẩn Split Screen 50/50, Hợp nhất `<ChatPaneView />` & Khóa chiều cao Input Pill (`v4.7.3`):**
  + Hợp nhất toàn bộ các khung chat thành DUY NHẤT một component `ChatPaneView` trong `App.tsx`, đảm bảo khung mặc định bên trái và khung phụ bên phải có cùng 100% cây DOM, props và cấu trúc styling.
  + Khung chia đôi buộc đặt `flex: 1, flexBasis: 0, minWidth: 0, maxWidth: '100%', overflow: 'hidden'` triệt tiêu lỗi phình/xén mép trái. Màn hình `< 1280px` tự động đóng Sidebar khi bật Split Screen.
  + Thẻ `ColdGreeting`, `ChatBubble`, `RichMarkdownView` hỗ trợ cờ `compact` cho mật độ đọc 2 cột.
  + Khóa thanh nhập liệu `FloatingInputBar`: `minHeight: 48`, `alignItems: 'center'`, `rows={1}`, loại bỏ hoàn toàn `alignItems: 'flex-end'` và ngắt `onContentSizeChange` trên Web nhằm ngăn `<textarea>` tự ý phình cao (~85px) khi co giãn layout. Hỗ trợ tính năng `adjustWebTextareaHeight` nội dòng mượt mà từ 24px đến 110px.
  + Chuẩn hóa fence dính liền (`normalizeMarkdownFences`) và bộ phân tích State Machine bảo vệ trọn vẹn comment `#` trong code blocks.

## 3. LUẬT BỘ NÃO PHẢN XẠ NHÂN CÁCH KÉP, ĐỊNH TUYẾN CHUYÊN MÔN CON & CHUẨN HÓA VISION (`services/aiService.ts` & `services/personaRouter.ts`)
- **Lớp 1 (Local Dual-Persona & Reflex Budgeting):**
  - Chạy cục bộ < 1ms thông qua `resolveDualPersona`, `buildLocalReflexDirective`, `detectExpertDomain`, `buildChronoContext`, và `microPsychProfiler`.
  - Phân nhánh 2 chế độ nhân cách cốt lõi:
    + `COMPANION_MIRROR`: Kích hoạt khi chat đời thường, tâm sự, ping hoặc stop signal. Sao chép DNA ngôn ngữ, xưng hô đồng điệu, 1-2 bong bóng ngắn, không giảng đạo lý. TypingIndicator chỉ hiện 3 chấm • • • mượt mà.
    + `JARVIS_LAB`: Kích hoạt tức thì khi gặp câu hỏi STEM / Tài chính / Code / Vision / Web. Điềm tĩnh, chuẩn xác, Markdown/LaTeX sạch đẹp, nạp đúng 1 playbook tương ứng từ `DOMAIN_PLAYBOOKS`. TypingIndicator hiển thị nhãn nhánh chuyên môn tinh tế (`⚡ J.A.R.V.I.S. • Code`, `⚡ J.A.R.V.I.S. • STEM`, `⚡ J.A.R.V.I.S. • Finance`, `👁️ Vision Lab đang đọc ảnh...`, `🌐 Đang quét web...`).
  - **Bộ điều tiết độ hóm hỉnh ngầm (`dryWitLevel`):** Khóa cứng `OFF` khi phát hiện stress, masked sadness, ngập ngừng cao (`hesitation === 'HIGH'`) hoặc stop signal; đặt `SUBTLE` ở Jarvis Lab; `SHARP` khi người dùng hào hứng hoặc trêu đùa.
  - **Rào chắn cứng khử mùi trợ lý máy móc (`stripRoboticClosings`):** Tự động gọt sạch các câu kết rập khuôn vô nghĩa ("Hy vọng giúp ích...", "Nếu cần gì cứ hỏi nhé...", "Chúc bạn học tốt...") nhưng bảo toàn 100% code blocks và công thức.
  - Phân nhánh và cấp phát Token / Dynamic Timeout / Temperature:
    + `STOP_SIGNAL`: `max_tokens: 250`, `timeout: 8000ms`. Trả về DUY NHẤT 1 bong bóng ngắn (1-4 chữ), cấm hỏi ngược, thuần văn bản.
    + `PING`: `max_tokens: 250`, `timeout: 8000ms`. Đáp 1-2 bong bóng cực ngắn, giữ nguyên `session_title: ""`.
    + `CASUAL_FRIEND`: `max_tokens: 250`, `timeout: 8000ms`, `temperature: 0.75`.
    + `WEB_INTEL`: `max_tokens: 1200`, `timeout: 30000ms`. Quét web thật, đưa link nguồn trực tiếp, không hứa suông.
    + **Bộ định tuyến chuyên môn con (`detectExpertDomain`):**
      * `STEM_PHYSICS_MECH` / `STEM_PHYSICS_MECHANICS`: `max_tokens: 2000`, `timeout: 30000ms`, `temperature: 0.35`.
      * `STEM_CHEM_BIO`: `max_tokens: 2000`, `timeout: 30000ms`, `temperature: 0.35`.
      * `STEM_ELECTRONICS`: `max_tokens: 2000`, `timeout: 30000ms`, `temperature: 0.35`.
      * `CODE_CS` / `STEM_CODE`: `max_tokens: 2000`, `timeout: 30000ms`, `temperature: 0.35`.
      * `STEM_MATH`: `max_tokens: 2000`, `timeout: 30000ms`, `temperature: 0.35`.
      * `FINANCE_QUANT`: `max_tokens: 1200 - 1500`, `timeout: 30000ms`, `temperature: 0.35`.
      * `VISION_LAB`: `max_tokens: 2500`, `timeout: 35000ms`, `temperature: 0.25`.
  - **Chuẩn hóa Payload ảnh Vision (`normalizeVisionImage`):** Tách `mimeType` và `pureBase64` sạch sẽ. OpenAI nhận `image_url` với `detail: 'high'`; Gemini nhận `inlineData: { mimeType, data: pureBase64 }`.
  - **Kế thừa ảnh cho câu hỏi nối tiếp (`resolveCarriedOverVisionImage`):** Tự động phát hiện các câu hỏi tham chiếu (`bài trên`, `câu 2`, `giải lại`, `làm lại`) hoặc khi lượt trước bị lỗi để nạp lại ảnh từ 2 tin nhắn gần nhất của user.
  - **Làm sạch lịch sử gửi API (`normalizeHistoryForAPI`):** Lọc bỏ 100% tin nhắn lỗi mạng (`isNetworkErrorMessage`), gộp các tin nhắn cùng role liên tiếp, đảm bảo lịch sử luôn luân phiên chuẩn xác `user <-> model`.
  - **Bảo vệ ngữ cảnh thời gian thực (`buildChronoContext`):** 6 khung nhịp sinh học, cấm nhận xét thức khuya lệch pha khi không phải khung `LATE_NIGHT`.
  - **Bộ ghép nối an toàn (`sanitizeAndMergeBrokenBlocks`):** Tự động phát hiện và nối gộp khối code bị mở ```` ``` ```` mà chưa đóng sang phần tử kế tiếp trong mảng `replies`.
- **Lớp 2 (Hồ sơ Tri thức Đa chiều `StructuredMemoryVault` — Schema v2):**
  - Mở rộng đa chiều: `studySubjects` (tối đa 6), `financeGoals` (tối đa 5), `moodHistory` (tối đa 5), `favorites` (5), `activeProjects` (5), `habits` (5), `recentContext` (5).
  - Bơm chọn lọc ngữ cảnh thông qua `buildMemoryContextSlice`: 0 token cho STOP/PING, ưu tiên môn học cho STEM/Vision, ưu tiên tài chính cho Finance Quant. Luôn `<= 480 ký tự`.
  - **Luật Đại Từ Xưng Hô:** CẤM tự ý gọi người dùng là `"bro"` trừ khi người dùng chủ động gọi trước. Nếu user xưng `"t - m"`, khóa cứng cặp đại từ `"t - m"` xuyên suốt.
- **Lớp 3 (`SYSTEM_INSTRUCTION` Tinh Gọn):**
  - Giữ nghiêm ngặt dưới 450 từ (hiện tại: 440 từ) với bản sắc Dual-Persona rõ rệt kèm 7 ví dụ Golden Few-Shot Bank đã kiểm chứng qua `train_simulator.js`. CẤM nhồi nhét thêm quy tắc văn bản trùng lặp gây hiện tượng "Lost in the Middle".
- **Chuỗi Xoay Vòng Model (Hybrid Router):**
  - Ưu tiên `callOpenAI` (`gpt-4o-mini`). Silent Circuit Breaker chỉ ngắt khi lỗi HTTP 401, 402, 403, 429; AbortError timeout chỉ trượt lượt đó sang Gemini mà KHÔNG khóa vĩnh viễn OpenAI.
  - Fallback sang chuỗi Gemini miễn phí thông minh (`gemini-2.5-flash` / `gemini-2.0-flash` -> `gemini-1.5-flash` / `gemini-1.5-pro` -> `gemma-4-31b-it`).
  - Lưu ý: Trên Gemini API, không bật đồng thời `google_search` grounding và `responseMimeType: "application/json"` trong cùng 1 request nếu gây lỗi HTTP 400.

## 4. QUY TRÌNH KIỂM CHỨNG & DEPLOY
- Kiểm tra `.gitignore` luôn chặn `.env`, `.env.*`, `training_results.json` trước mọi lệnh `git add`.
- Mọi bản cập nhật phải vượt qua:
  1. `npm run typecheck`
  2. `npx expo export -p web` (đảm bảo 0 lỗi biên dịch web)
  3. `node train_simulator.js` (đảm bảo 137/137 kịch bản PASS tuyệt đối 1370/1370 điểm)
- Chỉ chạy `npx vercel --prod --yes` sau khi đã kiểm tra đầy đủ và được người dùng phê duyệt.
