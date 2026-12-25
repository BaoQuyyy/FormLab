// =========================================================================
    // 1. SCIENTIFIC SIGNAL PROCESSING & BIOMECHANICS ENGINE
    // =========================================================================

    // 1€ Filter — Casiez, Roussel & Vogel (ACM CHI 2012)
    class OneEuroFilter {
      constructor(minCutoff = 1.0, beta = 0.007, dCutoff = 1.0) {
        this.minCutoff = minCutoff;
        this.beta = beta;
        this.dCutoff = dCutoff;
        this.xPrev = null;
        this.dxPrev = 0;
        this.tPrev = null;
      }
      static alpha(cutoff, dt) {
        const tau = 1.0 / (2.0 * Math.PI * cutoff);
        return 1.0 / (1.0 + tau / dt);
      }
      filter(x, tSec) {
        if (this.tPrev === null || this.xPrev === null) {
          this.xPrev = x; this.dxPrev = 0; this.tPrev = tSec;
          return x;
        }
        const dt = Math.max(1e-4, tSec - this.tPrev);
        const aD = OneEuroFilter.alpha(this.dCutoff, dt);
        const dx = (x - this.xPrev) / dt;
        const dxHat = aD * dx + (1 - aD) * this.dxPrev;
        const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
        const a = OneEuroFilter.alpha(cutoff, dt);
        const xHat = a * x + (1 - a) * this.xPrev;
        this.xPrev = xHat; this.dxPrev = dxHat; this.tPrev = tSec;
        return xHat;
      }
      reset() { this.xPrev = null; this.dxPrev = 0; this.tPrev = null; }
    }

    // Adaptive peak/valley rep counter (PMC10692053) — decoupled from form grading so valid cycles never deadlock
    class AdaptiveRepCounter {
      constructor() { this.reset(); }
      reset() {
        this.phase = 'seek';
        this.peak = -Infinity; this.peakT = 0;
        this.valley = Infinity; this.valleyT = 0;
        this.repStartT = -1;
        this.repMin = Infinity; this.repMax = -Infinity;
        this.lastCountT = -999;
        this.observedRoms = [];
        this.hadValidStart = false;
      }
      getProminence(rule) {
        const base = Math.max(24, Math.round((rule.minRom || 38) * 0.65));
        if (this.observedRoms.length < 2) return base;
        const sorted = this.observedRoms.slice(-6).sort((a, b) => a - b);
        const med = sorted[Math.floor(sorted.length / 2)];
        return Math.max(22, Math.min(base * 1.25, Math.round(med * 0.55)));
      }
      step(ang, tSec, rule) {
        const prom = this.getProminence(rule);
        const cooldownSec = 0.35;
        const isMaxMode = rule.mode === 'max';

        if (this.phase === 'seek') {
          if (ang > this.peak) { this.peak = ang; this.peakT = tSec; }
          if (ang < this.valley) { this.valley = ang; this.valleyT = tSec; }
          if (isMaxMode && this.peak - this.valley >= prom && ang > this.valley + prom * 0.4) {
            this.phase = 'active'; this.repStartT = this.valleyT; this.hadValidStart = this.repStartT >= 0;
            this.repMin = this.valley; this.repMax = ang;
          } else if (!isMaxMode && this.peak - ang >= prom * 0.55) {
            this.phase = 'active'; this.repStartT = this.peakT; this.hadValidStart = this.repStartT >= 0;
            this.repMin = ang; this.repMax = this.peak; this.valley = ang; this.valleyT = tSec;
          }
          return null;
        }

        if (ang < this.repMin) this.repMin = ang;
        if (ang > this.repMax) this.repMax = ang;

        if (!isMaxMode) {
          if (ang < this.valley) { this.valley = ang; this.valleyT = tSec; }
          if (this.repMax - this.valley >= prom && ang - this.valley >= prom * 0.72) {
            const durSec = this.hadValidStart ? (tSec - this.repStartT) : -1;
            const rom = this.repMax - this.valley;
            if (this.hadValidStart && durSec >= 0 && tSec - this.lastCountT >= cooldownSec) {
              this.lastCountT = tSec;
              const out = { minA: Math.round(this.valley), maxA: Math.round(this.repMax), rom: Math.round(rom), durSec };
              this.observedRoms.push(rom);
              this.peak = ang; this.peakT = tSec; this.valley = ang; this.valleyT = tSec;
              this.repStartT = tSec; this.repMin = ang; this.repMax = ang; this.phase = 'seek';
              return out;
            }
          }
        } else {
          if (ang > this.peak) { this.peak = ang; this.peakT = tSec; }
          if (this.peak - this.repMin >= prom && this.peak - ang >= prom * 0.72) {
            const durSec = this.hadValidStart ? (tSec - this.repStartT) : -1;
            const rom = this.peak - this.repMin;
            if (this.hadValidStart && durSec >= 0 && tSec - this.lastCountT >= cooldownSec) {
              this.lastCountT = tSec;
              const out = { minA: Math.round(this.repMin), maxA: Math.round(this.peak), rom: Math.round(rom), durSec };
              this.observedRoms.push(rom);
              this.peak = ang; this.peakT = tSec; this.valley = ang; this.valleyT = tSec;
              this.repStartT = tSec; this.repMin = ang; this.repMax = ang; this.phase = 'seek';
              return out;
            }
          }
        }
        return null;
      }
    }

    // Object-fit aware MediaPipe landmark projection (supports both Mobile `cover` & Desktop `contain`)
    function getVideoDrawRect(v, cw, ch) {
      const vw = v.videoWidth || cw, vh = v.videoHeight || ch;
      const fit = (typeof getComputedStyle === 'function' ? getComputedStyle(v).objectFit : 'contain');
      const vRatio = vw / vh, cRatio = cw / ch;
      let dw, dh, dx, dy;
      if (fit === 'cover') {
        if (vRatio > cRatio) { dh = ch; dw = ch * vRatio; dx = (cw - dw) / 2; dy = 0; }
        else { dw = cw; dh = cw / vRatio; dx = 0; dy = (ch - dh) / 2; }
      } else {
        if (vRatio > cRatio) { dw = cw; dh = cw / vRatio; dx = 0; dy = (ch - dh) / 2; }
        else { dh = ch; dw = ch * vRatio; dx = (cw - dw) / 2; dy = 0; }
      }
      return { dx, dy, dw, dh };
    }

    // Exercise ID normalizer so upper-body lifts never check lower-body joints
    function resolveAiLiftId(rawId) {
      const s = String(rawId || '').toLowerCase();
      if (s.includes('bench') || s.includes('press')) return 'bench';
      if (s.includes('lat') || s.includes('pull')) return 'lat';
      if (s.includes('dead') || s.includes('sumo') || s.includes('rack')) return 'deadlift';
      return 'squat';
    }

    function ang3(a, b, c) {
      if (!a || !b || !c) return 0;
      const v1x = a.x - b.x, v1y = a.y - b.y;
      const v2x = c.x - b.x, v2y = c.y - b.y;
      const dot = v1x * v2x + v1y * v2y;
      const m1 = Math.hypot(v1x, v1y), m2 = Math.hypot(v2x, v2y);
      if (m1 < 1e-6 || m2 < 1e-6) return 0;
      return Math.round(Math.acos(Math.max(-1, Math.min(1, dot / (m1 * m2)))) * 180 / Math.PI);
    }

    // =========================================================================
    // 2. GROUNDED DATA CATALOG (PMC / PubMed + Real Verified Media Assets)
    // =========================================================================
    const FPS = 25;
    const LINKS = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]];

    const LIFTS = {
      squat: {
        id: 'squat', name: 'Barbell Back Squat', short: 'Squat', meta: 'Compound · Push · Ngang 90°', joint: 'Góc gối',
        video: 'https://ymove.app/api/free/fd0eaa34-d14b-4421-b41c-1669f93253b3',
        poster: '/assets/posters/squat_preview.jpg', anatomy: '/assets/anatomy/squat.jpg', dur: 14.0,
        inlineCue: 'Hông hạ ngang gối, đạp đều cả bàn chân khi đứng lên.',
        muscleText: 'Chính: Đùi trước · Phụ: Mông lớn · Ổn định: Core, lưng dưới',
        gauge: { label: 'Độ sâu gối', min: 60, max: 180 },
        props: { short: [60, 90], avg: [65, 100], long: [75, 105] },
        repRule: { down: 100, up: 155, mode: 'min', targetMin: 60, targetMax: 100, minRom: 50, minDurMs: 500, optMaxDurMs: 8000, slowWarnMs: 10000, isAngleHeuristic: false },
        scienceRef: {
          title: 'Back Squat — góc gối trong (180° = thẳng)',
          measured: 'Quarter 110–140° · Half 80–100° · Parallel 60–70° · Deep 25° (−59% lực nén gối).',
          hysteresis: 'Đáy mục tiêu ≤ 100° (ranh giới Half/Parallel), đứng dậy ≥ 155° (biên trễ chống nhiễu).',
          cite: 'PMC10143703 (2023) · PMC10987311 (2024)',
          url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10143703/'
        },
        markers: [
          { t: 0.00, label: 'Bắt đầu', color: '#C93B2B' },
          { t: 0.50, label: 'Điểm đáy', color: '#248A3D', key: true },
          { t: 0.90, label: 'Đứng thẳng', color: '#0071E3' }
        ],
        phases: [{ t: 0.36, n: 'Pha hạ' }, { t: 0.55, n: 'Điểm đáy' }, { t: 0.85, n: 'Pha đẩy' }, { t: 1.0, n: 'Đứng thẳng' }],
        faults: [
          { id: 'ok', label: 'Đúng form', score: 92, status: 'Đạt chuẩn', cls: 'bg-emerald-50 text-emerald-700', obs: 'Hông xuống ngang gối tốt, trục lưng thẳng suốt pha đẩy.', cue: 'Duy trì nhịp hạ 2 giây và đạp đều cả bàn chân.', min: 80, max: 175 },
          { id: 'shallow', label: 'Chưa đủ sâu', score: 71, status: 'Cần chỉnh', cls: 'bg-amber-50 text-amber-700', obs: 'Dừng lại sớm ở nửa trên nên biên độ mông và đùi chưa đủ.', cue: 'Giảm nhẹ tạ 10%, hạ chậm tới khi đùi song song sàn.', min: 112, max: 175 },
          { id: 'cave', label: 'Sụp gối', score: 54, status: 'Rủi ro cao', cls: 'bg-red-50 text-red-700', obs: 'Hai gối khép vào trong ở điểm đáy khi bắt đầu đạp lên.', cue: 'Xoắn nhẹ hai bàn chân ra ngoài như xé mặt sàn.', min: 72, max: 168 }
        ]
      },
      deadlift: {
        id: 'deadlift', name: 'Barbell Deadlift', short: 'Deadlift', meta: 'Compound · Hinge · Ngang 90°', joint: 'Góc hông',
        video: 'https://ymove.app/api/free/b59952ca-1551-4c07-835d-ab78bfe9953c',
        poster: '/assets/posters/deadlift_preview.jpg', anatomy: '/assets/anatomy/deadlift.jpg', dur: 20.0,
        inlineCue: 'Kéo sát ống chân, nén bụng và giữ lưng phẳng trước khi tách tạ.',
        muscleText: 'Chính: Mông, đùi sau · Phụ: Lưng dưới · Ổn định: Cầu vai, core',
        gauge: { label: 'Góc hông khóa đỉnh', min: 60, max: 190 },
        props: { short: [155, 180], avg: [155, 182], long: [150, 178] },
        repRule: { down: 115, up: 155, mode: 'max', targetMin: 155, targetMax: 185, minRom: 38, minDurMs: 500, optMaxDurMs: 8000, slowWarnMs: 10000, isAngleHeuristic: false },
        scienceRef: {
          title: 'Deadlift — ROM hông & khóa đỉnh',
          measured: 'ROM hông pha kéo 1: 38.3 ± 6.1° · ROM gối: 33.4 ± 6.9° · Khóa thân ~144–155°.',
          hysteresis: 'min ROM 38° bám sát trung bình y văn; hạ ≤ 115° ↔ khóa ≥ 155°.',
          cite: 'PMC12148905 (2025) · PMC9282110 (2022)',
          url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12148905/'
        },
        markers: [
          { t: 0.00, label: 'Đặt sàn', color: '#C93B2B' },
          { t: 0.50, label: 'Khóa đỉnh', color: '#248A3D', key: true },
          { t: 0.90, label: 'Hạ tạ', color: '#0071E3' }
        ],
        phases: [{ t: 0.36, n: 'Kéo lên' }, { t: 0.56, n: 'Khóa đỉnh' }, { t: 0.86, n: 'Hạ tạ' }, { t: 1.0, n: 'Đặt sàn' }],
        faults: [
          { id: 'ok', label: 'Đúng form', score: 94, status: 'Đạt chuẩn', cls: 'bg-emerald-50 text-emerald-700', obs: 'Lưng giữ phẳng vững, thanh đòn sát thân và khóa hông gọn.', cue: 'Siết chặt xô trước khi nhấc thanh đòn rời sàn.', min: 68, max: 176, inv: true },
          { id: 'hips', label: 'Hông lên sớm', score: 68, status: 'Cần chỉnh', cls: 'bg-amber-50 text-amber-700', obs: 'Hông nhấc nhanh hơn vai khi tách tạ, dồn lực vào lưng dưới.', cue: 'Đạp sàn ra xa bằng hai chân thay vì giật lưng lên.', min: 68, max: 152, inv: true },
          { id: 'round', label: 'Cong lưng dưới', score: 48, status: 'Rủi ro cao', cls: 'bg-red-50 text-red-700', obs: 'Thắt lưng cong rõ khi vừa nhấc tạ và lúc hạ xuống.', cue: 'Hạ mức tạ ngay, nén bụng và hướng ngực lên trước khi kéo.', min: 62, max: 138, inv: true }
        ]
      },
      bench: {
        id: 'bench', name: 'Barbell Bench Press', short: 'Bench Press', meta: 'Compound · Push · Chéo 45°', joint: 'Góc khuỷu',
        video: 'https://ymove.app/api/free/dd7e706c-2086-4f4b-867f-d7fece2f720d',
        poster: '/assets/posters/bench_preview.jpg', anatomy: '/assets/anatomy/bench-press.jpg', dur: 14.84,
        inlineCue: 'Khép bả vai ghìm xuống ghế, giữ khuỷu chếch 45°–60°.',
        muscleText: 'Chính: Ngực lớn · Phụ: Tay sau · Ổn định: Vai trước',
        gauge: { label: 'Góc khuỷu khóa đỉnh', min: 70, max: 185 },
        props: { short: [155, 180], avg: [150, 178], long: [148, 175] },
        repRule: { down: 95, up: 150, mode: 'min', targetMin: 75, targetMax: 95, minRom: 50, minDurMs: 500, optMaxDurMs: 8000, slowWarnMs: 10000, isAngleHeuristic: false },
        scienceRef: {
          title: 'Bench Press — góc khuỷu chạm ngực',
          measured: 'Độ rộng tay chuẩn 165–200% BAD → khuỷu ≈ 90° khi chạm ngực. ≥ 200% BAD gây rủi ro vai.',
          hysteresis: 'Đáy ≤ 95° (vùng ~90°), khóa tay ≥ 150° (biên trễ kỹ thuật).',
          cite: 'PMC5968970 (2017)',
          url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5968970/'
        },
        markers: [
          { t: 0.00, label: 'Bắt đầu', color: '#C93B2B' },
          { t: 0.50, label: 'Chạm ngực', color: '#248A3D', key: true },
          { t: 0.90, label: 'Khóa tay', color: '#0071E3' }
        ],
        phases: [{ t: 0.36, n: 'Hạ tạ' }, { t: 0.55, n: 'Chạm ngực' }, { t: 0.85, n: 'Đẩy lên' }, { t: 1.0, n: 'Khóa tay' }],
        faults: [
          { id: 'ok', label: 'Đúng form', score: 91, status: 'Đạt chuẩn', cls: 'bg-emerald-50 text-emerald-700', obs: 'Hạ tạ kiểm soát tốt, góc khuỷu an toàn và khóa đỉnh đều.', cue: 'Tưởng tượng bẻ cong nhẹ thanh đòn khi đẩy lên.', min: 85, max: 173 },
          { id: 'short', label: 'Thiếu biên độ', score: 74, status: 'Cần chỉnh', cls: 'bg-amber-50 text-amber-700', obs: 'Dừng sớm ở gần đỉnh hoặc chưa chạm xuống sát ngực.', cue: 'Dừng 0.5s tại ngực rồi đẩy thẳng tay dứt khoát.', min: 102, max: 152 },
          { id: 'flare', label: 'Xòe khuỷu 90°', score: 58, status: 'Rủi ro vai', cls: 'bg-red-50 text-red-700', obs: 'Khuỷu mở quá rộng gây áp lực lớn lên khớp vai trước.', cue: 'Thu khuỷu hơi chếch về sườn thành hình mũi tên.', min: 76, max: 162 }
        ]
      },
      lat: {
        id: 'lat', name: 'Lat Pulldown', short: 'Lat Pulldown', meta: 'Compound · Pull · Chéo sau 45°', joint: 'Góc khuỷu',
        video: 'https://ymove.app/api/free/a695c691-cf4f-4d93-92e4-b832c08de504',
        poster: '/assets/posters/lat_preview.jpg', anatomy: '/assets/anatomy/pull-up.jpg', dur: 18.24,
        inlineCue: 'Kéo khuỷu xuống hông, ghìm vai tránh rụt cổ và ngả lưng quá đà.',
        muscleText: 'Chính: Lưng rộng (Xô) · Phụ: Tay trước · Ổn định: Cơ trám',
        gauge: { label: 'Góc khuỷu tại đỉnh kéo', min: 35, max: 180 },
        props: { short: [45, 78], avg: [45, 85], long: [42, 80] },
        repRule: { down: 95, up: 140, mode: 'min', targetMin: 45, targetMax: 85, minRom: 40, minDurMs: 500, optMaxDurMs: 8000, slowWarnMs: 10000, isAngleHeuristic: true },
        scienceRef: {
          title: 'Lat Pulldown — lưu ý giới hạn y văn',
          measured: 'Y văn tập trung độ rộng tay (1.0–1.5× BAD), ngả lưng 30° (EMG vai sau p=0.011), tham chiếu 120°.',
          hysteresis: 'Chưa có 1 góc khuỷu đỉnh cố định duy nhất — 95°↔140° là ngưỡng tương đối theo biên độ cá nhân.',
          cite: 'PMC12452428 (2025) · PMC11667758 (2024)',
          url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12452428/'
        },
        markers: [
          { t: 0.00, label: 'Duỗi tay', color: '#C93B2B' },
          { t: 0.50, label: 'Siết đỉnh', color: '#248A3D', key: true },
          { t: 0.90, label: 'Thả lên', color: '#0071E3' }
        ],
        phases: [{ t: 0.36, n: 'Kéo xuống' }, { t: 0.55, n: 'Siết đỉnh' }, { t: 0.85, n: 'Thả lên' }, { t: 1.0, n: 'Duỗi tay' }],
        faults: [
          { id: 'ok', label: 'Đúng form', score: 93, status: 'Đạt chuẩn', cls: 'bg-emerald-50 text-emerald-700', obs: 'Kéo ngang xương đòn gọn, thân người giữ yên không vung.', cue: 'Kéo hai khuỷu hướng xuống túi quần sau.', min: 56, max: 172 },
          { id: 'half', label: 'Nửa biên độ', score: 69, status: 'Cần chỉnh', cls: 'bg-amber-50 text-amber-700', obs: 'Chưa kéo xuống đủ sâu hoặc chưa thả thẳng vai trên đỉnh.', cue: 'Dừng 0.5s sát ngực trên rồi thả chậm 2 giây.', min: 92, max: 152 },
          { id: 'swing', label: 'Ngả lưng lấy đà', score: 56, status: 'Giảm hiệu quả', cls: 'bg-red-50 text-red-700', obs: 'Ngả sau quá sâu để giật tạ, giảm lực vào cơ xô.', cue: 'Khóa chặt đùi dưới đệm và giữ ngực cố định.', min: 60, max: 165 }
        ]
      }
    };

    // Full 12 real anatomy-plate exercises (reusing every single verified VM asset token!)
    const EXERCISE_DB = [
      { id: 'squat', name: 'Barbell Back Squat', muscleGroup: 'legs', groupLabel: 'Đùi trước', equip: 'gym', equipLabel: 'Thanh đòn', anatomy: '/assets/anatomy/squat.jpg', poster: '/assets/posters/squat_preview.jpg', video: LIFTS.squat.video, aiLiftId: 'squat', heavyBack: true, cue: 'Hông hạ ngang gối, đạp đều bàn chân.' },
      { id: 'goblet', name: 'Goblet Squat', muscleGroup: 'legs', groupLabel: 'Đùi trước', equip: 'home', equipLabel: 'Tạ đơn', anatomy: '__IMG_GOBLET__', aiLiftId: 'squat', heavyBack: false, cue: 'Giữ tạ sát ngực, lưng thẳng dễ xuống sâu.' },
      { id: 'bw_squat', name: 'Bodyweight Squat', muscleGroup: 'legs', groupLabel: 'Đùi trước', equip: 'home', equipLabel: 'Bodyweight', anatomy: '__IMG_BW_SQUAT__', aiLiftId: 'squat', heavyBack: false, cue: 'Kiểm soát nhịp 2 giây xuống, 1 giây lên.' },
      { id: 'deadlift', name: 'Barbell Deadlift', muscleGroup: 'posterior', groupLabel: 'Mông / Đùi sau', equip: 'gym', equipLabel: 'Thanh đòn', anatomy: '/assets/anatomy/deadlift.jpg', poster: '/assets/posters/deadlift_preview.jpg', video: LIFTS.deadlift.video, aiLiftId: 'deadlift', heavyBack: true, cue: 'Thanh đòn sát ống chân, nén bụng chặt.' },
      { id: 'sumo', name: 'Sumo Deadlift', muscleGroup: 'posterior', groupLabel: 'Mông / Đùi sau', equip: 'gym', equipLabel: 'Thanh đòn', anatomy: '__IMG_SUMO__', aiLiftId: 'deadlift', heavyBack: false, cue: 'Đứng rộng, thân dựng thẳng giảm tải lưng dưới.' },
      { id: 'rack_pull', name: 'Rack Pull', muscleGroup: 'posterior', groupLabel: 'Mông / Đùi sau', equip: 'gym', equipLabel: 'Thanh đòn', anatomy: '__IMG_RACK_PULL__', aiLiftId: 'deadlift', heavyBack: true, cue: 'Rút ngắn biên độ, tập trung khóa hông.' },
      { id: 'bench', name: 'Barbell Bench Press', muscleGroup: 'chest', groupLabel: 'Ngực', equip: 'gym', equipLabel: 'Thanh đòn', anatomy: '/assets/anatomy/bench-press.jpg', poster: '/assets/posters/bench_preview.jpg', video: LIFTS.bench.video, aiLiftId: 'bench', heavyBack: false, cue: 'Khép bả vai, khuỷu chếch 45°–60°.' },
      { id: 'db_bench', name: 'Dumbbell Bench Press', muscleGroup: 'chest', groupLabel: 'Ngực', equip: 'home', equipLabel: 'Tạ đơn', anatomy: '__IMG_DB_BENCH__', aiLiftId: 'bench', heavyBack: false, cue: 'Tự do cổ tay, thân thiện hơn với khớp vai.' },
      { id: 'smith_bench', name: 'Smith Bench Press', muscleGroup: 'chest', groupLabel: 'Ngực', equip: 'gym', equipLabel: 'Máy Smith', anatomy: '__IMG_SMITH_BENCH__', aiLiftId: 'bench', heavyBack: false, cue: 'Quỹ đạo cố định, an toàn khi tập một mình.' },
      { id: 'lat', name: 'Lat Pulldown', muscleGroup: 'back', groupLabel: 'Lưng / Xô', equip: 'gym', equipLabel: 'Máy cáp', anatomy: '/assets/anatomy/pull-up.jpg', poster: '/assets/posters/lat_preview.jpg', video: LIFTS.lat.video, aiLiftId: 'lat', heavyBack: false, cue: 'Kéo khuỷu xuống hông, không giật lưng.' },
      { id: 'neutral_pullup', name: 'Neutral-Grip Pull-up', muscleGroup: 'back', groupLabel: 'Lưng / Xô', equip: 'home', equipLabel: 'Xà đơn', anatomy: '__IMG_NEUTRAL_PULLUP__', aiLiftId: 'lat', heavyBack: false, cue: 'Hai lòng bàn tay hướng nhau, êm khớp vai.' },
      { id: 'assisted_pullup', name: 'Assisted Pull-up', muscleGroup: 'back', groupLabel: 'Lưng / Xô', equip: 'gym', equipLabel: 'Máy trợ lực', anatomy: '__IMG_ASSISTED_PULLUP__', aiLiftId: 'lat', heavyBack: false, cue: 'Giữ kiểm soát toàn biên độ kéo xô.' }
    ];
    const EX_BY_ID = Object.fromEntries(EXERCISE_DB.map(e => [e.id, e]));

    const DAY_NAMES = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    const DAY_FULL = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
    const GOAL_PROFILES = {
      hypertrophy: { label: 'Tăng cơ', reps: '8–12', sets: 4, note: 'Ưu tiên tổng volume và nhịp hạ có kiểm soát.' },
      strength: { label: 'Sức mạnh', reps: '4–6', sets: 5, note: 'Tải nặng hơn, nghỉ dài giữa hiệp.' },
      fatloss: { label: 'Sức bền / Giảm mỡ', reps: '12–15', sets: 3, note: 'Giữ nhịp đều và thời gian nghỉ ngắn.' }
    };
    const EQUIP_LABELS = { gym: 'Phòng gym đầy đủ', home: 'Tạ đơn / Tại nhà' };
    const PAIN_LABELS = { lower_back: 'Lưng dưới', shoulder: 'Vai', knee: 'Gối' };
    const DEFAULT_QUIZ = { goal: 'hypertrophy', equipment: 'gym', pains: [] };

    const SEED_LOG = [
      { id: 1, date: '2026-12-18', lift: 'Squat', weight: 70, rpe: 8, score: 71, pain: 'Không', note: 'Set 3 hơi dừng cao', src: 'Mẫu' },
      { id: 2, date: '2026-12-19', lift: 'Deadlift', weight: 90, rpe: 9, score: 68, pain: 'Lưng dưới', note: 'Hông lên sớm ở rep 4', src: 'Mẫu' },
      { id: 3, date: '2026-12-20', lift: 'Bench Press', weight: 60, rpe: 8, score: 91, pain: 'Không', note: 'Khuỷu ổn định', src: 'Mẫu' },
      { id: 4, date: '2026-12-21', lift: 'Lat Pulldown', weight: 55, rpe: 7, score: 93, pain: 'Không', note: 'Đỉnh kéo gọn', src: 'Mẫu' }
    ];

    // =========================================================================
    // 3. HELPERS, STATE & BULLETPROOF LOCALSTORAGE SANITIZERS
    // =========================================================================
    const STORE_KEY = 'formlab_main_state_v1';
    const PLAN_KEY = 'formlab_main_plan_v1';

    const esc = v => String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

    const hasValidScore = r => r && r.score !== null && r.score !== undefined && r.score !== '' && Number.isFinite(Number(r.score));
    const isFlaggedRow = r => {
      const hasPain = Boolean(r && r.pain && String(r.pain).trim() && r.pain !== 'Không');
      return (hasValidScore(r) && Number(r.score) < 75) || hasPain;
    };

    function parseAvgReps(rStr) {
      const nums = String(rStr || '').match(/\d+/g);
      if (!nums || !nums.length) return 10;
      if (nums.length === 1) return Number(nums[0]);
      return (Number(nums[0]) + Number(nums[1])) / 2;
    }

    function sanitizeLog(arr) {
      if (!Array.isArray(arr)) return JSON.parse(JSON.stringify(SEED_LOG));
      return arr.filter(r => r && typeof r === 'object').map((r, i) => ({
        id: r.id != null ? r.id : `log-${i}-${Date.now()}`,
        date: typeof r.date === 'string' && r.date ? r.date : new Date().toISOString().slice(0, 10),
        lift: (r.lift && String(r.lift).trim()) || 'Khác',
        weight: Number.isFinite(Number(r.weight)) ? Math.min(400, Math.max(0, Number(r.weight))) : 0,
        rpe: r.rpe != null ? String(r.rpe) : '8',
        score: hasValidScore(r) ? Math.max(0, Math.min(100, Number(r.score))) : null,
        pain: (r.pain && String(r.pain).trim()) ? String(r.pain) : 'Không',
        note: typeof r.note === 'string' ? r.note : '',
        src: (r.src && String(r.src).trim()) || 'Mẫu'
      }));
    }

    function sanitizePlanState(p) {
      const fallback = {
        stage: 'wizard', wizStep: 0,
        quiz: JSON.parse(JSON.stringify(DEFAULT_QUIZ)),
        selectedOptionIdx: 0, planTitle: '', activeDay: 0, days: []
      };
      if (!p || typeof p !== 'object') return fallback;
      const quiz = (p.quiz && typeof p.quiz === 'object') ? {
        ...JSON.parse(JSON.stringify(DEFAULT_QUIZ)),
        ...p.quiz,
        pains: Array.isArray(p.quiz.pains) ? p.quiz.pains.filter(Boolean) : []
      } : JSON.parse(JSON.stringify(DEFAULT_QUIZ));
      const validDays = Array.isArray(p.days) && p.days.length === 7
        ? p.days.map(d => ({
            focus: (d && typeof d.focus === 'string') ? d.focus : 'Nghỉ',
            done: Boolean(d && d.done),
            items: (d && Array.isArray(d.items)) ? d.items.filter(it => it && it.exId && EX_BY_ID[it.exId]).map(it => ({
              exId: String(it.exId),
              sets: Math.max(1, Math.min(10, Number.isFinite(Number(it.sets)) ? Math.round(Number(it.sets)) : 3)),
              reps: String(it.reps || '').trim().slice(0, 16) || '8–12',
              weight: Math.min(400, Math.max(0, Number.isFinite(Number(it.weight)) ? Number(it.weight) : 0))
            })) : []
          }))
        : [];
      const activeDay = (Number.isInteger(p.activeDay) && p.activeDay >= 0 && p.activeDay <= 6) ? p.activeDay : 0;
      const stage = (p.stage === 'active' && validDays.length === 7) ? 'active' : (p.stage === 'advice' ? 'advice' : 'wizard');
      return {
        stage,
        wizStep: (Number.isInteger(p.wizStep) && p.wizStep >= 0 && p.wizStep <= 2) ? p.wizStep : 0,
        quiz,
        selectedOptionIdx: Number.isInteger(p.selectedOptionIdx) ? Math.max(0, p.selectedOptionIdx) : 0,
        planTitle: typeof p.planTitle === 'string' ? p.planTitle : '',
        activeDay,
        days: validDays
      };
    }

    const st = (() => {
      try {
        const raw = localStorage.getItem(STORE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            tab: 'studio', role: 'client', lift: 'squat', fault: 'ok', mode: 'split', prop: 'avg',
            tNorm: 0, playing: false, speed: 1, mirror: false, loopA: null, loopB: null,
            onlyFlag: false, filterLift: 'ALL', filterSrc: 'ALL',
            ptNotes: (parsed.ptNotes && typeof parsed.ptNotes === 'object') ? parsed.ptNotes : {},
            log: sanitizeLog(parsed.log)
          };
        }
      } catch (e) {}
      return {
        tab: 'studio', role: 'client', lift: 'squat', fault: 'ok', mode: 'split', prop: 'avg',
        tNorm: 0, playing: false, speed: 1, mirror: false, loopA: null, loopB: null,
        onlyFlag: false, filterLift: 'ALL', filterSrc: 'ALL', ptNotes: {},
        log: sanitizeLog(null)
      };
    })();

    let planState = (() => {
      try {
        const raw = localStorage.getItem(PLAN_KEY);
        if (raw) return sanitizePlanState(JSON.parse(raw));
      } catch (e) {}
      return sanitizePlanState(null);
    })();

    const persist = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify({ log: st.log, ptNotes: st.ptNotes })); } catch (e) {} };
    const savePlan = () => { try { localStorage.setItem(PLAN_KEY, JSON.stringify(planState)); } catch (e) {} };

    let toastTimer = null;
    function showToast(msg, actionLabel, onAction) {
      const host = document.getElementById('toastHost');
      if (!host) return;
      if (toastTimer) clearTimeout(toastTimer);
      host.innerHTML = `<div class="island-toast pointer-events-auto px-4 py-2 text-[12.5px] font-medium flex items-center gap-3">
        <span>${esc(msg)}</span>
        ${actionLabel ? `<button type="button" id="toastActBtn" class="text-amber-300 font-semibold underline underline-offset-2">${esc(actionLabel)}</button>` : ''}
      </div>`;
      if (actionLabel && onAction) {
        document.getElementById('toastActBtn')?.addEventListener('click', () => {
          onAction(); host.innerHTML = '';
        });
      }
      toastTimer = setTimeout(() => { host.innerHTML = ''; }, actionLabel ? 5000 : 2800);
    }

    function movePillThumb(trackId, thumbId) {
      const track = document.getElementById(trackId);
      const thumb = document.getElementById(thumbId);
      if (!track || !thumb) return;
      const active = track.querySelector('.pill-btn.active');
      if (!active) return;
      thumb.style.width = `${active.offsetWidth}px`;
      thumb.style.transform = `translateX(${active.offsetLeft - 3}px)`;
    }
    function syncAllThumbs() {
      movePillThumb('navPill', 'navThumb');
      movePillThumb('rolePill', 'roleThumb');
      movePillThumb('liftPill', 'liftThumb');
      movePillThumb('modePill', 'modeThumb');
    }

    // =========================================================================
    // 4. NAVIGATION & ROLE SWITCHING
    // =========================================================================
    function setTab(id) {
      if (id !== 'live') stopLiveSession(false);
      if (id !== 'studio') { const sv = document.getElementById('studioVideo'); if (sv && !sv.paused) sv.pause(); st.playing = false; syncPlayBtn(); }
      st.tab = id;
      ['studio', 'live', 'video', 'plan', 'log'].forEach(t => {
        document.getElementById(`view-${t}`)?.classList.toggle('hidden', t !== id);
      });
      document.querySelectorAll('#navPill [data-tab]').forEach(b => b.classList.toggle('active', b.getAttribute('data-tab') === id));
      document.querySelectorAll('[data-mtab]').forEach(b => b.classList.toggle('active', b.getAttribute('data-mtab') === id));
      document.querySelectorAll('[data-mnav]').forEach(b => b.classList.toggle('active', b.getAttribute('data-mnav') === id));
      if (id === 'log') renderLog();
      if (id === 'plan') renderPlan();
      if (id === 'live') renderScienceBox(resolveAiLiftId(document.getElementById('liveLift').value));
      requestAnimationFrame(syncAllThumbs);
    }
    document.querySelectorAll('#navPill [data-tab]').forEach(b => b.addEventListener('click', () => setTab(b.getAttribute('data-tab'))));
    document.querySelectorAll('[data-mtab]').forEach(b => b.addEventListener('click', () => setTab(b.getAttribute('data-mtab'))));
    document.querySelectorAll('#rolePill [data-role]').forEach(b => b.addEventListener('click', () => {
      st.role = b.getAttribute('data-role');
      document.querySelectorAll('#rolePill [data-role]').forEach(x => x.classList.toggle('active', x === b));
      document.getElementById('ptNoteWrap').classList.toggle('hidden', st.role !== 'pt');
      syncAllThumbs();
    }));

    // =========================================================================
    // 5. STUDIO VIEW LOGIC
    // =========================================================================
    let studioRaf = null, studioLastTs = 0;

    function angleAt(fault, tNorm) {
      const wave = 0.5 - 0.5 * Math.cos(Math.min(1, Math.max(0, tNorm)) * Math.PI * 2);
      return Math.round(fault.inv ? (fault.min + (fault.max - fault.min) * wave) : (fault.max - (fault.max - fault.min) * wave));
    }

    function syncPlayBtn() {
      const b = document.getElementById('playToggleBtn');
      if (b) b.textContent = st.playing ? 'Dừng' : 'Phát';
    }

    function updateStudioFrame() {
      const ex = LIFTS[st.lift];
      const f = ex.faults.find(x => x.id === st.fault) || ex.faults[0];
      const ang = angleAt(f, st.tNorm);
      const sec = st.tNorm * ex.dur;
      const frame = Math.round(sec * FPS);
      const totalF = Math.round(ex.dur * FPS);
      const ph = ex.phases.find(p => st.tNorm <= p.t) || ex.phases[ex.phases.length - 1];

      document.getElementById('studioPhaseTxt').textContent = ph.n;
      document.getElementById('studioAngleTxt').textContent = `${ang}°`;
      document.getElementById('studioScrub').value = String(Math.round(st.tNorm * 1000));
      document.getElementById('studioFrameTxt').textContent = `Khung ${frame} / ${totalF} · ${sec.toFixed(1)} / ${ex.dur.toFixed(1)}s`;
      document.getElementById('gaugeVal').textContent = `${ang}°`;

      const g = ex.gauge;
      const pct = Math.max(0, Math.min(100, ((ang - g.min) / (g.max - g.min)) * 100));
      document.getElementById('gaugeDot').style.left = `calc(${pct}% - 5px)`;
      const [zMin, zMax] = ex.props[st.prop];
      const zL = Math.max(0, ((zMin - g.min) / (g.max - g.min)) * 100);
      const zR = Math.min(100, ((zMax - g.min) / (g.max - g.min)) * 100);
      const gz = document.getElementById('gaugeZone');
      gz.style.left = `${zL}%`; gz.style.width = `${Math.max(4, zR - zL)}%`;
      document.getElementById('gaugeMin').textContent = `${g.min}°`;
      document.getElementById('gaugeMax').textContent = `${g.max}°`;
      document.getElementById('gaugeTarget').textContent = `Mục tiêu ${zMin}°–${zMax}°`;
    }

    function renderStudio() {
      const ex = LIFTS[st.lift];
      const f = ex.faults.find(x => x.id === st.fault) || ex.faults[0];
      document.getElementById('studioTitle').textContent = ex.name;
      document.getElementById('studioInlineCue').textContent = ex.inlineCue;
      document.getElementById('studioMeta').textContent = ex.meta;
      document.getElementById('studioJointTxt').textContent = ex.joint;
      document.getElementById('studioMuscleTxt').textContent = ex.muscleText;
      document.getElementById('studioPoster').src = ex.poster;
      document.getElementById('studioAnatomyImg').src = ex.anatomy;
      document.getElementById('studioPoster').style.transform = st.mirror ? 'scaleX(-1)' : 'none';
      document.getElementById('studioVideo').style.transform = st.mirror ? 'scaleX(-1)' : 'none';

      document.getElementById('studioScore').textContent = String(f.score);
      const badge = document.getElementById('studioStatusBadge');
      badge.textContent = f.status;
      badge.className = `px-2.5 py-1 rounded-full text-[11.5px] font-semibold ${f.cls}`;
      document.getElementById('studioObs').textContent = f.obs;
      document.getElementById('studioCue').textContent = f.cue;
      document.getElementById('gaugeLabel').textContent = ex.gauge.label;
      document.getElementById('ptNoteInput').value = st.ptNotes[ex.id] || '';

      document.getElementById('faultList').innerHTML = ex.faults.map(item => `
        <button type="button" data-fault="${item.id}" class="fault-row ${item.id === st.fault ? 'active' : ''}">
          <span>${esc(item.label)}</span>
          <span class="tabular-nums font-semibold">${item.score}</span>
        </button>`).join('');
      document.querySelectorAll('[data-fault]').forEach(b => b.addEventListener('click', () => {
        st.fault = b.getAttribute('data-fault'); renderStudio();
      }));

      document.getElementById('studioMarkers').innerHTML = ex.markers.map(m => `
        <button type="button" data-mk="${m.t}" class="tonal-btn px-2.5 py-1 text-[11px] tabular-nums">
          <span class="w-1.5 h-1.5 rounded-full" style="background:${m.color}"></span>${m.label} ${(m.t * ex.dur).toFixed(1)}s
        </button>`).join('');
      document.querySelectorAll('[data-mk]').forEach(b => b.addEventListener('click', () => {
        st.tNorm = Number(b.getAttribute('data-mk')); updateStudioFrame();
      }));

      const grid = document.getElementById('studioStageGrid');
      const vPane = document.getElementById('studioVideoPane');
      const aPane = document.getElementById('studioAnatomyPane');
      vPane.classList.toggle('hidden', st.mode === 'anatomy');
      aPane.classList.toggle('hidden', st.mode === 'video');
      grid.className = st.mode === 'split' ? 'grid grid-cols-1 sm:grid-cols-2 gap-4' : 'grid grid-cols-1 gap-4';

      updateStudioFrame();
      syncAllThumbs();
    }

    function studioTick(ts) {
      if (!st.playing) { studioRaf = null; return; }
      const dt = studioLastTs ? Math.min(0.1, (ts - studioLastTs) / 1000) : 0;
      studioLastTs = ts;
      const ex = LIFTS[st.lift];
      st.tNorm += (dt * st.speed) / ex.dur;
      const lo = st.loopA !== null ? st.loopA : 0;
      const hi = (st.loopB !== null && st.loopB > lo) ? st.loopB : 1;
      if (st.tNorm > hi) st.tNorm = lo;
      updateStudioFrame();
      studioRaf = requestAnimationFrame(studioTick);
    }

    document.querySelectorAll('#liftPill [data-lift]').forEach(b => b.addEventListener('click', () => {
      st.lift = b.getAttribute('data-lift'); st.fault = 'ok'; st.tNorm = 0; st.loopA = null; st.loopB = null;
      document.querySelectorAll('#liftPill [data-lift]').forEach(x => x.classList.toggle('active', x === b));
      document.getElementById('loopABtn').classList.remove('ab-on');
      document.getElementById('loopBBtn').classList.remove('ab-on');
      renderStudio();
    }));
    document.querySelectorAll('#modePill [data-mode]').forEach(b => b.addEventListener('click', () => {
      st.mode = b.getAttribute('data-mode');
      document.querySelectorAll('#modePill [data-mode]').forEach(x => x.classList.toggle('active', x === b));
      renderStudio();
    }));
    document.querySelectorAll('#propGroup [data-prop]').forEach(b => b.addEventListener('click', () => {
      st.prop = b.getAttribute('data-prop');
      document.querySelectorAll('#propGroup [data-prop]').forEach(x => {
        const on = x === b;
        x.className = on ? 'px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white text-ink shadow-sm' : 'px-2.5 py-0.5 rounded-full text-[11px] font-medium text-sec';
      });
      updateStudioFrame();
    }));
    document.getElementById('studioScrub').addEventListener('input', e => {
      st.tNorm = Number(e.target.value) / 1000; updateStudioFrame();
    });
    document.getElementById('playToggleBtn').addEventListener('click', () => {
      st.playing = !st.playing; syncPlayBtn();
      if (st.playing) { studioLastTs = 0; studioRaf = requestAnimationFrame(studioTick); }
    });
    document.getElementById('stepBackBtn').addEventListener('click', () => {
      st.playing = false; syncPlayBtn(); st.tNorm = Math.max(0, st.tNorm - 1 / (LIFTS[st.lift].dur * FPS)); updateStudioFrame();
    });
    document.getElementById('stepFwdBtn').addEventListener('click', () => {
      st.playing = false; syncPlayBtn(); st.tNorm = Math.min(1, st.tNorm + 1 / (LIFTS[st.lift].dur * FPS)); updateStudioFrame();
    });
    document.getElementById('loopABtn').addEventListener('click', () => {
      st.loopA = st.loopA === null ? st.tNorm : null;
      document.getElementById('loopABtn').classList.toggle('ab-on', st.loopA !== null);
    });
    document.getElementById('loopBBtn').addEventListener('click', () => {
      st.loopB = st.loopB === null ? st.tNorm : null;
      document.getElementById('loopBBtn').classList.toggle('ab-on', st.loopB !== null);
    });
    document.getElementById('studioMirrorBtn').addEventListener('click', () => {
      st.mirror = !st.mirror;
      document.getElementById('studioMirrorBtn').classList.toggle('active', st.mirror);
      renderStudio();
    });
    document.querySelectorAll('#speedGroup [data-spd]').forEach(b => b.addEventListener('click', () => {
      st.speed = Number(b.getAttribute('data-spd'));
      document.querySelectorAll('#speedGroup [data-spd]').forEach(x => x.classList.toggle('active', x === b));
    }));
    document.getElementById('studioJumpUploadBtn').addEventListener('click', () => setTab('video'));
    document.getElementById('ptNoteInput').addEventListener('input', e => {
      st.ptNotes[st.lift] = e.target.value; persist();
    });
    document.getElementById('saveStudioBtn').addEventListener('click', () => {
      const ex = LIFTS[st.lift];
      const f = ex.faults.find(x => x.id === st.fault) || ex.faults[0];
      const wtRaw = parseFloat(document.getElementById('studioWt').value);
      st.log.push({
        id: Date.now(), date: new Date().toISOString().slice(0, 10),
        lift: ex.short, weight: Number.isFinite(wtRaw) ? Math.min(400, Math.max(0, wtRaw)) : 0,
        rpe: document.getElementById('studioRpe').value, score: f.score,
        pain: document.getElementById('studioPain').value, note: f.label, src: 'Mẫu'
      });
      persist(); showToast(`Đã lưu ${ex.short} (${f.score} điểm)`);
    });

    // =========================================================================
    // 6. SHARED COACHING, GRADING & POSE HELPERS
    // =========================================================================
    function evaluateRep(liftId, minA, maxA) {
      const r = LIFTS[resolveAiLiftId(liftId)].repRule;
      if (r.mode === 'max') {
        if (maxA >= r.targetMin) return { label: 'Tốt', cls: 'text-emerald-700', score: 92 };
        if (maxA >= r.targetMin - 15) return { label: 'Thiếu khóa', cls: 'text-amber-700', score: 74 };
        return { label: 'Chưa đủ', cls: 'text-accent', score: 58 };
      }
      if (minA <= r.targetMax && minA >= r.targetMin - 12) return { label: 'Tốt', cls: 'text-emerald-700', score: 92 };
      if (minA <= r.targetMax + 15) return { label: 'Hơi nông', cls: 'text-amber-700', score: 73 };
      return { label: 'Chưa sâu', cls: 'text-accent', score: 56 };
    }

    function evaluatePoseCoach(lm, liftId, useLeft, ang) {
      const normId = resolveAiLiftId(liftId);
      const upperNow = (normId === 'bench' || normId === 'lat');
      const ids = upperNow
        ? (useLeft ? [11, 13, 15] : [12, 14, 16])
        : normId === 'deadlift'
          ? (useLeft ? [11, 23, 25] : [12, 24, 26])
          : (useLeft ? [23, 25, 27] : [24, 26, 28]);
      const bodyLbl = upperNow ? 'Vai–Khuỷu–Cổ tay' : (normId === 'deadlift' ? 'Vai–Hông–Gối' : 'Hông–Gối–Cổ chân');
      const minVis = Math.min(...ids.map(i => (lm[i] && lm[i].visibility) || 0));
      const inFrame = ids.every(i => lm[i] && lm[i].x > 0.02 && lm[i].x < 0.98 && lm[i].y > 0.02 && lm[i].y < 0.98);
      if (minVis < 0.35) {
        return {
          tone: 'warn', title: 'Góc quay chưa rõ điểm khớp',
          sub: `Cần thấy rõ ${bodyLbl} — thêm sáng hoặc lùi khỏi vật che khuất.`,
          checks: { body: inFrame ? 'warn' : 'err', dist: 'warn', angle: 'warn', conf: 'err' }
        };
      }
      if (!inFrame) {
        return {
          tone: 'warn', title: 'Cơ thể bị cắt khỏi khung',
          sub: `Lùi lại một chút để thấy trọn ${bodyLbl}.`,
          checks: { body: 'err', dist: 'warn', angle: 'ok', conf: 'ok' }
        };
      }
      return {
        tone: 'ok', title: `Đang theo dõi tốt · ${Math.round(ang)}°`,
        sub: `Đã khóa khớp ${bodyLbl} — giữ nhịp kiểm soát đều.`,
        checks: { body: 'ok', dist: 'ok', angle: 'ok', conf: 'ok' }
      };
    }

    function renderScienceBox(liftId) {
      const box = document.getElementById('liveScienceBody');
      if (!box) return;
      const ex = LIFTS[resolveAiLiftId(liftId)];
      const sr = ex.scienceRef;
      const tag = ex.repRule.isAngleHeuristic
        ? '<span class="rounded bg-amber-100 text-amber-800 px-1.5 py-0.5 text-[9.5px] font-medium">Ước lượng tương đối</span>'
        : '<span class="rounded bg-emerald-100 text-emerald-800 px-1.5 py-0.5 text-[9.5px] font-medium">Dựa trên y văn</span>';
      box.innerHTML = `
        <div class="flex items-center justify-between gap-2"><span class="font-semibold text-ink">${sr.title}</span>${tag}</div>
        <div><strong class="text-ink">Đo lường:</strong> ${sr.measured}</div>
        <div><strong class="text-ink">Thuật toán:</strong> ${sr.hysteresis}</div>
        <div><strong class="text-ink">Thời lượng:</strong> 0.5–8.0 s tối ưu; từ chối &lt; 0.5 s; cảnh báo &gt; 10 s (Schoenfeld 2015, PubMed 25601394).</div>
        <div><strong class="text-ink">Lọc &amp; đếm:</strong> 1€ Filter (Casiez et al., CHI 2012) + AdaptiveRepCounter (PMC10692053).</div>
        <div><a href="${sr.url}" target="_blank" rel="noopener" class="text-accent hover:underline font-medium">${sr.cite} ↗</a></div>`;
    }

    // =========================================================================
    // 7. LIVE CAMERA (DUAL MODE: MOBILE RECORD + PC/WEB)
    // =========================================================================
    let mp = null, liveStream = null, liveRaf = null, liveActive = false, liveSim = false;
    let liveFacing = 'user', liveMirror = true, liveVoice = false, lastSpoken = 0;
    let liveReps = 0, liveLastScore = null, liveStartTs = 0, liveFrames = 0, liveFpsTs = 0;
    let camMode = window.innerWidth < 768 ? 'mobile' : 'web';
    let camTimerSec = 0, camCountdownId = null, simState = 'active';
    const liveAngleFilter = new OneEuroFilter(1.0, 0.007, 1.0);
    const liveRepEngine = new AdaptiveRepCounter();
    let calibActive = false, calibStartMs = 0, calibSamples = [], calibBaseline = null, calibStd = null;

    function resetCalibration() {
      calibActive = false; calibStartMs = 0; calibSamples = []; calibBaseline = null; calibStd = null;
      const el = document.getElementById('liveCalibStatus');
      if (el) { el.classList.add('hidden'); el.textContent = ''; }
      const btn = document.getElementById('calib3sBtn');
      if (btn) { btn.disabled = false; btn.textContent = 'Hiệu chuẩn 3s'; }
    }
    const livePath = [];

    function speakCue(text) {
      if (!liveVoice || !('speechSynthesis' in window)) return;
      const now = Date.now();
      if (now - lastSpoken < 2600) return;
      lastSpoken = now;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'vi-VN'; u.rate = 1.05;
        window.speechSynthesis.speak(u);
      } catch (e) {}
    }

    function applyCoachBanner(info) {
      const b = document.getElementById('liveCoachBanner');
      if (!b) return;
      b.className = `coach-banner tone-${info.tone || 'dark'} absolute left-3.5 right-3.5 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:min-w-[300px] sm:max-w-[90%] px-4 py-2.5 flex items-start gap-2.5 pointer-events-none`;
      b.style.bottom = camMode === 'mobile' ? '156px' : '14px';
      const dotClr = info.tone === 'ok' ? 'bg-emerald-500' : info.tone === 'warn' ? 'bg-amber-500' : info.tone === 'err' ? 'bg-red-500' : 'bg-zinc-400';
      document.getElementById('liveBannerDot').className = `w-2.5 h-2.5 rounded-full shrink-0 mt-1 ${dotClr}`;
      document.getElementById('liveBannerTitle').textContent = info.title;
      document.getElementById('liveBannerSub').textContent = info.sub;
      document.getElementById('liveCue').textContent = `${info.title} — ${info.sub}`;
      if (info.checks) {
        ['body', 'dist', 'angle', 'conf'].forEach(k => {
          const el = document.getElementById(`chk${k[0].toUpperCase()}${k.slice(1)}`);
          if (el) el.className = `check-dot ${info.checks[k] || ''}`;
        });
      }
    }

    function setLiveBadge(txt, cls) {
      document.getElementById('liveModeTxt').textContent = txt;
      document.getElementById('liveModeDot').className = `w-1.5 h-1.5 rounded-full ${cls}`;
    }

    function syncShutterUi() {
      const sh = document.getElementById('camShutterBtn');
      const sp = document.getElementById('liveMobileStatPill');
      if (sh) sh.classList.toggle('recording', liveActive);
      if (sp) {
        sp.classList.toggle('hidden', !(camMode === 'mobile' && liveActive));
        sp.classList.toggle('inline-flex', camMode === 'mobile' && liveActive);
      }
    }

    function applyCamMode(mode) {
      camMode = mode;
      const isMob = mode === 'mobile';
      document.getElementById('liveLayoutGrid')?.classList.toggle('mobile-frame', isMob);
      const card = document.getElementById('liveStageCard');
      card.classList.toggle('bg-transparent', isMob);
      card.classList.toggle('shadow-none', isMob);
      card.classList.toggle('p-0', isMob);
      document.getElementById('mobileTopNav').classList.toggle('hidden', !isMob);
      document.getElementById('mobileTopNav').classList.toggle('flex', isMob);
      document.getElementById('mobileBottomBar').classList.toggle('hidden', !isMob);
      document.getElementById('mobileBottomBar').classList.toggle('flex', isMob);
      document.getElementById('liveHud').style.top = isMob ? '54px' : '14px';
      document.getElementById('liveCoachBanner').style.bottom = isMob ? '156px' : '14px';
      document.getElementById('camModeMobileBtn').className = isMob
        ? 'px-3 py-1 rounded-full text-[11.5px] font-semibold bg-white text-ink shadow-sm transition-all'
        : 'px-3 py-1 rounded-full text-[11.5px] font-medium text-sec transition-all';
      document.getElementById('camModeWebBtn').className = !isMob
        ? 'px-3 py-1 rounded-full text-[11.5px] font-semibold bg-white text-ink shadow-sm transition-all'
        : 'px-3 py-1 rounded-full text-[11.5px] font-medium text-sec transition-all';
      syncShutterUi();
      try { if (window.lucide) lucide.createIcons(); } catch (e) {}
    }

    function resetLiveStats() {
      liveReps = 0; liveLastScore = null;
      liveAngleFilter.reset();
      resetCalibration();
      liveRepEngine.reset();
      livePath.length = 0;
      liveFrames = 0; liveStartTs = performance.now(); liveFpsTs = liveStartTs;
      document.getElementById('liveAngle').textContent = '--°';
      document.getElementById('liveHudAngle').textContent = '--°';
      document.getElementById('liveReps').textContent = '0';
      document.getElementById('liveScore').textContent = '--';
      document.getElementById('mobRepTxt').textContent = '0 rep';
      document.getElementById('mobAngleTxt').textContent = '--°';
      document.getElementById('liveTimer').textContent = '00:00';
      document.getElementById('liveFps').textContent = '0 fps';
      document.getElementById('liveProgBar').style.width = '0%';
      document.getElementById('liveProgPct').textContent = '0%';
      document.getElementById('saveLiveBtn').disabled = true;
      const lid = resolveAiLiftId(document.getElementById('liveLift').value);
      const r = LIFTS[lid].repRule;
      document.getElementById('liveThreshTxt').textContent = `Mục tiêu: ${r.targetMin}°–${r.targetMax}°`;
      renderScienceBox(lid);
    }

    function stopLiveSession(resetUi = true) {
      if (camCountdownId) { clearInterval(camCountdownId); camCountdownId = null; }
      document.getElementById('liveCountdown')?.classList.add('hidden');
      liveActive = false; liveSim = false;
      if (liveRaf) { cancelAnimationFrame(liveRaf); liveRaf = null; }
      if (liveStream) { liveStream.getTracks().forEach(t => t.stop()); liveStream = null; }
      const lv = document.getElementById('liveVideo');
      if (lv) { lv.pause(); lv.srcObject = null; }
      const ctx = document.getElementById('liveOverlay')?.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      document.getElementById('liveHud')?.classList.add('hidden');
      document.getElementById('liveCoachBanner')?.classList.add('hidden');
      document.getElementById('simScenarioBar')?.classList.add('hidden');
      document.getElementById('stopLiveBtn')?.classList.add('hidden');
      document.getElementById('switchFacingBtn')?.classList.add('hidden');
      if (resetUi) {
        document.getElementById('liveEmpty')?.classList.remove('hidden');
        setLiveBadge('Sẵn sàng', 'bg-mut');
        document.getElementById('liveStatus').textContent = liveReps ? `Đã dừng · ${liveReps} rep` : 'Chưa bắt đầu.';
      }
      syncShutterUi();
    }

    function updateLiveTimerAndFps(now) {
      const sec = Math.floor((now - liveStartTs) / 1000);
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(sec % 60).padStart(2, '0');
      document.getElementById('liveTimer').textContent = `${mm}:${ss}`;
      liveFrames++;
      if (now - liveFpsTs >= 1000) {
        document.getElementById('liveFps').textContent = `${liveFrames} fps`;
        liveFrames = 0; liveFpsTs = now;
      }
    }

    function processLiveAngle(rawAng, rawLiftId, tSec) {
      const lid = resolveAiLiftId(rawLiftId);
      const r = LIFTS[lid].repRule;
      const smooth = liveAngleFilter.filter(rawAng, tSec);
      const ang = Math.round(smooth);
      document.getElementById('liveAngle').textContent = `${ang}°`;
      document.getElementById('liveHudAngle').textContent = `${ang}°`;
      document.getElementById('mobAngleTxt').textContent = `${ang}°`;

      const pct = Math.max(0, Math.min(100, Math.round(
        r.mode === 'max' ? ((ang - r.down) / Math.max(1, r.up - r.down)) * 100 : ((r.up - ang) / Math.max(1, r.up - r.down)) * 100
      )));
      document.getElementById('liveProgBar').style.width = `${pct}%`;
      document.getElementById('liveProgPct').textContent = `${pct}%`;

      // Calibration 3-second sampling window (computes baseline mean & camera jitter SD)
      if (calibActive) {
        calibSamples.push(smooth);
        const elapsed = (performance.now() - calibStartMs) / 1000;
        const rem = Math.max(0, 3.0 - elapsed);
        const btn = document.getElementById('calib3sBtn');
        if (btn) btn.textContent = `Đang đo ${rem.toFixed(1)}s`;
        applyCoachBanner({ tone: 'dark', title: `Đang hiệu chuẩn (${rem.toFixed(1)}s)`, sub: 'Giữ yên tư thế chuẩn trước khi bắt đầu rep đầu tiên.' });
        if (elapsed >= 3.0) {
          calibActive = false;
          if (btn) { btn.disabled = false; btn.textContent = 'Hiệu chuẩn lại'; }
          const n = calibSamples.length;
          if (n < 10) {
            const el = document.getElementById('liveCalibStatus');
            if (el) { el.className = 'text-[10.5px] rounded-xl bg-amber-50 text-amber-800 px-2.5 py-1.5 tabular-nums'; el.textContent = 'Chưa đủ khung hình — đảm bảo thấy rõ khớp rồi thử lại.'; }
            return;
          }
          const mean = calibSamples.reduce((a, b) => a + b, 0) / n;
          const variance = calibSamples.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / n;
          const sd = Math.sqrt(variance);
          calibBaseline = mean; calibStd = sd;
          const el = document.getElementById('liveCalibStatus');
          if (sd >= 12) {
            if (el) { el.className = 'text-[10.5px] rounded-xl bg-amber-50 text-amber-800 px-2.5 py-1.5 tabular-nums'; el.textContent = `Dao động cao (±${sd.toFixed(1)}°) — đứng yên hơn và hiệu chuẩn lại.`; }
            applyCoachBanner({ tone: 'warn', title: 'Hiệu chuẩn chưa ổn định', sub: `Dao động ±${sd.toFixed(1)}° — giữ yên tư thế 3 giây.` });
          } else {
            // Re-center lock/standing reference gently within ±8° of baseline without breaking literature depth zones
            if (el) { el.className = 'text-[10.5px] rounded-xl bg-emerald-50 text-emerald-800 px-2.5 py-1.5 tabular-nums'; el.textContent = `Đã hiệu chuẩn: gốc ${Math.round(mean)}° ± ${sd.toFixed(1)}° (${n} mẫu)`; }
            applyCoachBanner({ tone: 'ok', title: `Sẵn sàng · gốc ${Math.round(mean)}°`, sub: `Độ nhiễu camera ±${sd.toFixed(1)}° · Có thể bắt đầu rep 1.` });
            showToast(`Hiệu chuẩn xong: ${Math.round(mean)}° ± ${sd.toFixed(1)}°`);
          }
        }
        return;
      }

      const rep = liveRepEngine.step(smooth, tSec, r);
      if (rep) {
        if (rep.durSec * 1000 < r.minDurMs) {
          applyCoachBanner({ tone: 'warn', title: 'Rep quá nhanh · chưa tính', sub: `${rep.durSec.toFixed(2)}s < 0.50s (Schoenfeld 2015)` });
          return;
        }
        const ev = evaluateRep(lid, rep.minA, rep.maxA);
        liveReps++; liveLastScore = ev.score;
        document.getElementById('liveReps').textContent = String(liveReps);
        document.getElementById('mobRepTxt').textContent = `${liveReps} rep`;
        document.getElementById('liveScore').textContent = String(ev.score);
        document.getElementById('saveLiveBtn').disabled = false;
        const slowTag = rep.durSec * 1000 > r.slowWarnMs ? ' · rất chậm (>10s)' : '';
        applyCoachBanner({
          tone: ev.score >= 85 ? 'ok' : ev.score >= 70 ? 'warn' : 'err',
          title: `Rep ${liveReps}: ${ev.label}${slowTag}`,
          sub: `${rep.minA}°–${rep.maxA}° · ${rep.durSec.toFixed(1)}s · ROM ${rep.rom}°`
        });
        speakCue(`Rep ${liveReps}, ${ev.label.toLowerCase()}`);
      }
    }

    async function loadMediaPipe() {
      if (mp) return mp;
      const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs');
      const fs = await vision.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
      try {
        mp = await vision.PoseLandmarker.createFromOptions(fs, {
          baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task', delegate: 'GPU' },
          runningMode: 'VIDEO', numPoses: 1
        });
      } catch (e) {
        mp = await vision.PoseLandmarker.createFromOptions(fs, {
          baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task', delegate: 'CPU' },
          runningMode: 'VIDEO', numPoses: 1
        });
      }
      return mp;
    }

    async function startRealLive() {
      stopLiveSession(false);
      resetLiveStats();
      document.getElementById('liveJumpUploadBtn').classList.add('hidden');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        document.getElementById('liveEmptyTitle').textContent = 'Trình duyệt không hỗ trợ camera';
        document.getElementById('liveJumpUploadBtn').classList.remove('hidden');
        setLiveBadge('Không có camera', 'bg-amber-500');
        return;
      }
      try {
        liveStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: liveFacing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      } catch (e) {
        document.getElementById('liveEmptyTitle').textContent = 'Chưa cấp quyền camera';
        document.getElementById('liveJumpUploadBtn').classList.remove('hidden');
        setLiveBadge('Chưa kết nối', 'bg-amber-500');
        return;
      }
      const lv = document.getElementById('liveVideo');
      lv.srcObject = liveStream;
      lv.style.transform = liveMirror ? 'scaleX(-1)' : 'none';
      await lv.play().catch(() => {});
      document.getElementById('liveEmpty').classList.add('hidden');
      document.getElementById('liveHud').classList.remove('hidden');
      document.getElementById('liveCoachBanner').classList.remove('hidden');
      document.getElementById('stopLiveBtn').classList.remove('hidden');
      document.getElementById('switchFacingBtn').classList.remove('hidden');
      setLiveBadge('Live · Cục bộ', 'bg-emerald-600');
      document.getElementById('liveStatus').textContent = 'Đang tải model MediaPipe...';
      liveActive = true;
      syncShutterUi();

      try {
        await loadMediaPipe();
        document.getElementById('liveStatus').textContent = 'Đang nhận diện trực tiếp...';
      } catch (e) {
        document.getElementById('liveStatus').textContent = 'Không tải được AI Pose — kiểm tra kết nối mạng.';
        return;
      }

      const ov = document.getElementById('liveOverlay');
      const ctx = ov.getContext('2d');
      function tick(now) {
        if (!liveActive || liveSim) return;
        updateLiveTimerAndFps(now);
        if (lv.readyState >= 2 && lv.videoWidth > 0) {
          const cw = ov.width = ov.clientWidth || lv.clientWidth;
          const ch = ov.height = ov.clientHeight || lv.clientHeight;
          ctx.clearRect(0, 0, cw, ch);
          const res = mp.detectForVideo(lv, now);
          const lm = res && res.landmarks && res.landmarks[0];
          if (lm) {
            const rect = getVideoDrawRect(lv, cw, ch);
            const mx = p => liveMirror ? (rect.dx + (1 - p.x) * rect.dw) : (rect.dx + p.x * rect.dw);
            const lid = resolveAiLiftId(document.getElementById('liveLift').value);
            const sidePref = document.getElementById('liveSide').value;
            const upperNow = lid === 'bench' || lid === 'lat';
            const lScore = upperNow ? ((lm[11]?.visibility || 0) + (lm[13]?.visibility || 0) + (lm[15]?.visibility || 0)) : ((lm[23]?.visibility || 0) + (lm[25]?.visibility || 0) + (lm[27]?.visibility || 0));
            const rScore = upperNow ? ((lm[12]?.visibility || 0) + (lm[14]?.visibility || 0) + (lm[16]?.visibility || 0)) : ((lm[24]?.visibility || 0) + (lm[26]?.visibility || 0) + (lm[28]?.visibility || 0));
            const useL = sidePref === 'left' ? true : sidePref === 'right' ? false : lScore >= rScore;

            ctx.lineWidth = 2.5; ctx.strokeStyle = '#E04A3B';
            for (const [a, b] of LINKS) {
              const p1 = lm[a], p2 = lm[b];
              if (!p1 || !p2 || (p1.visibility || 0) < 0.35 || (p2.visibility || 0) < 0.35) continue;
              ctx.beginPath(); ctx.moveTo(mx(p1), rect.dy + p1.y * rect.dh); ctx.lineTo(mx(p2), rect.dy + p2.y * rect.dh); ctx.stroke();
            }
            for (const i of [11,12,13,14,15,16,23,24,25,26,27,28]) {
              const pt = lm[i]; if (!pt || (pt.visibility || 0) < 0.35) continue;
              ctx.beginPath(); ctx.arc(mx(pt), rect.dy + pt.y * rect.dh, 4, 0, Math.PI * 2);
              ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#C93B2B'; ctx.stroke();
            }

            const rawAng = lid === 'squat' ? ang3(lm[useL?23:24], lm[useL?25:26], lm[useL?27:28])
              : lid === 'deadlift' ? ang3(lm[useL?11:12], lm[useL?23:24], lm[useL?25:26])
              : ang3(lm[useL?11:12], lm[useL?13:14], lm[useL?15:16]);
            processLiveAngle(rawAng, lid, now / 1000);
            applyCoachBanner(evaluatePoseCoach(lm, lid, useL, rawAng));
          } else {
            applyCoachBanner({ tone: 'dark', title: 'Chưa thấy người trong khung hình', sub: 'Bước vào giữa khung camera để bắt đầu nhận diện.', checks: { body: 'err', dist: '', angle: '', conf: 'err' } });
          }
        }
        liveRaf = requestAnimationFrame(tick);
      }
      liveRaf = requestAnimationFrame(tick);
    }

    function startLiveSim() {
      stopLiveSession(false); resetLiveStats();
      liveActive = true; liveSim = true; simState = 'active';
      document.getElementById('liveEmpty').classList.add('hidden');
      document.getElementById('liveHud').classList.remove('hidden');
      document.getElementById('liveCoachBanner').classList.remove('hidden');
      document.getElementById('simScenarioBar').classList.remove('hidden');
      document.getElementById('stopLiveBtn').classList.remove('hidden');
      setLiveBadge('Mô phỏng', 'bg-amber-500');
      document.getElementById('liveStatus').textContent = 'Đang chạy mô phỏng trực tiếp (không cần webcam).';
      syncShutterUi();
      const simStart = performance.now();
      function loop(now) {
        if (!liveActive || !liveSim) return;
        updateLiveTimerAndFps(now);
        const lid = resolveAiLiftId(document.getElementById('liveLift').value);
        if (simState === 'active') {
          const ang = angleAt(LIFTS[lid].faults[0], ((now - simStart) / 3600) % 1);
          processLiveAngle(ang, lid, (now - simStart) / 1000);
        } else if (simState === 'waiting') {
          applyCoachBanner({ tone: 'dark', title: 'Đang đợi bạn bắt đầu...', sub: 'Sẵn sàng ở tư thế chuẩn bị rồi thực hiện rep đầu tiên.', checks: { body: 'ok', dist: 'ok', angle: 'ok', conf: 'ok' } });
        } else if (simState === 'no_person') {
          applyCoachBanner({ tone: 'err', title: 'Chưa thấy người trong khung', sub: 'Bước vào giữa khung hình cách camera 2–3m.', checks: { body: 'err', dist: '', angle: '', conf: 'err' } });
        } else if (simState === 'out_frame') {
          applyCoachBanner({ tone: 'warn', title: 'Cơ thể bị cắt khỏi khung', sub: 'Lùi lại một chút để thấy trọn các khớp chính.', checks: { body: 'err', dist: 'warn', angle: 'ok', conf: 'ok' } });
        } else if (simState === 'bad_angle') {
          applyCoachBanner({ tone: 'warn', title: 'Góc quay chưa rõ điểm khớp', sub: 'Thêm sáng hoặc xoay ngang 90° so với camera.', checks: { body: 'ok', dist: 'ok', angle: 'warn', conf: 'err' } });
        }
        liveRaf = requestAnimationFrame(loop);
      }
      liveRaf = requestAnimationFrame(loop);
    }

    function triggerShutter() {
      if (camCountdownId) { clearInterval(camCountdownId); camCountdownId = null; document.getElementById('liveCountdown').classList.add('hidden'); return; }
      if (liveActive) { stopLiveSession(true); return; }
      if (camTimerSec <= 0) { startRealLive(); return; }
      let rem = camTimerSec;
      const ov = document.getElementById('liveCountdown');
      const num = document.getElementById('liveCountdownNum');
      ov.classList.remove('hidden'); num.textContent = String(rem);
      camCountdownId = setInterval(() => {
        rem--;
        if (rem <= 0) { clearInterval(camCountdownId); camCountdownId = null; ov.classList.add('hidden'); startRealLive(); }
        else { num.textContent = String(rem); }
      }, 1000);
    }

    document.getElementById('camModeMobileBtn').addEventListener('click', () => applyCamMode('mobile'));
    document.getElementById('camModeWebBtn').addEventListener('click', () => applyCamMode('web'));
    document.getElementById('startLiveBtn').addEventListener('click', startRealLive);
    document.getElementById('startLiveSimBtn').addEventListener('click', startLiveSim);
    document.getElementById('stopLiveBtn').addEventListener('click', () => stopLiveSession(true));
    document.getElementById('liveJumpUploadBtn').addEventListener('click', () => setTab('video'));
    document.getElementById('camShutterBtn').addEventListener('click', triggerShutter);
    document.getElementById('camGalleryBtn').addEventListener('click', () => setTab('video'));
    document.getElementById('camFlipBtn').addEventListener('click', () => {
      liveFacing = liveFacing === 'user' ? 'environment' : 'user';
      liveMirror = liveFacing === 'user';
      document.getElementById('liveMirrorBtn').classList.toggle('active', liveMirror);
      document.getElementById('liveVideo').style.transform = liveMirror ? 'scaleX(-1)' : 'none';
      if (liveActive && !liveSim) startRealLive(); else showToast(liveFacing === 'user' ? 'Camera trước' : 'Camera sau');
    });
    document.getElementById('switchFacingBtn').addEventListener('click', () => document.getElementById('camFlipBtn').click());
    document.getElementById('camTimerBtn').addEventListener('click', () => {
      camTimerSec = camTimerSec === 0 ? 3 : camTimerSec === 3 ? 10 : 0;
      document.getElementById('camTimerTxt').textContent = `${camTimerSec}s`;
      document.getElementById('camTimerBtn').classList.toggle('has-delay', camTimerSec > 0);
      showToast(camTimerSec > 0 ? `Hẹn giờ quay: ${camTimerSec}s` : 'Đã tắt hẹn giờ');
    });
    document.querySelectorAll('[data-mnav]').forEach(b => b.addEventListener('click', () => setTab(b.getAttribute('data-mnav'))));
    document.getElementById('liveMirrorBtn').addEventListener('click', () => {
      liveMirror = !liveMirror;
      document.getElementById('liveMirrorBtn').classList.toggle('active', liveMirror);
      document.getElementById('liveVideo').style.transform = liveMirror ? 'scaleX(-1)' : 'none';
    });
    document.getElementById('liveVoiceBtn').addEventListener('click', () => {
      liveVoice = !liveVoice;
      document.getElementById('liveVoiceBtn').classList.toggle('active', liveVoice);
      document.getElementById('liveVoiceTxt').textContent = `Giọng nói: ${liveVoice ? 'Bật' : 'Tắt'}`;
      if (liveVoice) speakCue('Đã bật nhắc tư thế bằng giọng nói');
    });
    document.getElementById('liveLift').addEventListener('change', resetLiveStats);
    document.getElementById('resetLiveRepsBtn').addEventListener('click', () => { resetLiveStats(); showToast('Đã đặt lại bộ đếm rep'); });
    document.getElementById('calib3sBtn')?.addEventListener('click', () => {
      if (!liveActive) {
        showToast('Hãy bật Camera hoặc Mô phỏng live trước khi hiệu chuẩn 3 giây');
        return;
      }
      calibActive = true;
      calibStartMs = performance.now();
      calibSamples = [];
      const btn = document.getElementById('calib3sBtn');
      if (btn) { btn.disabled = true; btn.textContent = 'Đang đo 3.0s'; }
      const el = document.getElementById('liveCalibStatus');
      if (el) { el.className = 'text-[10.5px] rounded-xl bg-black/[0.045] text-ink px-2.5 py-1.5 tabular-nums'; el.textContent = 'Giữ yên tư thế chuẩn trong 3 giây...'; }
    });
    document.querySelectorAll('[data-simst]').forEach(b => b.addEventListener('click', () => {
      simState = b.getAttribute('data-simst');
      document.querySelectorAll('[data-simst]').forEach(x => x.classList.toggle('active', x === b));
    }));
    document.getElementById('saveLiveBtn').addEventListener('click', () => {
      if (!liveReps) return;
      const ex = LIFTS[resolveAiLiftId(document.getElementById('liveLift').value)];
      const wtRaw = parseFloat(document.getElementById('liveWeight').value);
      st.log.push({
        id: Date.now(), date: new Date().toISOString().slice(0, 10), lift: ex.short,
        weight: Number.isFinite(wtRaw) ? Math.min(400, Math.max(0, wtRaw)) : 0,
        rpe: document.getElementById('liveRpe').value, score: liveLastScore,
        pain: 'Không', note: `${liveSim ? 'Mô phỏng' : 'Camera Live'}: ${liveReps} rep`, src: 'Camera'
      });
      persist(); document.getElementById('saveLiveBtn').disabled = true;
      showToast(`Đã lưu ${ex.short} (${liveReps} rep)`);
    });

    // =========================================================================
    // 8. VIDEO UPLOAD ANALYZER (SHARED 1€ FILTER + AdaptiveRepCounter)
    // =========================================================================
    let mpOn = false, mpRaf = null, uvUrl = null, mpChart = null, detectedReps = [], uvScore = null;
    const uvFilter = new OneEuroFilter(1.0, 0.007, 1.0);
    const uvRepEngine = new AdaptiveRepCounter();
    let uvLabels = [], uvSeries = [];

    function renderMpChart() {
      if (typeof Chart === 'undefined') return;
      if (mpChart) mpChart.destroy();
      mpChart = new Chart(document.getElementById('mpChart').getContext('2d'), {
        type: 'line',
        data: { labels: uvLabels, datasets: [{ data: uvSeries, borderColor: '#1D1D1F', borderWidth: 2, tension: 0.3, pointRadius: 0 }] },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { maxTicksLimit: 6, color: '#86868B', font: { size: 10 } }, grid: { display: false }, border: { display: false } },
            y: { ticks: { color: '#86868B', font: { size: 10 } }, grid: { color: 'rgba(0,0,0,0.045)' }, border: { display: false } }
          }
        }
      });
    }

    function updateRepTable() {
      const tb = document.getElementById('repTableBody');
      if (!detectedReps.length) {
        tb.innerHTML = '<tr><td colspan="5" class="py-4 text-center text-mut">Chưa có rep nào</td></tr>';
        return;
      }
      tb.innerHTML = detectedReps.map((r, i) => `
        <tr>
          <td class="py-1.5 px-1.5 font-medium text-ink">${i + 1}</td>
          <td class="py-1.5 px-1.5 text-right">${r.min}°</td>
          <td class="py-1.5 px-1.5 text-right">${r.max}°</td>
          <td class="py-1.5 px-1.5 text-right text-mut">${r.dur.toFixed(1)}</td>
          <td class="py-1.5 px-1.5 text-right font-semibold ${r.cls}">${r.label}</td>
        </tr>`).join('');
      uvScore = Math.round(detectedReps.reduce((a, b) => a + b.score, 0) / detectedReps.length);
      document.getElementById('mpScore').textContent = String(uvScore);
      document.getElementById('saveMpBtn').disabled = false;
    }

    function stopMpScan() {
      mpOn = false;
      if (mpRaf) { cancelAnimationFrame(mpRaf); mpRaf = null; }
      document.getElementById('stopMpBtn').classList.add('hidden');
      document.getElementById('startMpBtn').disabled = !uvUrl;
    }

    document.getElementById('dismissVidErr').addEventListener('click', () => document.getElementById('videoErrBox').classList.add('hidden'));
    document.getElementById('vidFileInput').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      if (uvUrl) URL.revokeObjectURL(uvUrl);
      uvUrl = URL.createObjectURL(f);
      const v = document.getElementById('userVideo');
      v.src = uvUrl; v.load();
      document.getElementById('vidEmpty').classList.add('hidden');
      document.getElementById('startMpBtn').disabled = false;
      document.getElementById('mpStatus').textContent = `Đã tải: ${f.name}`;
    });

    document.getElementById('startMpBtn').addEventListener('click', async () => {
      const v = document.getElementById('userVideo');
      if (!uvUrl) return;
      stopMpScan();
      detectedReps = []; uvLabels = []; uvSeries = []; uvScore = null;
      uvFilter.reset(); uvRepEngine.reset();
      updateRepTable();
      document.getElementById('mpReps').textContent = '0';
      document.getElementById('mpScore').textContent = '--';
      document.getElementById('mpLiveBadge').classList.remove('hidden');
      document.getElementById('stopMpBtn').classList.remove('hidden');
      document.getElementById('startMpBtn').disabled = true;
      document.getElementById('mpStatus').textContent = 'Đang tải model MediaPipe...';

      try {
        await loadMediaPipe();
      } catch (e) {
        document.getElementById('videoErrTxt').textContent = 'Không tải được model MediaPipe trên trình duyệt này.';
        document.getElementById('videoErrBox').classList.remove('hidden');
        stopMpScan(); return;
      }

      mpOn = true; v.currentTime = 0; v.play().catch(() => {});
      document.getElementById('mpStatus').textContent = 'Đang quét video...';
      const ov = document.getElementById('mpOverlay');
      const ctx = ov.getContext('2d');
      function tick() {
        if (!mpOn) return;
        if (v.ended) { stopMpScan(); document.getElementById('mpStatus').textContent = `Hoàn tất · ${detectedReps.length} rep`; return; }
        if (v.readyState >= 2 && v.videoWidth > 0) {
          const cw = ov.width = ov.clientWidth || v.clientWidth;
          const ch = ov.height = ov.clientHeight || v.clientHeight;
          ctx.clearRect(0, 0, cw, ch);
          const res = mp.detectForVideo(v, performance.now());
          const lm = res && res.landmarks && res.landmarks[0];
          if (lm) {
            const rect = getVideoDrawRect(v, cw, ch);
            const lid = resolveAiLiftId(document.getElementById('vidLift').value);
            const upperNow = lid === 'bench' || lid === 'lat';
            const lScore = upperNow ? ((lm[11]?.visibility || 0) + (lm[13]?.visibility || 0) + (lm[15]?.visibility || 0)) : ((lm[23]?.visibility || 0) + (lm[25]?.visibility || 0) + (lm[27]?.visibility || 0));
            const rScore = upperNow ? ((lm[12]?.visibility || 0) + (lm[14]?.visibility || 0) + (lm[16]?.visibility || 0)) : ((lm[24]?.visibility || 0) + (lm[26]?.visibility || 0) + (lm[28]?.visibility || 0));
            const useL = lScore >= rScore;
            document.getElementById('mpSideBadge').textContent = `Đang đo: ${useL ? 'Bên trái' : 'Bên phải'}`;

            ctx.lineWidth = 2.5; ctx.strokeStyle = '#E04A3B';
            for (const [a, b] of LINKS) {
              const p1 = lm[a], p2 = lm[b];
              if (!p1 || !p2 || (p1.visibility || 0) < 0.35 || (p2.visibility || 0) < 0.35) continue;
              ctx.beginPath(); ctx.moveTo(rect.dx + p1.x * rect.dw, rect.dy + p1.y * rect.dh); ctx.lineTo(rect.dx + p2.x * rect.dw, rect.dy + p2.y * rect.dh); ctx.stroke();
            }
            const rawAng = lid === 'squat' ? ang3(lm[useL?23:24], lm[useL?25:26], lm[useL?27:28])
              : lid === 'deadlift' ? ang3(lm[useL?11:12], lm[useL?23:24], lm[useL?25:26])
              : ang3(lm[useL?11:12], lm[useL?13:14], lm[useL?15:16]);
            const smooth = uvFilter.filter(rawAng, v.currentTime);
            const ang = Math.round(smooth);
            document.getElementById('mpAngle').textContent = `${ang}°`;
            document.getElementById('mpLiveBadge').textContent = `${ang}° · Rep ${detectedReps.length}`;
            uvLabels.push(`${v.currentTime.toFixed(1)}s`); uvSeries.push(ang);
            if (uvSeries.length > 140) { uvSeries.shift(); uvLabels.shift(); }
            if (uvSeries.length % 4 === 0) renderMpChart();

            const rule = LIFTS[lid].repRule;
            const rep = uvRepEngine.step(smooth, v.currentTime, rule);
            if (rep && rep.durSec * 1000 >= rule.minDurMs) {
              const ev = evaluateRep(lid, rep.minA, rep.maxA);
              detectedReps.push({ min: rep.minA, max: rep.maxA, dur: rep.durSec, label: ev.label, cls: ev.cls, score: ev.score });
              document.getElementById('mpReps').textContent = String(detectedReps.length);
              updateRepTable();
            }
          }
        }
        mpRaf = requestAnimationFrame(tick);
      }
      mpRaf = requestAnimationFrame(tick);
    });
    document.getElementById('stopMpBtn').addEventListener('click', () => { stopMpScan(); document.getElementById('userVideo').pause(); });
    document.getElementById('saveMpBtn').addEventListener('click', () => {
      if (!detectedReps.length) return;
      const ex = LIFTS[resolveAiLiftId(document.getElementById('vidLift').value)];
      const wtRaw = parseFloat(document.getElementById('mpWeight').value);
      st.log.push({
        id: Date.now(), date: new Date().toISOString().slice(0, 10), lift: ex.short,
        weight: Number.isFinite(wtRaw) ? Math.min(400, Math.max(0, wtRaw)) : 0,
        rpe: document.getElementById('mpRpe').value, score: uvScore,
        pain: 'Không', note: `Quét thật: ${detectedReps.length} rep`, src: 'Video'
      });
      persist(); document.getElementById('saveMpBtn').disabled = true;
      showToast(`Đã lưu video (${detectedReps.length} rep)`);
    });

    // =========================================================================
    // 9. TRAINING PLANNER & LIBRARY
    // =========================================================================
    let modalExId = null, swapCtx = null, restSec = 90, restLeft = 90, restInt = null;

    function buildAdviceOptions(q) {
      const gp = GOAL_PROFILES[q.goal] || GOAL_PROFILES.hypertrophy;
      const home = q.equipment === 'home';
      const pains = new Set(q.pains || []);
      const pick = (ids) => ids.find(id => EX_BY_ID[id]) || ids[0];
      const sq = home ? 'goblet' : (pains.has('knee') ? 'goblet' : 'squat');
      const dl = home ? 'bw_squat' : (pains.has('lower_back') ? 'sumo' : 'deadlift');
      const bp = home ? 'db_bench' : (pains.has('shoulder') ? 'db_bench' : 'bench');
      const lt = home ? 'neutral_pullup' : (pains.has('shoulder') ? 'assisted_pullup' : 'lat');
      const mk = (exId, wt) => ({ exId: pick([exId]), sets: gp.sets, reps: gp.reps, weight: home ? Math.min(25, wt) : wt });
      const empty = () => ({ focus: 'Nghỉ', done: false, items: [] });
      return [
        {
          name: 'Upper / Lower (4 buổi)',
          why: 'Cân bằng hồi phục giữa thân trên và thân dưới, không dồn lưng dưới 2 ngày liền.',
          days: [
            { focus: 'Upper A', done: false, items: [mk(bp, 50), mk(lt, 45)] },
            { focus: 'Lower A', done: false, items: [mk(sq, 60), mk(dl, 80)] },
            empty(),
            { focus: 'Upper B', done: false, items: [mk(home ? 'db_bench' : 'smith_bench', 45), mk(home ? 'neutral_pullup' : 'assisted_pullup', 40)] },
            { focus: 'Lower B', done: false, items: [mk(home ? 'bw_squat' : 'goblet', 20), mk(home ? 'goblet' : 'sumo', 70)] },
            empty(), empty()
          ]
        },
        {
          name: 'Full Body (3 buổi)',
          why: 'Lý tưởng cho người bận rộn, kích thích toàn thân cách ngày.',
          days: [
            { focus: 'Full Body A', done: false, items: [mk(sq, 60), mk(bp, 50), mk(lt, 45)] },
            empty(),
            { focus: 'Full Body B', done: false, items: [mk(dl, 80), mk(home ? 'db_bench' : 'smith_bench', 45)] },
            empty(),
            { focus: 'Full Body C', done: false, items: [mk(home ? 'bw_squat' : 'goblet', 20), mk(bp, 50), mk(lt, 45)] },
            empty(), empty()
          ]
        },
        {
          name: 'Push / Pull / Legs',
          why: 'Tách rõ nhóm cơ đẩy, kéo và chân để tăng volume từng buổi.',
          days: [
            { focus: 'Push', done: false, items: [mk(bp, 50), mk(home ? 'db_bench' : 'smith_bench', 40)] },
            { focus: 'Pull', done: false, items: [mk(lt, 45), mk(home ? 'neutral_pullup' : 'assisted_pullup', 40)] },
            { focus: 'Legs', done: false, items: [mk(sq, 60), mk(dl, 75)] },
            empty(),
            { focus: 'Full Body nhẹ', done: false, items: [mk('goblet', 20), mk(lt, 40)] },
            empty(), empty()
          ]
        }
      ];
    }

    function renderQuizStep() {
      const s = planState.wizStep;
      const q = planState.quiz;
      document.getElementById('wizStepTxt').textContent = `Câu ${s + 1} / 3`;
      document.getElementById('wizProgBar').style.width = `${Math.round(((s + 1) / 3) * 100)}%`;
      document.getElementById('wizBackBtn').disabled = s === 0;
      document.getElementById('wizNextBtn').textContent = s === 2 ? 'Xem giáo án gợi ý' : 'Tiếp tục';
      document.getElementById('wizSkipBtn').classList.toggle('hidden', !planState.days.length);
      const body = document.getElementById('wizBody');

      if (s === 0) {
        body.innerHTML = `<h2 class="text-[20px] font-semibold text-ink">Mục tiêu chính của bạn?</h2>
          <div class="grid gap-2.5">${Object.entries(GOAL_PROFILES).map(([k, v]) => `
            <button type="button" data-qgoal="${k}" class="text-left p-4 rounded-2xl transition-all ${q.goal === k ? 'bg-ink text-white' : 'bg-black/[0.035] text-ink hover:bg-black/[0.06]'}">
              <div class="font-semibold text-[14px]">${v.label}</div>
              <div class="text-[12px] ${q.goal === k ? 'text-white/75' : 'text-sec'} mt-0.5">${v.sets} hiệp × ${v.reps} rep · ${v.note}</div>
            </button>`).join('')}</div>`;
        body.querySelectorAll('[data-qgoal]').forEach(b => b.addEventListener('click', () => { q.goal = b.getAttribute('data-qgoal'); savePlan(); renderQuizStep(); }));
      } else if (s === 1) {
        body.innerHTML = `<h2 class="text-[20px] font-semibold text-ink">Thiết bị tập hiện có?</h2>
          <div class="grid gap-2.5">${Object.entries(EQUIP_LABELS).map(([k, lbl]) => `
            <button type="button" data-qeq="${k}" class="text-left p-4 rounded-2xl font-semibold text-[14px] transition-all ${q.equipment === k ? 'bg-ink text-white' : 'bg-black/[0.035] text-ink hover:bg-black/[0.06]'}">${lbl}</button>`).join('')}</div>`;
        body.querySelectorAll('[data-qeq]').forEach(b => b.addEventListener('click', () => { q.equipment = b.getAttribute('data-qeq'); savePlan(); renderQuizStep(); }));
      } else {
        body.innerHTML = `<h2 class="text-[20px] font-semibold text-ink">Có khớp nào cần bảo vệ không?</h2>
          <p class="text-[13px] text-sec">Hệ thống sẽ ưu tiên biến thể êm khớp hơn.</p>
          <div class="grid gap-2.5">${Object.entries(PAIN_LABELS).map(([k, lbl]) => {
            const on = (q.pains || []).includes(k);
            return `<button type="button" data-qpain="${k}" class="text-left p-4 rounded-2xl font-semibold text-[14px] transition-all ${on ? 'bg-accent text-white' : 'bg-black/[0.035] text-ink hover:bg-black/[0.06]'}">${on ? '✓ ' : ''}${lbl}</button>`;
          }).join('')}</div>`;
        body.querySelectorAll('[data-qpain]').forEach(b => b.addEventListener('click', () => {
          const k = b.getAttribute('data-qpain');
          const set = new Set(q.pains || []);
          set.has(k) ? set.delete(k) : set.add(k);
          q.pains = Array.from(set); savePlan(); renderQuizStep();
        }));
      }
    }

    function renderAdvice() {
      const opts = buildAdviceOptions(planState.quiz);
      document.getElementById('adviceGrid').innerHTML = opts.map((o, i) => `
        <button type="button" data-opt="${i}" class="apple-card p-5 text-left space-y-2 transition-all ${planState.selectedOptionIdx === i ? 'ring-2 ring-ink' : 'hover:opacity-95'}">
          <div class="font-semibold text-[16px] text-ink">${o.name}</div>
          <p class="text-[12.5px] text-sec leading-relaxed">${o.why}</p>
          <div class="pt-2 text-[11.5px] text-mut tabular-nums">${o.days.filter(d => d.items.length).length} buổi tập / tuần</div>
        </button>`).join('');
      document.querySelectorAll('[data-opt]').forEach(b => b.addEventListener('click', () => {
        planState.selectedOptionIdx = Number(b.getAttribute('data-opt')); savePlan(); renderAdvice();
      }));
    }

    function renderLib() {
      const q = (document.getElementById('libSearch').value || '').toLowerCase().trim();
      const g = document.getElementById('libGroup').value;
      const list = EXERCISE_DB.filter(ex => {
        if (g !== 'all' && ex.muscleGroup !== g) return false;
        if (q && !(`${ex.name} ${ex.groupLabel} ${ex.equipLabel}`).toLowerCase().includes(q)) return false;
        return true;
      });
      document.getElementById('libGrid').innerHTML = list.map(ex => `
        <div class="rounded-2xl bg-black/[0.028] p-3 flex items-center gap-3">
          <button type="button" data-openex="${ex.id}" class="w-16 h-12 rounded-xl overflow-hidden bg-white shrink-0">
            <img src="${ex.anatomy}" alt="${esc(ex.name)}" class="w-full h-full object-cover" />
          </button>
          <div class="min-w-0 flex-1">
            <button type="button" data-openex="${ex.id}" class="text-[13px] font-semibold text-ink truncate block hover:underline">${esc(ex.name)}</button>
            <div class="text-[11px] text-mut">${esc(ex.groupLabel)} · ${esc(ex.equipLabel)}</div>
          </div>
          <button type="button" data-addex="${ex.id}" class="tonal-btn px-2.5 py-1 text-[11.5px] shrink-0">+ Thêm</button>
        </div>`).join('') || '<div class="col-span-full py-6 text-center text-[13px] text-mut">Không tìm thấy bài phù hợp.</div>';
      document.querySelectorAll('#libGrid [data-openex]').forEach(b => b.addEventListener('click', () => openExModal(b.getAttribute('data-openex'))));
      document.querySelectorAll('#libGrid [data-addex]').forEach(b => b.addEventListener('click', () => addExToActiveDay(b.getAttribute('data-addex'))));
    }

    function addExToActiveDay(exId) {
      const ex = EX_BY_ID[exId];
      const d = planState.days[planState.activeDay];
      if (!ex || !d) return;
      const gp = GOAL_PROFILES[planState.quiz.goal] || GOAL_PROFILES.hypertrophy;
      d.items.push({ exId, sets: gp.sets, reps: gp.reps, weight: 40 });
      if (!d.focus || d.focus === 'Nghỉ') d.focus = ex.groupLabel;
      savePlan(); renderActivePlan();
      showToast(`Đã thêm ${ex.name} vào ${DAY_FULL[planState.activeDay]}`);
    }

    function openExModal(exId) {
      const ex = EX_BY_ID[exId];
      if (!ex) return;
      modalExId = exId;
      document.getElementById('exModTitle').textContent = ex.name;
      document.getElementById('exModMeta').textContent = `${ex.groupLabel} · ${ex.equipLabel}`;
      document.getElementById('exModCue').textContent = ex.cue;
      document.getElementById('exModMedia').innerHTML = ex.video
        ? `<video src="${ex.video}" poster="${ex.poster || ex.anatomy}" controls playsinline loop class="w-full max-h-[280px] object-contain bg-black"></video>`
        : `<img src="${ex.anatomy}" alt="${esc(ex.name)}" class="w-full max-h-[260px] object-contain bg-white" />`;
      document.getElementById('exModAddBtn').textContent = `+ Thêm vào ${DAY_FULL[planState.activeDay]}`;
      document.getElementById('exModCamBtn').classList.toggle('hidden', !ex.aiLiftId);
      document.getElementById('exModal').classList.remove('hidden');
    }

    function openSwapModal(dayIdx, itemIdx) {
      const day = planState.days[dayIdx];
      const it = day && Array.isArray(day.items) ? day.items[itemIdx] : null;
      if (!it || !EX_BY_ID[it.exId]) return;
      swapCtx = { dayIdx, itemIdx };
      const cur = EX_BY_ID[it.exId];
      const alts = EXERCISE_DB.filter(e => e.muscleGroup === cur.muscleGroup && e.id !== cur.id);
      document.getElementById('swapList').innerHTML = alts.map(e => `
        <button type="button" data-pickswap="${e.id}" class="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-black/[0.03] hover:bg-black/[0.06] text-left">
          <img src="${e.anatomy}" alt="${esc(e.name)}" class="w-14 h-10 rounded-lg object-cover bg-white" />
          <div class="min-w-0">
            <div class="text-[13px] font-semibold text-ink">${esc(e.name)}</div>
            <div class="text-[11px] text-mut">${esc(e.equipLabel)} · ${esc(e.cue)}</div>
          </div>
        </button>`).join('');
      document.querySelectorAll('[data-pickswap]').forEach(b => b.addEventListener('click', () => {
        const nextId = b.getAttribute('data-pickswap');
        planState.days[swapCtx.dayIdx].items[swapCtx.itemIdx].exId = nextId;
        savePlan(); renderActivePlan();
        document.getElementById('swapModal').classList.add('hidden');
        showToast(`Đã đổi sang ${EX_BY_ID[nextId].name}`);
      }));
      document.getElementById('swapModal').classList.remove('hidden');
    }

    function renderActivePlan() {
      const days = planState.days;
      if (!Array.isArray(days) || days.length !== 7) return;
      const activeIdx = planState.activeDay;
      const q = planState.quiz;
      const gp = GOAL_PROFILES[q.goal] || GOAL_PROFILES.hypertrophy;

      document.getElementById('activeProfileBar').innerHTML = [
        planState.planTitle || 'Lịch cá nhân', gp.label, EQUIP_LABELS[q.equipment] || '',
        ...(Array.isArray(q.pains) ? q.pains : []).map(p => PAIN_LABELS[p] ? `An toàn: ${PAIN_LABELS[p]}` : '')
      ].filter(Boolean).map((t, i) => `<span class="px-2.5 py-1 rounded-full text-[11px] font-medium ${i === 0 ? 'bg-ink text-white' : 'bg-black/[0.045] text-sec'}">${esc(t)}</span>`).join('');

      const trainDays = days.filter(d => d.items.length > 0);
      const doneDays = trainDays.filter(d => d.done);
      let totalSets = 0, totalVol = 0;
      const muscleSets = { chest: 0, back: 0, legs: 0, posterior: 0 };
      days.forEach(d => d.items.forEach(it => {
        const ex = EX_BY_ID[it.exId]; if (!ex) return;
        const s = Math.max(0, Number(it.sets) || 0);
        const w = Math.max(0, Number(it.weight) || 0);
        totalSets += s; totalVol += s * parseAvgReps(it.reps) * w;
        if (muscleSets[ex.muscleGroup] !== undefined) muscleSets[ex.muscleGroup] += s;
      }));
      document.getElementById('planKpiDays').textContent = String(trainDays.length);
      document.getElementById('planKpiDone').textContent = `${doneDays.length}/${trainDays.length}`;
      document.getElementById('planKpiSets').textContent = String(totalSets);
      document.getElementById('planKpiVol').textContent = `${Math.round(totalVol).toLocaleString('vi-VN')} kg`;

      document.getElementById('planDayStrip').innerHTML = days.map((d, i) => {
        const on = i === activeIdx;
        const dot = d.done ? 'bg-emerald-500' : d.items.length ? 'bg-accent' : 'bg-black/[0.15]';
        return `<button type="button" data-pday="${i}" class="rounded-2xl py-2.5 text-center transition-all ${on ? 'bg-ink text-white shadow-sm' : 'bg-white text-ink hover:bg-black/[0.03]'}" style="${on ? '' : 'box-shadow: var(--elev-pill);'}">
          <div class="text-[12px] font-semibold">${DAY_NAMES[i]}</div>
          <div class="mt-1 flex items-center justify-center gap-1"><span class="w-1.5 h-1.5 rounded-full ${on ? (d.done ? 'bg-emerald-400' : d.items.length ? 'bg-white' : 'bg-white/40') : dot}"></span></div>
        </button>`;
      }).join('');
      document.querySelectorAll('[data-pday]').forEach(b => b.addEventListener('click', () => {
        planState.activeDay = Number(b.getAttribute('data-pday')); savePlan(); renderActivePlan();
      }));

      const d = days[activeIdx];
      const daySets = d.items.reduce((a, b) => a + Math.max(0, Number(b.sets) || 0), 0);
      document.getElementById('planDayTitle').textContent = DAY_FULL[activeIdx];
      document.getElementById('planDayBadge').textContent = d.items.length ? d.focus : 'Nghỉ ngơi';
      document.getElementById('planDayMeta').textContent = `${d.items.length} bài · ${daySets} hiệp${d.done ? ' · Đã xong ✓' : ''}`;
      document.getElementById('toggleDayDoneBtn').textContent = d.done ? 'Đã xong ✓' : 'Đánh dấu xong';
      document.getElementById('toggleDayDoneBtn').classList.toggle('active', d.done);

      const listEl = document.getElementById('planDayList');
      document.getElementById('planDayEmpty').classList.toggle('hidden', d.items.length > 0);
      listEl.innerHTML = d.items.map((it, idx) => {
        const ex = EX_BY_ID[it.exId]; if (!ex) return '';
        return `<div class="rounded-2xl bg-black/[0.025] p-3.5 space-y-2.5">
          <div class="flex flex-wrap items-center gap-3">
            <button type="button" data-openex="${ex.id}" class="w-14 h-11 rounded-xl overflow-hidden bg-white shrink-0">
              <img src="${ex.anatomy}" alt="${esc(ex.name)}" class="w-full h-full object-cover" />
            </button>
            <div class="min-w-0 flex-1">
              <button type="button" data-openex="${ex.id}" class="text-[14px] font-semibold text-ink hover:underline text-left">${esc(ex.name)}</button>
              <div class="text-[11px] text-mut">${esc(ex.groupLabel)} · ${esc(ex.equipLabel)}</div>
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" data-swapidx="${idx}" class="tonal-btn px-2.5 py-1 text-[11.5px]">Đổi bài</button>
              ${ex.aiLiftId ? `<button type="button" data-camlift="${ex.aiLiftId}" class="tonal-btn px-2.5 py-1 text-[11.5px]">Camera AI</button>` : ''}
              <button type="button" data-rmitem="${idx}" class="w-7 h-7 rounded-full bg-white text-mut hover:text-accent text-[15px]">×</button>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-3 pt-2 border-t border-black/[0.05] text-[12px]">
            <label class="inline-flex items-center gap-1.5 text-sec">Hiệp <input type="number" min="1" max="10" value="${it.sets}" data-editsets="${idx}" class="apple-input w-14 px-2 py-1 text-[12px] text-center tabular-nums" /></label>
            <label class="inline-flex items-center gap-1.5 text-sec">Rep <input type="text" value="${esc(it.reps)}" data-editreps="${idx}" class="apple-input w-20 px-2 py-1 text-[12px] text-center tabular-nums" /></label>
            <label class="inline-flex items-center gap-1.5 text-sec">Tạ <input type="number" min="0" max="400" step="2.5" value="${it.weight}" data-editwt="${idx}" class="apple-input w-16 px-2 py-1 text-[12px] text-center tabular-nums" /></label>
          </div>
        </div>`;
      }).join('');

      listEl.querySelectorAll('[data-openex]').forEach(b => b.addEventListener('click', () => openExModal(b.getAttribute('data-openex'))));
      listEl.querySelectorAll('[data-swapidx]').forEach(b => b.addEventListener('click', () => openSwapModal(activeIdx, Number(b.getAttribute('data-swapidx')))));
      listEl.querySelectorAll('[data-rmitem]').forEach(b => b.addEventListener('click', () => {
        d.items.splice(Number(b.getAttribute('data-rmitem')), 1); savePlan(); renderActivePlan();
      }));
      listEl.querySelectorAll('[data-camlift]').forEach(b => b.addEventListener('click', () => {
        document.getElementById('liveLift').value = b.getAttribute('data-camlift');
        resetLiveStats(); setTab('live');
      }));
      listEl.querySelectorAll('[data-editsets]').forEach(inp => inp.addEventListener('change', () => {
        const i = Number(inp.getAttribute('data-editsets')); if (!d.items[i]) return;
        const v = Number(inp.value); d.items[i].sets = Number.isFinite(v) ? Math.max(1, Math.min(10, Math.round(v))) : 3;
        savePlan(); renderActivePlan();
      }));
      listEl.querySelectorAll('[data-editreps]').forEach(inp => inp.addEventListener('change', () => {
        const i = Number(inp.getAttribute('data-editreps')); if (!d.items[i]) return;
        d.items[i].reps = String(inp.value || '').trim().slice(0, 16) || '8–12';
        savePlan(); renderActivePlan();
      }));
      listEl.querySelectorAll('[data-editwt]').forEach(inp => inp.addEventListener('change', () => {
        const i = Number(inp.getAttribute('data-editwt')); if (!d.items[i]) return;
        const v = Number(inp.value); d.items[i].weight = Number.isFinite(v) ? Math.min(400, Math.max(0, v)) : 0;
        savePlan(); renderActivePlan();
      }));

      // Warnings & muscle volume bars
      const warns = [];
      for (let i = 0; i < 6; i++) {
        const a = days[i].items.some(it => EX_BY_ID[it.exId]?.heavyBack);
        const b = days[i + 1].items.some(it => EX_BY_ID[it.exId]?.heavyBack);
        if (a && b) warns.push(`⚠ ${DAY_FULL[i]} & ${DAY_FULL[i + 1]} đều có bài nặng lưng dưới liên tiếp.`);
      }
      if (!warns.length) warns.push('✓ Phân bổ ngày tập & hồi phục lưng dưới hợp lý.');
      document.getElementById('planWarnings').innerHTML = warns.map(w =>
        `<div class="rounded-xl px-3 py-2 text-[11.5px] ${w.startsWith('⚠') ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}">${w}</div>`).join('');

      const maxS = Math.max(8, ...Object.values(muscleSets));
      document.getElementById('planMuscleBars').innerHTML = [['chest', 'Ngực'], ['back', 'Lưng / Xô'], ['legs', 'Đùi trước'], ['posterior', 'Mông / Đùi sau']].map(([k, lbl]) => `
        <div class="space-y-1">
          <div class="flex justify-between text-[11.5px] tabular-nums"><span class="text-ink">${lbl}</span><span class="text-mut">${muscleSets[k] || 0} hiệp</span></div>
          <div class="h-1.5 rounded-full bg-black/[0.06] overflow-hidden"><div class="h-full rounded-full bg-ink" style="width:${Math.min(100, Math.round(((muscleSets[k] || 0) / maxS) * 100))}%"></div></div>
        </div>`).join('');

      renderLib();
    }

    function renderPlan() {
      let s = planState.stage || 'wizard';
      if (s === 'active' && (!Array.isArray(planState.days) || planState.days.length !== 7)) {
        s = 'wizard'; planState.stage = 'wizard'; savePlan();
      }
      document.getElementById('planWizardPanel').classList.toggle('hidden', s !== 'wizard');
      document.getElementById('planAdvicePanel').classList.toggle('hidden', s !== 'advice');
      document.getElementById('planActivePanel').classList.toggle('hidden', s !== 'active');
      document.getElementById('planHeaderActions').classList.toggle('hidden', s !== 'active');
      document.getElementById('planStageBadge').textContent = s === 'wizard' ? 'Bước 1 · Khảo sát' : s === 'advice' ? 'Bước 2 · Chọn giáo án' : 'Đang áp dụng · Lưu cục bộ';
      if (s === 'wizard') renderQuizStep();
      else if (s === 'advice') renderAdvice();
      else renderActivePlan();
    }

    document.getElementById('wizBackBtn').addEventListener('click', () => { if (planState.wizStep > 0) { planState.wizStep--; savePlan(); renderPlan(); } });
    document.getElementById('wizNextBtn').addEventListener('click', () => {
      if (planState.wizStep < 2) planState.wizStep++; else planState.stage = 'advice';
      savePlan(); renderPlan();
    });
    document.getElementById('wizSkipBtn').addEventListener('click', () => { planState.stage = 'active'; savePlan(); renderPlan(); });
    document.getElementById('adviceBackBtn').addEventListener('click', () => { planState.stage = 'wizard'; savePlan(); renderPlan(); });
    document.getElementById('adviceApplyBtn').addEventListener('click', () => {
      const opts = buildAdviceOptions(planState.quiz);
      const opt = opts[planState.selectedOptionIdx] || opts[0];
      planState.planTitle = opt.name;
      planState.days = JSON.parse(JSON.stringify(opt.days));
      planState.activeDay = 0; planState.stage = 'active';
      savePlan(); renderPlan(); showToast(`Đã áp dụng: ${opt.name}`);
    });
    document.getElementById('planShowOptionsBtn').addEventListener('click', () => { planState.stage = 'advice'; savePlan(); renderPlan(); });
    document.getElementById('planRetakeQuizBtn').addEventListener('click', () => { planState.stage = 'wizard'; planState.wizStep = 0; savePlan(); renderPlan(); });
    document.getElementById('toggleDayDoneBtn').addEventListener('click', () => {
      const d = planState.days[planState.activeDay]; if (!d) return;
      if (!d.done && !d.items.length) { showToast('Ngày nghỉ chưa có bài tập để đánh dấu hoàn thành'); return; }
      d.done = !d.done; savePlan(); renderActivePlan();
    });
    document.getElementById('clearDayBtn').addEventListener('click', () => {
      const d = planState.days[planState.activeDay]; if (!d || !d.items.length) return;
      const snap = JSON.parse(JSON.stringify(d)); const idx = planState.activeDay;
      d.items = []; d.focus = 'Nghỉ'; d.done = false; savePlan(); renderActivePlan();
      showToast(`Đã xóa bài ${DAY_FULL[idx]}`, 'Hoàn tác', () => { planState.days[idx] = snap; savePlan(); renderActivePlan(); });
    });
    document.getElementById('logDayBtn').addEventListener('click', () => {
      const d = planState.days[planState.activeDay];
      if (!d || !d.items.length) { showToast('Ngày này chưa có bài tập để lưu'); return; }
      const today = new Date().toISOString().slice(0, 10);
      const tag = `Từ lịch ${DAY_FULL[planState.activeDay]}:`;
      if (st.log.some(r => r.date === today && r.src === 'Lịch tập' && String(r.note || '').startsWith(tag))) {
        showToast(`${DAY_FULL[planState.activeDay]} đã lưu hôm nay`); return;
      }
      let added = 0;
      d.items.forEach(it => {
        const ex = EX_BY_ID[it.exId]; if (!ex) return;
        st.log.push({
          id: Date.now() + Math.floor(Math.random() * 10000) + added,
          date: today, lift: ex.name, weight: Math.max(0, Number(it.weight) || 0),
          rpe: '8', score: null, pain: 'Không', note: `${tag} ${it.sets}×${it.reps}`, src: 'Lịch tập'
        });
        added++;
      });
      if (!added) return;
      d.done = true; savePlan(); persist(); renderActivePlan();
      showToast(`Đã lưu ${added} bài (điểm AI: --) vào Nhật ký`);
    });
    document.getElementById('libSearch').addEventListener('input', renderLib);
    document.getElementById('libGroup').addEventListener('change', renderLib);
    document.getElementById('exModClose').addEventListener('click', () => { document.getElementById('exModal').classList.add('hidden'); document.getElementById('exModMedia').innerHTML = ''; });
    document.getElementById('exModAddBtn').addEventListener('click', () => { if (modalExId) addExToActiveDay(modalExId); document.getElementById('exModal').classList.add('hidden'); });
    document.getElementById('exModCamBtn').addEventListener('click', () => {
      const ex = EX_BY_ID[modalExId]; if (!ex || !ex.aiLiftId) return;
      document.getElementById('exModal').classList.add('hidden');
      document.getElementById('liveLift').value = ex.aiLiftId; resetLiveStats(); setTab('live');
    });
    document.getElementById('swapModClose').addEventListener('click', () => document.getElementById('swapModal').classList.add('hidden'));

    // Rest timer
    function updateRestUi() {
      const mm = String(Math.floor(restLeft / 60)).padStart(2, '0');
      const ss = String(restLeft % 60).padStart(2, '0');
      document.getElementById('restTimerTxt').textContent = `${mm}:${ss}`;
      document.getElementById('restToggleBtn').textContent = restInt ? 'Dừng' : 'Bắt đầu';
    }
    document.querySelectorAll('[data-rest]').forEach(b => b.addEventListener('click', () => {
      if (restInt) { clearInterval(restInt); restInt = null; }
      restSec = restLeft = Number(b.getAttribute('data-rest'));
      document.querySelectorAll('[data-rest]').forEach(x => x.classList.toggle('active', x === b));
      updateRestUi();
    }));
    document.getElementById('restToggleBtn').addEventListener('click', () => {
      if (restInt) { clearInterval(restInt); restInt = null; updateRestUi(); return; }
      if (restLeft <= 0) restLeft = restSec;
      restInt = setInterval(() => {
        restLeft--;
        if (restLeft <= 0) { clearInterval(restInt); restInt = null; restLeft = 0; showToast('Hết giờ nghỉ — vào hiệp tiếp!'); }
        updateRestUi();
      }, 1000);
      updateRestUi();
    });

    // =========================================================================
    // 10. LOGBOOK, ANALYTICS & FILTERED UTF-8 BOM CSV EXPORT
    // =========================================================================
    let trendChart = null, faultChart = null, editingId = null;

    function getFilteredLog() {
      return st.log.filter(r => {
        if (st.onlyFlag && !isFlaggedRow(r)) return false;
        if (st.filterLift !== 'ALL' && r.lift !== st.filterLift) return false;
        if (st.filterSrc !== 'ALL' && (r.src || 'Mẫu') !== st.filterSrc) return false;
        return true;
      });
    }

    function renderLog() {
      const scored = st.log.filter(hasValidScore);
      const flaggedAll = st.log.filter(isFlaggedRow);
      const realAll = st.log.filter(r => r.src === 'Video');
      const avg = scored.length ? Math.round(scored.reduce((a, b) => a + Number(b.score), 0) / scored.length) : null;

      document.getElementById('kpiTotal').textContent = String(st.log.length);
      document.getElementById('kpiAvg').textContent = avg !== null ? String(avg) : '--';
      document.getElementById('kpiFlag').textContent = String(flaggedAll.length);
      document.getElementById('kpiReal').textContent = String(realAll.length);

      if (Array.isArray(planState.days) && planState.days.length === 7) {
        const td = planState.days.filter(d => d.items.length > 0);
        const dd = td.filter(d => d.done);
        document.getElementById('logPlanSyncTxt').textContent = `Lịch tuần này: ${dd.length}/${td.length} buổi xong · Video xử lý cục bộ.`;
      }

      const rows = getFilteredLog();
      document.getElementById('flagSummary').textContent = `Đang hiện ${rows.length} / ${st.log.length} set`;
      document.getElementById('toggleFlagBtn').classList.toggle('active', st.onlyFlag);

      const body = document.getElementById('logBody');
      const empty = document.getElementById('logEmpty');
      if (!rows.length) {
        body.innerHTML = ''; empty.classList.remove('hidden');
        document.getElementById('logEmptyTxt').textContent = st.log.length === 0 ? 'Chưa có set nào trong nhật ký.' : 'Không có set nào khớp bộ lọc hiện tại.';
        document.getElementById('logEmptyBtn').textContent = st.log.length === 0 ? 'Quay lại Phân tích' : 'Xóa bộ lọc';
      } else {
        empty.classList.add('hidden');
        body.innerHTML = rows.slice().reverse().map(r => {
          const hs = hasValidScore(r);
          const scCls = !hs ? 'text-mut' : Number(r.score) >= 85 ? 'text-emerald-700' : Number(r.score) >= 70 ? 'text-amber-700' : 'text-accent';
          const hasPain = r.pain && r.pain !== 'Không';
          const safeId = esc(r.id);
          return `<tr class="hover:bg-black/[0.018] transition-colors">
            <td class="py-3 px-5 tabular-nums text-mut whitespace-nowrap">${esc(r.date)}</td>
            <td class="py-3 px-5 font-medium text-ink whitespace-nowrap">${esc(r.lift)} <span class="ml-1 px-2 py-0.5 rounded-full bg-black/[0.045] text-sec text-[10px]">${esc(r.src)}</span></td>
            <td class="py-3 px-5 tabular-nums text-sec whitespace-nowrap">${r.weight}kg · RPE ${esc(r.rpe)}</td>
            <td class="py-3 px-5 tabular-nums font-semibold ${scCls}">${hs ? r.score : '--'}</td>
            <td class="py-3 px-5 text-ink">${esc(r.note)}${hasPain ? ` · <span class="text-accent font-medium">Đau ${esc(r.pain)}</span>` : ''}</td>
            <td class="py-3 px-5 text-right whitespace-nowrap">
              <button type="button" data-edit="${safeId}" class="text-sec hover:text-ink text-[12px] font-medium px-2 py-1">Sửa</button>
              <button type="button" data-del="${safeId}" class="text-sec hover:text-accent text-[12px] font-medium px-2 py-1">Xóa</button>
            </td>
          </tr>`;
        }).join('');

        body.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => {
          const item = st.log.find(x => String(x.id) === b.getAttribute('data-edit')); if (!item) return;
          editingId = item.id;
          document.getElementById('editWeight').value = item.weight;
          document.getElementById('editRpe').value = String(item.rpe);
          document.getElementById('editPain').value = item.pain || 'Không';
          document.getElementById('editNote').value = item.note || '';
          document.getElementById('editModal').classList.remove('hidden');
        }));
        body.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
          const idx = st.log.findIndex(x => String(x.id) === b.getAttribute('data-del')); if (idx === -1) return;
          const [deleted] = st.log.splice(idx, 1); persist(); renderLog();
          showToast(`Đã xóa ${deleted.lift}`, 'Hoàn tác', () => { st.log.splice(Math.min(idx, st.log.length), 0, deleted); persist(); renderLog(); });
        }));
      }

      if (typeof Chart !== 'undefined') {
        const tRows = rows.filter(hasValidScore);
        const yMin = tRows.length && Math.min(...tRows.map(r => Number(r.score))) < 40 ? 0 : 40;
        if (trendChart) trendChart.destroy();
        trendChart = new Chart(document.getElementById('trendChart').getContext('2d'), {
          type: 'line',
          data: { labels: tRows.map(r => String(r.date).slice(5)), datasets: [{ data: tRows.map(r => Number(r.score)), borderColor: '#1D1D1F', borderWidth: 2, tension: 0.35, pointRadius: 3.5, pointBackgroundColor: '#1D1D1F' }] },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, border: { display: false } }, y: { min: yMin, max: 100, grid: { color: 'rgba(0,0,0,0.045)' }, border: { display: false } } } }
        });
        const by = {}; flaggedAll.forEach(r => { const k = (r.lift && String(r.lift).trim()) || 'Khác'; by[k] = (by[k] || 0) + 1; });
        if (faultChart) faultChart.destroy();
        faultChart = new Chart(document.getElementById('faultChart').getContext('2d'), {
          type: 'bar',
          data: { labels: Object.keys(by).length ? Object.keys(by) : ['Không có'], datasets: [{ data: Object.values(by).length ? Object.values(by) : [0], backgroundColor: '#C93B2B', borderRadius: 8 }] },
          options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { precision: 0 }, grid: { color: 'rgba(0,0,0,0.045)' }, border: { display: false } }, y: { grid: { display: false }, border: { display: false } } } }
        });
      }
    }

    document.getElementById('toggleFlagBtn').addEventListener('click', () => { st.onlyFlag = !st.onlyFlag; renderLog(); });
    document.getElementById('logLiftFilter').addEventListener('change', e => { st.filterLift = e.target.value; renderLog(); });
    document.getElementById('logSrcFilter').addEventListener('change', e => { st.filterSrc = e.target.value; renderLog(); });
    document.getElementById('logJumpPlanBtn').addEventListener('click', () => setTab('plan'));
    document.getElementById('logEmptyBtn').addEventListener('click', () => {
      if (st.log.length === 0) setTab('studio');
      else { st.onlyFlag = false; st.filterLift = 'ALL'; st.filterSrc = 'ALL'; document.getElementById('logLiftFilter').value = 'ALL'; document.getElementById('logSrcFilter').value = 'ALL'; renderLog(); }
    });
    document.getElementById('csvBtn').addEventListener('click', () => {
      const exportRows = getFilteredLog();
      if (!exportRows.length) { showToast(st.log.length === 0 ? 'Chưa có dữ liệu để xuất CSV' : 'Bộ lọc hiện tại không có dòng nào'); return; }
      const csvCell = v => { const s = String(v == null ? '' : v); const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return `"${safe.replace(/"/g, '""')}"`; };
      const csvNum = v => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))) ? String(Number(v)) : '';
      const lines = ['date,lift,weight_kg,rpe,score,pain,source,note', ...exportRows.map(r => [csvCell(r.date), csvCell(r.lift), csvNum(r.weight), csvCell(r.rpe), csvNum(r.score), csvCell(r.pain), csvCell(r.src), csvCell(r.note)].join(','))];
      const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a'); a.href = url; a.download = 'formlab_log.csv'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Đã xuất ${exportRows.length} dòng ra formlab_log.csv`);
    });

    function closeEditModal() { document.getElementById('editModal').classList.add('hidden'); editingId = null; }
    document.getElementById('closeEditModal').addEventListener('click', closeEditModal);
    document.getElementById('cancelEditBtn').addEventListener('click', closeEditModal);
    document.getElementById('saveEditBtn').addEventListener('click', () => {
      const item = st.log.find(x => String(x.id) === String(editingId));
      if (item) {
        const w = parseFloat(document.getElementById('editWeight').value);
        item.weight = Number.isFinite(w) ? Math.min(400, Math.max(0, w)) : 0;
        item.rpe = document.getElementById('editRpe').value;
        item.pain = document.getElementById('editPain').value;
        item.note = document.getElementById('editNote').value.trim();
        persist(); renderLog(); showToast('Đã cập nhật set tập');
      }
      closeEditModal();
    });

    // Global keyboard shortcuts
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeEditModal(); document.getElementById('exModal').classList.add('hidden'); document.getElementById('swapModal').classList.add('hidden'); return; }
      if (st.tab !== 'studio' || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); document.getElementById('playToggleBtn').click(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); document.getElementById('stepBackBtn').click(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); document.getElementById('stepFwdBtn').click(); }
    });
    window.addEventListener('resize', () => { requestAnimationFrame(syncAllThumbs); });

    // INIT
    if (typeof lucide !== 'undefined') lucide.createIcons();
    renderStudio();
    renderScienceBox('squat');
    applyCamMode(camMode);
    renderLog();
    renderPlan();
    updateRestUi();
    requestAnimationFrame(syncAllThumbs);
