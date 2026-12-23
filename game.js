window.addEventListener('DOMContentLoaded', () => {
  const showFatal = (msg) => {
    const b = document.getElementById('fatal-banner');
    if (b) { b.textContent = msg; b.classList.remove('hidden'); }
    console.error(msg);
  };
  window.addEventListener('error', (e) => showFatal(`Error: ${e.message}`));

  const SFX_PREF_KEY = 'island_legend_3d_sfx_muted_v1';
  const loadSfxMutedPref = () => { try { return localStorage.getItem(SFX_PREF_KEY) === '1'; } catch (_) { return false; } };
  const saveSfxMutedPref = (m) => { try { localStorage.setItem(SFX_PREF_KEY, m ? '1' : '0'); } catch (_) {} };

  const SFX = (() => {
    let ctx = null, muted = loadSfxMutedPref(), lastBossSfxAt = 0;
    function ensureCtx() {
      if (muted) return null;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    function noiseBuf(c, dur = 0.13) {
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
      return buf;
    }
    function playSlashSfx(plus = 0) {
      const c = ensureCtx(); if (!c) return;
      const t = c.currentTime, src = c.createBufferSource();
      src.buffer = noiseBuf(c, 0.13);
      const flt = c.createBiquadFilter(); flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1100 + plus * 65, t); flt.frequency.exponentialRampToValueAtTime(320, t + 0.12); flt.Q.value = 1.6;
      const g = c.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.24, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      src.connect(flt); flt.connect(g); g.connect(c.destination); src.start(t); src.stop(t + 0.14);
    }
    function playElementShotSfx(el = 'none', plus = 0) {
      const c = ensureCtx(); if (!c) return;
      const t = c.currentTime, p = 1 + Math.min(plus, 15) * 0.02;
      const osc = c.createOscillator(), flt = c.createBiquadFilter(), g = c.createGain();
      const map = {
        lightning: ['sawtooth', 1350 * p, 240, 'highpass', 500, 0.11],
        fire:      ['sawtooth', 340 * p,  95,  'lowpass',  1400, 0.18],
        ice:       ['triangle', 1600 * p, 680, 'bandpass', 1800, 0.14],
        poison:    ['square',   290 * p,  160, 'lowpass',  900,  0.16],
        light:     ['sine',     880 * p,  1320 * p, 'allpass', 1200, 0.15],
        none:      ['triangle', 520 * p,  210, 'lowpass',  1600, 0.10]
      };
      const [type, f0, f1, fType, fFreq, dur] = map[el] || map.none;
      osc.type = type; osc.frequency.setValueAtTime(f0, t); osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      flt.type = fType; flt.frequency.value = fFreq;
      g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.02);
      osc.connect(flt); flt.connect(g); g.connect(c.destination); osc.start(t); osc.stop(t + dur + 0.03);
    }
    function playBossPhase2Sfx() {
      const c = ensureCtx(); if (!c) return;
      const t = c.currentTime; if (t - lastBossSfxAt < 1.2) return; lastBossSfxAt = t;
      [0, 0.24].forEach((off) => {
        const osc = c.createOscillator(), g = c.createGain();
        osc.type = 'sawtooth'; osc.frequency.setValueAtTime(520, t + off); osc.frequency.exponentialRampToValueAtTime(170, t + off + 0.21);
        g.gain.setValueAtTime(0.001, t + off); g.gain.linearRampToValueAtTime(0.22, t + off + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.22);
        osc.connect(g); g.connect(c.destination); osc.start(t + off); osc.stop(t + off + 0.23);
      });
    }
    function toggleMute() { muted = !muted; saveSfxMutedPref(muted); return muted; }
    return { ensureCtx, playSlashSfx, playElementShotSfx, playBossPhase2Sfx, toggleMute, isMuted: () => muted };
  })();

  function syncSfxButtonUi(muted) {
    const btn = document.getElementById('btn-toggle-sfx');
    if (!btn) return;
    btn.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
    btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btn.className = muted
      ? 'px-2.5 py-1.5 rounded-xl bg-slate-900/90 border border-slate-600 text-slate-400'
      : 'px-2.5 py-1.5 rounded-xl bg-slate-900/90 border border-emerald-400/70 text-emerald-300';
  }
  syncSfxButtonUi(SFX.isMuted());
  document.getElementById('btn-toggle-sfx')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const m = SFX.toggleMute(); syncSfxButtonUi(m);
    if (!m) SFX.playElementShotSfx('light', 0);
  });

  const SAVE_KEY = 'island_legend_3d_openworld_v1';
  const EQUIP_SLOTS = ['weapon', 'offhand', 'helm', 'mask', 'armor', 'gloves', 'boots', 'accessory'];
  const SLOT_LABELS = { weapon: 'อาวุธ', offhand: 'ของเสริม/โล่', helm: 'หมวก', mask: 'หน้ากาก', armor: 'เสื้อเกราะ', gloves: 'ถุงมือ', boots: 'รองเท้า', accessory: 'เครื่องประดับ' };
  const RARITY_MULT = { common: 1.0, uncommon: 1.25, rare: 1.55, epic: 1.95, legendary: 2.5 };
  const STAT_LABELS = { str: 'STR', int: 'INT', agi: 'AGI', luk: 'LUK', wit: 'WIT', vit: 'VIT' };
  const STAT_ORDER = ['str', 'int', 'agi', 'luk', 'wit', 'vit'];
  const STAT_NAMES_FULL = { str: 'STR (Strength)', int: 'INT (Intelligence)', agi: 'AGI (Agility)', luk: 'LUK (Luck)', wit: 'WIT (Wisdom)', vit: 'VIT (Vitality)' };

  const CLASSES = [
    { id: 'sword',  name: 'นักดาบ',   color: 0x38bdf8, hex: '#38bdf8', mainStat: 'str', ranged: false, range: 3.9,  hint: 'ฟันประชิดสมดุล เคลียร์มอนไว ขึ้นสาย Blade Knight / Vanguard' },
    { id: 'shield', name: 'อัศวิน',   color: 0xf59e0b, hex: '#f59e0b', mainStat: 'vit', ranged: false, range: 3.6,  hint: 'ถึกทนรับบอสดี ลดดาเมจหนัก ขึ้นสาย Templar / Paladin' },
    { id: 'staff',  name: 'นักเวทย์',  color: 0xc084fc, hex: '#c084fc', mainStat: 'int', ranged: true,  range: 11.5, hint: 'ยิงไกลระเบิดวงกว้าง แรงจัด ขึ้นสาย Archmage / Chrono Sage' },
    { id: 'bow',    name: 'นักธนู',    color: 0x34d399, hex: '#34d399', mainStat: 'agi', ranged: true,  range: 12.5, hint: 'ระยะไกลสุด วิ่งไคต์คล่องตัว ขึ้นสาย Sniper / Gale Ranger' },
    { id: 'cards',  name: 'นักปาไพ่', color: 0xf472b6, hex: '#f472b6', mainStat: 'int', ranged: true,  range: 11.0, hint: 'คอมโบธาตุลื่นไหล ยืดหยุ่นสูง ขึ้นสาย Arcana Lord / Fate Joker' }
  ];

  const CLASS_BRANCHES = {
    sword:  [{ id: 'blade_knight', name: 'Blade Knight', hint: 'ฟันกวาดหมู่แรง คริหนัก', passive: { atk: 1.15 } }, { id: 'vanguard', name: 'Vanguard', hint: 'เกราะหนา สวนกลับบอส', passive: { dr: 0.20 } }],
    shield: [{ id: 'templar', name: 'Templar', hint: 'ทุบวงกระแทก สตั๊นเบา', passive: { atk: 1.12, dr: 0.12 } }, { id: 'paladin', name: 'Paladin', hint: 'โล่กันหนัก ฟื้นตัวไว', passive: { dr: 0.25 } }],
    staff:  [{ id: 'archmage', name: 'Archmage', hint: 'ระเบิดเวทย์ AoE ใหญ่', passive: { atk: 1.22 } }, { id: 'chrono_sage', name: 'Chrono Sage', hint: 'ลดคูลดาวน์ วนสกิลถี่', passive: { cdr: 0.25, atk: 1.08 } }],
    bow:    [{ id: 'sniper', name: 'Sniper', hint: 'เจาะเกราะ นัดเดียวแรง', passive: { atk: 1.18 } }, { id: 'gale_ranger', name: 'Gale Ranger', hint: 'ยิงรัว วิ่งไคต์คล่องตัว', passive: { speed: 1.18, atk: 1.10 } }],
    cards:  [{ id: 'arcana_lord', name: 'Arcana Lord', hint: 'คอมโบ 5 ธาตุระเบิด', passive: { elem: 1.30, atk: 1.12 } }, { id: 'fate_joker', name: 'Fate Joker', hint: 'คริไว ดูดเลือดรอดยาว', passive: { atk: 1.16 } }]
  };

  const ELEMENT_PALETTE = {
    none:      { main: 0xe2e8f0, glow: 0x94a3b8, label: 'ไร้ธาตุ' },
    fire:      { main: 0xff5722, glow: 0xff9800, label: 'ไฟ' },
    lightning: { main: 0x38bdf8, glow: 0xfacc15, label: 'สายฟ้า' },
    ice:       { main: 0x67e8f9, glow: 0x0284c7, label: 'น้ำแข็ง' },
    poison:    { main: 0x4ade80, glow: 0x16a34a, label: 'พิษ' },
    light:     { main: 0xfef08a, glow: 0xfbbf24, label: 'แสง' }
  };

  const ELEMENT_WEAKNESS = {
    piya:     { weak: ['fire', 'lightning'], resist: ['ice'] },
    skeleton: { weak: ['light', 'fire'],     resist: ['poison'] }
  };

  const ELEMENT_BADGE_STYLE = {
    fire:      'bg-orange-600/90 text-white border-orange-300',
    lightning: 'bg-sky-600/90 text-amber-200 border-sky-300',
    ice:       'bg-cyan-700/90 text-cyan-100 border-cyan-300',
    poison:    'bg-emerald-700/90 text-emerald-100 border-emerald-300',
    light:     'bg-amber-500/90 text-slate-950 border-amber-200'
  };

  const WEAPON_HUD_BADGE_STYLE = {
    none:      'bg-slate-800/90 border-slate-500/60 text-slate-200',
    fire:      'bg-orange-950/90 border-orange-400/80 text-orange-300',
    lightning: 'bg-sky-950/90 border-sky-400/80 text-amber-200',
    ice:       'bg-cyan-950/90 border-cyan-400/80 text-cyan-200',
    poison:    'bg-emerald-950/90 border-emerald-400/80 text-emerald-200',
    light:     'bg-amber-950/90 border-amber-300/90 text-amber-200'
  };

  const WEAPON_ELEMENT_THEME = {
    none:      { proj: 0xf8fafc, ring: 0x94a3b8, scale: 1.0 },
    fire:      { proj: 0xff5722, ring: 0xff9800, scale: 1.15 },
    lightning: { proj: 0x38bdf8, ring: 0xfacc15, scale: 1.15 },
    ice:       { proj: 0x67e8f9, ring: 0x0284c7, scale: 1.12 },
    poison:    { proj: 0x4ade80, ring: 0x16a34a, scale: 1.12 },
    light:     { proj: 0xfef08a, ring: 0xfbbf24, scale: 1.2 }
  };

  const FORGE_STONES = {
    refine_stone:   { name: 'หินตีบวก',       price: 120 },
    refine_high:    { name: 'หินตีบวกชั้นสูง', price: 320 },
    safe_scroll:    { name: 'ใบกันแตก',       price: 500 },
    elem_fire:      { name: 'หินธาตุไฟ',      price: 260, element: 'fire' },
    elem_lightning: { name: 'หินธาตุสายฟ้า',  price: 260, element: 'lightning' },
    elem_ice:       { name: 'หินธาตุน้ำแข็ง',  price: 260, element: 'ice' },
    elem_poison:    { name: 'หินธาตุพิษ',     price: 260, element: 'poison' },
    elem_light:     { name: 'หินธาตุแสง',     price: 260, element: 'light' }
  };
  const ELEMENT_STONE_KEYS = ['elem_fire', 'elem_lightning', 'elem_ice', 'elem_poison', 'elem_light'];

  const WORLD_ZONES = {
    city: {
      id: 'city', name: 'เมืองซิลเวอร์พอร์ต', safeZone: true, radius: 26, sky: 0x16324f, ground: 0x64748b, monsterKind: null,
      gates: [{ id: 'to_meadow', label: 'ไปทุ่งปิย่า', targetZone: 'meadow', spawn: [-18, 0, 0], pos: [21, 0, 0], color: 0x4ade80 }]
    },
    meadow: {
      id: 'meadow', name: 'ทุ่งปิย่า', safeZone: false, radius: 28, sky: 0x0b1d36, ground: 0x2d6a4f, monsterKind: 'piya',
      gates: [
        { id: 'to_city', label: 'กลับเมือง', targetZone: 'city', spawn: [17, 0, 0], pos: [-23, 0, 0], color: 0x38bdf8 },
        { id: 'to_ridge', label: 'ไปสุสานโครงกระดูก', targetZone: 'ridge', spawn: [0, 0, 19], pos: [0, 0, -23], color: 0xf97316 }
      ]
    },
    ridge: {
      id: 'ridge', name: 'สุสานโครงกระดูก', safeZone: false, radius: 28, sky: 0x141024, ground: 0x334155, monsterKind: 'skeleton',
      gates: [{ id: 'to_meadow', label: 'กลับทุ่งปิย่า', targetZone: 'meadow', spawn: [0, 0, -18], pos: [0, 0, 23], color: 0x4ade80 }]
    }
  };

  const WORLD_BOSS_QUESTS = [
    { id: 'hunt_king_piya', title: 'ปราบ King Piya แห่งทุ่งปิย่า', zoneId: 'meadow', bossKind: 'piya', targetCount: 1, rewardGold: 500, rewardStones: { refine_high: 2, elem_lightning: 1 } },
    { id: 'hunt_skeleton_lord', title: 'ปราบ Skeleton Lord แห่งสุสาน', zoneId: 'ridge', bossKind: 'skeleton', targetCount: 1, rewardGold: 800, rewardStones: { refine_high: 3, safe_scroll: 1, elem_light: 1 } }
  ];

  const CLASS_SKILLS = {};
  const SKILL_TEMPLATES = [
    ['กวาดวง', 'aoe', 3.8, 1.8, 1, {}], ['บัฟสาย', 'buff', 0, 1.0, 1, {}], ['ผ่าพื้น', 'slam', 4.5, 2.3, 3, { str: 14 }],
    ['เสาแสง', 'pillar', 3.6, 2.6, 5, { int: 14 }], ['คมสังหาร', 'aoe', 4.2, 2.9, 7, { agi: 16 }], ['ระเบิดธาตุ', 'slam', 5.0, 3.3, 9, { str: 18 }],
    ['เกราะศักดิ์สิทธิ์', 'buff', 0, 1.0, 11, { vit: 20 }], ['พายุหมุน', 'aoe', 5.4, 3.8, 13, { agi: 22 }], ['พิพากษา', 'pillar', 5.8, 4.3, 15, { int: 24 }],
    ['ล้างกระดาน', 'slam', 6.8, 5.2, 18, { str: 28 }]
  ];
  CLASSES.forEach((c) => {
    CLASS_SKILLS[c.id] = SKILL_TEMPLATES.map((t, i) => ({
      id: `${c.id}_sk_${i + 1}`, name: `${c.name} • ${t[0]}`, type: t[1],
      radius: t[2], mult: t[3], cd: Math.max(1.8, 2.4 + i * 0.65), reqLv: t[4], reqStats: i === 2 ? { [c.mainStat]: 14 } : t[5]
    }));
  });

  const SKILL_TIERS = [
    { id: 0, label: '0', reqLv: 1 },
    { id: 1, label: 'I', reqLv: 3 },
    { id: 2, label: 'II', reqLv: 7 },
    { id: 3, label: 'III', reqLv: 12 }
  ];

  function buildClassSkillTree(clsId) {
    const clsObj = CLASSES.find((c) => c.id === clsId) || CLASSES[0];
    const p = clsObj.name;
    return [
      { id: `${clsId}_t0_a`, name: `${p} • ฟันเปิดทาง`, tier: 0, col: 0, row: 0, parent: null, maxLv: 5, type: 'aoe', mult: 1.6, cd: 3.0 },
      { id: `${clsId}_t0_b`, name: `${p} • บัฟปลุกพลัง`, tier: 0, col: 1, row: 1, parent: `${clsId}_t0_a`, maxLv: 5, type: 'buff', mult: 1.0, cd: 8.0 },
      { id: `${clsId}_t0_c`, name: `${p} • กระแทกพื้น`, tier: 0, col: 2, row: 2, parent: `${clsId}_t0_b`, maxLv: 5, type: 'slam', mult: 2.2, cd: 5.5 },

      { id: `${clsId}_t1_a`, name: `${p} • คมผ่าวง`, tier: 1, col: 0, row: 0, parent: null, maxLv: 5, type: 'aoe', mult: 2.5, cd: 4.2 },
      { id: `${clsId}_t1_b`, name: `${p} • พายุต่อเนื่อง`, tier: 1, col: 1, row: 1, parent: `${clsId}_t1_a`, maxLv: 5, type: 'aoe', mult: 2.9, cd: 5.0 },
      { id: `${clsId}_t1_c`, name: `${p} • เสาธาตุ`, tier: 1, col: 2, row: 0, parent: `${clsId}_t1_b`, maxLv: 5, type: 'pillar', mult: 3.3, cd: 6.5 },
      { id: `${clsId}_t1_d`, name: `${p} • เกราะสะท้อน`, tier: 1, col: 2, row: 2, parent: `${clsId}_t1_b`, maxLv: 5, type: 'buff', mult: 1.2, cd: 10.0 },

      { id: `${clsId}_t2_a`, name: `${p} • ระเบิดวงกว้าง`, tier: 2, col: 0, row: 1, parent: null, maxLv: 5, type: 'slam', mult: 3.8, cd: 7.0 },
      { id: `${clsId}_t2_b`, name: `${p} • ฝนธาตุ`, tier: 2, col: 1, row: 0, parent: `${clsId}_t2_a`, maxLv: 5, type: 'pillar', mult: 4.2, cd: 7.5 },
      { id: `${clsId}_t2_c`, name: `${p} • คลื่นกวาดล้าง`, tier: 2, col: 2, row: 1, parent: `${clsId}_t2_a`, maxLv: 5, type: 'aoe', mult: 4.6, cd: 8.5 },

      { id: `${clsId}_t3_a`, name: `${p} • พิพากษาสูงสุด`, tier: 3, col: 0, row: 1, parent: null, maxLv: 5, type: 'slam', mult: 5.5, cd: 11.0 },
      { id: `${clsId}_t3_b`, name: `${p} • ล้างกระดาน`, tier: 3, col: 2, row: 1, parent: `${clsId}_t3_a`, maxLv: 5, type: 'pillar', mult: 6.8, cd: 14.0 }
    ];
  }

  const SHOP_EXP = [{ id: 'x2', name: 'EXP x2 (10m)', mult: 2, sec: 600, price: 250 }, { id: 'x5', name: 'EXP x5 (10m)', mult: 5, sec: 600, price: 700 }, { id: 'x10', name: 'EXP x10 (5m)', mult: 10, sec: 300, price: 1500 }];
  const SHOP_HP  = [{ id: 'hp_s', name: 'ยา HP เล็ก', heal: 60, price: 50 }, { id: 'hp_m', name: 'ยา HP กลาง', heal: 120, price: 130 }, { id: 'hp_l', name: 'ยา HP ใหญ่', heal: 240, price: 280 }];

  function classSvgIcon(clsId, size = 'w-5 h-5') {
    const map = {
      sword:  `<svg viewBox="0 0 24 24" class="${size} inline"><path fill="currentColor" d="M20 4L14 5l-7 7-2-1-2 2 3 3-3 3 2 2 3-3 3 3 2-2-1-2 7-7 1-6z"/></svg>`,
      shield: `<svg viewBox="0 0 24 24" class="${size} inline"><path fill="currentColor" d="M12 2l8 4v6c0 5-3.4 9-8 10-4.6-1-8-5-8-10V6l8-4z"/></svg>`,
      staff:  `<svg viewBox="0 0 24 24" class="${size} inline"><circle cx="17" cy="7" r="3.5" fill="currentColor"/><path stroke="currentColor" stroke-width="2.5" d="M5 19L15 9"/></svg>`,
      bow:    `<svg viewBox="0 0 24 24" class="${size} inline"><path fill="none" stroke="currentColor" stroke-width="2.5" d="M5 4c10 2 14 8 15 16M5 4l15 16"/></svg>`,
      cards:  `<svg viewBox="0 0 24 24" class="${size} inline"><rect x="3" y="5" width="7" height="11" rx="1" transform="rotate(-14 6 10)" fill="currentColor"/><rect x="9" y="4" width="7" height="12" rx="1" fill="currentColor"/><rect x="14" y="6" width="7" height="11" rx="1" transform="rotate(14 18 11)" fill="currentColor"/></svg>`
    };
    return map[clsId] || map.sword;
  }

  function getSkillSvgIcon(sk, clsId = state.cls) {
    const color = (CLASSES.find((c) => c.id === clsId)?.hex) || '#38bdf8';
    const paths = {
      slam:   `<path d="M12 2L9 11l4 2-3 9 9-12h-4l3-8z" fill="${color}" stroke="#fff" stroke-width="1.2"/>`,
      pillar: `<rect x="9" y="2" width="6" height="16" rx="2" fill="${color}"/><path d="M12 2v16M6 21h12" stroke="#fff" stroke-width="1.5"/>`,
      buff:   `<path d="M12 2l7 3v6c0 4.6-3 8.5-7 10-4-1.5-7-5.4-7-10V5l7-3z" fill="${color}" fill-opacity="0.3" stroke="${color}" stroke-width="2"/>`,
      aoe:    `<circle cx="12" cy="12" r="7" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="4 2"/><path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3z" fill="${color}"/>`
    };
    return `<svg viewBox="0 0 24 24" class="w-8 h-8">${paths[sk.type] || paths.aoe}</svg>`;
  }

  function getItemSvgIcon(slot, rarity = 'common', elem = 'none') {
    const glowMap = { common: '#94a3b8', uncommon: '#4ade80', rare: '#38bdf8', epic: '#c084fc', legendary: '#facc15' };
    const accent = (ELEMENT_PALETTE[elem] && elem !== 'none')
      ? `#${ELEMENT_PALETTE[elem].main.toString(16).padStart(6, '0')}`
      : (glowMap[rarity] || '#94a3b8');
    const art = {
      weapon: `<path d="M19 4l1 6-8 8-3-3 8-8 4-3z" fill="${accent}"/><path d="M7 15l2 2-3 3-2-2 3-3z" fill="#f8fafc"/>`,
      offhand: `<path d="M12 3l7 3v5c0 4.8-3 8.6-7 10-4-1.4-7-5.2-7-10V6l7-3z" fill="${accent}" fill-opacity="0.35" stroke="${accent}" stroke-width="1.8"/><circle cx="12" cy="11" r="2.2" fill="#fff"/>`,
      helm: `<path d="M5 14c0-4.8 3.2-8.5 7-8.5s7 3.7 7 8.5v2H5v-2z" fill="${accent}"/><path d="M12 3v3" stroke="#fef08a" stroke-width="2" stroke-linecap="round"/>`,
      mask: `<path d="M4 10c3-2 5-2 8 0 3-2 5-2 8 0v4c-2.5 3-5.5 4.5-8 5-2.5-.5-5.5-2-8-5v-4z" fill="${accent}" fill-opacity="0.85"/><circle cx="9" cy="12" r="1.4" fill="#0f172a"/><circle cx="15" cy="12" r="1.4" fill="#0f172a"/>`,
      armor: `<path d="M8 5l4 2 4-2 4 3-2 5-1 7H9L8 13 6 8l2-3z" fill="${accent}" fill-opacity="0.75" stroke="#f8fafc" stroke-width="1.1"/>`,
      gloves: `<path d="M7 12V7a1.5 1.5 0 013 0v4h1V6a1.5 1.5 0 013 0v5h1V8a1.5 1.5 0 013 0v7c0 3.2-2.2 5.5-5.5 5.5S7 18.2 7 15v-3z" fill="${accent}"/>`,
      boots: `<path d="M8 5h5v7l5 3v5H8V5z" fill="${accent}"/><path d="M8 18h10v2H8z" fill="#f8fafc"/>`,
      accessory: `<path d="M12 4l6 6-6 10-6-10 6-6z" fill="${accent}" stroke="#fef9c3" stroke-width="1.3"/>`
    };
    return `<div class="w-11 h-11 rounded-2xl flex items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 border border-white/15 shadow-inner shrink-0" style="box-shadow:0 0 14px ${accent}44"><svg viewBox="0 0 24 24" class="w-7 h-7">${art[slot] || art.accessory}</svg></div>`;
  }

  function makeItem(slot, name, power, rarity = 'common', extra = {}) {
    return {
      uid: `itm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name, slot, rarity, power: Math.round(power * (RARITY_MULT[rarity] || 1)),
      equipped: false, maskStyle: extra.maskStyle || null,
      forge: slot === 'weapon' ? (extra.forge || { plus: 0, element: 'none' }) : null
    };
  }

  function makeDefaultSave(slot = 1) {
    const w = makeItem('weapon', 'พัดไพ่เริ่มต้น', 18, 'rare', { forge: { plus: 6, element: 'lightning' } }); w.equipped = true;
    const m = makeItem('mask', 'หน้ากากนักล่า', 10, 'uncommon', { maskStyle: 'half_visor' }); m.equipped = true;
    return {
      slot, name: 'Kebtawan', cls: 'cards', branchId: null, maskStyle: 'half_visor', zoneId: 'meadow',
      level: 1, exp: 0, hp: 160, maxHp: 160, gold: 1200, wave: 1,
      stats: { str: 12, int: 12, agi: 12, luk: 6, wit: 6, vit: 12 },
      statPoints: 15, skillPoints: 15, skillLevels: {},
      expBoost: { mult: 1, remainSec: 0 }, potions: { hp_s: 3, hp_m: 1, hp_l: 1 },
      stones: { refine_stone: 6, refine_high: 2, safe_scroll: 1, elem_fire: 1, elem_lightning: 2, elem_ice: 1, elem_poison: 1, elem_light: 1 },
      quests: {}, equippedHotbar: [],
      inventory: [w, m, makeItem('offhand', 'สำรับไพ่สำรอง', 12, 'common'), makeItem('armor', 'เสื้อคลุมฝึกหัด', 14, 'common'), makeItem('armor', 'เกราะเก่าขาด', 6, 'common')]
    };
  }

  let saves = [null, null, null];
  try { const r = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (Array.isArray(r) && r.length === 3) saves = r; } catch (_) {}
  let activeSlot = 0, state = saves[0] || makeDefaultSave(1);

  function ensureForgeState() {
    state.stones = Object.assign({ refine_stone: 0, refine_high: 0, safe_scroll: 0, elem_fire: 0, elem_lightning: 0, elem_ice: 0, elem_poison: 0, elem_light: 0 }, state.stones || {});
  }
  function ensureQuestState() {
    state.quests = state.quests || {};
    WORLD_BOSS_QUESTS.forEach((q) => {
      state.quests[q.id] = Object.assign({ progress: 0, claimed: false }, state.quests[q.id] || {});
    });
  }
  function ensureCharacterStats() {
    state.stats = Object.assign({ str: 12, int: 12, agi: 12, luk: 6, wit: 6, vit: 12 }, state.stats || {});
    if (typeof state.statPoints !== 'number') state.statPoints = Math.max(0, (state.level - 1) * 5 + 15);
  }
  function ensureSkillTreeState() {
    state.skillLevels = state.skillLevels || {};
    if (typeof state.skillPoints !== 'number') state.skillPoints = Math.max(12, (state.level || 1) * 3 + 12);
    state.equippedHotbar = Array.isArray(state.equippedHotbar) ? state.equippedHotbar : [];
  }
  ensureForgeState(); ensureQuestState(); ensureCharacterStats(); ensureSkillTreeState();

  let started = false, paused = true, buffTimer = 0, shakeTime = 0, walkPhase = 0, basicAtkCd = 0, petAtkCd = 1.6, bossDropBannerTimer = 0, warpCityCooldown = 0, zoneGateCooldown = 0;
  let currentZoneId = WORLD_ZONES[state.zoneId] ? state.zoneId : 'meadow';
  let forgeUseSafeScroll = true, charInfoSubView = 'main', activeSkillTier = 0, draftSkillLevels = {}, draftSkillPoints = 0, selectedSkillId = null;
  let lastWeaknessSig = '', lastBossSig = '', lastWeaponHudSig = '', lastElemMatchSig = '', lastExpHudSig = '', lastZoneHudSig = '', lastWarpCitySig = '', lastQuestBadgeSig = '';
  const cd = {}, monsters = [], bolts = [], heroProj = [], vfxList = [], slashArcs = [], bossTelegraphs = [], gateMeshes = [];

  const getEquippedItem = (slot) => state.inventory.find((x) => x.equipped && x.slot === slot) || null;
  const getEquippedWeapon = () => getEquippedItem('weapon');
  const getTotalEquipPower = () => state.inventory.filter((x) => x.equipped).reduce((s, it) => s + (it.power || 0) + (it.forge?.plus || 0) * 4, 0);
  function getBasicDmg() {
    const br = (CLASS_BRANCHES[state.cls] || []).find((b) => b.id === state.branchId);
    return Math.round((16 + getTotalEquipPower() * 0.9) * (br?.passive?.atk || 1) * (buffTimer > 0 ? 1.25 : 1));
  }
  function getCritChance() {
    const st = state.stats || {};
    return Math.min(0.75, Math.max(0.05, 0.10 + Number(st.luk || 0) * 0.0045 + (Number(st.agi || 0) + Number(st.int || 0)) * 0.0012));
  }
  function getSkillCooldownReduction() {
    const st = state.stats || {};
    const br = (CLASS_BRANCHES[state.cls] || []).find((b) => b.id === state.branchId);
    const branchCdr = br?.passive?.cdr || 0;
    const witCdr = Math.min(0.45, Math.max(0, Number(st.wit || 0) * 0.0035));
    return Math.min(0.60, 1 - (1 - branchCdr) * (1 - witCdr));
  }
  function getEffectiveSkillCooldown(sk) {
    return Math.max(0.45, Number((Number(sk?.cd || 2) * (1 - getSkillCooldownReduction())).toFixed(2)));
  }
  function getCombatPowerScore() {
    const st = state.stats || {};
    const statSum = (st.str || 0) * 18 + (st.int || 0) * 18 + (st.agi || 0) * 15 + (st.luk || 0) * 14 + (st.wit || 0) * 14 + (st.vit || 0) * 16;
    return Math.round(getTotalEquipPower() * 24 + statSum + (state.level || 1) * 120);
  }
  function getWeaponElementTheme() {
    const wf = getEquippedWeapon()?.forge || { plus: 0, element: 'none' };
    const key = WEAPON_ELEMENT_THEME[wf.element] ? wf.element : 'none';
    const base = WEAPON_ELEMENT_THEME[key];
    const boost = wf.plus >= 13 ? 1.35 : wf.plus >= 7 ? 1.18 : 1.0;
    return { key, plus: wf.plus || 0, proj: key === 'none' && wf.plus >= 10 ? 0xfde047 : base.proj, ring: key === 'none' && wf.plus >= 10 ? 0xf59e0b : base.ring, scale: base.scale * boost };
  }
  function persist() { state.zoneId = currentZoneId; saves[activeSlot] = state; try { localStorage.setItem(SAVE_KEY, JSON.stringify(saves)); } catch (_) {} }

  // Three.js Scene
  const canvas = document.getElementById('game-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b1d36); scene.fog = new THREE.FogExp2(0x0b1d36, 0.011);
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 240);
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.2));
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.9); dirLight.position.set(22, 34, 18); dirLight.castShadow = true; dirLight.shadow.mapSize.set(1024, 1024); scene.add(dirLight);
  const ISLAND_R = 26;
  const island = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_R, ISLAND_R * 0.72, 4.5, 36), new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.9 }));
  island.position.set(0, -2.25, 0); island.receiveShadow = true; scene.add(island);
  const kiteRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.0, 48), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
  kiteRing.rotation.x = -Math.PI / 2; kiteRing.position.set(0, 0.08, 0); scene.add(kiteRing);

  function disposeObj(obj) {
    obj.traverse((o) => {
      o.geometry?.dispose?.();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose?.());
    });
  }

  const sceneryGroup = new THREE.Group(); scene.add(sceneryGroup);
  const animatedClouds = [], floatingMotes = [];
  let zoneRimMesh = null, zoneBaseFogColor = new THREE.Color(0x38bdf8), zoneBaseFogDensity = 0.0065, zoneBaseRimColor = new THREE.Color(0xfde047);
  const bossPhase2FogTarget = new THREE.Color(0x450a0a), bossPhase2RimTarget = new THREE.Color(0xff2d20);
  let phase2Blend = 0;

  function createGroundTexture(baseHex, accentHex, ringHex) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512; const ctx = c.getContext('2d');
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 420; i++) { ctx.fillStyle = i % 2 === 0 ? `${accentHex}26` : '#ffffff14'; ctx.beginPath(); ctx.arc(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 14, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = `${ringHex}55`; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(256, 256, 155, 0, Math.PI * 2); ctx.stroke();
    return new THREE.CanvasTexture(c);
  }
  function createSkyDome(topHex, midHex, botHex) {
    const c = document.createElement('canvas'); c.width = 32; c.height = 256; const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, topHex); g.addColorStop(0.55, midHex); g.addColorStop(1, botHex);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 256);
    return new THREE.Mesh(new THREE.SphereGeometry(120, 24, 16), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), side: THREE.BackSide, depthWrite: false }));
  }
  function makeCloudCluster(colorHex) {
    const g = new THREE.Group(), mat = new THREE.MeshToonMaterial({ color: colorHex, emissive: 0x1e293b, emissiveIntensity: 0.15 });
    [[0, 0, 0, 1.4], [-1.1, -0.2, 0.2, 1.0], [1.15, -0.15, -0.1, 1.05], [0.35, 0.55, 0.15, 0.95]].forEach(([x, y, z, r]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat); m.position.set(x, y, z); g.add(m); });
    return g;
  }
  function makeAnimeTree(canopyHex) {
    const g = new THREE.Group(), trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 2.2, 8), new THREE.MeshToonMaterial({ color: 0x7c4a2d }));
    trunk.position.y = 1.1; trunk.castShadow = true; g.add(trunk);
    const leafMat = new THREE.MeshToonMaterial({ color: canopyHex });
    [[0, 2.8, 0, 1.45], [-0.85, 2.35, 0.3, 1.0], [0.85, 2.4, -0.25, 1.05], [0, 3.65, 0.1, 0.95]].forEach(([x, y, z, r]) => { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat); p.position.set(x, y, z); p.castShadow = true; g.add(p); });
    return g;
  }
  function rebuildZoneScenery(zoneId) {
    while (sceneryGroup.children.length) { const ch = sceneryGroup.children.pop(); sceneryGroup.remove(ch); disposeObj(ch); }
    animatedClouds.length = 0; floatingMotes.length = 0;
    const theme = {
      city:   { top: '#38bdf8', mid: '#bae6fd', bot: '#fef3c7', groundBase: '#cbd5e1', groundAccent: '#38bdf8', groundRing: '#f59e0b', tree: 0x34d399, mote: 0xfef08a, cloud: 0xffffff, fog: 0x7dd3fc },
      meadow: { top: '#0ea5e9', mid: '#67e8f9', bot: '#d9f99d', groundBase: '#2d6a4f', groundAccent: '#86efac', groundRing: '#fef08a', tree: 0x4ade80, mote: 0xfde047, cloud: 0xf8fafc, fog: 0x38bdf8 },
      ridge:  { top: '#311042', mid: '#6d28d9', bot: '#fda4af', groundBase: '#334155', groundAccent: '#c084fc', groundRing: '#f472b6', tree: 0x7e22ce, mote: 0xe879f9, cloud: 0xc4b5fd, fog: 0x4c1d95 }
    }[zoneId] || { top: '#0ea5e9', mid: '#67e8f9', bot: '#d9f99d', groundBase: '#2d6a4f', groundAccent: '#86efac', groundRing: '#fef08a', tree: 0x4ade80, mote: 0xfde047, cloud: 0xf8fafc, fog: 0x38bdf8 };
    sceneryGroup.add(createSkyDome(theme.top, theme.mid, theme.bot));
    zoneBaseFogColor.setHex(theme.fog); zoneBaseFogDensity = 0.0065; scene.fog = new THREE.FogExp2(theme.fog, zoneBaseFogDensity);
    island.material.map = createGroundTexture(theme.groundBase, theme.groundAccent, theme.groundRing); island.material.color.setHex(0xffffff); island.material.needsUpdate = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(ISLAND_R - 0.15, 0.28, 10, 48), new THREE.MeshBasicMaterial({ color: theme.mote, transparent: true, opacity: 0.42 }));
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.05; rim.name = 'island_rim_glow'; sceneryGroup.add(rim); zoneRimMesh = rim; zoneBaseRimColor.setHex(theme.mote); phase2Blend = 0;
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + 0.26, x = Math.cos(ang) * (ISLAND_R - 2.6), z = Math.sin(ang) * (ISLAND_R - 2.6);
      if (Math.hypot(x - 21, z) < 4.2 || Math.hypot(x + 23, z) < 4.2 || Math.hypot(z + 23, x) < 4.2 || Math.hypot(z - 23, x) < 4.2) continue;
      const prop = zoneId === 'city' ? (() => { const p = new THREE.Group(); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 3.2, 8), new THREE.MeshToonMaterial({ color: 0x334155 })); pole.position.y = 1.6; const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), new THREE.MeshBasicMaterial({ color: 0xfde047 })); lamp.position.y = 3.35; p.add(pole, lamp); return p; })() : makeAnimeTree(theme.tree);
      prop.position.set(x, 0, z); prop.scale.setScalar(0.8 + (i % 3) * 0.18); sceneryGroup.add(prop);
    }
    for (let i = 0; i < 8; i++) { const cl = makeCloudCluster(theme.cloud), ang = (i / 8) * Math.PI * 2, r = 34 + (i % 3) * 9; cl.position.set(Math.cos(ang) * r, 7 + (i % 3) * 3.2, Math.sin(ang) * r); cl.scale.setScalar(1.1 + (i % 2) * 0.45); sceneryGroup.add(cl); animatedClouds.push({ mesh: cl, angle: ang, radius: r, speed: 0.035 + (i % 3) * 0.012 }); }
    const mGeo = new THREE.SphereGeometry(0.14, 6, 6), mMat = new THREE.MeshBasicMaterial({ color: theme.mote, transparent: true, opacity: 0.75 });
    for (let i = 0; i < 22; i++) { const m = new THREE.Mesh(mGeo, mMat), ang = Math.random() * Math.PI * 2, rad = 3 + Math.random() * (ISLAND_R - 4), baseY = 1.2 + Math.random() * 4.5; m.position.set(Math.cos(ang) * rad, baseY, Math.sin(ang) * rad); sceneryGroup.add(m); floatingMotes.push({ mesh: m, baseY, phase: Math.random() * Math.PI * 2 }); }
  }
  function updateAnimeScenery(dt, now) {
    for (const c of animatedClouds) { c.angle += c.speed * dt; c.mesh.position.x = Math.cos(c.angle) * c.radius; c.mesh.position.z = Math.sin(c.angle) * c.radius; c.mesh.rotation.y = -c.angle; }
    for (const m of floatingMotes) m.mesh.position.y = m.baseY + Math.sin(now * 0.002 + m.phase) * 0.45;
  }
  function updateBossPhase2Atmosphere(dt, now) {
    const hasP2 = monsters.some((m) => !m.dead && m.isBoss && m.phase2Triggered);
    phase2Blend += ((hasP2 ? 1 : 0) - phase2Blend) * Math.min(1, dt * 2.4);
    if (scene.fog) { scene.fog.color.copy(zoneBaseFogColor).lerp(bossPhase2FogTarget, phase2Blend); scene.fog.density = zoneBaseFogDensity + phase2Blend * 0.0055 + (hasP2 ? Math.sin(now * 0.004) * 0.0012 : 0); }
    if (zoneRimMesh?.material) { zoneRimMesh.material.color.copy(zoneBaseRimColor).lerp(bossPhase2RimTarget, phase2Blend); zoneRimMesh.material.opacity = THREE.MathUtils.clamp(0.42 + phase2Blend * 0.42 + (hasP2 ? Math.sin(now * 0.006) * 0.16 : 0), 0.3, 0.95); }
  }

  let sharedBlobShadowTex = null;
  function getBlobShadowTexture() {
    if (sharedBlobShadowTex) return sharedBlobShadowTex;
    const c = document.createElement('canvas'); c.width = 128; c.height = 128; const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    g.addColorStop(0.0, 'rgba(2, 6, 23, 0.78)'); g.addColorStop(0.55, 'rgba(2, 6, 23, 0.42)'); g.addColorStop(1.0, 'rgba(2, 6, 23, 0.0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128); sharedBlobShadowTex = new THREE.CanvasTexture(c); return sharedBlobShadowTex;
  }
  function attachBlobShadowToEntity(targetGroup, radius = 1.0, opacity = 0.72) {
    if (!targetGroup) return null;
    const old = targetGroup.getObjectByName('blob_shadow'); if (old) { targetGroup.remove(old); disposeObj(old); }
    const sh = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), new THREE.MeshBasicMaterial({ map: getBlobShadowTexture(), transparent: true, opacity, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.04; sh.name = 'blob_shadow'; targetGroup.add(sh); return sh;
  }

  // Hero & Pet
  const bodyMat = new THREE.MeshToonMaterial({ color: 0xf472b6 }), trimMat = new THREE.MeshToonMaterial({ color: 0xfef3c7 }), skinMat = new THREE.MeshToonMaterial({ color: 0xffe4d6 });
  const blushMat = new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.45 }), hairMat = new THREE.MeshToonMaterial({ color: 0x273043 }), bootMat = new THREE.MeshToonMaterial({ color: 0x1e293b });
  const hero = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.78, 16), bodyMat); torso.position.set(0, 0.92, 0); torso.castShadow = true; hero.add(torso);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.085, 10, 20), trimMat); collar.rotation.x = Math.PI / 2; collar.position.set(0, 1.30, 0.02); hero.add(collar);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.41, 0.11, 16), bootMat); belt.position.set(0, 0.68, 0); hero.add(belt);
  const headGroup = new THREE.Group(); headGroup.position.set(0, 1.78, 0);
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.70, 22, 18), skinMat); headMesh.scale.set(1.04, 0.98, 1.0); headMesh.castShadow = true; headGroup.add(headMesh);
  const blushGeo = new THREE.SphereGeometry(0.09, 10, 8);
  [-0.36, 0.36].forEach((x) => { const b = new THREE.Mesh(blushGeo, blushMat); b.position.set(x, -0.11, 0.58); b.scale.set(1.2, 0.65, 0.35); headGroup.add(b); });
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.74, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat); hairCap.position.set(0, 0.08, -0.03); hairCap.castShadow = true; headGroup.add(hairCap);
  hero.add(headGroup);
  const makeLimb = (geo, mat, shoeMat, x, y, z, pivotY, isLeg = false) => { const p = new THREE.Group(); p.position.set(x, y, z); const m = new THREE.Mesh(geo, mat); m.position.set(0, pivotY, 0); m.castShadow = true; p.add(m); if (isLeg && shoeMat) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.36), shoeMat); s.position.set(0, pivotY * 2 + 0.04, 0.07); p.add(s); } return p; };
  const armGeo = new THREE.CylinderGeometry(0.11, 0.09, 0.48, 10), legGeo = new THREE.CylinderGeometry(0.12, 0.10, 0.44, 10);
  const armL = makeLimb(armGeo, skinMat, null, -0.45, 1.24, 0, -0.20, false), armR = makeLimb(armGeo, skinMat, null, 0.45, 1.24, 0, -0.20, false);
  const legL = makeLimb(legGeo, hairMat, bootMat, -0.19, 0.52, 0, -0.22, true), legR = makeLimb(legGeo, hairMat, bootMat, 0.19, 0.52, 0, -0.22, true);
  const weaponGroup = new THREE.Group(); weaponGroup.position.set(0.08, -0.34, 0.28); armR.add(weaponGroup);
  hero.add(armL, armR, legL, legR); scene.add(hero);
  const heroShadow = attachBlobShadowToEntity(hero, 1.15, 0.74);
  const petGroup = new THREE.Group(); petGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshStandardMaterial({ color: 0xfacc15 }))); scene.add(petGroup);
  const petShadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshBasicMaterial({ map: getBlobShadowTexture(), transparent: true, opacity: 0.48, depthWrite: false })); petShadow.rotation.x = -Math.PI / 2; petShadow.position.y = 0.04; scene.add(petShadow);

  const CLASS_HEADGEAR_STYLE = {
    sword:  { hairColor: 0x1e293b, trimColor: 0x94a3b8, accent: 0x38bdf8, hideBaseCap: false },
    shield: { hairColor: 0x334155, trimColor: 0xfbbf24, accent: 0xf59e0b, hideBaseCap: true },
    staff:  { hairColor: 0x312e81, trimColor: 0xfde047, accent: 0xc084fc, hideBaseCap: true },
    bow:    { hairColor: 0x14532d, trimColor: 0xa7f3d0, accent: 0x34d399, hideBaseCap: true },
    cards:  { hairColor: 0x27272a, trimColor: 0xf9a8d4, accent: 0xf472b6, hideBaseCap: false }
  };
  function applyClassHeadgear(clsId) {
    const old = headGroup.getObjectByName('class_headgear'); if (old) { headGroup.remove(old); disposeObj(old); }
    const cfg = CLASS_HEADGEAR_STYLE[clsId] || CLASS_HEADGEAR_STYLE.sword; hairMat.color.setHex(cfg.hairColor); hairCap.visible = !cfg.hideBaseCap;
    const g = new THREE.Group(); g.name = 'class_headgear'; const tMat = new THREE.MeshToonMaterial({ color: cfg.trimColor }), aMat = new THREE.MeshToonMaterial({ color: cfg.accent });
    const addPart = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); };
    if (clsId === 'sword') { addPart(new THREE.TorusGeometry(0.68, 0.06, 8, 24), tMat, 0, 0.16, 0, Math.PI / 2, 0, 0); [-0.36, 0, 0.36].forEach((x, i) => addPart(new THREE.ConeGeometry(0.14, 0.48, 6), hairMat, x, 0.72, i === 1 ? 0.12 : 0, 0, 0, -x * 0.65)); }
    else if (clsId === 'shield') { addPart(new THREE.SphereGeometry(0.76, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), tMat, 0, 0.10, -0.02); addPart(new THREE.BoxGeometry(0.16, 0.42, 0.88), aMat, 0, 0.88, -0.06, -0.25, 0, 0); }
    else if (clsId === 'staff') { addPart(new THREE.CylinderGeometry(0.98, 1.05, 0.08, 24), aMat, 0, 0.46, 0); addPart(new THREE.ConeGeometry(0.62, 1.15, 16), aMat, 0, 1.02, -0.04, -0.14, 0, 0); }
    else if (clsId === 'bow') { addPart(new THREE.SphereGeometry(0.75, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.72), aMat, 0, 0.08, -0.06); addPart(new THREE.ConeGeometry(0.11, 0.55, 6), tMat, 0.66, 0.48, 0.04, 0, 0, -0.58); }
    else { addPart(new THREE.CylinderGeometry(0.46, 0.52, 0.56, 16), aMat, 0, 0.82, 0, 0.08, 0, -0.12); addPart(new THREE.CylinderGeometry(0.88, 0.88, 0.07, 20), tMat, 0, 0.54, 0, 0.08, 0, -0.12); }
    headGroup.add(g);
  }
  function attachEyeRevealingMask(style) {
    const old = headGroup.getObjectByName('hero_mask'); if (old) { headGroup.remove(old); disposeObj(old); }
    const g = new THREE.Group(); g.name = 'hero_mask'; const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a }), glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    [-0.21, 0.21].forEach((x) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), eyeMat); e.position.set(x, 0.02, 0.65); e.scale.set(0.85, 1.25, 0.45); const gl = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), glintMat); gl.position.set(x + 0.03, 0.04, 0.68); g.add(e, gl); });
    const mMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35 });
    const addPart = (geo, x, y, z) => { const p = new THREE.Mesh(geo, mMat); p.position.set(x, y, z); g.add(p); };
    if (style === 'domino') { const dGeo = new THREE.BoxGeometry(0.25, 0.16, 0.14); [-0.22, 0.22].forEach((x) => addPart(dGeo, x, 0.02, 0.58)); }
    else if (style === 'kitsune_brow') addPart(new THREE.BoxGeometry(0.78, 0.22, 0.24), 0, 0.26, 0.48);
    else addPart(new THREE.BoxGeometry(0.48, 0.16, 0.16), 0, -0.26, 0.56);
    headGroup.add(g);
  }
  function syncHeroBackAura() {
    const old = hero.getObjectByName('hero_back_aura'); if (old) { hero.remove(old); disposeObj(old); }
    const wf = getEquippedWeapon()?.forge || { plus: 0, element: 'none' }, plus = Math.max(0, Math.min(15, Number(wf.plus || 0)));
    if (plus < 10) return;
    const pal = ELEMENT_PALETTE[wf.element] || ELEMENT_PALETTE.none, isRainbow = plus >= 14;
    const group = new THREE.Group(); group.name = 'hero_back_aura'; group.position.set(0, 1.18, -0.34); group.userData = { plus, isRainbow, phase: 0 };
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.25, 4, 4), new THREE.MeshBasicMaterial({ color: pal.main, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    cape.name = 'back_cape'; cape.position.set(0, -0.25, -0.06); cape.rotation.x = 0.22; group.add(cape);
    for (let l = 0; l < (isRainbow ? 2 : 1); l++) {
      const sc = l === 0 ? 1.0 : 1.28, mat = new THREE.MeshBasicMaterial({ color: l === 0 ? pal.glow : 0xffffff, transparent: true, opacity: l === 0 ? 0.65 : 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      [-1, 1].forEach((side) => { const w = new THREE.Group(); w.name = l === 0 ? `wing_main_${side}` : `wing_outer_${side}`; const b = new THREE.Mesh(new THREE.ConeGeometry(0.32 * sc, 1.55 * sc, 6), mat); b.position.set(side * 0.72 * sc, 0.26 * sc, 0); b.rotation.z = -side * (0.95 + l * 0.14); w.add(b); group.add(w); });
    }
    hero.add(group);
  }
  function applyWeaponForgeVisual(wf, clsId) {
    const plus = Math.max(0, Math.min(15, Number(wf?.plus || 0))); if (plus < 4) return;
    const pal = ELEMENT_PALETTE[wf?.element] || ELEMENT_PALETTE.none, isCards = clsId === 'cards', centerY = isCards ? 0.24 : 0.62;
    const aura = new THREE.Group(); aura.name = 'forge_aura'; aura.userData = { plus, pal, phase: 0, centerY, isCards };
    const shell = new THREE.Mesh(isCards ? new THREE.BoxGeometry(0.92, 0.72, 0.24) : new THREE.CylinderGeometry(0.24, 0.34, 1.85, 12, 1, true), new THREE.MeshBasicMaterial({ color: pal.glow, transparent: true, opacity: Math.min(0.62, 0.16 + (plus - 3) * 0.038), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    shell.position.set(0, centerY, 0); aura.add(shell); weaponGroup.add(aura);
  }
  function buildClassWeapon(clsId) {
    while (weaponGroup.children.length) { const ch = weaponGroup.children.pop(); weaponGroup.remove(ch); disposeObj(ch); }
    const wf = getEquippedWeapon()?.forge || { plus: 0, element: 'none' }, pal = ELEMENT_PALETTE[wf.element] || ELEMENT_PALETTE.none;
    const mat = new THREE.MeshStandardMaterial({ color: pal.main, emissive: pal.main, emissiveIntensity: Math.min(1.6, 0.28 + (wf.plus || 0) * 0.08), metalness: 0.25, roughness: 0.3 });
    if (clsId === 'cards') [-0.36, 0, 0.36].forEach((r, i) => { const c = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.5, 0.04), mat); c.position.set((i - 1) * 0.2, 0.22, 0); c.rotation.z = -r; weaponGroup.add(c); });
    else { const b = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.6, 0.12), mat); b.position.set(0, 0.6, 0); weaponGroup.add(b); }
    applyWeaponForgeVisual(wf, clsId); syncHeroBackAura();
  }

  function createBossCrownGroup(colorHex = 0xfacc15) {
    const crown = new THREE.Group(); crown.name = 'boss_crown';
    const mat = new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.35, metalness: 0.65, roughness: 0.25 });
    crown.add(new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.22, 12), mat));
    for (let i = 0; i < 5; i++) { const ang = (i / 5) * Math.PI * 2, s = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 6), mat); s.position.set(Math.cos(ang) * 0.56, 0.28, Math.sin(ang) * 0.56); crown.add(s); }
    return crown;
  }
  function buildMonsterMesh(kind, isBoss) {
    const root = new THREE.Group();
    const addPart = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, name = '') => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); if (name) m.name = name; parent.add(m); return m; };
    if (kind === 'skeleton') {
      const boneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 }), darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }), eyeMat = new THREE.MeshBasicMaterial({ color: isBoss ? 0xff3b30 : 0x38bdf8 });
      addPart(root, new THREE.CylinderGeometry(0.36, 0.28, isBoss ? 1.15 : 0.85, 10), darkMat, 0, isBoss ? 0.55 : 0.42, 0);
      const head = new THREE.Group(); head.name = 'boss_head'; head.position.set(0, isBoss ? 1.55 : 1.15, 0);
      addPart(head, new THREE.SphereGeometry(isBoss ? 0.66 : 0.44, 14, 12), boneMat, 0, 0.12, 0);
      [-0.22, 0.22].forEach((x) => addPart(head, new THREE.SphereGeometry(isBoss ? 0.12 : 0.08, 8, 8), eyeMat, x, 0.16, isBoss ? 0.56 : 0.38));
      const jaw = new THREE.Group(); jaw.name = 'boss_jaw'; jaw.position.set(0, -0.16, 0.16); addPart(jaw, new THREE.BoxGeometry(isBoss ? 0.52 : 0.34, 0.22, 0.42), boneMat, 0, -0.08, 0.12); head.add(jaw);
      if (isBoss) { const crown = createBossCrownGroup(0x991b1b); crown.position.set(0, 0.74, 0); head.add(crown); }
      root.add(head);
    } else {
      const bodyMat = new THREE.MeshStandardMaterial({ color: isBoss ? 0xf97316 : 0xfacc15, roughness: 0.5 }), beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }), eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
      const head = new THREE.Group(); head.name = 'boss_head'; head.position.set(0, isBoss ? 1.15 : 0.72, 0);
      const body = addPart(root, new THREE.SphereGeometry(isBoss ? 1.05 : 0.62, 16, 14), bodyMat, 0, isBoss ? 0.95 : 0.62, 0); body.scale.set(1.05, 1.12, 0.96);
      addPart(head, new THREE.ConeGeometry(isBoss ? 0.28 : 0.16, isBoss ? 0.62 : 0.35, 8), beakMat, 0, -0.08, isBoss ? 1.08 : 0.62, Math.PI / 2, 0, 0);
      [-0.36, 0.36].forEach((x) => addPart(head, new THREE.SphereGeometry(isBoss ? 0.14 : 0.09, 8, 8), eyeMat, x, 0.18, isBoss ? 0.88 : 0.52));
      if (isBoss) { const crown = createBossCrownGroup(0xfacc15); crown.position.set(0, 1.04, 0); head.add(crown); }
      root.add(head);
    }
    return root;
  }
  function attachBossPhase2Aura(boss) {
    if (!boss?.mesh || boss.mesh.getObjectByName('boss_p2_aura')) return;
    const aura = new THREE.Group(); aura.name = 'boss_p2_aura'; aura.position.set(0, 0.12, 0); aura.userData = { phase: 0 };
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.85, 2.35, 36), new THREE.MeshBasicMaterial({ color: 0xff3b30, side: THREE.DoubleSide, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.name = 'p2_ring_outer'; aura.add(ring); boss.mesh.add(aura);
  }

  // Monster HP & Floating Damage
  const mobHpLayer = document.getElementById('monster-hp-layer'), mobHpMap = new Map(), _mobProjVec = new THREE.Vector3();
  function clearMonsterHpBars() { mobHpMap.forEach((e) => e.el.remove()); mobHpMap.clear(); }
  function updateMonsterHpBars() {
    if (!mobHpLayer) return;
    if (!started || paused || !mb.classList.contains('hidden')) { mobHpLayer.classList.add('hidden'); return; }
    mobHpLayer.classList.remove('hidden');
    const active = new Set(monsters.filter((m) => !m.dead));
    for (const [m, e] of mobHpMap.entries()) if (!active.has(m)) { e.el.remove(); mobHpMap.delete(m); }
    for (const m of active) {
      let e = mobHpMap.get(m);
      if (!e) {
        const el = document.createElement('div'); el.className = `mob-hp-wrap${m.isBoss ? ' is-boss' : ''}`; el.style.width = m.isBoss ? '96px' : '58px';
        const label = document.createElement('div'); label.className = 'mob-hp-label';
        const track = document.createElement('div'); track.className = 'mob-hp-track';
        const fill = document.createElement('div'); fill.className = 'mob-hp-fill';
        track.appendChild(fill); el.append(label, track); mobHpLayer.appendChild(el);
        e = { el, label, fill, lastText: '', lastPct: -1, lastState: '' }; mobHpMap.set(m, e);
      }
      _mobProjVec.set(m.mesh.position.x, m.isBoss ? 3.55 : 2.35, m.mesh.position.z).project(camera);
      if (_mobProjVec.z > 1 || Math.abs(_mobProjVec.x) > 1.15 || Math.abs(_mobProjVec.y) > 1.15) { e.el.style.opacity = '0'; continue; }
      const hp = Math.max(0, Math.round(m.hp)), maxHp = Math.max(1, m.maxHp || 1), pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
      const p2 = Boolean(m.isBoss && m.phase2Triggered), st = `${lockedTarget === m ? 1 : 0}:${p2 ? 1 : 0}`;
      if (e.lastState !== st) { e.lastState = st; e.el.classList.toggle('is-locked', lockedTarget === m); }
      const txt = m.isBoss ? `${p2 ? '[P2] ' : ''}${m.kind === 'skeleton' ? 'Skeleton Lord' : 'King Piya'} ${hp}/${maxHp}` : `${hp}/${maxHp}`;
      if (e.lastText !== txt) { e.lastText = txt; e.label.textContent = txt; }
      if (Math.abs(e.lastPct - pct) >= 0.4) { e.lastPct = pct; e.fill.style.width = `${pct.toFixed(1)}%`; }
      e.el.style.opacity = '1'; e.el.style.left = `${((_mobProjVec.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px`; e.el.style.top = `${((-_mobProjVec.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px`;
    }
  }

  const dmgLayer = document.getElementById('floating-dmg-layer'), floatingDmgs = [], _projVec = new THREE.Vector3();
  function spawnFloatingDamage(worldPos, amount, opts = {}) {
    if (!dmgLayer) return;
    if (floatingDmgs.length > 28) floatingDmgs.shift().el.remove();
    const el = document.createElement('div');
    const kind = opts.isCrit && opts.isWeak ? 'dmg-crit-weak' : opts.isCrit ? 'dmg-crit' : opts.isWeak ? 'dmg-weak' : opts.isResist ? 'dmg-resist' : 'dmg-normal';
    el.className = `dmg-pop ${kind}`;
    el.textContent = `${opts.isWeak ? 'WEAK ' : opts.isResist ? 'RES ' : ''}${Math.max(1, Math.round(amount))}${opts.isCrit ? '!' : ''}`;
    dmgLayer.appendChild(el);
    floatingDmgs.push({ el, pos: new THREE.Vector3(worldPos.x + (Math.random() - 0.5) * 0.75, (worldPos.y || 0) + 1.85, worldPos.z + (Math.random() - 0.5) * 0.75), age: 0, maxAge: opts.isCrit ? 0.85 : 0.68, riseSpeed: opts.isCrit ? 2.4 : 1.75 });
  }
  function updateFloatingDamages(dt) {
    for (let i = floatingDmgs.length - 1; i >= 0; i--) {
      const it = floatingDmgs[i]; it.age += dt; const t = it.age / it.maxAge;
      if (t >= 1 || !started) { it.el.remove(); floatingDmgs.splice(i, 1); continue; }
      it.pos.y += it.riseSpeed * dt; _projVec.copy(it.pos).project(camera);
      if (_projVec.z > 1) { it.el.style.opacity = '0'; continue; }
      const sc = t < 0.2 ? 0.7 + (t / 0.2) * 0.45 : 1.15 - (t - 0.2) * 0.25;
      it.el.style.left = `${((_projVec.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px`; it.el.style.top = `${((-_projVec.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px`;
      it.el.style.opacity = (t < 0.65 ? 1 : Math.max(0, 1 - (t - 0.65) / 0.35)).toFixed(2);
      it.el.style.transform = `translate(-50%, -50%) scale(${sc.toFixed(2)})`;
    }
  }

  // Zones & Gates
  const clearZoneGates = () => { while (gateMeshes.length) { const g = gateMeshes.pop(); scene.remove(g.group); disposeObj(g.group); } };
  function buildZoneGates(zone) {
    clearZoneGates();
    (zone.gates || []).forEach((gate) => {
      const group = new THREE.Group(); group.position.set(gate.pos[0], 0.12, gate.pos[2]);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.35, 32), new THREE.MeshBasicMaterial({ color: gate.color, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })); ring.rotation.x = -Math.PI / 2;
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.75, 4.2, 12, 1, true), new THREE.MeshBasicMaterial({ color: gate.color, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beacon.position.set(0, 2.1, 0);
      group.add(ring, beacon); scene.add(group); gateMeshes.push({ group, gate });
    });
  }
  function spawnZoneEntities(zone) {
    clearMonsterHpBars();
    monsters.forEach((m) => { const a = m.mesh?.getObjectByName('boss_p2_aura'); if (a) disposeObj(a); scene.remove(m.mesh); }); monsters.length = 0;
    bossTelegraphs.forEach((t) => { scene.remove(t.meshOuter); scene.remove(t.meshFill); }); bossTelegraphs.length = 0;
    if (zone.safeZone || !zone.monsterKind) return;
    const kind = zone.monsterKind, isBossWave = state.wave % 5 === 0, count = 4 + Math.min(4, state.wave);
    for (let i = 0; i < count; i++) {
      const bossThis = isBossWave && i === 0, hp = (bossThis ? 260 : 65) + state.wave * 22;
      const mesh = buildMonsterMesh(kind, bossThis); const ang = (i / count) * Math.PI * 2; mesh.position.set(Math.cos(ang) * 10, 0, Math.sin(ang) * 10);
      attachBlobShadowToEntity(mesh, bossThis ? 2.25 : 1.05, bossThis ? 0.82 : 0.68); scene.add(mesh);
      monsters.push({ mesh, kind, isBoss: bossThis, hp, maxHp: hp, atk: (bossThis ? 20 : 10) + state.wave * 2, cd: 1.4 + i * 0.25, dead: false, phase2Triggered: false });
    }
  }
  function travelToZone(zoneId, spawnPos = [0, 0, 0]) {
    const zone = WORLD_ZONES[zoneId]; if (!zone) return;
    currentZoneId = zone.id; zoneGateCooldown = 1.35; rebuildZoneScenery(zone.id);
    hero.position.set(spawnPos[0], 0, spawnPos[2]); bolts.forEach((b) => scene.remove(b.mesh)); bolts.length = 0; heroProj.forEach((p) => scene.remove(p.mesh)); heroProj.length = 0;
    buildZoneGates(zone); spawnZoneEntities(zone); lastZoneHudSig = ''; lastWarpCitySig = ''; lastBossSig = ''; lastWeaknessSig = ''; lastElemMatchSig = '';
    logCombat(`เข้าสู่ ${zone.name}${zone.safeZone ? ' (เขตปลอดภัย)' : ''}`); persist();
  }
  function updateZoneGates(dt) {
    zoneGateCooldown = Math.max(0, zoneGateCooldown - dt); const zone = WORLD_ZONES[currentZoneId]; if (!zone) return;
    for (const item of gateMeshes) { item.group.children[0].rotation.z += dt * 1.4; if (zoneGateCooldown <= 0 && Math.hypot(hero.position.x - item.gate.pos[0], hero.position.z - item.gate.pos[2]) < 2.4) { travelToZone(item.gate.targetZone, item.gate.spawn); break; } }
  }
  document.getElementById('btn-warp-city')?.addEventListener('click', (e) => {
    e.stopPropagation(); if (!started || paused) return;
    if (currentZoneId === 'city') return logCombat('อยู่ที่เมืองซิลเวอร์พอร์ตอยู่แล้ว');
    if (warpCityCooldown > 0) return logCombat(`วาร์ปกลับเมืองยังไม่พร้อม (${Math.ceil(warpCityCooldown)}s)`);
    warpCityCooldown = 15; spawnVFX(hero.position, 'pillar', 0x38bdf8, 3.0); SFX.playElementShotSfx('light', 4); travelToZone('city', [17, 0, 0]);
  });

  // Combat & VFX
  const logCombat = (msg) => { const el = document.getElementById('combat-log'); if (!el) return; const d = document.createElement('div'); d.textContent = msg; el.prepend(d); while (el.children.length > 3) el.lastElementChild.remove(); setTimeout(() => d.remove(), 2200); };
  let lockedTarget = null, lockHoldTimer = 0, attackAnimTimer = 0, attackAnimDuration = 0.28, attackSwingDir = 1;
  const attackDashVec = { x: 0, z: 0 };
  const targetReticle = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.32, 32), new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }));
  targetReticle.rotation.x = -Math.PI / 2; targetReticle.visible = false; scene.add(targetReticle);
  const shortestAngleDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  function acquireSmoothTarget(maxRange = 13.5) {
    if (lockedTarget && !lockedTarget.dead && monsters.includes(lockedTarget) && lockedTarget.mesh.position.distanceTo(hero.position) <= maxRange * 1.25) { lockHoldTimer = 0.65; return lockedTarget; }
    let best = null, bestScore = Infinity;
    const fx = Math.sin(hero.rotation.y), fz = Math.cos(hero.rotation.y);
    for (const m of monsters) {
      if (m.dead) continue;
      const dx = m.mesh.position.x - hero.position.x, dz = m.mesh.position.z - hero.position.z, dist = Math.hypot(dx, dz);
      if (dist > maxRange) continue;
      const score = dist * (1.25 - ((dx / Math.max(0.0001, dist)) * fx + (dz / Math.max(0.0001, dist)) * fz) * 0.35) - (m.isBoss ? 2.2 : 0);
      if (score < bestScore) { bestScore = score; best = m; }
    }
    if (best) { lockedTarget = best; lockHoldTimer = 0.65; } else if (lockHoldTimer <= 0) lockedTarget = null;
    return lockedTarget;
  }
  function triggerAttackMotion(target, isSkill = false) {
    attackAnimDuration = isSkill ? 0.42 : 0.28; attackAnimTimer = attackAnimDuration; attackSwingDir *= -1;
    if (target && !target.dead) { const dx = target.mesh.position.x - hero.position.x, dz = target.mesh.position.z - hero.position.z, len = Math.hypot(dx, dz) || 1, p = isSkill ? 0.55 : 0.28; attackDashVec.x = (dx / len) * p; attackDashVec.z = (dz / len) * p; }
    else { attackDashVec.x = Math.sin(hero.rotation.y) * 0.2; attackDashVec.z = Math.cos(hero.rotation.y) * 0.2; }
  }
  function spawnVFX(pos, type, colorHex = 0xf59e0b, radius = 3.5) {
    if (vfxList.length > 60) return;
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.25, radius * 0.45, 24), new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, 0.14, pos.z); scene.add(ring); vfxList.push({ mesh: ring, age: 0, maxAge: 0.42 }); if (type === 'slam') shakeTime = 0.18;
  }
  function spawnSlashArc(pos, yaw = 0, colorHex = 0x38bdf8, scale = 1.0, dirSign = 1) {
    if (slashArcs.length > 24) { const o = slashArcs.shift(); scene.remove(o.group); disposeObj(o.group); }
    const g = new THREE.Group(); g.position.set(pos.x, 1.05, pos.z); g.rotation.y = yaw; g.rotation.z = dirSign * 0.32;
    const arcAngle = Math.PI * 0.85;
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const glowMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const coreArc = new THREE.Mesh(new THREE.TorusGeometry(1.55 * scale, 0.08 * scale, 8, 28, arcAngle), coreMat); coreArc.rotation.x = Math.PI / 2 - 0.25; coreArc.rotation.z = -arcAngle * 0.5;
    const glowArc = new THREE.Mesh(new THREE.TorusGeometry(1.62 * scale, 0.22 * scale, 8, 28, arcAngle), glowMat); glowArc.rotation.x = Math.PI / 2 - 0.25; glowArc.rotation.z = -arcAngle * 0.5;
    g.add(coreArc, glowArc); scene.add(g); slashArcs.push({ group: g, age: 0, maxAge: 0.22, dirSign, coreMat, glowMat });
  }
  function showBossDropBanner(summaryText, dur = 8.5) { const b = document.getElementById('hud-boss-drop-banner'), t = document.getElementById('hud-boss-drop-text'); if (!b || !t) return; t.textContent = summaryText; bossDropBannerTimer = dur; b.classList.remove('hidden'); }
  function hideBossDropBanner() { bossDropBannerTimer = 0; document.getElementById('hud-boss-drop-banner')?.classList.add('hidden'); }
  document.getElementById('btn-banner-open-forge')?.addEventListener('click', (e) => { e.stopPropagation(); hideBossDropBanner(); openForgeModal(); });
  document.getElementById('btn-banner-close-drop')?.addEventListener('click', (e) => { e.stopPropagation(); hideBossDropBanner(); });

  function rollBossStoneDrops(boss) {
    ensureForgeState(); const w = Math.max(1, state.wave || 1), drops = [];
    const hq = 1 + (Math.random() < Math.min(0.85, 0.25 + w * 0.04) ? 1 : 0); state.stones.refine_high += hq; drops.push({ key: 'refine_high', qty: hq });
    if (Math.random() <= Math.min(0.95, 0.65 + (w - 5) * 0.03)) { const sq = Math.random() < 0.2 ? 2 : 1; state.stones.safe_scroll += sq; drops.push({ key: 'safe_scroll', qty: sq }); }
    const weak = ELEMENT_WEAKNESS[boss.kind]?.weak || [];
    const ek = (weak.length && Math.random() < 0.6) ? `elem_${weak[Math.floor(Math.random() * weak.length)]}` : ELEMENT_STONE_KEYS[Math.floor(Math.random() * ELEMENT_STONE_KEYS.length)];
    state.stones[ek] = (state.stones[ek] || 0) + 1; drops.push({ key: ek, qty: 1 }); return drops;
  }
  function recordBossQuestProgress(boss) {
    if (!boss?.isBoss) return; ensureQuestState(); const kind = boss.kind || (currentZoneId === 'ridge' ? 'skeleton' : 'piya');
    WORLD_BOSS_QUESTS.forEach((q) => { if (q.bossKind === kind && state.quests[q.id].progress < q.targetCount) { state.quests[q.id].progress = Math.min(q.targetCount, state.quests[q.id].progress + 1); logCombat(`เควสต์คืบหน้า: ${q.title}`); } });
    updateQuestBadgeHud();
  }
  function claimBossQuestReward(questId) {
    ensureQuestState(); ensureForgeState(); const q = WORLD_BOSS_QUESTS.find((x) => x.id === questId), qs = state.quests[questId];
    if (!q || !qs || qs.claimed || qs.progress < q.targetCount) return;
    qs.claimed = true; state.gold += q.rewardGold || 0; Object.entries(q.rewardStones || {}).forEach(([k, qty]) => { state.stones[k] = (state.stones[k] || 0) + qty; });
    persist(); updateQuestBadgeHud(); logCombat(`รับรางวัลเควสต์: ${q.title}`);
  }
  function startBossPhase2Telegraph(boss) {
    if (!boss || boss.dead || boss.phase2Triggered) return;
    boss.phase2Triggered = true; SFX.playBossPhase2Sfx(); attachBossPhase2Aura(boss);
    const pos = hero.position.clone(), radius = 5.6, duration = 1.65;
    const outer = new THREE.Mesh(new THREE.RingGeometry(radius - 0.25, radius, 40), new THREE.MeshBasicMaterial({ color: 0xff3b30, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })); outer.rotation.x = -Math.PI / 2; outer.position.set(pos.x, 0.12, pos.z);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.15, depthWrite: false })); fill.rotation.x = -Math.PI / 2; fill.position.set(pos.x, 0.10, pos.z); fill.scale.setScalar(0.05);
    scene.add(outer, fill); bossTelegraphs.push({ meshOuter: outer, meshFill: fill, pos, radius, timer: 0, duration, dmg: Math.round(boss.atk * 2.4), owner: boss });
    logCombat('PHASE 2! รีบออกจากวงแดง!');
  }
  function killMonster(m) {
    if (!m || m.dead) return; m.dead = true;
    const hpEntry = mobHpMap.get(m); if (hpEntry) { hpEntry.el.remove(); mobHpMap.delete(m); }
    const aura = m.mesh?.getObjectByName('boss_p2_aura'); if (aura) disposeObj(aura);
    const sh = m.mesh?.getObjectByName('blob_shadow'); if (sh) disposeObj(sh);
    scene.remove(m.mesh);
    const idx = monsters.indexOf(m); if (idx !== -1) monsters.splice(idx, 1);
    const mult = (state.expBoost?.remainSec > 0) ? state.expBoost.mult : 1; state.exp += 32 * mult; state.gold += m.isBoss ? 240 : 45;
    if (m.isBoss) { const drops = rollBossStoneDrops(m); const summary = drops.map((d) => `${FORGE_STONES[d.key]?.name} x${d.qty}`).join(', '); logCombat(`บอสดรอป: ${summary}`); showBossDropBanner(`ดรอป: ${summary}`); recordBossQuestProgress(m); }
    if (state.exp >= state.level * 100) {
      state.exp = 0; state.level++; state.maxHp += 25; state.hp = state.maxHp;
      state.statPoints = (state.statPoints || 0) + 5;
      state.skillPoints = (state.skillPoints || 0) + 3;
      logCombat(`LEVEL UP! Lv.${state.level} (+5 Stat Pt, +3 SP)`);
    }
    persist();
  }
  function damageMonster(m, raw) {
    if (!m || m.dead) return;
    const elem = getEquippedWeapon()?.forge?.element || 'none', cfg = ELEMENT_WEAKNESS[m.kind] || { weak: [], resist: [] };
    const isWeak = cfg.weak.includes(elem), isResist = cfg.resist.includes(elem);
    const isCrit = Math.random() < getCritChance();
    const finalDmg = Math.max(1, Math.round(raw * (isWeak ? 1.45 : isResist ? 0.75 : 1.0) * (isCrit ? 1.75 : 1.0)));
    m.hp -= finalDmg; spawnFloatingDamage(m.mesh.position, finalDmg, { isWeak, isResist, isCrit });
    if (!m.dead && m.isBoss && !m.phase2Triggered && m.hp <= m.maxHp * 0.5) startBossPhase2Telegraph(m);
    if (m.hp <= 0) killMonster(m);
  }
  function performBasicAttack() {
    if (basicAtkCd > 0 || !started || paused) return;
    const cls = CLASSES.find((c) => c.id === state.cls) || CLASSES[0], target = acquireSmoothTarget(cls.range), dmg = getBasicDmg(), theme = getWeaponElementTheme();
    basicAtkCd = Math.max(0.28, 0.55 - (state.stats.agi || 12) * 0.008); triggerAttackMotion(target, false);
    if (target) {
      const dir = target.mesh.position.clone().sub(hero.position).setY(0).normalize();
      if (cls.ranged) {
        SFX.playElementShotSfx(theme.key, theme.plus);
        const pMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3 * theme.scale, 0.14 * theme.scale, 0.52 * theme.scale), new THREE.MeshBasicMaterial({ color: theme.proj }));
        pMesh.position.copy(hero.position).setY(1.1); scene.add(pMesh); heroProj.push({ mesh: pMesh, dir, dmg, ttl: 1.6 });
        spawnVFX(hero.position.clone().addScaledVector(dir, 0.9), 'ring', theme.ring, 1.35);
      } else { SFX.playSlashSfx(theme.plus); spawnSlashArc(hero.position, hero.rotation.y, theme.ring, theme.scale, attackSwingDir); spawnVFX(target.mesh.position, 'ring', theme.ring, 2.35); damageMonster(target, dmg); }
    } else { SFX.playSlashSfx(theme.plus); if (!cls.ranged) spawnSlashArc(hero.position, hero.rotation.y, theme.ring, theme.scale, attackSwingDir); }
  }
  document.getElementById('btn-basic-atk').addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); performBasicAttack(); });

  // Skill Tree & Hotbar Scaling
  const CLASS_SKILL_TREE_CACHE = {};
  const getSkillTreeForClass = (clsId) => (CLASS_SKILL_TREE_CACHE[clsId] ||= buildClassSkillTree(clsId));
  const getSkillLevel = (skillId) => Math.max(0, Number(state.skillLevels?.[skillId] || 0));
  const canUnlockSkill = (sk) => state.level >= sk.reqLv && Object.entries(sk.reqStats || {}).every(([k, v]) => (state.stats[k] || 0) >= v);

  function findSkillDef(skillId, clsId = state.cls) {
    const node = getSkillTreeForClass(clsId).find((n) => n.id === skillId);
    if (node) {
      const lv = Math.max(1, getSkillLevel(skillId));
      const lvBonus = lv - 1;
      const baseRadius = node.type === 'buff' ? 3.2 : node.type === 'slam' ? 4.8 : node.type === 'pillar' ? 4.2 : 3.9;
      return { ...node, lv, dmgMult: Number((node.mult * (1 + lvBonus * 0.18)).toFixed(2)), scaledRadius: Number((baseRadius * (node.type === 'buff' ? 1 : (1 + lvBonus * 0.10))).toFixed(2)) };
    }
    const legacy = (CLASS_SKILLS[clsId] || []).find((s) => s.id === skillId);
    if (!legacy) return null;
    const lv = Math.max(1, getSkillLevel(skillId));
    return { ...legacy, lv, dmgMult: Number((legacy.mult * (1 + (lv - 1) * 0.18)).toFixed(2)), scaledRadius: Number(((legacy.radius || 3.8) * (1 + (lv - 1) * 0.10)).toFixed(2)) };
  }

  const hotbarBtns = new Map();
  function buildHotbarOnce() {
    ensureSkillTreeState();
    const hb = document.getElementById('hotbar'); if (!hb) return;
    hb.innerHTML = ''; hotbarBtns.clear();
    const unlockedTreeIds = getSkillTreeForClass(state.cls).filter((n) => (state.skillLevels[n.id] || 0) > 0).sort((a, b) => (state.skillLevels[b.id] || 0) - (state.skillLevels[a.id] || 0)).map((n) => n.id);
    let ids = (state.equippedHotbar || []).filter((id) => findSkillDef(id, state.cls));
    if (unlockedTreeIds.length > 0) ids = [...new Set([...ids.filter((id) => unlockedTreeIds.includes(id)), ...unlockedTreeIds])].slice(0, 5);
    else if (ids.length === 0) ids = (CLASS_SKILLS[state.cls] || []).filter(canUnlockSkill).slice(0, 2).map((s) => s.id);

    ids.forEach((skillId) => {
      const sk = findSkillDef(skillId, state.cls); if (!sk) return;
      const btn = document.createElement('button'); btn.type = 'button';
      btn.className = 'w-16 h-16 rounded-2xl bg-slate-900/90 border-2 border-sky-400/80 flex items-center justify-center relative touch-none';
      btn.innerHTML = `${getSkillSvgIcon(sk, state.cls)}<span class="absolute top-0.5 left-1 px-1 rounded bg-amber-400/95 text-slate-950 text-[8px] font-black">Lv.${sk.lv}</span><span class="cd-txt absolute bottom-0.5 px-1 rounded bg-slate-950/90 text-emerald-300 text-[9px] font-black">RDY</span>`;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation(); e.preventDefault(); if (!started || paused) return;
        const activeSk = findSkillDef(skillId, state.cls) || sk;
        if ((cd[activeSk.id] || 0) > 0) return;
        cd[activeSk.id] = getEffectiveSkillCooldown(activeSk);
        const t = acquireSmoothTarget(Math.max(13, activeSk.scaledRadius + 4));
        const pos = t ? t.mesh.position.clone() : hero.position.clone();
        const theme = getWeaponElementTheme();
        triggerAttackMotion(t, true);
        if (activeSk.type === 'buff') { buffTimer = 5.5 + activeSk.lv * 0.8; spawnVFX(hero.position, 'ring', 0x34d399, activeSk.scaledRadius); return; }
        SFX.playElementShotSfx(theme.key, theme.plus);
        if (activeSk.type === 'aoe' || activeSk.type === 'slam') spawnSlashArc(hero.position, hero.rotation.y, theme.ring, Math.min(2.6, activeSk.scaledRadius * 0.36), attackSwingDir);
        spawnVFX(pos, activeSk.type, theme.ring, activeSk.scaledRadius);
        const skillDmg = Math.round((24 + getTotalEquipPower()) * activeSk.dmgMult);
        monsters.slice().forEach((m) => { if (!m.dead && m.mesh.position.distanceTo(pos) <= activeSk.scaledRadius) damageMonster(m, skillDmg); });
      });
      hb.appendChild(btn); hotbarBtns.set(skillId, btn.querySelector('.cd-txt'));
    });
  }

  // Modals
  const mb = document.getElementById('modal-backdrop');
  function openModal(title, html) { paused = true; hideBossDropBanner(); document.getElementById('modal-title').textContent = `${title} (PAUSED)`; document.getElementById('modal-content').innerHTML = html; mb.classList.remove('hidden'); }
  document.getElementById('btn-close-modal').onclick = () => { mb.classList.add('hidden'); paused = false; persist(); buildHotbarOnce(); };

  function allocateStatPoint(key, delta = 1) {
    ensureCharacterStats();
    if (!STAT_ORDER.includes(key)) return;
    if (delta > 0) {
      if (state.statPoints <= 0) return logCombat('แต้มสเตตัสหมดแล้ว');
      const add = Math.min(delta, state.statPoints);
      state.stats[key] = (state.stats[key] || 0) + add; state.statPoints -= add;
      if (key === 'vit') { state.maxHp += add * 18; state.hp = Math.min(state.maxHp, state.hp + add * 18); }
    }
    persist(); openCharacterInfoModal();
  }

  function openCharacterInfoModal() {
    ensureCharacterStats();
    const clsObj = CLASSES.find((c) => c.id === state.cls) || CLASSES[0];
    const eqSlots = [['weapon','อาวุธ'],['offhand','โล่/เสริม'],['helm','หมวก'],['mask','หน้ากาก'],['armor','เกราะ'],['gloves','ถุงมือ'],['boots','รองเท้า'],['accessory','ประดับ'],['s9','สร้อย'],['s10','แหวน'],['s11','เพ็ต'],['s12','บอสเพ็ต'],['s13','ตรา'],['s14','ผ้าคลุม'],['s15','ล็อก'],['s16','ล็อก']];
    const costSlots = ['หูแมว','ชุดคอส','กระโปรง','ถุงมือ','อาวุธคอส','ตุ๊กตา','ล็อก','ล็อก'];
    const eqGridHtml = eqSlots.map(([slot, lbl], i) => { const it = EQUIP_SLOTS.includes(slot) ? getEquippedItem(slot) : null; return `<div class="seal-slot ${it ? 'filled' : ''}">${i >= 14 ? '🔒' : `<span>${it ? it.name.slice(0,5) : lbl}</span>`}</div>`; }).join('');
    const costGridHtml = costSlots.map((lbl, i) => `<div class="seal-slot ${i >= 6 ? '' : 'filled'}">${i >= 6 ? '🔒' : `<span>${lbl}</span>`}</div>`).join('');
    const statRowsHtml = STAT_ORDER.map((k) => `<div class="seal-stat-row" style="${clsObj.mainStat === k ? `border-color:${clsObj.hex}` : ''}"><span class="uppercase">${k.toUpperCase()}</span><span class="seal-pipe">|</span><span class="font-black">${state.stats[k] ?? 0}</span><button type="button" class="seal-btn-plus" data-stat-plus="${k}" ${state.statPoints <= 0 ? 'disabled style="opacity:.45"' : ''}>+</button><button type="button" class="seal-btn-edit" data-stat-edit="${k}">EDIT</button></div>`).join('');
    const critPct = (getCritChance() * 100).toFixed(1), cdrPct = (getSkillCooldownReduction() * 100).toFixed(1);
    const detailBox = charInfoSubView === 'detail' ? `<div class="mt-2 p-2.5 rounded-xl bg-[#fffaf0] border border-[#b69374] text-[11px] grid grid-cols-2 gap-1.5"><div>พลังโจมตีพื้นฐาน: <b>${getBasicDmg()}</b></div><div>พลังสวมใส่รวม: <b>${getTotalEquipPower()}</b></div><div>โอกาสคริ (LUK): <b class="text-amber-700">${critPct}%</b></div><div>ลดคูลดาวน์ (WIT): <b class="text-sky-700">${cdrPct}%</b></div></div>` : '';
    openModal('ข้อมูลตัวละคร', `<div class="seal-panel p-3.5 space-y-3"><div class="flex items-center justify-between"><div class="seal-ribbon" style="font-size:15px;padding:4px 18px">CHARACTER INFO</div><button type="button" id="seal-inner-close" class="w-8 h-8 rounded-full bg-sky-500 border-2 border-slate-900 text-white font-black">✕</button></div><div class="grid grid-cols-1 md:grid-cols-2 gap-3"><div class="space-y-3"><div class="seal-box space-y-2"><div class="seal-ribbon">EQUIPMENT</div><div class="grid grid-cols-4 gap-1.5">${eqGridHtml}</div></div><div class="seal-box space-y-2"><div class="seal-ribbon">COSTUME</div><div class="grid grid-cols-4 gap-1.5">${costGridHtml}</div><button type="button" class="w-full py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-white font-black text-[11px]">คลังคอสตูมตัวโปรด</button><button type="button" class="w-full py-1.5 rounded-xl bg-gradient-to-r from-sky-400 to-cyan-500 text-white font-black text-[11px]">คลังคอสตูมแยกส่วน</button><button type="button" class="w-full py-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-600 text-white font-black text-[11px]">คลังคอสตูม All-in-One</button></div></div><div class="space-y-3"><div class="seal-box space-y-1.5"><div class="seal-ribbon mb-1">INFO</div><div class="seal-info-row"><span>Name</span><span class="seal-pipe">|</span><span>${state.name}</span></div><div class="seal-info-row"><span>Level</span><span class="seal-pipe">|</span><span>${state.level}</span></div><div class="seal-info-row"><span>Class</span><span class="seal-pipe">|</span><span>${clsObj.name}</span></div><div class="seal-info-row"><span>Zone</span><span class="seal-pipe">|</span><span>${WORLD_ZONES[currentZoneId]?.name || 'ทุ่งปิย่า'}</span></div><div class="seal-info-row"><span>Wave</span><span class="seal-pipe">|</span><span>${state.wave}</span></div><div class="seal-info-row"><span>Gold</span><span class="seal-pipe">|</span><span>${state.gold}</span></div><div class="seal-info-row"><span>พลังต่อสู้</span><span class="seal-pipe">|</span><span class="text-blue-700 font-black">${getCombatPowerScore()}</span></div></div><div class="seal-box space-y-1.5"><div class="seal-ribbon mb-1">STATUS</div><div class="seal-point-bar"><span>Point &nbsp;&nbsp; ${state.statPoints}</span><span class="px-2 py-0.5 rounded-full bg-amber-300 border border-amber-700 text-[11px]">🐥?</span></div><div class="space-y-1 pt-1">${statRowsHtml}</div><div class="pt-1 flex justify-center"><button type="button" id="btn-seal-trait" class="seal-btn-green w-44">เอกลักษณ์</button></div>${detailBox}</div></div></div><div class="flex items-center justify-between pt-1"><button type="button" id="btn-seal-preview" class="seal-btn-pill">ดูภายนอก</button><button type="button" id="btn-seal-detail" class="seal-btn-pill">ดูรายละเอียด</button></div></div>`);
    mb.querySelector('#seal-inner-close')?.addEventListener('click', () => document.getElementById('btn-close-modal')?.click());
    mb.querySelectorAll('[data-stat-plus]').forEach((b) => { b.onclick = () => allocateStatPoint(b.dataset.statPlus, 1); });
    mb.querySelectorAll('[data-stat-edit]').forEach((b) => { b.onclick = () => { const k = b.dataset.statEdit, inp = window.prompt(`ตั้งค่า ${STAT_NAMES_FULL[k]} (แต้มคงเหลือ: ${state.statPoints})`, String(state.stats[k] ?? 0)); if (inp === null) return; const nextVal = Math.max(1, Math.min(999, parseInt(inp, 10) || 0)), diff = nextVal - (state.stats[k] ?? 0); if (diff > state.statPoints) return logCombat('แต้มสเตตัสไม่พอ'); state.stats[k] = nextVal; state.statPoints -= diff; persist(); openCharacterInfoModal(); }; });
    mb.querySelector('#btn-seal-trait')?.addEventListener('click', () => { charInfoSubView = charInfoSubView === 'detail' ? 'main' : 'detail'; openCharacterInfoModal(); });
    mb.querySelector('#btn-seal-detail')?.addEventListener('click', () => { charInfoSubView = charInfoSubView === 'detail' ? 'main' : 'detail'; openCharacterInfoModal(); });
    mb.querySelector('#btn-seal-preview')?.addEventListener('click', () => { mb.classList.add('hidden'); paused = false; });
  }
  document.getElementById('btn-char-info')?.addEventListener('click', (e) => { e.stopPropagation(); charInfoSubView = 'main'; openCharacterInfoModal(); });

  function syncDraftSkillTree() { ensureSkillTreeState(); draftSkillLevels = Object.assign({}, state.skillLevels); draftSkillPoints = state.skillPoints; }
  function canAdjustSkill(node, tree, delta) {
    const cur = draftSkillLevels[node.id] || 0;
    if (delta > 0) return draftSkillPoints > 0 && cur < node.maxLv && (!node.parent || (draftSkillLevels[node.parent] || 0) > 0);
    return cur > 0 && !tree.some((n) => n.parent === node.id && (draftSkillLevels[n.id] || 0) > 0);
  }
  function openSkillTreeModal(feedback = '') {
    ensureSkillTreeState();
    const clsObj = CLASSES.find((c) => c.id === state.cls) || CLASSES[0], tree = getSkillTreeForClass(state.cls), tierNodes = tree.filter((n) => n.tier === activeSkillTier);
    if (!selectedSkillId || !tierNodes.some((n) => n.id === selectedSkillId)) selectedSkillId = tierNodes[0]?.id || null;
    const selNode = tierNodes.find((n) => n.id === selectedSkillId) || tierNodes[0];
    const colX = [28, 138, 248], rowY = [24, 108, 192], posMap = new Map();
    tierNodes.forEach((n) => posMap.set(n.id, { x: colX[n.col] ?? 28, y: rowY[n.row] ?? 24 }));
    const linesSvg = tierNodes.filter((n) => n.parent && posMap.has(n.parent)).map((n) => { const p = posMap.get(n.parent), c = posMap.get(n.id), active = (draftSkillLevels[n.parent] || 0) > 0 && (draftSkillLevels[n.id] || 0) > 0, x1 = p.x + 68, y1 = p.y + 34, midX = Math.round((x1 + c.x) / 2); return `<path d="M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${c.y + 34} L ${c.x} ${c.y + 34}" fill="none" stroke="${active ? '#ea580c' : '#8c6d53'}" stroke-width="3.5" stroke-linecap="round"/>`; }).join('');
    const nodesHtml = tierNodes.map((n) => { const lv = draftSkillLevels[n.id] || 0, conf = state.skillLevels[n.id] || 0, ok = !n.parent || (draftSkillLevels[n.parent] || 0) > 0; return `<button type="button" data-sk-node="${n.id}" class="skill-node-card ${lv > 0 ? 'unlocked' : ok ? '' : 'locked-node'} ${lv !== conf ? 'pending' : ''} ${n.id === selectedSkillId ? 'ring-2 ring-sky-500' : ''}" style="position:absolute;left:${posMap.get(n.id).x}px;top:${posMap.get(n.id).y}px">${getSkillSvgIcon(n, state.cls)}<span class="skill-lv-badge">${lv}/${n.maxLv}</span></button>`; }).join('');
    const tierTabsHtml = SKILL_TIERS.map((t) => `<button type="button" data-tier="${t.id}" class="skill-tier-tab ${activeSkillTier === t.id ? 'active' : state.level >= t.reqLv ? 'idle' : 'locked'}">${t.label}</button>`).join('');
    openModal('ระบบสกิลประจำคลาส', `<div class="skill-tree-panel p-3.5 space-y-3"><div class="flex items-center justify-between"><div class="seal-ribbon" style="font-size:15px;padding:4px 18px">SKILL</div><button type="button" id="sk-inner-close" class="w-8 h-8 rounded-full bg-sky-500 border-2 border-slate-900 text-white font-black">✕</button></div><div class="flex flex-wrap items-center justify-between gap-2"><div class="flex items-center gap-2">${tierTabsHtml}</div><div class="skill-sp-pill"><span class="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[11px]">SP</span><span>${draftSkillPoints}</span></div></div><div class="rounded-xl bg-[#e7d1b6] border-2 border-[#9c7a5c] p-2.5 space-y-2"><div class="flex justify-between text-xs font-black"><span>${clsObj.name} — ขั้น ${SKILL_TIERS[activeSkillTier]?.label || '0'}</span><span>+ : คลิกซ้าย | - : คลิกขวา</span></div><div class="skill-board"><div class="relative" style="width:340px;height:266px"><svg width="340" height="266" class="absolute inset-0 pointer-events-none">${linesSvg}</svg>${nodesHtml}</div></div><div class="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#fffaf0] border border-[#b69374] text-xs"><div><b>${selNode?.name || '-'}</b> Lv.${draftSkillLevels[selNode?.id] || 0}/${selNode?.maxLv || 5} • ${selNode?.mult || 1}x • CD ${selNode?.cd || 3}s</div><div class="flex gap-1.5"><button type="button" id="sk-btn-minus" class="px-2.5 py-1 rounded bg-slate-200 border border-slate-600 font-black">-</button><button type="button" id="sk-btn-plus" class="px-2.5 py-1 rounded bg-amber-400 border border-amber-700 text-slate-950 font-black">+</button></div></div>${feedback ? `<div class="text-xs font-bold text-amber-800">${feedback}</div>` : ''}</div><div class="text-xs font-bold text-[#4a3525]">เมื่อคลิกที่ปุ่ม "ได้รับสกิล" จะสามารถปรับเลเวลสกิลและผูกเข้า Hotbar ได้</div><div class="flex justify-center gap-3 pt-1"><button type="button" id="btn-confirm-skills" class="skill-btn-blue">ได้รับสกิล</button><button type="button" id="btn-reset-skills" class="skill-btn-blue">รีเซ็ต</button></div></div>`);
    mb.querySelector('#sk-inner-close')?.addEventListener('click', () => document.getElementById('btn-close-modal')?.click());
    mb.querySelectorAll('[data-tier]').forEach((b) => { b.onclick = () => { activeSkillTier = Number(b.dataset.tier); openSkillTreeModal(); }; });
    mb.querySelectorAll('[data-sk-node]').forEach((btn) => {
      const id = btn.dataset.skNode, node = tree.find((n) => n.id === id);
      btn.addEventListener('click', () => { selectedSkillId = id; if (node && canAdjustSkill(node, tree, 1)) { draftSkillLevels[id] = (draftSkillLevels[id] || 0) + 1; draftSkillPoints -= 1; } openSkillTreeModal(); });
      btn.addEventListener('contextmenu', (e) => { e.preventDefault(); selectedSkillId = id; if (node && canAdjustSkill(node, tree, -1)) { draftSkillLevels[id] = (draftSkillLevels[id] || 0) - 1; draftSkillPoints += 1; } openSkillTreeModal(); });
    });
    mb.querySelector('#sk-btn-plus')?.addEventListener('click', () => { const n = tree.find((x) => x.id === selectedSkillId); if (n && canAdjustSkill(n, tree, 1)) { draftSkillLevels[n.id] = (draftSkillLevels[n.id] || 0) + 1; draftSkillPoints -= 1; openSkillTreeModal(); } });
    mb.querySelector('#sk-btn-minus')?.addEventListener('click', () => { const n = tree.find((x) => x.id === selectedSkillId); if (n && canAdjustSkill(n, tree, -1)) { draftSkillLevels[n.id] = (draftSkillLevels[n.id] || 0) - 1; draftSkillPoints += 1; openSkillTreeModal(); } });
    mb.querySelector('#btn-confirm-skills')?.addEventListener('click', () => { state.skillLevels = Object.assign({}, draftSkillLevels); state.skillPoints = draftSkillPoints; state.equippedHotbar = tree.filter((n) => (state.skillLevels[n.id] || 0) > 0).sort((a, b) => (state.skillLevels[b.id] || 0) - (state.skillLevels[a.id] || 0)).map((n) => n.id).slice(0, 5); buildHotbarOnce(); persist(); openSkillTreeModal('อัปเดตสกิลและ Hotbar เรียบร้อยแล้ว'); });
    mb.querySelector('#btn-reset-skills')?.addEventListener('click', () => { const refunded = Object.entries(state.skillLevels || {}).filter(([id]) => id.startsWith(`${state.cls}_`)).reduce((s, [, lv]) => s + (Number(lv) || 0), 0); tree.forEach((n) => delete state.skillLevels[n.id]); state.skillPoints = (state.skillPoints || 0) + refunded; syncDraftSkillTree(); persist(); openSkillTreeModal(`คืน ${refunded} SP แล้ว`); });
  }
  document.getElementById('btn-skills').onclick = () => { syncDraftSkillTree(); openSkillTreeModal(); };

  function openForgeModal(fb = '') {
    ensureForgeState(); const w = getEquippedWeapon(); if (!w) return openModal('ตีบวก', 'กรุณาสวมใส่อาวุธก่อน');
    w.forge = w.forge || { plus: 0, element: 'none' }; const plus = w.forge.plus, stones = state.stones;
    const needHigh = plus >= 7 && stones.refine_high > 0, rKey = needHigh ? 'refine_high' : 'refine_stone';
    const rate = plus >= 15 ? 0 : Math.round((plus < 4 ? 1.0 : plus < 7 ? 0.8 : plus < 10 ? 0.58 : plus < 13 ? 0.38 : 0.22) * 100);
    openModal(`ตีบวก ${w.name} +${plus}`, `<div class="flex justify-between items-center p-2.5 rounded-xl bg-slate-800"><div>ธาตุ: <b>${ELEMENT_PALETTE[w.forge.element]?.label || 'ไร้ธาตุ'}</b> • โอกาสติด: <b class="text-emerald-300">${rate}%</b></div><label class="flex items-center gap-1.5 text-amber-300"><input id="forge-safe-toggle" type="checkbox" ${forgeUseSafeScroll ? 'checked' : ''} ${plus < 7 ? 'disabled' : ''}/> ใบกันแตก (${stones.safe_scroll})</label></div><div class="grid grid-cols-3 gap-2 text-center"><div class="p-2 rounded-xl bg-slate-800">หินตีบวก: <b>${stones.refine_stone}</b> <button data-buy="refine_stone" data-q="5" class="block w-full mt-1 py-1 rounded bg-slate-700 text-amber-300">+5 (600G)</button></div><div class="p-2 rounded-xl bg-slate-800">ชั้นสูง: <b>${stones.refine_high}</b> <button data-buy="refine_high" data-q="1" class="block w-full mt-1 py-1 rounded bg-slate-700 text-amber-300">+1 (320G)</button></div><div class="p-2 rounded-xl bg-slate-800">ใบกันแตก: <b>${stones.safe_scroll}</b> <button data-buy="safe_scroll" data-q="1" class="block w-full mt-1 py-1 rounded bg-slate-700 text-amber-300">+1 (500G)</button></div></div><button id="btn-do-refine" type="button" class="w-full py-2 rounded-xl bg-amber-400 text-slate-950 font-black">ตีบวกด้วย ${FORGE_STONES[rKey].name} (${stones[rKey]})</button><div class="grid grid-cols-5 gap-1.5">${ELEMENT_STONE_KEYS.map((k) => `<button type="button" data-el="${k}" class="p-2 rounded-lg bg-slate-800 border border-slate-600 font-bold">${FORGE_STONES[k].name.replace('หินธาตุ', '')} (${stones[k]})</button>`).join('')}</div><div class="text-amber-300 font-bold">${fb}</div>`);
    mb.querySelector('#forge-safe-toggle')?.addEventListener('change', (e) => { forgeUseSafeScroll = e.target.checked; openForgeModal(); });
    mb.querySelector('#btn-do-refine')?.addEventListener('click', () => {
      if (plus >= 15) return; const useSafe = forgeUseSafeScroll && plus >= 7;
      if ((stones[rKey] || 0) <= 0) return openForgeModal(`ขาด ${FORGE_STONES[rKey].name}`);
      if (useSafe && (stones.safe_scroll || 0) <= 0) return openForgeModal('ขาดใบกันแตก');
      stones[rKey] -= 1; if (useSafe) stones.safe_scroll -= 1;
      const ok = Math.random() <= rate / 100;
      if (ok) { w.forge.plus += 1; buildClassWeapon(state.cls); persist(); openForgeModal(`ตีบวกสำเร็จ! +${w.forge.plus}`); }
      else { if (!useSafe && plus >= 7) { w.forge.plus = Math.max(6, plus - 1); buildClassWeapon(state.cls); } persist(); openForgeModal(`ตีบวกพลาด -> เหลือ +${w.forge.plus}`); }
    });
    mb.querySelectorAll('[data-el]').forEach((b) => { b.onclick = () => { const k = b.dataset.el, st = FORGE_STONES[k]; if ((stones[k] || 0) <= 0) return; stones[k] -= 1; w.forge.element = st.element; buildClassWeapon(state.cls); persist(); openForgeModal(`ฝังธาตุ ${ELEMENT_PALETTE[st.element].label} สำเร็จ`); }; });
    mb.querySelectorAll('[data-buy]').forEach((b) => { b.onclick = () => { const k = b.dataset.buy, q = +b.dataset.q, cost = FORGE_STONES[k].price * q; if (state.gold < cost) return; state.gold -= cost; stones[k] = (stones[k] || 0) + q; persist(); openForgeModal(); }; });
  }
  document.getElementById('btn-forge').onclick = () => openForgeModal();

  function openBossQuestsModal() {
    ensureQuestState();
    const rows = WORLD_BOSS_QUESTS.map((q) => { const qs = state.quests[q.id], done = qs.progress >= q.targetCount, act = qs.claimed ? '<span class="px-3 py-1.5 rounded-lg bg-slate-700 text-slate-300 font-bold">รับแล้ว</span>' : done ? `<button type="button" data-claim="${q.id}" class="px-3 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-black">รับรางวัล</button>` : `<button type="button" data-go="${q.zoneId}" class="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold">ไปล่า</button>`; return `<div class="p-3 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-between gap-2"><div><div class="font-black text-white">${q.title}</div><div class="text-[11px] text-slate-300">${qs.progress}/${q.targetCount} • <span class="text-emerald-300">${q.rewardGold}G</span></div></div>${act}</div>`; }).join('');
    openModal('เควสต์ล่าบอสข้ามโซน', `<div class="space-y-2">${rows}</div>`);
    mb.querySelectorAll('[data-claim]').forEach((b) => { b.onclick = () => { claimBossQuestReward(b.dataset.claim); openBossQuestsModal(); }; });
    mb.querySelectorAll('[data-go]').forEach((b) => { const z = b.dataset.go; b.onclick = () => { mb.classList.add('hidden'); paused = false; travelToZone(z, z === 'ridge' ? [0, 0, 18] : [-16, 0, 0]); }; });
  }
  document.getElementById('btn-quests')?.addEventListener('click', (e) => { e.stopPropagation(); openBossQuestsModal(); });
  document.getElementById('btn-test-boss')?.addEventListener('click', (e) => { e.stopPropagation(); if (!started) return; const cur = Math.max(1, state.wave || 1); state.wave = cur % 5 === 0 ? cur + 5 : Math.ceil(cur / 5) * 5; const targetZone = state.wave % 2 === 0 ? 'ridge' : 'meadow'; state.hp = state.maxHp; travelToZone(targetZone, targetZone === 'ridge' ? [0, 0, 18] : [-16, 0, 0]); paused = false; mb.classList.add('hidden'); });
  function openBag() {
    const slotsHtml = EQUIP_SLOTS.map((s) => { const it = getEquippedItem(s); return `<div class="p-2 rounded-2xl bg-slate-900/90 border ${it ? `rarity-${it.rarity}` : 'border-slate-700/80'} flex flex-col items-center text-center gap-1"><span class="text-[9px] text-slate-400">${SLOT_LABELS[s]}</span>${getItemSvgIcon(s, it?.rarity || 'common', it?.forge?.element || 'none')}<div class="w-full truncate text-[10px] font-bold text-white">${it ? it.name : 'ว่าง'}</div></div>`; }).join('');
    const bagHtml = state.inventory.map((it) => `<div class="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-slate-900/90 border-2 rarity-${it.rarity}"><div class="flex items-center gap-3 min-w-0">${getItemSvgIcon(it.slot, it.rarity, it.forge?.element || 'none')}<div class="min-w-0"><div class="font-black text-white truncate">${it.name}${it.forge?.plus ? ` +${it.forge.plus}` : ''}</div><div class="text-[10px] text-slate-300">${SLOT_LABELS[it.slot]} • PWR ${it.power}</div></div></div><button data-eq="${it.uid}" class="px-3 py-1.5 rounded-xl ${it.equipped ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-300' : 'bg-sky-500 text-slate-950'} font-black shrink-0">${it.equipped ? 'ใส่อยู่' : 'สวมใส่'}</button></div>`).join('');
    openModal('อุปกรณ์ 8 ช่อง & กระเป๋า', `<div class="grid grid-cols-4 gap-2 mb-3">${slotsHtml}</div><div class="space-y-2">${bagHtml}</div>`);
    mb.querySelectorAll('[data-eq]').forEach((b) => { b.onclick = () => { const t = state.inventory.find((x) => x.uid === b.dataset.eq); if (!t) return; state.inventory.forEach((x) => { if (x.slot === t.slot) x.equipped = x.uid === t.uid; }); buildClassWeapon(state.cls); persist(); openBag(); }; });
  }
  document.getElementById('btn-bag').onclick = openBag;
  document.getElementById('btn-shop').onclick = () => openModal('ร้านค้า EXP & ยา HP', `<div class="grid grid-cols-3 gap-2">${SHOP_EXP.map((e) => `<button data-exp="${e.id}" class="p-2 rounded-xl bg-slate-800 border border-purple-400 font-bold">${e.name}<br>${e.price}G</button>`).join('')}</div><div class="grid grid-cols-3 gap-2 pt-2">${SHOP_HP.map((p) => `<button data-hp="${p.id}" class="p-2 rounded-xl bg-slate-800 border border-emerald-400 font-bold">${p.name}<br>${p.price}G</button>`).join('')}</div>`);
  mb.addEventListener('click', (e) => {
    const expId = e.target.closest('[data-exp]')?.dataset.exp; if (expId) { const it = SHOP_EXP.find((x) => x.id === expId); if (it && state.gold >= it.price) { state.gold -= it.price; state.expBoost = { mult: it.mult, remainSec: it.sec }; persist(); } }
    const hpId = e.target.closest('[data-hp]')?.dataset.hp; if (hpId) { const it = SHOP_HP.find((x) => x.id === hpId); if (it && state.gold >= it.price) { state.gold -= it.price; state.potions[it.id] = (state.potions[it.id] || 0) + 1; persist(); } }
  });
  document.getElementById('btn-branch').onclick = () => { const list = CLASS_BRANCHES[state.cls] || CLASS_BRANCHES.sword; openModal('เลือกคลาส 2 ทาง', list.map((b) => `<button data-br="${b.id}" class="w-full mb-2 p-2.5 rounded-xl bg-slate-800 border border-sky-400 text-left"><b>${b.name}</b> — ${b.hint}</button>`).join('')); mb.querySelectorAll('[data-br]').forEach((btn) => { btn.onclick = () => { state.branchId = btn.dataset.br; persist(); mb.classList.add('hidden'); paused = false; }; }); };
  document.getElementById('btn-use-hp').onclick = () => { for (const [k, v] of [['hp_l', 240], ['hp_m', 120], ['hp_s', 60]]) if ((state.potions[k] || 0) > 0) { state.potions[k]--; state.hp = Math.min(state.maxHp, state.hp + v); break; } };

  // Title & Picker
  const picker = document.getElementById('class-picker');
  function syncClassHintBar() {
    const bar = document.getElementById('class-hint-bar'); if (!bar) return;
    const c = CLASSES.find((x) => x.id === state.cls) || CLASSES[0];
    bar.style.borderColor = `${c.hex}88`;
    bar.innerHTML = `<div class="flex items-center gap-2 min-w-0"><span class="px-2 py-0.5 rounded-md font-black text-[11px] text-slate-950 shrink-0" style="background:${c.hex}">${c.name}</span><span class="text-slate-200 truncate">${c.hint}</span></div><div class="flex items-center gap-1.5 shrink-0 text-[10px] font-bold"><span class="px-2 py-0.5 rounded-full bg-slate-800 border border-amber-400/60 text-amber-300">หลัก: ${STAT_LABELS[c.mainStat]}</span><span class="px-2 py-0.5 rounded-full bg-slate-800 border border-sky-400/50 text-sky-200">${c.ranged ? `ไกล (${c.range})` : `ประชิด (${c.range})`}</span></div>`;
  }
  function syncClassPickerUi() {
    if (!picker) return;
    picker.querySelectorAll('[data-cls]').forEach((b) => {
      const c = CLASSES.find((x) => x.id === b.dataset.cls); if (!c) return;
      const active = state.cls === c.id;
      b.className = active ? 'py-2 px-1 rounded-xl bg-slate-900 border-2 ring-2 font-black text-white scale-[1.03]' : 'py-2 px-1 rounded-xl bg-slate-800/90 border border-slate-600 font-bold text-slate-300';
      b.style.borderColor = active ? c.hex : '';
      const badge = b.querySelector('.cls-picked-tag'); if (badge) { badge.textContent = active ? 'เลือกอยู่' : c.name; badge.style.color = active ? c.hex : ''; }
    });
    syncClassHintBar();
  }
  function renderClassPicker() {
    if (!picker) return; picker.innerHTML = '';
    CLASSES.forEach((c) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.cls = c.id;
      b.innerHTML = `${classSvgIcon(c.id)}<div class="cls-picked-tag mt-0.5 text-[10px] font-bold">${c.name}</div>`;
      b.onclick = () => { state.cls = c.id; bodyMat.color.setHex(c.color); applyClassHeadgear(c.id); buildClassWeapon(c.id); buildHotbarOnce(); syncClassPickerUi(); };
      picker.appendChild(b);
    });
    syncClassPickerUi();
  }
  function renderSlots() {
    const w = document.getElementById('save-slots');
    w.innerHTML = saves.map((s, i) => `<button type="button" data-i="${i}" class="p-2 rounded-xl border ${i === activeSlot ? 'border-amber-400 bg-slate-800' : 'border-slate-700 bg-slate-900'} text-left"><b>ช่อง ${i + 1}</b><div class="text-[10px] text-slate-300">${s ? `${s.name} Lv.${s.level}` : 'ว่าง'}</div></button>`).join('');
    w.querySelectorAll('button').forEach((b) => { b.onclick = () => { activeSlot = +b.dataset.i; state = saves[activeSlot] || makeDefaultSave(activeSlot + 1); ensureForgeState(); ensureQuestState(); ensureCharacterStats(); ensureSkillTreeState(); currentZoneId = WORLD_ZONES[state.zoneId] ? state.zoneId : 'meadow'; renderSlots(); syncClassPickerUi(); }; });
  }
  renderSlots(); renderClassPicker();

  document.getElementById('btn-start').onclick = () => {
    SFX.ensureCtx(); state.name = (document.getElementById('hero-name').value || 'Hero').trim(); state.maskStyle = document.getElementById('mask-style').value;
    bodyMat.color.setHex((CLASSES.find((c) => c.id === state.cls) || CLASSES[0]).color);
    applyClassHeadgear(state.cls); attachEyeRevealingMask(state.maskStyle); buildClassWeapon(state.cls); buildHotbarOnce();
    travelToZone(WORLD_ZONES[state.zoneId] ? state.zoneId : 'meadow', [0, 0, 0]);
    started = true; paused = false; document.getElementById('title-screen').classList.add('hidden'); document.getElementById('hud').classList.remove('hidden');
  };

  // Controls
  const joy = { id: null, dx: 0, dz: 0 }, jz = document.getElementById('joy-zone'), jt = document.getElementById('joy-thumb');
  jz.addEventListener('pointerdown', (e) => { e.stopPropagation(); joy.id = e.pointerId; jz.setPointerCapture?.(e.pointerId); });
  jz.addEventListener('pointermove', (e) => { if (e.pointerId !== joy.id) return; const r = jz.getBoundingClientRect(); let dx = (e.clientX - (r.left + r.width / 2)) / 42, dz = (e.clientY - (r.top + r.height / 2)) / 42; const l = Math.hypot(dx, dz); if (l > 1) { dx /= l; dz /= l; } joy.dx = dx; joy.dz = dz; jt.style.transform = `translate(${dx * 30}px,${dz * 30}px)`; });
  const rJoy = (e) => { if (!e || e.pointerId === joy.id) { joy.id = null; joy.dx = 0; joy.dz = 0; jt.style.transform = ''; } };
  jz.addEventListener('pointerup', rJoy); jz.addEventListener('pointercancel', rJoy);

  const keys = new Set();
  const isTypingField = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
  window.addEventListener('keydown', (e) => {
    if (isTypingField(e.target)) return;
    const code = e.code || '', key = (e.key || '').toLowerCase();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
    keys.add(code);
    if (key === 'w' || key === 'arrowup') keys.add('KeyW');
    if (key === 's' || key === 'arrowdown') keys.add('KeyS');
    if (key === 'a' || key === 'arrowleft') keys.add('KeyA');
    if (key === 'd' || key === 'arrowright') keys.add('KeyD');
    if (code === 'Escape' && !mb.classList.contains('hidden')) { document.getElementById('btn-close-modal')?.click(); return; }
    if (!started || paused) return;
    if (code === 'Space' || code === 'KeyJ' || key === ' ') performBasicAttack();
    else if (code === 'KeyC') document.getElementById('btn-char-info')?.click();
    else if (code === 'KeyH') document.getElementById('btn-use-hp')?.click();
    else if (code === 'KeyB' || code === 'KeyI') document.getElementById('btn-bag')?.click();
    else if (code === 'KeyF') document.getElementById('btn-forge')?.click();
    else if (code === 'KeyM') document.getElementById('btn-warp-city')?.click();
    else if (code === 'KeyK') document.getElementById('btn-skills')?.click();
    else if (code === 'KeyQ') document.getElementById('btn-quests')?.click();
    else if (/^Digit[1-5]$/.test(code)) { const idx = Number(code.replace('Digit', '')) - 1; const btn = document.querySelectorAll('#hotbar button')[idx]; if (btn) btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); }
  });
  window.addEventListener('keyup', (e) => {
    const code = e.code || '', key = (e.key || '').toLowerCase();
    keys.delete(code);
    if (key === 'w' || key === 'arrowup') keys.delete('KeyW');
    if (key === 's' || key === 'arrowdown') keys.delete('KeyS');
    if (key === 'a' || key === 'arrowleft') keys.delete('KeyA');
    if (key === 'd' || key === 'arrowright') keys.delete('KeyD');
  });
  window.addEventListener('blur', () => keys.clear());

  // HUD Updaters
  function updateZoneHud() { const n = document.getElementById('hud-zone-name'), s = document.getElementById('hud-zone-safe'); if (!n || !s) return; const z = WORLD_ZONES[currentZoneId] || WORLD_ZONES.meadow, sig = `${z.id}:${z.safeZone ? 1 : 0}`; if (sig === lastZoneHudSig) return; lastZoneHudSig = sig; n.textContent = z.name; s.textContent = z.safeZone ? 'เขตปลอดภัย (SAFE)' : 'เขตอันตราย'; s.className = z.safeZone ? 'px-1.5 py-0.5 rounded bg-emerald-600/90 border border-emerald-200 font-black text-slate-950' : 'px-1.5 py-0.5 rounded bg-rose-950/90 border border-rose-500/70 font-black text-rose-300'; }
  function updateWarpCityHud(dt) { warpCityCooldown = Math.max(0, warpCityCooldown - dt); const btn = document.getElementById('btn-warp-city'); if (!btn) return; const inCity = currentZoneId === 'city', rem = Math.ceil(warpCityCooldown), sig = `${inCity ? 1 : 0}:${rem}`; if (sig === lastWarpCitySig) return; lastWarpCitySig = sig; btn.disabled = inCity || rem > 0; btn.textContent = inCity ? 'ในเมือง' : rem > 0 ? `กลับเมือง (${rem}s)` : 'กลับเมือง'; }
  function updateQuestBadgeHud() { const ping = document.getElementById('quest-badge-dot'), core = document.getElementById('quest-badge-core'); if (!ping || !core) return; const cnt = WORLD_BOSS_QUESTS.reduce((s, q) => { const qs = state.quests?.[q.id]; return s + (qs && !qs.claimed && qs.progress >= q.targetCount ? 1 : 0); }, 0); const sig = String(cnt); if (sig === lastQuestBadgeSig) return; lastQuestBadgeSig = sig; ping.classList.toggle('hidden', cnt === 0); core.classList.toggle('hidden', cnt === 0); }
  function updateWeaponForgeHud() { const el = document.getElementById('hud-weapon-forge'); if (!el) return; const w = getEquippedWeapon(), plus = Math.max(0, Math.min(15, Number(w?.forge?.plus || 0))), elem = w?.forge?.element || 'none', sig = `${plus}:${elem}`; if (sig === lastWeaponHudSig) return; lastWeaponHudSig = sig; el.className = `px-1.5 py-0.5 rounded border text-[10px] font-bold ${WEAPON_HUD_BADGE_STYLE[elem] || WEAPON_HUD_BADGE_STYLE.none}`; el.textContent = w ? `+${plus} • ${ELEMENT_PALETTE[elem]?.label || 'ไร้ธาตุ'}` : 'ไม่มีอาวุธ'; }
  function updateExpHud() { const bar = document.getElementById('hud-exp-bar'), txt = document.getElementById('hud-exp-txt'); if (!bar || !txt) return; const need = Math.max(1, (state.level || 1) * 100), exp = Math.max(0, Math.min(need, state.exp || 0)), pct = (exp / need) * 100, sig = `${state.level}:${exp}:${pct.toFixed(0)}`; if (sig === lastExpHudSig) return; lastExpHudSig = sig; bar.style.width = `${pct.toFixed(1)}%`; txt.textContent = `EXP ${exp}/${need} (${pct.toFixed(0)}%)`; }
  function updateTargetWeaknessBadge() {
    const el = document.getElementById('hud-target-weakness'), alertEl = document.getElementById('hud-elem-match-alert'); if (!el) return;
    const t = acquireSmoothTarget(13), elem = getEquippedWeapon()?.forge?.element || 'none';
    if (!t || t.dead) { if (lastWeaknessSig !== 'none') { lastWeaknessSig = 'none'; el.classList.add('hidden'); } if (alertEl && lastElemMatchSig !== 'none') { lastElemMatchSig = 'none'; alertEl.classList.add('hidden'); } return; }
    const cfg = ELEMENT_WEAKNESS[t.kind] || { weak: [], resist: [] }, sig = `${t.kind}:${elem}`;
    if (sig !== lastWeaknessSig) { lastWeaknessSig = sig; el.innerHTML = `<span class="text-slate-300">เป้า: ${t.kind === 'skeleton' ? 'โครงกระดูก' : 'ปิย่า'}</span>` + cfg.weak.map((k) => `<span class="px-1.5 py-0.5 rounded border ${ELEMENT_BADGE_STYLE[k] || 'bg-slate-700'}">แพ้ ${ELEMENT_PALETTE[k]?.label}</span>`).join(''); el.classList.remove('hidden'); }
    if (alertEl && elem !== 'none' && sig !== lastElemMatchSig) { lastElemMatchSig = sig; if (cfg.weak.includes(elem)) { alertEl.textContent = 'ตรงจุดอ่อน! แรง 1.45x'; alertEl.className = 'pt-1 px-2 py-0.5 rounded bg-emerald-950/90 border border-emerald-400 text-emerald-300 text-[10px] font-black'; } else if (cfg.resist.includes(elem)) { alertEl.textContent = 'โดนต้านธาตุ! เบา 0.75x'; alertEl.className = 'pt-1 px-2 py-0.5 rounded bg-rose-950/90 border border-rose-400 text-rose-300 text-[10px] font-black'; } else alertEl.className = 'hidden pt-1 text-[10px] font-black'; }
  }
  function updateBossHud() { const wrap = document.getElementById('hud-boss-wrap'), boss = monsters.find((m) => !m.dead && m.isBoss); if (!boss) { if (lastBossSig !== 'none') { lastBossSig = 'none'; wrap?.classList.add('hidden'); } return; } const hp = Math.max(0, Math.round(boss.hp)), pct = Math.max(0, Math.min(100, (hp / boss.maxHp) * 100)), p2 = Boolean(boss.phase2Triggered || pct <= 50); wrap.classList.remove('hidden'); document.getElementById('hud-boss-bar').style.width = `${pct.toFixed(1)}%`; const sig = `${state.wave}:${hp}:${p2 ? 1 : 0}`; if (sig === lastBossSig) return; lastBossSig = sig; document.getElementById('hud-boss-name').textContent = `BOSS • ${boss.kind === 'skeleton' ? 'Skeleton Lord' : 'King Piya'}`; document.getElementById('hud-boss-hp-txt').textContent = `${hp} / ${boss.maxHp}`; document.getElementById('hud-boss-phase2-alert').classList.toggle('hidden', !p2); }

  const miniCtx = document.getElementById('minimap').getContext('2d');
  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    updateAnimeScenery(dt, now);
    if (started && !paused) {
      updateBossPhase2Atmosphere(dt, now);
      torso.position.y = 0.92 + Math.sin(now * 0.004) * 0.025;
      headGroup.position.y = 1.78 + Math.sin(now * 0.004 + 0.6) * 0.03;
      const spd = state.cls === 'bow' ? 8.4 : 7.2;
      let moveX = joy.dx, moveZ = joy.dz;
      if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
      const moveLen = Math.hypot(moveX, moveZ);
      if (moveLen > 0.08) {
        if (moveLen > 1) { moveX /= moveLen; moveZ /= moveLen; }
        hero.position.x = THREE.MathUtils.clamp(hero.position.x + moveX * spd * dt, -ISLAND_R + 1.5, ISLAND_R - 1.5);
        hero.position.z = THREE.MathUtils.clamp(hero.position.z + moveZ * spd * dt, -ISLAND_R + 1.5, ISLAND_R - 1.5);
        hero.rotation.y += shortestAngleDiff(hero.rotation.y, Math.atan2(moveX, moveZ)) * Math.min(1, dt * 14);
        walkPhase += dt * 11; armL.rotation.x = Math.sin(walkPhase) * 0.55; armR.rotation.x = -Math.sin(walkPhase) * 0.45; legL.rotation.x = -Math.sin(walkPhase) * 0.55; legR.rotation.x = Math.sin(walkPhase) * 0.55;
      }
      lockHoldTimer = Math.max(0, lockHoldTimer - dt);
      const activeLock = acquireSmoothTarget(13.5);
      if (activeLock && !activeLock.dead) {
        targetReticle.visible = true; targetReticle.position.set(activeLock.mesh.position.x, 0.11, activeLock.mesh.position.z); targetReticle.rotation.z += dt * 2.2;
        if (moveLen <= 0.08) hero.rotation.y += shortestAngleDiff(hero.rotation.y, Math.atan2(activeLock.mesh.position.x - hero.position.x, activeLock.mesh.position.z - hero.position.z)) * Math.min(1, dt * 11);
      } else targetReticle.visible = false;

      if (attackAnimTimer > 0) {
        attackAnimTimer = Math.max(0, attackAnimTimer - dt); const p = 1 - attackAnimTimer / attackAnimDuration, sw = Math.sin(p * Math.PI);
        armR.rotation.x = -1.35 * sw; armR.rotation.z = attackSwingDir * 0.55 * sw; armL.rotation.x = 0.45 * sw; torso.rotation.y = attackSwingDir * 0.35 * sw;
        const step = dt * 6.5 * (1 - p); hero.position.x = THREE.MathUtils.clamp(hero.position.x + attackDashVec.x * step, -ISLAND_R + 1.5, ISLAND_R - 1.5); hero.position.z = THREE.MathUtils.clamp(hero.position.z + attackDashVec.z * step, -ISLAND_R + 1.5, ISLAND_R - 1.5);
      } else { torso.rotation.y *= Math.max(0, 1 - dt * 12); armR.rotation.z *= Math.max(0, 1 - dt * 12); }

      if (heroShadow) { const hs = 1 + Math.sin(walkPhase) * 0.04; heroShadow.scale.set(hs, hs * 0.82, 1); }
      kiteRing.position.set(hero.position.x, 0.08, hero.position.z);
      petGroup.position.lerp(new THREE.Vector3(hero.position.x - 1.35, 1.8 + Math.sin(now * 0.005) * 0.22, hero.position.z - 0.8), 0.08);
      petShadow.position.set(petGroup.position.x, 0.04, petGroup.position.z);
      petShadow.scale.setScalar(THREE.MathUtils.clamp(1 - (petGroup.position.y - 1.2) * 0.22, 0.45, 1.0));

      petAtkCd = Math.max(0, petAtkCd - dt);
      if (petAtkCd <= 0) { const m = acquireSmoothTarget(11); if (m) { petAtkCd = 1.9; const dir = m.mesh.position.clone().sub(petGroup.position).setY(0).normalize(); const pm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfacc15 })); pm.position.copy(petGroup.position); scene.add(pm); heroProj.push({ mesh: pm, dir, dmg: Math.max(6, Math.round(getBasicDmg() * 0.4)), ttl: 1.5 }); } }

      basicAtkCd = Math.max(0, basicAtkCd - dt); buffTimer = Math.max(0, buffTimer - dt);
      if (state.expBoost?.remainSec > 0) state.expBoost.remainSec = Math.max(0, state.expBoost.remainSec - dt);
      if (bossDropBannerTimer > 0) { bossDropBannerTimer = Math.max(0, bossDropBannerTimer - dt); if (bossDropBannerTimer === 0) hideBossDropBanner(); }
      Object.keys(cd).forEach((k) => { cd[k] = Math.max(0, cd[k] - dt); });
      hotbarBtns.forEach((el, id) => { const r = cd[id] || 0; el.textContent = r > 0 ? r.toFixed(1) : 'RDY'; });
      document.getElementById('basic-atk-cd').textContent = basicAtkCd > 0 ? basicAtkCd.toFixed(1) : 'RDY';

      updateZoneGates(dt); updateWarpCityHud(dt); updateZoneHud(); updateQuestBadgeHud(); updateWeaponForgeHud(); updateExpHud(); updateTargetWeaknessBadge(); updateBossHud(); updateMonsterHpBars(); updateFloatingDamages(dt);

      for (let i = heroProj.length - 1; i >= 0; i--) { const p = heroProj[i]; p.mesh.position.addScaledVector(p.dir, 17 * dt); p.ttl -= dt; let hit = false; for (const m of monsters) if (!m.dead && m.mesh.position.distanceTo(p.mesh.position) < 1.35) { damageMonster(m, p.dmg); hit = true; break; } if (hit || p.ttl <= 0) { scene.remove(p.mesh); heroProj.splice(i, 1); } }
      for (let i = vfxList.length - 1; i >= 0; i--) { const v = vfxList[i]; v.age += dt; const t = v.age / v.maxAge; v.mesh.scale.setScalar(1 + t * 2.2); v.mesh.material.opacity = Math.max(0, 1 - t); if (v.age >= v.maxAge) { scene.remove(v.mesh); vfxList.splice(i, 1); } }
      for (let i = slashArcs.length - 1; i >= 0; i--) { const s = slashArcs[i]; s.age += dt; const t = s.age / s.maxAge; s.group.rotation.y += s.dirSign * dt * 14; const sc = 0.85 + t * 0.55; s.group.scale.set(sc, sc, sc); const fade = Math.max(0, 1 - t); s.coreMat.opacity = fade * 0.92; s.glowMat.opacity = fade * 0.72; if (s.age >= s.maxAge) { scene.remove(s.group); disposeObj(s.group); slashArcs.splice(i, 1); } }
      for (let i = bossTelegraphs.length - 1; i >= 0; i--) { const t = bossTelegraphs[i]; if (t.owner?.dead) { scene.remove(t.meshOuter); scene.remove(t.meshFill); bossTelegraphs.splice(i, 1); continue; } t.timer += dt; t.meshFill.scale.setScalar(Math.max(0.05, Math.min(1, t.timer / t.duration))); if (t.timer >= t.duration) { spawnVFX(t.pos, 'slam', 0xff3b30, t.radius); if (Math.hypot(hero.position.x - t.pos.x, hero.position.z - t.pos.z) <= t.radius) { state.hp = Math.max(0, state.hp - t.dmg); logCombat(`โดนท่าใหญ่บอส -${t.dmg} HP!`); } scene.remove(t.meshOuter); scene.remove(t.meshFill); bossTelegraphs.splice(i, 1); } }
      monsters.slice().forEach((m) => {
        if (m.dead) return;
        if (m.isBoss) { const head = m.mesh.getObjectByName('boss_head'), jaw = m.mesh.getObjectByName('boss_jaw'), sp = m.phase2Triggered ? 11 : 5.5; if (head) head.rotation.y = Math.sin(now * 0.001 * sp) * 0.22; if (jaw) jaw.rotation.x = Math.max(0, Math.sin(now * 0.001 * sp * 1.4)) * 0.35; const aura = m.mesh.getObjectByName('boss_p2_aura'); if (aura) { aura.userData.phase += dt * 4.8; const ring = aura.getObjectByName('p2_ring_outer'); if (ring) ring.rotation.z += dt * 2.4; } }
        const d = hero.position.clone().sub(m.mesh.position).setY(0); if (d.length() > 2.4) m.mesh.position.addScaledVector(d.clone().normalize(), 2.2 * dt);
        m.cd -= dt; if (m.cd <= 0 && d.length() < 12) { m.cd = 2.2; const bm = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 })); bm.position.copy(m.mesh.position).setY(1.1); scene.add(bm); bolts.push({ mesh: bm, dir: d.normalize(), dmg: m.atk, ttl: 2.2 }); }
      });
      for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.mesh.position.addScaledVector(b.dir, 9 * dt); b.ttl -= dt; if (b.mesh.position.distanceTo(hero.position) < 1.1) { state.hp = Math.max(0, state.hp - b.dmg); scene.remove(b.mesh); bolts.splice(i, 1); if (state.hp <= 0) { openModal('คุณพ่ายแพ้', '<button id="rev" class="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold">คืนชีพ</button>'); mb.querySelector('#rev').onclick = () => { state.hp = state.maxHp; travelToZone('city', [17, 0, 0]); mb.classList.add('hidden'); paused = false; }; } continue; } if (b.ttl <= 0) { scene.remove(b.mesh); bolts.splice(i, 1); } }
      if (!WORLD_ZONES[currentZoneId]?.safeZone && monsters.length === 0) { state.wave++; spawnZoneEntities(WORLD_ZONES[currentZoneId]); }

      const backAura = hero.getObjectByName('hero_back_aura');
      if (backAura) { backAura.userData.phase += dt * (backAura.userData.isRainbow ? 5.2 : 3.4); const cape = backAura.getObjectByName('back_cape'); if (cape) { cape.rotation.x = 0.24 + Math.sin(backAura.userData.phase * 1.3) * 0.08; if (backAura.userData.isRainbow) cape.material.color.setHSL((backAura.userData.phase * 0.08) % 1, 0.95, 0.62); } }

      document.getElementById('hud-title').textContent = `${state.name} • Lv.${state.level} • Wave ${state.wave}`;
      document.getElementById('hud-hp').textContent = `HP ${state.hp}/${state.maxHp} • Gold ${state.gold}`;
      document.getElementById('hud-hp-bar').style.width = `${Math.max(0, Math.min(100, (state.hp / state.maxHp) * 100))}%`;
      document.getElementById('hud-atk-info').textContent = `PWR ${getTotalEquipPower()}`;

      miniCtx.clearRect(0, 0, 84, 84);
      gateMeshes.forEach((g) => { miniCtx.fillStyle = '#38bdf8'; miniCtx.beginPath(); miniCtx.arc(42 + (g.gate.pos[0] / ISLAND_R) * 34, 42 + (g.gate.pos[2] / ISLAND_R) * 34, 3, 0, Math.PI * 2); miniCtx.fill(); });
      miniCtx.fillStyle = '#4ade80'; miniCtx.beginPath(); miniCtx.arc(42 + (hero.position.x / ISLAND_R) * 34, 42 + (hero.position.z / ISLAND_R) * 34, 3.5, 0, Math.PI * 2); miniCtx.fill();
      monsters.forEach((m) => { miniCtx.fillStyle = m.isBoss ? '#facc15' : '#ef4444'; miniCtx.beginPath(); miniCtx.arc(42 + (m.mesh.position.x / ISLAND_R) * 34, 42 + (m.mesh.position.z / ISLAND_R) * 34, m.isBoss ? 4.5 : 2.5, 0, Math.PI * 2); miniCtx.fill(); });
    }
    const sx = shakeTime > 0 ? (shakeTime = Math.max(0, shakeTime - dt), (Math.random() - 0.5) * 0.45) : 0;
    camera.position.lerp(new THREE.Vector3(hero.position.x + sx, 11.2, hero.position.z + 14.2), 0.08);
    camera.lookAt(hero.position.x, 1.1, hero.position.z);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
});
