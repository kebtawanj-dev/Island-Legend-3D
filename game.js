window.addEventListener('DOMContentLoaded', () => {
  const showFatal = (msg) => {
    const b = document.getElementById('fatal-banner');
    if (b) { b.textContent = msg; b.classList.remove('hidden'); }
    console.error(msg);
  };
  window.addEventListener('error', (e) => showFatal(`Error: ${e.message}`));

  // ======================== SFX (WEB AUDIO + LOCALSTORAGE) ========================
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

  // ======================== DATA & CONSTANTS ========================
  const SAVE_KEY = 'island_legend_3d_openworld_v1';
  const EQUIP_SLOTS = ['weapon', 'offhand', 'helm', 'mask', 'armor', 'gloves', 'boots', 'accessory'];
  const SLOT_LABELS = { weapon: 'อาวุธ', offhand: 'ของเสริม/โล่', helm: 'หมวก', mask: 'หน้ากาก', armor: 'เสื้อเกราะ', gloves: 'ถุงมือ', boots: 'รองเท้า', accessory: 'เครื่องประดับ' };
  const RARITY_MULT = { common: 1.0, uncommon: 1.25, rare: 1.55, epic: 1.95, legendary: 2.5 };

  const CLASSES = [
    { id: 'sword',  name: 'นักดาบ',   color: 0x38bdf8, hex: '#38bdf8', mainStat: 'str', ranged: false, range: 3.9 },
    { id: 'shield', name: 'อัศวิน',   color: 0xf59e0b, hex: '#f59e0b', mainStat: 'vit', ranged: false, range: 3.6 },
    { id: 'staff',  name: 'นักเวทย์',  color: 0xc084fc, hex: '#c084fc', mainStat: 'int', ranged: true,  range: 11.5 },
    { id: 'bow',    name: 'นักธนู',    color: 0x34d399, hex: '#34d399', mainStat: 'agi', ranged: true,  range: 12.5 },
    { id: 'cards',  name: 'นักปาไพ่', color: 0xf472b6, hex: '#f472b6', mainStat: 'int', ranged: true,  range: 11.0 }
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

  const SHOP_EXP = [{ id: 'x2', name: 'EXP x2 (10m)', mult: 2, sec: 600, price: 250 }, { id: 'x5', name: 'EXP x5 (10m)', mult: 5, sec: 600, price: 700 }, { id: 'x10', name: 'EXP x10 (5m)', mult: 10, sec: 300, price: 1500 }];
  const SHOP_HP  = [{ id: 'hp_s', name: 'ยา HP เล็ก', heal: 60, price: 50 }, { id: 'hp_m', name: 'ยา HP กลาง', heal: 120, price: 130 }, { id: 'hp_l', name: 'ยา HP ใหญ่', heal: 240, price: 280 }];

  // ======================== SVG ICONS ========================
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

  // ======================== SAVE, QUESTS & FORGE ========================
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
      stats: { str: 12, agi: 12, int: 12, vit: 12 },
      expBoost: { mult: 1, remainSec: 0 }, potions: { hp_s: 3, hp_m: 1, hp_l: 1 },
      stones: { refine_stone: 6, refine_high: 2, safe_scroll: 1, elem_fire: 1, elem_lightning: 2, elem_ice: 1, elem_poison: 1, elem_light: 1 },
      quests: {}, equippedHotbar: ['cards_sk_1', 'cards_sk_2'],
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
  ensureForgeState(); ensureQuestState();

  let started = false, paused = true, buffTimer = 0, shakeTime = 0, walkPhase = 0, basicAtkCd = 0, petAtkCd = 1.6, bossDropBannerTimer = 0, warpCityCooldown = 0, zoneGateCooldown = 0;
  let currentZoneId = WORLD_ZONES[state.zoneId] ? state.zoneId : 'meadow';
  let forgeUseSafeScroll = true, lastWeaknessSig = '', lastBossSig = '', lastWeaponHudSig = '', lastElemMatchSig = '', lastExpHudSig = '', lastZoneHudSig = '', lastWarpCitySig = '', lastQuestBadgeSig = '';
  const cd = {}, monsters = [], bolts = [], heroProj = [], vfxList = [], bossTelegraphs = [], gateMeshes = [];

  const getEquippedItem = (slot) => state.inventory.find((x) => x.equipped && x.slot === slot) || null;
  const getEquippedWeapon = () => getEquippedItem('weapon');
  const getTotalEquipPower = () => state.inventory.filter((x) => x.equipped).reduce((s, it) => s + (it.power || 0) + (it.forge?.plus || 0) * 4, 0);
  function getBasicDmg() {
    const br = (CLASS_BRANCHES[state.cls] || []).find((b) => b.id === state.branchId);
    return Math.round((16 + getTotalEquipPower() * 0.9) * (br?.passive?.atk || 1) * (buffTimer > 0 ? 1.25 : 1));
  }
  function getWeaponElementTheme() {
    const wf = getEquippedWeapon()?.forge || { plus: 0, element: 'none' };
    const key = WEAPON_ELEMENT_THEME[wf.element] ? wf.element : 'none';
    const base = WEAPON_ELEMENT_THEME[key];
    const boost = wf.plus >= 13 ? 1.35 : wf.plus >= 7 ? 1.18 : 1.0;
    return { key, plus: wf.plus || 0, proj: key === 'none' && wf.plus >= 10 ? 0xfde047 : base.proj, ring: key === 'none' && wf.plus >= 10 ? 0xf59e0b : base.ring, scale: base.scale * boost };
  }
  function persist() { state.zoneId = currentZoneId; saves[activeSlot] = state; try { localStorage.setItem(SAVE_KEY, JSON.stringify(saves)); } catch (_) {} }

  function getForgeSuccessRate(plus, usedHigh) {
    let rate = plus < 4 ? 1.0 : plus < 7 ? 0.8 : plus < 10 ? 0.58 : plus < 13 ? 0.38 : 0.22;
    if (usedHigh && plus >= 7) rate = Math.min(0.95, rate + 0.18);
    return rate;
  }
  function tryRefineEquippedWeapon(useSafeScroll = false) {
    ensureForgeState(); const w = getEquippedWeapon(); if (!w) return { ok: false, msg: 'กรุณาสวมใส่อาวุธก่อน' };
    w.forge = w.forge || { plus: 0, element: 'none' }; const plus = w.forge.plus;
    if (plus >= 15) return { ok: false, msg: 'อาวุธตัน +15 แล้ว' };
    const useHigh = plus >= 7 && state.stones.refine_high > 0, key = useHigh ? 'refine_high' : 'refine_stone';
    if ((state.stones[key] || 0) <= 0) return { ok: false, msg: `ขาด ${FORGE_STONES[key].name}` };
    if (useSafeScroll && plus >= 7 && (state.stones.safe_scroll || 0) <= 0) return { ok: false, msg: 'ขาดใบกันแตก' };
    state.stones[key] -= 1; if (useSafeScroll && plus >= 7) state.stones.safe_scroll -= 1;
    const rate = getForgeSuccessRate(plus, useHigh);
    if (Math.random() <= rate) { w.forge.plus += 1; buildClassWeapon(state.cls); persist(); return { ok: true, msg: `ตีบวกสำเร็จ! ${w.name} +${w.forge.plus}` }; }
    if (!useSafeScroll && plus >= 7) { w.forge.plus = Math.max(6, plus - 1); buildClassWeapon(state.cls); }
    persist(); return { ok: false, msg: `ตีบวกพลาด (${Math.round(rate * 100)}%) -> เหลือ +${w.forge.plus}` };
  }
  function applyElementStone(key) {
    ensureForgeState(); const w = getEquippedWeapon(), st = FORGE_STONES[key];
    if (!w || !st?.element || (state.stones[key] || 0) <= 0) return { ok: false, msg: 'หินธาตุไม่พอ' };
    state.stones[key] -= 1; w.forge = w.forge || { plus: 0, element: 'none' }; w.forge.element = st.element;
    buildClassWeapon(state.cls); persist(); return { ok: true, msg: `ฝังธาตุ ${ELEMENT_PALETTE[st.element].label} สำเร็จ` };
  }
  function buyForgeStone(key, qty = 1) {
    ensureForgeState(); const st = FORGE_STONES[key]; if (!st) return;
    const cost = st.price * qty; if (state.gold < cost) return logCombat('ทองไม่พอซื้อหิน');
    state.gold -= cost; state.stones[key] = (state.stones[key] || 0) + qty; persist(); logCombat(`ซื้อ ${st.name} x${qty}`);
  }

  // ======================== THREE.JS SCENE & SEAL HERO ========================
  const canvas = document.getElementById('game-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b1d36); scene.fog = new THREE.FogExp2(0x0b1d36, 0.011);
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 240);
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.2));
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.9); dirLight.position.set(22, 34, 18); scene.add(dirLight);
  const ISLAND_R = 26;
  const island = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_R, ISLAND_R * 0.72, 4.5, 36), new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.9 }));
  island.position.y = -2.25; scene.add(island);
  const kiteRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.0, 48), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
  kiteRing.rotation.x = -Math.PI / 2; kiteRing.position.y = 0.08; scene.add(kiteRing);

  const hero = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.55 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffedd5, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.82, 12), bodyMat); torso.position.y = 0.92; hero.add(torso);
  const headGroup = new THREE.Group(); headGroup.position.y = 1.72;
  headGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.68, 18, 14), skinMat));
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.71, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat); hairCap.position.y = 0.05; headGroup.add(hairCap);
  hero.add(headGroup);
  const armL = new THREE.Group(), armR = new THREE.Group(), legL = new THREE.Group(), legR = new THREE.Group();
  armL.position.set(-0.46, 1.24, 0); armR.position.set(0.46, 1.24, 0); legL.position.set(-0.18, 0.52, 0); legR.position.set(0.18, 0.52, 0);
  armR.add(Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.54, 8), skinMat), { position: new THREE.Vector3(0, -0.22, 0) }));
  armL.add(Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.54, 8), skinMat), { position: new THREE.Vector3(0, -0.22, 0) }));
  legL.add(Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.52, 8), hairMat), { position: new THREE.Vector3(0, -0.24, 0) }));
  legR.add(Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.52, 8), hairMat), { position: new THREE.Vector3(0, -0.24, 0) }));
  const weaponGroup = new THREE.Group(); weaponGroup.position.set(0.08, -0.34, 0.28); armR.add(weaponGroup);
  hero.add(armL, armR, legL, legR); scene.add(hero);

  const petGroup = new THREE.Group();
  petGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshStandardMaterial({ color: 0xfacc15 })));
  scene.add(petGroup);

  function disposeObj(obj) {
    obj.traverse((o) => {
      o.geometry?.dispose?.();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose?.());
    });
  }

  function attachEyeRevealingMask(style) {
    const old = headGroup.getObjectByName('hero_mask'); if (old) { headGroup.remove(old); disposeObj(old); }
    const g = new THREE.Group(); g.name = 'hero_mask';
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a }), glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    [-0.21, 0.21].forEach((x) => {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), eyeMat); e.position.set(x, 0.02, 0.65); e.scale.set(0.85, 1.25, 0.45);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), glintMat); gl.position.set(x + 0.03, 0.04, 0.68);
      g.add(e, gl);
    });
    const mMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35 });
    if (style === 'domino') [-0.22, 0.22].forEach((x) => g.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.16, 0.14), mMat), { position: new THREE.Vector3(x, 0.02, 0.58) })));
    else if (style === 'kitsune_brow') g.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.22, 0.24), mMat), { position: new THREE.Vector3(0, 0.26, 0.48) }));
    else g.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.16), mMat), { position: new THREE.Vector3(0, -0.26, 0.56) }));
    headGroup.add(g);
  }

  function applyWeaponForgeVisual(wf, clsId) {
    const plus = Math.max(0, Math.min(15, Number(wf?.plus || 0)));
    if (plus < 4) return;
    const pal = ELEMENT_PALETTE[wf?.element] || ELEMENT_PALETTE.none;
    const isCards = clsId === 'cards', centerY = isCards ? 0.24 : 0.62;
    const aura = new THREE.Group(); aura.name = 'forge_aura'; aura.userData = { plus, pal, phase: 0, centerY, isCards };
    const shell = new THREE.Mesh(
      isCards ? new THREE.BoxGeometry(0.92, 0.72, 0.24) : new THREE.CylinderGeometry(0.24, 0.34, 1.85, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: pal.glow, transparent: true, opacity: Math.min(0.62, 0.16 + (plus - 3) * 0.038), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    shell.name = 'forge_shell'; shell.position.y = centerY; aura.add(shell);
    if (plus >= 7) {
      const rings = plus >= 12 ? 2 : 1;
      for (let r = 0; r < rings; r++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(isCards ? 0.56 + r * 0.14 : 0.44 + r * 0.14, 0.035, 8, 24), new THREE.MeshBasicMaterial({ color: r === 0 ? pal.main : pal.glow, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }));
        ring.name = r === 0 ? 'forge_ring_a' : 'forge_ring_b'; ring.position.y = centerY; ring.rotation.x = r === 0 ? Math.PI * 0.35 : -Math.PI * 0.35; aura.add(ring);
      }
    }
    if (plus >= 10) {
      const count = plus >= 14 ? 10 : 6, geo = new THREE.OctahedronGeometry(0.075, 0);
      for (let i = 0; i < count; i++) {
        const sp = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? pal.glow : 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
        sp.name = 'forge_spark'; sp.userData = { angle: (i / count) * Math.PI * 2, radius: (isCards ? 0.62 : 0.48) + (i % 2) * 0.14, speed: 1.8 + (i % 3) * 0.55 };
        aura.add(sp);
      }
    }
    weaponGroup.add(aura);
  }

  function buildClassWeapon(clsId) {
    while (weaponGroup.children.length) { const ch = weaponGroup.children.pop(); weaponGroup.remove(ch); disposeObj(ch); }
    const wf = getEquippedWeapon()?.forge || { plus: 0, element: 'none' };
    const pal = ELEMENT_PALETTE[wf.element] || ELEMENT_PALETTE.none;
    const mat = new THREE.MeshStandardMaterial({ color: pal.main, emissive: pal.main, emissiveIntensity: Math.min(1.6, 0.28 + (wf.plus || 0) * 0.08), metalness: 0.25, roughness: 0.3 });
    if (clsId === 'cards') [-0.36, 0, 0.36].forEach((r, i) => { const c = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.5, 0.04), mat); c.position.set((i - 1) * 0.2, 0.22, 0); c.rotation.z = -r; weaponGroup.add(c); });
    else { const b = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.6, 0.12), mat); b.position.y = 0.6; weaponGroup.add(b); }
    applyWeaponForgeVisual(wf, clsId);
  }

  // ======================== OPEN WORLD ZONES & GATES ========================
  function clearZoneGates() { while (gateMeshes.length) { const g = gateMeshes.pop(); scene.remove(g.group); disposeObj(g.group); } }
  function buildZoneGates(zone) {
    clearZoneGates();
    (zone.gates || []).forEach((gate) => {
      const group = new THREE.Group(); group.position.set(gate.pos[0], 0.12, gate.pos[2]);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.35, 32), new THREE.MeshBasicMaterial({ color: gate.color, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.75, 4.2, 12, 1, true), new THREE.MeshBasicMaterial({ color: gate.color, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beacon.position.y = 2.1;
      group.add(ring, beacon); scene.add(group); gateMeshes.push({ group, gate });
    });
  }

  function spawnZoneEntities(zone) {
    monsters.forEach((m) => scene.remove(m.mesh)); monsters.length = 0;
    bossTelegraphs.forEach((t) => { scene.remove(t.meshOuter); scene.remove(t.meshFill); }); bossTelegraphs.length = 0;
    if (zone.safeZone || !zone.monsterKind) return;
    const kind = zone.monsterKind, isBossWave = state.wave % 5 === 0, count = 4 + Math.min(4, state.wave);
    for (let i = 0; i < count; i++) {
      const bossThis = isBossWave && i === 0, hp = (bossThis ? 260 : 65) + state.wave * 22;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(bossThis ? 1.6 : 1, bossThis ? 1.8 : 1.1, bossThis ? 1.6 : 1), new THREE.MeshStandardMaterial({ color: kind === 'skeleton' ? 0xe2e8f0 : (bossThis ? 0xf97316 : 0xfacc15) }));
      const ang = (i / count) * Math.PI * 2; mesh.position.set(Math.cos(ang) * 10, 0.7, Math.sin(ang) * 10); scene.add(mesh);
      monsters.push({ mesh, kind, isBoss: bossThis, hp, maxHp: hp, atk: (bossThis ? 20 : 10) + state.wave * 2, cd: 1.4 + i * 0.25, dead: false, phase2Triggered: false });
    }
  }

  function travelToZone(zoneId, spawnPos = [0, 0, 0]) {
    const zone = WORLD_ZONES[zoneId]; if (!zone) return;
    currentZoneId = zone.id; zoneGateCooldown = 1.35;
    scene.background = new THREE.Color(zone.sky); scene.fog = new THREE.FogExp2(zone.sky, 0.011); island.material.color.setHex(zone.ground);
    hero.position.set(spawnPos[0], 0, spawnPos[2]);
    bolts.forEach((b) => scene.remove(b.mesh)); bolts.length = 0;
    heroProj.forEach((p) => scene.remove(p.mesh)); heroProj.length = 0;
    buildZoneGates(zone); spawnZoneEntities(zone);
    lastZoneHudSig = ''; lastWarpCitySig = ''; lastBossSig = ''; lastWeaknessSig = ''; lastElemMatchSig = '';
    logCombat(`เข้าสู่ ${zone.name}${zone.safeZone ? ' (เขตปลอดภัย)' : ''}`); persist();
  }

  function updateZoneGates(dt) {
    zoneGateCooldown = Math.max(0, zoneGateCooldown - dt);
    const zone = WORLD_ZONES[currentZoneId]; if (!zone) return;
    for (const item of gateMeshes) {
      item.group.children[0].rotation.z += dt * 1.4;
      if (zoneGateCooldown > 0) continue;
      if (Math.hypot(hero.position.x - item.gate.pos[0], hero.position.z - item.gate.pos[2]) < 2.4) {
        travelToZone(item.gate.targetZone, item.gate.spawn); break;
      }
    }
  }

  function triggerWarpToCity() {
    if (!started || paused) return;
    if (currentZoneId === 'city') return logCombat('อยู่ที่เมืองซิลเวอร์พอร์ตอยู่แล้ว');
    if (warpCityCooldown > 0) return logCombat(`วาร์ปกลับเมืองยังไม่พร้อม (${Math.ceil(warpCityCooldown)}s)`);
    warpCityCooldown = 15;
    spawnVFX(hero.position, 'pillar', 0x38bdf8, 3.0);
    SFX.playElementShotSfx('light', 4);
    travelToZone('city', [17, 0, 0]);
  }
  document.getElementById('btn-warp-city')?.addEventListener('click', (e) => { e.stopPropagation(); triggerWarpToCity(); });

  // ======================== COMBAT, QUESTS & BOSS PHASE 2 ========================
  const logCombat = (msg) => { const el = document.getElementById('combat-log'); if (!el) return; const d = document.createElement('div'); d.textContent = msg; el.prepend(d); while (el.children.length > 3) el.lastElementChild.remove(); setTimeout(() => d.remove(), 2200); };
  const findNearestMonster = (maxRange = 13) => { let best = null, bd = maxRange; for (const m of monsters) { if (m.dead) continue; const d = m.mesh.position.distanceTo(hero.position); if (d < bd) { bd = d; best = m; } } return best; };

  function showBossDropBanner(summaryText, dur = 8.5) {
    const b = document.getElementById('hud-boss-drop-banner'), t = document.getElementById('hud-boss-drop-text');
    if (!b || !t) return; t.textContent = summaryText; bossDropBannerTimer = dur; b.classList.remove('hidden');
  }
  function hideBossDropBanner() { bossDropBannerTimer = 0; document.getElementById('hud-boss-drop-banner')?.classList.add('hidden'); }
  document.getElementById('btn-banner-open-forge')?.addEventListener('click', (e) => { e.stopPropagation(); hideBossDropBanner(); openForgeModal(); });
  document.getElementById('btn-banner-close-drop')?.addEventListener('click', (e) => { e.stopPropagation(); hideBossDropBanner(); });

  function rollBossStoneDrops(boss) {
    ensureForgeState(); const w = Math.max(1, state.wave || 1), drops = [];
    const hq = 1 + (Math.random() < Math.min(0.85, 0.25 + w * 0.04) ? 1 : 0);
    state.stones.refine_high += hq; drops.push({ key: 'refine_high', qty: hq });
    if (Math.random() <= Math.min(0.95, 0.65 + (w - 5) * 0.03)) {
      const sq = Math.random() < 0.2 ? 2 : 1; state.stones.safe_scroll += sq; drops.push({ key: 'safe_scroll', qty: sq });
    }
    const weak = ELEMENT_WEAKNESS[boss.kind]?.weak || [];
    const ek = (weak.length && Math.random() < 0.6) ? `elem_${weak[Math.floor(Math.random() * weak.length)]}` : ELEMENT_STONE_KEYS[Math.floor(Math.random() * ELEMENT_STONE_KEYS.length)];
    state.stones[ek] = (state.stones[ek] || 0) + 1; drops.push({ key: ek, qty: 1 });
    return drops;
  }

  function recordBossQuestProgress(boss) {
    if (!boss?.isBoss) return; ensureQuestState();
    const kind = boss.kind || (currentZoneId === 'ridge' ? 'skeleton' : 'piya');
    WORLD_BOSS_QUESTS.forEach((q) => {
      if (q.bossKind !== kind) return;
      const qs = state.quests[q.id];
      if (qs.progress < q.targetCount) { qs.progress = Math.min(q.targetCount, qs.progress + 1); logCombat(`เควสต์คืบหน้า: ${q.title}`); }
    });
    updateQuestBadgeHud();
  }

  function claimBossQuestReward(questId) {
    ensureQuestState(); ensureForgeState();
    const q = WORLD_BOSS_QUESTS.find((x) => x.id === questId), qs = state.quests[questId];
    if (!q || !qs || qs.claimed || qs.progress < q.targetCount) return;
    qs.claimed = true; state.gold += q.rewardGold || 0;
    Object.entries(q.rewardStones || {}).forEach(([k, qty]) => { state.stones[k] = (state.stones[k] || 0) + qty; });
    persist(); updateQuestBadgeHud(); logCombat(`รับรางวัลเควสต์: ${q.title}`);
  }

  function spawnVFX(pos, type, colorHex = 0xf59e0b, radius = 3.5) {
    if (vfxList.length > 60) return;
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.25, radius * 0.45, 24), new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, 0.14, pos.z); scene.add(ring);
    vfxList.push({ mesh: ring, age: 0, maxAge: 0.42 });
    if (type === 'slam') shakeTime = 0.18;
  }

  function startBossPhase2Telegraph(boss) {
    if (!boss || boss.dead || boss.phase2Triggered) return;
    boss.phase2Triggered = true; SFX.playBossPhase2Sfx();
    const pos = hero.position.clone(), radius = 5.6, duration = 1.65;
    const outer = new THREE.Mesh(new THREE.RingGeometry(radius - 0.25, radius, 40), new THREE.MeshBasicMaterial({ color: 0xff3b30, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }));
    outer.rotation.x = -Math.PI / 2; outer.position.set(pos.x, 0.12, pos.z);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.15, depthWrite: false }));
    fill.rotation.x = -Math.PI / 2; fill.position.set(pos.x, 0.10, pos.z); fill.scale.setScalar(0.05);
    scene.add(outer, fill);
    bossTelegraphs.push({ meshOuter: outer, meshFill: fill, pos, radius, timer: 0, duration, dmg: Math.round(boss.atk * 2.4), owner: boss });
    logCombat('PHASE 2! รีบออกจากวงแดง!');
  }

  function killMonster(m) {
    if (!m || m.dead) return; m.dead = true; scene.remove(m.mesh);
    const idx = monsters.indexOf(m); if (idx !== -1) monsters.splice(idx, 1);
    const mult = (state.expBoost?.remainSec > 0) ? state.expBoost.mult : 1;
    state.exp += 32 * mult; state.gold += m.isBoss ? 240 : 45;
    if (m.isBoss) {
      const drops = rollBossStoneDrops(m);
      const summary = drops.map((d) => `${FORGE_STONES[d.key]?.name} x${d.qty}`).join(', ');
      logCombat(`บอสดรอป: ${summary}`); showBossDropBanner(`ดรอป: ${summary}`);
      recordBossQuestProgress(m);
    }
    if (state.exp >= state.level * 100) { state.exp = 0; state.level++; state.maxHp += 25; state.hp = state.maxHp; }
    persist();
  }

  function damageMonster(m, raw) {
    if (!m || m.dead) return;
    const elem = getEquippedWeapon()?.forge?.element || 'none';
    const cfg = ELEMENT_WEAKNESS[m.kind] || { weak: [], resist: [] };
    const mult = cfg.weak.includes(elem) ? 1.45 : cfg.resist.includes(elem) ? 0.75 : 1.0;
    m.hp -= Math.max(1, Math.round(raw * mult));
    if (!m.dead && m.isBoss && !m.phase2Triggered && m.hp <= m.maxHp * 0.5) startBossPhase2Telegraph(m);
    if (m.hp <= 0) killMonster(m);
  }

  function performBasicAttack() {
    if (basicAtkCd > 0 || !started || paused) return;
    const cls = CLASSES.find((c) => c.id === state.cls) || CLASSES[0], target = findNearestMonster(cls.range), dmg = getBasicDmg(), theme = getWeaponElementTheme();
    basicAtkCd = Math.max(0.28, 0.55 - (state.stats.agi || 12) * 0.008);
    if (target) {
      const dir = target.mesh.position.clone().sub(hero.position).setY(0).normalize(); hero.rotation.y = Math.atan2(dir.x, dir.z);
      if (cls.ranged) {
        SFX.playElementShotSfx(theme.key, theme.plus);
        const pMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3 * theme.scale, 0.14 * theme.scale, 0.52 * theme.scale), new THREE.MeshBasicMaterial({ color: theme.proj }));
        pMesh.position.copy(hero.position).setY(1.1); scene.add(pMesh);
        heroProj.push({ mesh: pMesh, dir, dmg, ttl: 1.6 });
        spawnVFX(hero.position.clone().addScaledVector(dir, 0.9), 'ring', theme.ring, 1.35);
      } else { SFX.playSlashSfx(theme.plus); spawnVFX(target.mesh.position, 'ring', theme.ring, 2.35); damageMonster(target, dmg); }
    } else { SFX.playSlashSfx(theme.plus); }
  }
  document.getElementById('btn-basic-atk').addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); performBasicAttack(); });

  // ======================== HOTBAR, MODALS & TEST BOSS ========================
  const hotbarBtns = new Map();
  const canUnlockSkill = (sk) => state.level >= sk.reqLv && Object.entries(sk.reqStats || {}).every(([k, v]) => (state.stats[k] || 0) >= v);
  function buildHotbarOnce() {
    const hb = document.getElementById('hotbar'); hb.innerHTML = ''; hotbarBtns.clear();
    (CLASS_SKILLS[state.cls] || []).filter((s) => (state.equippedHotbar || []).includes(s.id) && canUnlockSkill(s)).slice(0, 5).forEach((sk) => {
      const btn = document.createElement('button'); btn.type = 'button';
      btn.className = 'w-16 h-16 rounded-2xl bg-slate-900/90 border-2 border-sky-400/80 flex items-center justify-center relative touch-none';
      btn.innerHTML = `${getSkillSvgIcon(sk, state.cls)}<span class="cd-txt absolute bottom-0.5 px-1 rounded bg-slate-950/90 text-emerald-300 text-[9px] font-black">RDY</span>`;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation(); e.preventDefault(); if ((cd[sk.id] || 0) > 0) return; cd[sk.id] = sk.cd;
        const t = findNearestMonster(13), pos = t ? t.mesh.position.clone() : hero.position.clone(), theme = getWeaponElementTheme();
        if (sk.type === 'buff') { buffTimer = 6; spawnVFX(hero.position, 'ring', 0x34d399, 3.2); return; }
        SFX.playElementShotSfx(theme.key, theme.plus); spawnVFX(pos, sk.type, theme.ring, sk.radius);
        monsters.slice().forEach((m) => { if (!m.dead && m.mesh.position.distanceTo(pos) <= sk.radius) damageMonster(m, Math.round((24 + getTotalEquipPower()) * sk.mult)); });
      });
      hb.appendChild(btn); hotbarBtns.set(sk.id, btn.querySelector('.cd-txt'));
    });
  }

  const mb = document.getElementById('modal-backdrop');
  function openModal(title, html) { paused = true; hideBossDropBanner(); document.getElementById('modal-title').textContent = `${title} (PAUSED)`; document.getElementById('modal-content').innerHTML = html; mb.classList.remove('hidden'); }
  document.getElementById('btn-close-modal').onclick = () => { mb.classList.add('hidden'); paused = false; persist(); buildHotbarOnce(); };

  function openForgeModal(fb = '') {
    ensureForgeState(); const w = getEquippedWeapon(); if (!w) return openModal('ตีบวก', 'กรุณาสวมใส่อาวุธก่อน');
    w.forge = w.forge || { plus: 0, element: 'none' }; const plus = w.forge.plus, stones = state.stones;
    const needHigh = plus >= 7 && stones.refine_high > 0, rKey = needHigh ? 'refine_high' : 'refine_stone';
    const rate = plus >= 15 ? 0 : Math.round(getForgeSuccessRate(plus, needHigh) * 100);
    openModal(`ตีบวก ${w.name} +${plus}`, `
      <div class="flex justify-between items-center p-2.5 rounded-xl bg-slate-800">
        <div>ธาตุ: <b>${ELEMENT_PALETTE[w.forge.element]?.label || 'ไร้ธาตุ'}</b> • โอกาสติด: <b class="text-emerald-300">${rate}%</b></div>
        <label class="flex items-center gap-1.5 text-amber-300"><input id="forge-safe-toggle" type="checkbox" ${forgeUseSafeScroll ? 'checked' : ''} ${plus < 7 ? 'disabled' : ''}/> ใบกันแตก (${stones.safe_scroll})</label>
      </div>
      <div class="grid grid-cols-3 gap-2 text-center">
        <div class="p-2 rounded-xl bg-slate-800">หินตีบวก: <b>${stones.refine_stone}</b> <button data-buy="refine_stone" data-q="5" class="block w-full mt-1 py-1 rounded bg-slate-700 text-amber-300">+5 (600G)</button></div>
        <div class="p-2 rounded-xl bg-slate-800">ชั้นสูง: <b>${stones.refine_high}</b> <button data-buy="refine_high" data-q="1" class="block w-full mt-1 py-1 rounded bg-slate-700 text-amber-300">+1 (320G)</button></div>
        <div class="p-2 rounded-xl bg-slate-800">ใบกันแตก: <b>${stones.safe_scroll}</b> <button data-buy="safe_scroll" data-q="1" class="block w-full mt-1 py-1 rounded bg-slate-700 text-amber-300">+1 (500G)</button></div>
      </div>
      <button id="btn-do-refine" type="button" class="w-full py-2 rounded-xl bg-amber-400 text-slate-950 font-black">ตีบวกด้วย ${FORGE_STONES[rKey].name} (${stones[rKey]})</button>
      <div class="grid grid-cols-5 gap-1.5">${ELEMENT_STONE_KEYS.map((k) => `<button type="button" data-el="${k}" class="p-2 rounded-lg bg-slate-800 border border-slate-600 font-bold">${FORGE_STONES[k].name.replace('หินธาตุ', '')} (${stones[k]})</button>`).join('')}</div>
      <div class="text-amber-300 font-bold">${fb}</div>
    `);
    mb.querySelector('#forge-safe-toggle')?.addEventListener('change', (e) => { forgeUseSafeScroll = e.target.checked; openForgeModal(); });
    mb.querySelector('#btn-do-refine')?.addEventListener('click', () => { const res = tryRefineEquippedWeapon(forgeUseSafeScroll && plus >= 7); logCombat(res.msg); openForgeModal(res.msg); });
    mb.querySelectorAll('[data-el]').forEach((b) => { b.onclick = () => { const res = applyElementStone(b.dataset.el); logCombat(res.msg); openForgeModal(res.msg); }; });
    mb.querySelectorAll('[data-buy]').forEach((b) => { b.onclick = () => { buyForgeStone(b.dataset.buy, +b.dataset.q); openForgeModal(); }; });
  }
  document.getElementById('btn-forge').onclick = () => openForgeModal();

  function openBossQuestsModal() {
    ensureQuestState();
    const rows = WORLD_BOSS_QUESTS.map((q) => {
      const qs = state.quests[q.id], done = qs.progress >= q.targetCount;
      const rewardTxt = [`${q.rewardGold}G`, ...Object.entries(q.rewardStones || {}).map(([k, qty]) => `${FORGE_STONES[k]?.name} x${qty}`)].join(' • ');
      const act = qs.claimed ? `<span class="px-3 py-1.5 rounded-lg bg-slate-700 text-slate-300 font-bold">รับแล้ว</span>`
        : done ? `<button type="button" data-claim="${q.id}" class="px-3 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-black">รับรางวัล</button>`
        : `<button type="button" data-go="${q.zoneId}" class="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold">ไปล่า</button>`;
      return `<div class="p-3 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-between gap-2"><div><div class="font-black text-white">${q.title}</div><div class="text-[11px] text-slate-300">${qs.progress}/${q.targetCount} • <span class="text-emerald-300">${rewardTxt}</span></div></div>${act}</div>`;
    }).join('');
    openModal('เควสต์ล่าบอสข้ามโซน', `<div class="space-y-2">${rows}</div>`);
    mb.querySelectorAll('[data-claim]').forEach((b) => { b.onclick = () => { claimBossQuestReward(b.dataset.claim); openBossQuestsModal(); }; });
    mb.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { const z = b.dataset.go; mb.classList.add('hidden'); paused = false; travelToZone(z, z === 'ridge' ? [0, 0, 18] : [-16, 0, 0]); }; });
  }
  document.getElementById('btn-quests')?.addEventListener('click', (e) => { e.stopPropagation(); openBossQuestsModal(); });

  document.getElementById('btn-test-boss')?.addEventListener('click', (e) => {
    e.stopPropagation(); if (!started) return;
    const cur = Math.max(1, state.wave || 1);
    state.wave = cur % 5 === 0 ? cur + 5 : Math.ceil(cur / 5) * 5;
    const targetZone = state.wave % 2 === 0 ? 'ridge' : 'meadow';
    state.hp = state.maxHp;
    travelToZone(targetZone, targetZone === 'ridge' ? [0, 0, 18] : [-16, 0, 0]);
    paused = false; mb.classList.add('hidden');
    logCombat(`[TEST] วาร์ปไป Wave ${state.wave}`);
  });

  document.getElementById('btn-skills').onclick = () => {
    const list = CLASS_SKILLS[state.cls] || [];
    openModal(`สกิล (${list.length})`, list.map((sk) => {
      const ok = canUnlockSkill(sk), eq = state.equippedHotbar.includes(sk.id);
      return `<div class="flex items-center justify-between p-2 rounded-xl bg-slate-800"><div class="flex items-center gap-2">${getSkillSvgIcon(sk, state.cls)}<div><b>${sk.name}</b> Lv.${sk.reqLv}</div></div><button data-sk="${sk.id}" ${!ok ? 'disabled' : ''} class="px-2 py-1 rounded bg-sky-600 font-bold">${eq ? 'ติดแล้ว' : 'ใส่ Hotbar'}</button></div>`;
    }).join(''));
    mb.querySelectorAll('[data-sk]').forEach((b) => { b.onclick = () => { if (!state.equippedHotbar.includes(b.dataset.sk)) state.equippedHotbar = [b.dataset.sk, ...state.equippedHotbar].slice(0, 5); buildHotbarOnce(); document.getElementById('btn-skills').click(); }; });
  };

  function openBag() {
    openModal('อุปกรณ์ 8 ช่อง & กระเป๋า', `
      <div class="grid grid-cols-4 gap-1.5 mb-2">${EQUIP_SLOTS.map((s) => { const it = getEquippedItem(s); return `<div class="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-center"><div class="text-[10px] text-slate-400">${SLOT_LABELS[s]}</div><div class="truncate font-bold">${it ? it.name : 'ว่าง'}</div></div>`; }).join('')}</div>
      ${state.inventory.map((it) => `<div class="flex justify-between p-2 rounded-xl bg-slate-800 border-l-4 rarity-${it.rarity}"><div><b>${it.name}</b> [${SLOT_LABELS[it.slot]}] PWR ${it.power}</div><button data-eq="${it.uid}" class="px-2 py-1 rounded bg-sky-600 font-bold">${it.equipped ? 'ใส่อยู่' : 'สวมใส่'}</button></div>`).join('')}
    `);
    mb.querySelectorAll('[data-eq]').forEach((b) => { b.onclick = () => { const t = state.inventory.find((x) => x.uid === b.dataset.eq); if (!t) return; state.inventory.forEach((x) => { if (x.slot === t.slot) x.equipped = x.uid === t.uid; }); buildClassWeapon(state.cls); persist(); openBag(); }; });
  }
  document.getElementById('btn-bag').onclick = openBag;

  document.getElementById('btn-shop').onclick = () => openModal('ร้านค้า EXP & ยา HP', `
    <div class="grid grid-cols-3 gap-2">${SHOP_EXP.map((e) => `<button data-exp="${e.id}" class="p-2 rounded-xl bg-slate-800 border border-purple-400 font-bold">${e.name}<br>${e.price}G</button>`).join('')}</div>
    <div class="grid grid-cols-3 gap-2 pt-2">${SHOP_HP.map((p) => `<button data-hp="${p.id}" class="p-2 rounded-xl bg-slate-800 border border-emerald-400 font-bold">${p.name}<br>${p.price}G</button>`).join('')}</div>
  `);
  mb.addEventListener('click', (e) => {
    const expId = e.target.closest('[data-exp]')?.dataset.exp; if (expId) { const it = SHOP_EXP.find((x) => x.id === expId); if (it && state.gold >= it.price) { state.gold -= it.price; state.expBoost = { mult: it.mult, remainSec: it.sec }; persist(); } }
    const hpId = e.target.closest('[data-hp]')?.dataset.hp; if (hpId) { const it = SHOP_HP.find((x) => x.id === hpId); if (it && state.gold >= it.price) { state.gold -= it.price; state.potions[it.id] = (state.potions[it.id] || 0) + 1; persist(); } }
  });
  document.getElementById('btn-branch').onclick = () => { const list = CLASS_BRANCHES[state.cls] || CLASS_BRANCHES.sword; openModal('เลือกคลาส 2 ทาง', list.map((b) => `<button data-br="${b.id}" class="w-full mb-2 p-2.5 rounded-xl bg-slate-800 border border-sky-400 text-left"><b>${b.name}</b> — ${b.hint}</button>`).join('')); mb.querySelectorAll('[data-br]').forEach((btn) => { btn.onclick = () => { state.branchId = btn.dataset.br; persist(); mb.classList.add('hidden'); paused = false; }; }); };
  document.getElementById('btn-use-hp').onclick = () => { for (const [k, v] of [['hp_l', 240], ['hp_m', 120], ['hp_s', 60]]) if ((state.potions[k] || 0) > 0) { state.potions[k]--; state.hp = Math.min(state.maxHp, state.hp + v); break; } };

  // Title / Save Slots
  function renderSlots() {
    const w = document.getElementById('save-slots');
    w.innerHTML = saves.map((s, i) => `<button type="button" data-i="${i}" class="p-2 rounded-xl border ${i === activeSlot ? 'border-amber-400 bg-slate-800' : 'border-slate-700 bg-slate-900'} text-left"><b>ช่อง ${i + 1}</b><div class="text-[10px] text-slate-300">${s ? `${s.name} Lv.${s.level}` : 'ว่าง'}</div></button>`).join('');
    w.querySelectorAll('button').forEach((b) => { b.onclick = () => { activeSlot = +b.dataset.i; state = saves[activeSlot] || makeDefaultSave(activeSlot + 1); ensureForgeState(); ensureQuestState(); currentZoneId = WORLD_ZONES[state.zoneId] ? state.zoneId : 'meadow'; renderSlots(); }; });
  }
  renderSlots();
  const picker = document.getElementById('class-picker');
  CLASSES.forEach((c) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `${classSvgIcon(c.id)}<div>${c.name}</div>`; b.className = 'py-2 px-1 rounded-lg bg-slate-800 border border-slate-600 font-bold'; b.onclick = () => { state.cls = c.id; state.equippedHotbar = CLASS_SKILLS[c.id].slice(0, 2).map((s) => s.id); bodyMat.color.setHex(c.color); buildClassWeapon(c.id); }; picker.appendChild(b); });
  document.getElementById('btn-start').onclick = () => {
    SFX.ensureCtx(); state.name = (document.getElementById('hero-name').value || 'Hero').trim(); state.maskStyle = document.getElementById('mask-style').value;
    attachEyeRevealingMask(state.maskStyle); buildClassWeapon(state.cls); buildHotbarOnce();
    travelToZone(WORLD_ZONES[state.zoneId] ? state.zoneId : 'meadow', [0, 0, 0]);
    started = true; paused = false; document.getElementById('title-screen').classList.add('hidden'); document.getElementById('hud').classList.remove('hidden');
  };

  // Joystick
  const joy = { id: null, dx: 0, dz: 0 }, jz = document.getElementById('joy-zone'), jt = document.getElementById('joy-thumb');
  jz.addEventListener('pointerdown', (e) => { e.stopPropagation(); joy.id = e.pointerId; jz.setPointerCapture?.(e.pointerId); });
  jz.addEventListener('pointermove', (e) => { if (e.pointerId !== joy.id) return; const r = jz.getBoundingClientRect(); let dx = (e.clientX - (r.left + r.width / 2)) / 42, dz = (e.clientY - (r.top + r.height / 2)) / 42; const l = Math.hypot(dx, dz); if (l > 1) { dx /= l; dz /= l; } joy.dx = dx; joy.dz = dz; jt.style.transform = `translate(${dx * 30}px,${dz * 30}px)`; });
  const rJoy = (e) => { if (!e || e.pointerId === joy.id) { joy.id = null; joy.dx = 0; joy.dz = 0; jt.style.transform = ''; } };
  jz.addEventListener('pointerup', rJoy); jz.addEventListener('pointercancel', rJoy);

  // HUD Updaters
  function updateZoneHud() {
    const nameEl = document.getElementById('hud-zone-name'), safeEl = document.getElementById('hud-zone-safe'); if (!nameEl || !safeEl) return;
    const z = WORLD_ZONES[currentZoneId] || WORLD_ZONES.meadow, sig = `${z.id}:${z.safeZone ? 1 : 0}`; if (sig === lastZoneHudSig) return; lastZoneHudSig = sig;
    nameEl.textContent = z.name;
    safeEl.textContent = z.safeZone ? 'เขตปลอดภัย (SAFE)' : 'เขตอันตราย';
    safeEl.className = z.safeZone ? 'px-2 py-0.5 rounded-md bg-emerald-600/90 border border-emerald-200 text-[10px] font-black text-slate-950' : 'px-2 py-0.5 rounded-md bg-rose-950/90 border border-rose-500/70 text-[10px] font-black text-rose-300';
  }
  function updateWarpCityHud(dt) {
    warpCityCooldown = Math.max(0, warpCityCooldown - dt); const btn = document.getElementById('btn-warp-city'); if (!btn) return;
    const inCity = currentZoneId === 'city', rem = Math.ceil(warpCityCooldown), sig = `${inCity ? 1 : 0}:${rem}`; if (sig === lastWarpCitySig) return; lastWarpCitySig = sig;
    btn.disabled = inCity || rem > 0; btn.textContent = inCity ? 'ในเมือง' : rem > 0 ? `กลับเมือง (${rem}s)` : 'กลับเมือง';
  }
  function updateQuestBadgeHud() {
    const btn = document.getElementById('btn-quests'), ping = document.getElementById('quest-badge-dot'), core = document.getElementById('quest-badge-core'); if (!btn || !ping || !core) return;
    const cnt = WORLD_BOSS_QUESTS.reduce((s, q) => { const qs = state.quests?.[q.id]; return s + (qs && !qs.claimed && qs.progress >= q.targetCount ? 1 : 0); }, 0);
    const sig = String(cnt); if (sig === lastQuestBadgeSig) return; lastQuestBadgeSig = sig;
    ping.classList.toggle('hidden', cnt === 0); core.classList.toggle('hidden', cnt === 0);
  }
  function updateWeaponForgeHud() {
    const el = document.getElementById('hud-weapon-forge'); if (!el) return;
    const w = getEquippedWeapon(), plus = Math.max(0, Math.min(15, Number(w?.forge?.plus || 0))), elem = w?.forge?.element || 'none', sig = `${plus}:${elem}`;
    if (sig === lastWeaponHudSig) return; lastWeaponHudSig = sig;
    el.className = `px-1.5 py-0.5 rounded border text-[10px] font-bold ${WEAPON_HUD_BADGE_STYLE[elem] || WEAPON_HUD_BADGE_STYLE.none}`;
    el.textContent = w ? `+${plus} • ${ELEMENT_PALETTE[elem]?.label || 'ไร้ธาตุ'}` : 'ไม่มีอาวุธ';
  }
  function updateExpHud() {
    const bar = document.getElementById('hud-exp-bar'), txt = document.getElementById('hud-exp-txt'); if (!bar || !txt) return;
    const need = Math.max(1, (state.level || 1) * 100), exp = Math.max(0, Math.min(need, state.exp || 0)), pct = (exp / need) * 100, sig = `${state.level}:${exp}:${pct.toFixed(0)}`;
    if (sig === lastExpHudSig) return; lastExpHudSig = sig;
    bar.style.width = `${pct.toFixed(1)}%`; txt.textContent = `EXP ${exp}/${need} (${pct.toFixed(0)}%)`;
  }
  function updateTargetWeaknessBadge() {
    const el = document.getElementById('hud-target-weakness'), alertEl = document.getElementById('hud-elem-match-alert'); if (!el) return;
    const t = findNearestMonster(13), elem = getEquippedWeapon()?.forge?.element || 'none';
    if (!t || t.dead) { if (lastWeaknessSig !== 'none') { lastWeaknessSig = 'none'; el.classList.add('hidden'); } if (alertEl && lastElemMatchSig !== 'none') { lastElemMatchSig = 'none'; alertEl.classList.add('hidden'); } return; }
    const cfg = ELEMENT_WEAKNESS[t.kind] || { weak: [], resist: [] }, sig = `${t.kind}:${elem}`;
    if (sig !== lastWeaknessSig) {
      lastWeaknessSig = sig;
      el.innerHTML = `<span class="text-slate-300">เป้า: ${t.kind === 'skeleton' ? 'โครงกระดูก' : 'ปิย่า'}</span>` + cfg.weak.map((k) => `<span class="px-1.5 py-0.5 rounded border ${ELEMENT_BADGE_STYLE[k] || 'bg-slate-700'}">แพ้ ${ELEMENT_PALETTE[k]?.label}</span>`).join('');
      el.classList.remove('hidden');
    }
    if (alertEl && elem !== 'none' && sig !== lastElemMatchSig) {
      lastElemMatchSig = sig;
      if (cfg.weak.includes(elem)) { alertEl.textContent = 'ตรงจุดอ่อน! แรง 1.45x'; alertEl.className = 'pt-1 px-2 py-0.5 rounded bg-emerald-950/90 border border-emerald-400 text-emerald-300 text-[10px] font-black'; }
      else if (cfg.resist.includes(elem)) { alertEl.textContent = 'โดนต้านธาตุ! เบา 0.75x'; alertEl.className = 'pt-1 px-2 py-0.5 rounded bg-rose-950/90 border border-rose-400 text-rose-300 text-[10px] font-black'; }
      else alertEl.className = 'hidden pt-1 text-[10px] font-black';
    }
  }
  function updateBossHud() {
    const wrap = document.getElementById('hud-boss-wrap'), boss = monsters.find((m) => !m.dead && m.isBoss);
    if (!boss) { if (lastBossSig !== 'none') { lastBossSig = 'none'; wrap?.classList.add('hidden'); } return; }
    const hp = Math.max(0, Math.round(boss.hp)), pct = Math.max(0, Math.min(100, (hp / boss.maxHp) * 100)), p2 = Boolean(boss.phase2Triggered || pct <= 50);
    wrap.classList.remove('hidden'); document.getElementById('hud-boss-bar').style.width = `${pct.toFixed(1)}%`;
    const sig = `${state.wave}:${hp}:${p2 ? 1 : 0}`; if (sig === lastBossSig) return; lastBossSig = sig;
    document.getElementById('hud-boss-name').textContent = `BOSS • ${boss.kind === 'skeleton' ? 'Skeleton Lord' : 'King Piya'}`;
    document.getElementById('hud-boss-hp-txt').textContent = `${hp} / ${boss.maxHp}`;
    document.getElementById('hud-boss-phase2-alert').classList.toggle('hidden', !p2);
  }

  // Main Loop
  const miniCtx = document.getElementById('minimap').getContext('2d');
  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (started && !paused) {
      const spd = state.cls === 'bow' ? 8.4 : 7.2;
      if (Math.hypot(joy.dx, joy.dz) > 0.08) {
        hero.position.x = THREE.MathUtils.clamp(hero.position.x + joy.dx * spd * dt, -ISLAND_R + 1.5, ISLAND_R - 1.5);
        hero.position.z = THREE.MathUtils.clamp(hero.position.z + joy.dz * spd * dt, -ISLAND_R + 1.5, ISLAND_R - 1.5);
        hero.rotation.y = Math.atan2(joy.dx, joy.dz); walkPhase += dt * 11;
        armL.rotation.x = Math.sin(walkPhase) * 0.55; armR.rotation.x = -Math.sin(walkPhase) * 0.45; legL.rotation.x = -Math.sin(walkPhase) * 0.55; legR.rotation.x = Math.sin(walkPhase) * 0.55;
      }
      kiteRing.position.set(hero.position.x, 0.08, hero.position.z);
      petGroup.position.lerp(new THREE.Vector3(hero.position.x - 1.35, 1.8 + Math.sin(now * 0.005) * 0.22, hero.position.z - 0.8), 0.08);
      petAtkCd = Math.max(0, petAtkCd - dt);
      if (petAtkCd <= 0) { const m = findNearestMonster(11); if (m) { petAtkCd = 1.9; const dir = m.mesh.position.clone().sub(petGroup.position).setY(0).normalize(); const pm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfacc15 })); pm.position.copy(petGroup.position); scene.add(pm); heroProj.push({ mesh: pm, dir, dmg: Math.max(6, Math.round(getBasicDmg() * 0.4)), ttl: 1.5 }); } }

      basicAtkCd = Math.max(0, basicAtkCd - dt); buffTimer = Math.max(0, buffTimer - dt);
      if (state.expBoost?.remainSec > 0) state.expBoost.remainSec = Math.max(0, state.expBoost.remainSec - dt);
      if (bossDropBannerTimer > 0) { bossDropBannerTimer = Math.max(0, bossDropBannerTimer - dt); if (bossDropBannerTimer === 0) hideBossDropBanner(); }
      Object.keys(cd).forEach((k) => { cd[k] = Math.max(0, cd[k] - dt); });
      hotbarBtns.forEach((el, id) => { const r = cd[id] || 0; el.textContent = r > 0 ? r.toFixed(1) : 'RDY'; });
      document.getElementById('basic-atk-cd').textContent = basicAtkCd > 0 ? basicAtkCd.toFixed(1) : 'RDY';

      updateZoneGates(dt); updateWarpCityHud(dt); updateZoneHud(); updateQuestBadgeHud(); updateWeaponForgeHud(); updateExpHud(); updateTargetWeaknessBadge(); updateBossHud();

      for (let i = heroProj.length - 1; i >= 0; i--) {
        const p = heroProj[i]; p.mesh.position.addScaledVector(p.dir, 17 * dt); p.ttl -= dt;
        let hit = false; for (const m of monsters) if (!m.dead && m.mesh.position.distanceTo(p.mesh.position) < 1.35) { damageMonster(m, p.dmg); hit = true; break; }
        if (hit || p.ttl <= 0) { scene.remove(p.mesh); heroProj.splice(i, 1); }
      }
      for (let i = vfxList.length - 1; i >= 0; i--) {
        const v = vfxList[i]; v.age += dt; const t = v.age / v.maxAge; v.mesh.scale.setScalar(1 + t * 2.2); v.mesh.material.opacity = Math.max(0, 1 - t);
        if (v.age >= v.maxAge) { scene.remove(v.mesh); vfxList.splice(i, 1); }
      }
      for (let i = bossTelegraphs.length - 1; i >= 0; i--) {
        const t = bossTelegraphs[i]; if (t.owner?.dead) { scene.remove(t.meshOuter); scene.remove(t.meshFill); bossTelegraphs.splice(i, 1); continue; }
        t.timer += dt; const p = Math.min(1, t.timer / t.duration); t.meshFill.scale.setScalar(Math.max(0.05, p));
        if (t.timer >= t.duration) {
          spawnVFX(t.pos, 'slam', 0xff3b30, t.radius);
          if (Math.hypot(hero.position.x - t.pos.x, hero.position.z - t.pos.z) <= t.radius) { state.hp = Math.max(0, state.hp - t.dmg); logCombat(`โดนท่าใหญ่บอส -${t.dmg} HP!`); }
          scene.remove(t.meshOuter); scene.remove(t.meshFill); bossTelegraphs.splice(i, 1);
        }
      }
      monsters.slice().forEach((m) => {
        if (m.dead) return; const d = hero.position.clone().sub(m.mesh.position).setY(0);
        if (d.length() > 2.4) m.mesh.position.addScaledVector(d.clone().normalize(), 2.2 * dt);
        m.cd -= dt; if (m.cd <= 0 && d.length() < 12) { m.cd = 2.2; const bm = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 })); bm.position.copy(m.mesh.position).setY(1.1); scene.add(bm); bolts.push({ mesh: bm, dir: d.normalize(), dmg: m.atk, ttl: 2.2 }); }
      });
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i]; b.mesh.position.addScaledVector(b.dir, 9 * dt); b.ttl -= dt;
        if (b.mesh.position.distanceTo(hero.position) < 1.1) { state.hp = Math.max(0, state.hp - b.dmg); scene.remove(b.mesh); bolts.splice(i, 1); if (state.hp <= 0) { openModal('คุณพ่ายแพ้', '<button id="rev" class="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold">คืนชีพ</button>'); mb.querySelector('#rev').onclick = () => { state.hp = state.maxHp; travelToZone('city', [17, 0, 0]); mb.classList.add('hidden'); paused = false; }; } continue; }
        if (b.ttl <= 0) { scene.remove(b.mesh); bolts.splice(i, 1); }
      }
      if (!WORLD_ZONES[currentZoneId]?.safeZone && monsters.length === 0) { state.wave++; spawnZoneEntities(WORLD_ZONES[currentZoneId]); }

      const forgeAura = weaponGroup.getObjectByName('forge_aura');
      if (forgeAura) {
        const ud = forgeAura.userData; ud.phase += dt * (3.5 + ud.plus * 0.35);
        const shell = forgeAura.getObjectByName('forge_shell');
        if (shell) { const pulse = 1 + Math.sin(ud.phase * 1.4) * 0.08; shell.scale.set(pulse, ud.isCards ? pulse : 1, pulse); if (ud.plus >= 14) shell.material.color.setHSL((ud.phase * 0.06) % 1, 0.95, 0.62); }
        const rA = forgeAura.getObjectByName('forge_ring_a'), rB = forgeAura.getObjectByName('forge_ring_b');
        if (rA) rA.rotation.z += dt * 3.8; if (rB) rB.rotation.y -= dt * 4.5;
        forgeAura.children.forEach((ch, idx) => {
          if (ch.name !== 'forge_spark') return;
          const a = ch.userData.angle + ud.phase * 0.35 * (ch.userData.speed * 0.45), rad = ch.userData.radius;
          ch.position.set(Math.cos(a) * rad, ud.centerY + Math.sin(ud.phase * 1.7 + idx) * 0.32, Math.sin(a) * rad); ch.rotation.y += dt * 6;
        });
      }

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
    camera.position.lerp(new THREE.Vector3(hero.position.x + sx, 13.5, hero.position.z + 16.5), 0.08);
    camera.lookAt(hero.position.x, 1.1, hero.position.z);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
});
