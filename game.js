/* ============================================================================
 * Island Legend 3D: Wave RPG — game.js (Full Standalone Build)
 * Includes:
 *   1. Character Info + Item Bank Duo Modal (Key: C)
 *   2. Skill Tree with Level, Stat & Branch (Tier II–III) Requirements
 *   3. Item Equip Class, Level & Stat Requirements + Sanitizer
 *   4. Reputation System & NPC "น้าหรั่ง" Town Monster-Hunt Quest
 *   5. Playable 3D Wave Arena (Three.js)
 * ============================================================================ */

(() => {
  const SAVE_KEY = 'island_legend_3d_save_v2';

  const CLASSES = [
    { id: 'sword', name: 'นักดาบ', mainStat: 'str', hex: '#ef4444' },
    { id: 'mage', name: 'นักเวทย์', mainStat: 'int', hex: '#38bdf8' },
    { id: 'knight', name: 'อัศวิน', mainStat: 'vit', hex: '#f59e0b' },
    { id: 'joker', name: 'นักปาไพ่', mainStat: 'luk', hex: '#a855f7' },
    { id: 'archer', name: 'นักธนู', mainStat: 'agi', hex: '#22c55e' }
  ];

  const CLASS_BRANCHES = {
    sword: [{ id: 'berserk', name: 'เบอเซิร์ก' }, { id: 'blade', name: 'จอมดาบ' }],
    mage: [{ id: 'pyro', name: 'นักเวทย์ไฟ' }, { id: 'frost', name: 'นักเวทย์น้ำแข็ง' }],
    knight: [{ id: 'paladin', name: 'พาลาดิน' }, { id: 'warden', name: 'ผู้พิทักษ์' }],
    joker: [{ id: 'gambler', name: 'เซียนไพ่' }, { id: 'assassin', name: 'นักลอบสังหาร' }],
    archer: [{ id: 'sniper', name: 'พลซุ่มยิง' }, { id: 'ranger', name: 'เรนเจอร์' }]
  };

  const STAT_ORDER = ['str', 'int', 'agi', 'luk', 'wit', 'vit'];
  const STAT_NAMES_FULL = {
    str: 'STR (พลังโจมตี)',
    int: 'INT (พลังเวทย์)',
    agi: 'AGI (ความเร็ว/ธนู)',
    luk: 'LUK (คริติคอล/ไพ่)',
    wit: 'WIT (ลดคูลดาวน์/บัฟ)',
    vit: 'VIT (พลังชีวิต/เกราะ)'
  };

  const CLASS_STAT_MAP = { sword: 'str', knight: 'vit', mage: 'int', joker: 'luk', archer: 'agi' };

  const FORGE_STONES = {
    refine_low: { name: 'หินตีบวกเล็ก' },
    refine_high: { name: 'หินตีบวกใหญ่' },
    safe_scroll: { name: 'ใบกันแตก' }
  };

  const REP_RANKS = [
    { min: 0, title: 'คนแปลกหน้าแห่งเกาะ', buffPct: 0 },
    { min: 100, title: 'ผู้ช่วยน้าหรั่ง', buffPct: 3 },
    { min: 300, title: 'นักล่ามือใหม่', buffPct: 6 },
    { min: 650, title: 'วีรบุรุษบ้านเกิด', buffPct: 10 },
    { min: 1200, title: 'ตำนานแห่งน่านน้ำ', buffPct: 15 }
  ];

  // State
  let state = loadState() || createDefaultState();
  let bankCategory = 'all';
  let bankPage = 1;
  let bankSortByRarity = false;
  let bankHiddenInDuo = false;
  let started = true;
  let paused = false;
  const cd = {};

  function createDefaultState() {
    return {
      name: 'นักผจญภัย',
      cls: 'sword',
      branchId: null,
      level: 1,
      exp: 0,
      gold: 250,
      wave: 1,
      hp: 150,
      maxHp: 150,
      statPoints: 10,
      skillPoints: 5,
      stats: { str: 10, int: 8, agi: 8, luk: 6, wit: 6, vit: 10 },
      skillLevels: { sword_t0_a: 1 },
      potions: { hp_s: 5, hp_m: 2, hp_l: 1 },
      stones: { refine_low: 4, refine_high: 1, safe_scroll: 1 },
      inventory: [
        { uid: 'w_init_1', name: 'ดาบไม้ฝึกหัด', slot: 'weapon', rarity: 'common', atk: 12, equipped: true, allowedClasses: ['sword'], forge: { plus: 0, element: 'none' } },
        { uid: 'w_epic_1', name: 'ดาบเพลิงราชันย์', slot: 'weapon', rarity: 'epic', atk: 48, equipped: false, allowedClasses: ['sword'], reqLv: 7, reqStats: { str: 24 }, forge: { plus: 4, element: 'fire' } },
        { uid: 'a_init_1', name: 'เสื้อผ้าเก่า', slot: 'armor', rarity: 'common', def: 6, equipped: true, forge: { plus: 0, element: 'none' } },
        { uid: 'w_mage_1', name: 'คทาคริสตัล', slot: 'weapon', rarity: 'rare', atk: 28, equipped: false, allowedClasses: ['mage'], reqLv: 3, reqStats: { int: 14 }, forge: { plus: 1, element: 'ice' } }
      ],
      reputation: 0,
      repQuest: null
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch {}
    updateHud();
  }

  function ensureCharacterStats() {
    if (!state.stats) state.stats = { str: 10, int: 8, agi: 8, luk: 6, wit: 6, vit: 10 };
    if (typeof state.statPoints !== 'number') state.statPoints = 0;
    if (typeof state.skillPoints !== 'number') state.skillPoints = 0;
    if (!state.skillLevels) state.skillLevels = {};
    ensureReputationState();
  }

  function ensureForgeState() {
    if (!state.stones) state.stones = {};
    if (!state.potions) state.potions = {};
  }

  function ensureReputationState() {
    if (typeof state.reputation !== 'number') state.reputation = 0;
    if (!state.repQuest) state.repQuest = createNextRepQuest(1);
  }

  function getRepRank(rep = state.reputation) {
    let cur = REP_RANKS[0];
    for (const r of REP_RANKS) if (rep >= r.min) cur = r;
    return cur;
  }

  function createNextRepQuest(seedWave = 1) {
    const pool = [
      { id: 'slime_hunt', label: 'กำจัดสไลม์/มอนสเตอร์ทั่วไป', match: 'normal', baseReq: 8, rep: 45, gold: 120 },
      { id: 'elite_hunt', label: 'กวาดล้างมอนสเตอร์แกร่ง', match: 'any', baseReq: 12, rep: 70, gold: 200 },
      { id: 'boss_hunt', label: 'ปราบหัวหน้าเวฟ (Boss)', match: 'boss', baseReq: 1, rep: 120, gold: 350 }
    ];
    const pick = pool[(seedWave + Math.floor(Math.random() * pool.length)) % pool.length];
    const scale = Math.max(1, Math.floor((state.level || 1) / 5) + 1);
    return {
      id: pick.id,
      title: pick.label,
      match: pick.match,
      required: pick.match === 'boss' ? Math.max(1, Math.floor(scale / 2)) : pick.baseReq + (scale - 1) * 4,
      kills: 0,
      accepted: false,
      completed: false,
      rewardRep: pick.rep * scale,
      rewardGold: pick.gold * scale
    };
  }

  // UI Helpers
  const modalOverlay = document.getElementById('modal-overlay');
  const modalDialog = document.getElementById('modal-dialog');
  const modalTitle = document.getElementById('modal-title');
  const mb = document.getElementById('modal-body');

  function openModal(title, html) {
    modalTitle.textContent = title;
    mb.innerHTML = html;
    modalOverlay.classList.remove('hidden');
    modalOverlay.classList.add('flex');
    paused = true;
  }

  function closeModal() {
    modalOverlay.classList.add('hidden');
    modalOverlay.classList.remove('flex');
    modalDialog?.classList.remove('max-w-5xl');
    modalDialog?.classList.add('max-w-2xl');
    paused = false;
  }

  document.getElementById('btn-close-modal')?.addEventListener('click', closeModal);

  function logCombat(msg) {
    const log = document.getElementById('combat-log');
    if (!log) return;
    const el = document.createElement('div');
    el.className = 'bg-slate-950/75 border border-white/15 px-2.5 py-1 rounded-lg text-amber-100';
    el.textContent = msg;
    log.prepend(el);
    while (log.children.length > 4) log.lastChild.remove();
    setTimeout(() => el.remove(), 4500);
  }

  function getItemSvgIcon(slot, rarity) {
    const color = rarity === 'legendary' ? '#f59e0b' : rarity === 'epic' ? '#a855f7' : rarity === 'rare' ? '#38bdf8' : '#64748b';
    const label = { weapon: '⚔', offhand: '🧪', helmet: '⛑', armor: '🛡', gloves: '🧤', boots: '🥾', cloak: '🧣', accessory: '💎' }[slot] || '📦';
    return `<div class="w-9 h-9 rounded-lg flex items-center justify-center text-lg" style="background:${color}33;border:1px solid ${color}">${label}</div>`;
  }

  function getCombatPowerScore() {
    const s = state.stats;
    const gearAtk = (state.inventory || []).filter((x) => x.equipped).reduce((a, b) => a + (b.atk || 0) + (b.def || 0) + (b.forge?.plus || 0) * 5, 0);
    const base = (s.str + s.int + s.agi + s.luk + s.wit + s.vit) * 2 + gearAtk + state.level * 10;
    const repBonus = 1 + getRepRank().buffPct / 100;
    return Math.round(base * repBonus);
  }

  function updateHud() {
    const clsObj = CLASSES.find((c) => c.id === state.cls) || CLASSES[0];
    document.getElementById('hud-lv').textContent = state.level;
    document.getElementById('hud-name').textContent = state.name;
    document.getElementById('hud-cls').textContent = clsObj.name;
    document.getElementById('hud-hp-text').textContent = `HP ${Math.round(state.hp)}/${Math.round(state.maxHp)}`;
    document.getElementById('hud-hp-bar').style.width = `${Math.max(0, Math.min(100, (state.hp / Math.max(1, state.maxHp)) * 100))}%`;
    document.getElementById('hud-gold').textContent = `${state.gold} G`;
    document.getElementById('hud-wave').textContent = `WAVE ${state.wave}`;
    document.getElementById('hud-rep').textContent = `REP ${state.reputation}`;
    document.getElementById('hud-pwr').textContent = `PWR ${getCombatPowerScore()}`;
    document.getElementById('hud-pot-cnt').textContent = (state.potions?.hp_s || 0) + (state.potions?.hp_m || 0) + (state.potions?.hp_l || 0);
  }

  // -------------------------------------------------------------------------
  // ITEM REQUIREMENTS
  // -------------------------------------------------------------------------
  function getItemRequirements(item) {
    if (!item) return { reqLv: 1, reqStats: {}, allowedClasses: null };
    const slotBaseLv = { weapon: 1, offhand: 1, helmet: 2, armor: 2, gloves: 3, boots: 3, cloak: 4, accessory: 5 };
    const tierBonusLv = { common: 0, uncommon: 2, rare: 4, epic: 7, legendary: 10 };
    const plusBonusLv = Math.max(0, (item.forge?.plus || 0) - 3);
    const reqLv = item.reqLv ?? ((slotBaseLv[item.slot] || 1) + (tierBonusLv[item.rarity] || 0) + plusBonusLv);

    const reqStats = Object.assign({}, item.reqStats || {});
    if (!Object.keys(reqStats).length) {
      const ownerCls = Array.isArray(item.allowedClasses) && item.allowedClasses.length === 1 ? item.allowedClasses[0] : state.cls;
      const statKey = CLASS_STAT_MAP[ownerCls] || 'str';
      const tierStat = { common: 6, uncommon: 12, rare: 18, epic: 26, legendary: 35 };
      reqStats[statKey] = (tierStat[item.rarity] || 8) + (item.forge?.plus || 0) * 2;
    }
    const allowedClasses = Array.isArray(item.allowedClasses) && item.allowedClasses.length ? item.allowedClasses : null;
    return { reqLv, reqStats, allowedClasses };
  }

  function evaluateItemEquipRequirements(item) {
    ensureCharacterStats();
    const { reqLv, reqStats, allowedClasses } = getItemRequirements(item);
    const missing = [];
    if (allowedClasses && !allowedClasses.includes(state.cls)) {
      missing.push(`อาชีพ ${allowedClasses.map((id) => CLASSES.find((c) => c.id === id)?.name || id).join('/')}`);
    }
    if ((state.level || 1) < reqLv) missing.push(`Lv.${reqLv}`);
    Object.entries(reqStats).forEach(([k, reqVal]) => {
      const cur = Number(state.stats?.[k] || 0);
      if (cur < reqVal) missing.push(`${k.toUpperCase()} ${reqVal} (มี ${cur})`);
    });
    return { ok: missing.length === 0, reqLv, reqStats, allowedClasses, missing };
  }

  function tryEquipItem(item) {
    const check = evaluateItemEquipRequirements(item);
    if (!check.ok) {
      logCombat(`ใส่ ${item.name} ไม่ได้: ขาด ${check.missing.join(', ')}`);
      return false;
    }
    (state.inventory || []).forEach((x) => { if (x.slot === item.slot) x.equipped = x.uid === item.uid; });
    persist();
    logCombat(`สวมใส่ ${item.name}`);
    return true;
  }

  function sanitizeEquippedItemsForCurrentBuild() {
    let changed = false;
    (state.inventory || []).forEach((it) => {
      if (!it.equipped) return;
      const check = evaluateItemEquipRequirements(it);
      if (!check.ok) {
        it.equipped = false;
        changed = true;
        logCombat(`ถอด ${it.name} ชั่วคราว: ${check.missing.join(', ')}`);
      }
    });
    if (changed) persist();
  }

  // -------------------------------------------------------------------------
  // SKILL TREE & REQUIREMENTS (LEVEL + STATS + BRANCH)
  // -------------------------------------------------------------------------
  function getBranchesForClass(clsId) {
    return CLASS_BRANCHES[clsId] || CLASS_BRANCHES.sword;
  }

  function getBranchName(clsId, branchId) {
    if (!branchId) return null;
    return getBranchesForClass(clsId).find((b) => b.id === branchId)?.name || branchId;
  }

  function buildClassSkillTree(clsId) {
    const clsObj = CLASSES.find((c) => c.id === clsId) || CLASSES[0];
    const branches = getBranchesForClass(clsId);
    const b0 = branches[0]?.id || null;
    const b1 = branches[1]?.id || b0;
    const p = clsObj.name;
    return [
      { id: `${clsId}_t0_a`, name: `${p} • ฟันเปิดทาง`, tier: 0, parent: null, maxLv: 5, type: 'aoe', mult: 1.6, cd: 3.0, reqLv: 1, reqBranch: null },
      { id: `${clsId}_t0_b`, name: `${p} • บัฟปลุกพลัง`, tier: 0, parent: `${clsId}_t0_a`, maxLv: 5, type: 'buff', mult: 1.0, cd: 8.0, reqLv: 1, reqBranch: null },
      { id: `${clsId}_t1_a`, name: `${p} • คมผ่าวง`, tier: 1, parent: null, maxLv: 5, type: 'aoe', mult: 2.5, cd: 4.2, reqLv: 3, reqBranch: null },
      { id: `${clsId}_t2_a`, name: `${p} • ระเบิดวงกว้าง`, tier: 2, parent: null, maxLv: 5, type: 'slam', mult: 3.8, cd: 7.0, reqLv: 7, reqBranch: b0 },
      { id: `${clsId}_t2_c`, name: `${p} • คลื่นกวาดล้าง`, tier: 2, parent: null, maxLv: 5, type: 'aoe', mult: 4.6, cd: 8.5, reqLv: 9, reqBranch: b1 },
      { id: `${clsId}_t3_a`, name: `${p} • พิพากษาสูงสุด`, tier: 3, parent: `${clsId}_t2_a`, maxLv: 5, type: 'slam', mult: 5.5, cd: 11.0, reqLv: 12, reqBranch: b0 },
      { id: `${clsId}_t3_b`, name: `${p} • ล้างกระดาน`, tier: 3, parent: `${clsId}_t2_c`, maxLv: 5, type: 'pillar', mult: 6.8, cd: 14.0, reqLv: 14, reqBranch: b1 }
    ];
  }

  function evaluateSkillRequirements(node, targetLv = null) {
    ensureCharacterStats();
    const mainStat = (CLASSES.find((c) => c.id === state.cls) || CLASSES[0]).mainStat || 'str';
    const tierReqLv = [1, 3, 7, 12][node.tier] ?? 1;
    const lvStep = Math.max(0, (targetLv ?? ((state.skillLevels?.[node.id] || 0) + 1)) - 1);
    const reqLv = Math.max(node.reqLv || 1, tierReqLv) + lvStep * 2;
    const reqBranch = node.reqBranch || (node.tier >= 2 ? getBranchesForClass(state.cls)[0]?.id : null);
    const statKey = node.type === 'buff' ? 'wit' : mainStat;
    const reqStatVal = 10 + (node.tier || 0) * 6 + lvStep * 3;

    const missing = [];
    if (state.level < reqLv) missing.push(`Lv.${reqLv}`);
    if (reqBranch && state.branchId !== reqBranch) missing.push(`สาย ${getBranchName(state.cls, reqBranch)}`);
    if ((state.stats[statKey] || 0) < reqStatVal) missing.push(`${statKey.toUpperCase()} ${reqStatVal} (มี ${state.stats[statKey] || 0})`);

    return { ok: missing.length === 0, reqLv, reqBranch, missing, summary: `Lv.${reqLv}${reqBranch ? ` • สาย ${getBranchName(state.cls, reqBranch)}` : ''} • ${statKey.toUpperCase()} ${reqStatVal}` };
  }

  function buildHotbarOnce() {
    const hb = document.getElementById('hotbar');
    if (!hb) return;
    const tree = buildClassSkillTree(state.cls);
    hb.innerHTML = '';
    tree.slice(0, 4).forEach((sk, idx) => {
      const lv = state.skillLevels[sk.id] || 0;
      const req = evaluateSkillRequirements(sk, Math.max(1, lv));
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `skill-btn ${!req.ok || lv <= 0 ? 'opacity-55 grayscale border-rose-500' : ''}`;
      btn.innerHTML = `<span class="text-[9px] text-amber-300">[${idx + 1}]</span><span>${sk.type.toUpperCase()}</span><span class="text-[9px]">Lv.${lv}</span>`;
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (lv <= 0) return logCombat(`ยังไม่ได้เรียนสกิล ${sk.name}`);
        const check = evaluateSkillRequirements(sk, lv);
        if (!check.ok) return logCombat(`ใช้ ${sk.name} ไม่ได้: ขาด ${check.missing.join(', ')}`);
        if ((cd[sk.id] || 0) > 0) return;
        cd[sk.id] = sk.cd;
        castSkillAoE(sk);
      });
      hb.appendChild(btn);
    });
  }

  function openSkillTreeModal() {
    const tree = buildClassSkillTree(state.cls);
    const branchLabel = getBranchName(state.cls, state.branchId) || 'ยังไม่เลือกสาย';
    const cards = tree.map((n) => {
      const lv = state.skillLevels[n.id] || 0;
      const req = evaluateSkillRequirements(n, lv + 1);
      return `
        <div class="p-2.5 rounded-xl bg-slate-800 border-2 ${req.ok ? 'border-sky-400' : 'locked-node border-rose-500'} flex items-center justify-between gap-2">
          <div>
            <div class="font-black text-sm text-amber-200">${n.name} <span class="text-xs text-sky-300">Lv.${lv}/${n.maxLv}</span></div>
            <div class="text-[11px] font-bold ${req.ok ? 'text-emerald-400' : 'text-rose-300'}">${req.summary}${req.ok ? '' : ` • ขาด: ${req.missing.join(', ')}`}</div>
          </div>
          <button type="button" data-up-skill="${n.id}" class="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 font-black text-xs text-slate-950" ${!req.ok || state.skillPoints <= 0 || lv >= n.maxLv ? 'disabled style="opacity:.4"' : ''}>+SP</button>
        </div>
      `;
    }).join('');

    openModal(`Skill Tree • SP คงเหลือ ${state.skillPoints}`, `
      <div class="space-y-2.5 text-left">
        <div class="flex items-center justify-between bg-slate-800/80 px-3 py-2 rounded-xl text-xs font-bold">
          <span>สายอาชีพปัจจุบัน: <strong class="text-amber-300">${branchLabel}</strong></span>
          <button type="button" id="btn-go-branch" class="px-2.5 py-1 rounded-lg bg-violet-600 font-black text-white">เลือกสายอาชีพ</button>
        </div>
        <div class="grid grid-cols-1 gap-2">${cards}</div>
      </div>
    `);

    mb.querySelector('#btn-go-branch')?.addEventListener('click', openClassBranchModal);
    mb.querySelectorAll('[data-up-skill]').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.upSkill;
        const node = tree.find((x) => x.id === id);
        if (!node || state.skillPoints <= 0) return;
        const cur = state.skillLevels[id] || 0;
        const check = evaluateSkillRequirements(node, cur + 1);
        if (!check.ok) return logCombat(`อัป ${node.name} ไม่ได้: ขาด ${check.missing.join(', ')}`);
        state.skillLevels[id] = cur + 1;
        state.skillPoints -= 1;
        persist();
        buildHotbarOnce();
        openSkillTreeModal();
      };
    });
  }

  function openClassBranchModal() {
    const branches = getBranchesForClass(state.cls);
    const clsBtns = CLASSES.map((c) => `
      <button type="button" data-pick-cls="${c.id}" class="px-3 py-2 rounded-xl font-black text-xs border-2 ${state.cls === c.id ? 'bg-amber-400 text-slate-950 border-white' : 'bg-slate-800 text-white border-slate-600'}">${c.name}</button>
    `).join('');
    const brBtns = branches.map((b) => `
      <button type="button" data-pick-br="${b.id}" class="px-3 py-2 rounded-xl font-black text-xs border-2 ${state.branchId === b.id ? 'bg-emerald-500 text-slate-950 border-white' : 'bg-slate-800 text-white border-slate-600'}">${b.name}</button>
    `).join('');

    openModal('เลือกอาชีพ & สายอาชีพ (Branch)', `
      <div class="space-y-4">
        <div>
          <div class="text-xs font-bold text-amber-300 mb-2">1. อาชีพหลัก</div>
          <div class="flex flex-wrap gap-2">${clsBtns}</div>
        </div>
        <div>
          <div class="text-xs font-bold text-emerald-300 mb-2">2. สายอาชีพ (สำหรับสกิลขั้น II–III)</div>
          <div class="flex flex-wrap gap-2">${brBtns}</div>
        </div>
      </div>
    `);

    mb.querySelectorAll('[data-pick-cls]').forEach((b) => {
      b.onclick = () => {
        state.cls = b.dataset.pickCls;
        state.branchId = null;
        sanitizeEquippedItemsForCurrentBuild();
        persist();
        buildHotbarOnce();
        openClassBranchModal();
      };
    });
    mb.querySelectorAll('[data-pick-br]').forEach((b) => {
      b.onclick = () => {
        state.branchId = b.dataset.pickBr;
        persist();
        buildHotbarOnce();
        openClassBranchModal();
      };
    });
  }

  // -------------------------------------------------------------------------
  // CHARACTER INFO + ITEM BANK DUO MODAL (KEY: C)
  // -------------------------------------------------------------------------
  function buildUnifiedBankEntries() {
    ensureForgeState();
    const entries = [];
    (state.inventory || []).forEach((it) => {
      entries.push({ id: it.uid, kind: 'equip', slot: it.slot, rarity: it.rarity || 'common', name: `${it.name}${it.forge?.plus ? ` +${it.forge.plus}` : ''}`, qty: 1, equipped: Boolean(it.equipped), itemRef: it });
    });
    Object.entries(state.stones || {}).forEach(([k, qty]) => {
      if (qty > 0) entries.push({ id: `stone_${k}`, kind: 'consumable', slot: 'accessory', rarity: k === 'safe_scroll' ? 'epic' : 'rare', name: FORGE_STONES[k]?.name || k, qty, stoneKey: k });
    });
    const hpLabels = { hp_s: 'ยา HP เล็ก', hp_m: 'ยา HP กลาง', hp_l: 'ยา HP ใหญ่' };
    Object.entries(state.potions || {}).forEach(([k, qty]) => {
      if (qty > 0) entries.push({ id: `pot_${k}`, kind: 'consumable', slot: 'offhand', rarity: k === 'hp_l' ? 'legendary' : 'rare', name: hpLabels[k] || k, qty, potionKey: k });
    });
    const filtered = bankCategory === 'all' ? entries : entries.filter((e) => e.kind === bankCategory);
    if (bankSortByRarity) {
      const order = { legendary: 5, epic: 4, rare: 3, uncommon: 2, common: 1 };
      filtered.sort((a, b) => (order[b.rarity] || 0) - (order[a.rarity] || 0));
    }
    return filtered;
  }

  function openCharacterAndBankModal() {
    ensureCharacterStats();
    const clsObj = CLASSES.find((c) => c.id === state.cls) || CLASSES[0];
    const allEntries = buildUnifiedBankEntries();
    const perPage = 36;
    const totalPages = Math.max(1, Math.ceil(allEntries.length / perPage));
    bankPage = Math.min(bankPage, totalPages);
    const pageItems = allEntries.slice((bankPage - 1) * perPage, bankPage * perPage);

    const cellsHtml = Array.from({ length: perPage }, (_, idx) => {
      const e = pageItems[idx];
      if (!e) return `<div class="bank-cell opacity-45"></div>`;
      const tierCls = e.rarity === 'legendary' ? 'tier-legendary' : (e.rarity === 'epic' || e.rarity === 'rare') ? 'tier-epic' : '';
      const eqCheck = e.kind === 'equip' && e.itemRef ? evaluateItemEquipRequirements(e.itemRef) : { ok: true };
      return `
        <button type="button" data-bank-id="${e.id}" class="bank-cell ${tierCls} ${e.equipped ? 'equipped-mark' : ''} ${!eqCheck.ok ? 'opacity-60 border-rose-500' : ''}" title="${e.name}">
          ${getItemSvgIcon(e.slot, e.rarity)}
          <span class="bank-qty">${e.qty}</span>
        </button>
      `;
    }).join('');

    const statRowsHtml = STAT_ORDER.map((k) => `
      <div class="seal-stat-row">
        <span class="uppercase">${k}</span><span class="seal-pipe">|</span><span class="font-black">${state.stats[k] ?? 0}</span>
        <button type="button" class="seal-btn-plus" data-stat-plus="${k}" ${state.statPoints <= 0 ? 'disabled style="opacity:.45"' : ''}>+</button>
        <button type="button" class="seal-btn-edit" data-stat-edit="${k}">EDIT</button>
      </div>
    `).join('');

    const bankHtml = bankHiddenInDuo ? '' : `
      <div class="seal-box space-y-2 flex flex-col justify-between">
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <div class="seal-ribbon">ITEM BANK</div>
            <span class="text-[11px] font-black text-[#5c4332]">${allEntries.length} รายการ</span>
          </div>
          <div class="flex gap-1.5">
            <button type="button" data-bcat="equip" class="bank-cat-tab ${bankCategory === 'equip' ? 'active' : ''}">⚔ อุปกรณ์</button>
            <button type="button" data-bcat="all" class="bank-cat-tab ${bankCategory === 'all' ? 'active' : ''}">🎒 ทั้งหมด</button>
            <button type="button" data-bcat="consumable" class="bank-cat-tab ${bankCategory === 'consumable' ? 'active' : ''}">🧪 ยา/หิน</button>
          </div>
          <div class="bank-grid">${cellsHtml}</div>
        </div>
        <div class="flex items-center justify-between pt-1">
          <button type="button" id="btn-bank-sort" class="px-3 py-1 rounded-xl bg-amber-400 border-2 border-[#7c2d12] font-black text-[11px]">${bankSortByRarity ? 'เรียง: แรร์' : 'แยกประเภท'}</button>
          <div class="flex items-center gap-2 font-black text-sm">
            <button type="button" id="btn-bank-prev" class="px-2 rounded bg-[#d8c3ab]">‹</button>
            <span>${bankPage}/${totalPages}</span>
            <button type="button" id="btn-bank-next" class="px-2 rounded bg-[#d8c3ab]">›</button>
          </div>
          <button type="button" id="btn-bank-hide" class="px-2.5 py-1 rounded-xl bg-rose-100 border border-rose-500 text-rose-700 font-black text-[11px]">✕ ซ่อน</button>
        </div>
      </div>
    `;

    modalDialog?.classList.remove('max-w-2xl');
    modalDialog?.classList.add('max-w-5xl');

    openModal('สเตตัส & คลังไอเทม (C)', `
      <div class="duo-sheet p-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div class="${bankHiddenInDuo ? 'lg:col-span-12' : 'lg:col-span-6'} seal-box space-y-2">
          <div class="flex items-center justify-between">
            <div class="seal-ribbon">STATUS • ${clsObj.name}</div>
            <div class="seal-point-bar py-1 px-3 text-xs">Point ${state.statPoints}</div>
          </div>
          <div class="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
            <div class="seal-info-row"><span>Lv</span><span class="seal-pipe">|</span><span>${state.level}</span></div>
            <div class="seal-info-row"><span>PWR</span><span class="seal-pipe">|</span><span class="text-blue-700 font-black">${getCombatPowerScore()}</span></div>
            <div class="seal-info-row"><span>REP</span><span class="seal-pipe">|</span><span class="text-amber-700 font-black">${state.reputation}</span></div>
          </div>
          <div class="space-y-1">${statRowsHtml}</div>
          <div class="flex items-center justify-between pt-1">
            <button type="button" id="btn-duo-toggle" class="seal-btn-pill">${bankHiddenInDuo ? 'เปิด Item Bank' : 'หน้าตีบวก'}</button>
            <button type="button" id="btn-duo-done" class="seal-btn-green">เสร็จสิ้น</button>
          </div>
        </div>
        ${bankHtml}
      </div>
    `);

    mb.querySelector('#btn-duo-done')?.addEventListener('click', closeModal);
    mb.querySelector('#btn-duo-toggle')?.addEventListener('click', () => {
      if (bankHiddenInDuo) { bankHiddenInDuo = false; openCharacterAndBankModal(); }
      else { closeModal(); openForgeModal(); }
    });
    mb.querySelector('#btn-bank-hide')?.addEventListener('click', () => { bankHiddenInDuo = true; openCharacterAndBankModal(); });
    mb.querySelector('#btn-bank-sort')?.addEventListener('click', () => { bankSortByRarity = !bankSortByRarity; openCharacterAndBankModal(); });
    mb.querySelector('#btn-bank-prev')?.addEventListener('click', () => { bankPage = Math.max(1, bankPage - 1); openCharacterAndBankModal(); });
    mb.querySelector('#btn-bank-next')?.addEventListener('click', () => { bankPage = Math.min(totalPages, bankPage + 1); openCharacterAndBankModal(); });
    mb.querySelectorAll('[data-bcat]').forEach((b) => { b.onclick = () => { bankCategory = b.dataset.bcat; bankPage = 1; openCharacterAndBankModal(); }; });
    mb.querySelectorAll('[data-stat-plus]').forEach((b) => {
      b.onclick = () => {
        if (state.statPoints <= 0) return;
        state.stats[b.dataset.statPlus] += 1;
        state.statPoints -= 1;
        persist();
        openCharacterAndBankModal();
      };
    });
    mb.querySelectorAll('[data-stat-edit]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.statEdit;
        const inp = window.prompt(`ตั้งค่า ${STAT_NAMES_FULL[k]} (คงเหลือ: ${state.statPoints})`, String(state.stats[k]));
        if (inp === null) return;
        const val = Math.max(1, Math.min(999, parseInt(inp, 10) || 1));
        const diff = val - state.stats[k];
        if (diff > state.statPoints) return logCombat('แต้มสเตตัสไม่พอ');
        state.stats[k] = val;
        state.statPoints -= diff;
        persist();
        openCharacterAndBankModal();
      };
    });
    mb.querySelectorAll('[data-bank-id]').forEach((btn) => {
      btn.onclick = () => {
        const e = allEntries.find((x) => x.id === btn.dataset.bankId);
        if (!e) return;
        if (e.kind === 'equip' && e.itemRef) { tryEquipItem(e.itemRef); openCharacterAndBankModal(); }
        else if (e.potionKey) {
          const heal = e.potionKey === 'hp_l' ? 240 : e.potionKey === 'hp_m' ? 120 : 60;
          state.potions[e.potionKey] = Math.max(0, state.potions[e.potionKey] - 1);
          state.hp = Math.min(state.maxHp, state.hp + heal);
          persist();
          logCombat(`ใช้ ${e.name} +${heal} HP`);
          openCharacterAndBankModal();
        }
      };
    });
  }

  function openForgeModal() {
    const eq = (state.inventory || []).filter((x) => x.slot === 'weapon');
    const rows = eq.map((w) => `
      <div class="p-2.5 rounded-xl bg-slate-800 border border-amber-400/40 flex items-center justify-between">
        <div class="text-sm font-black">${w.name} <span class="text-amber-300">+${w.forge?.plus || 0}</span></div>
        <button type="button" data-forge-uid="${w.uid}" class="px-3 py-1 rounded-lg bg-orange-500 font-black text-xs text-slate-950">ตีบวก</button>
      </div>
    `).join('');
    openModal('ตีบวกอุปกรณ์', `<div class="space-y-2">${rows}</div>`);
    mb.querySelectorAll('[data-forge-uid]').forEach((b) => {
      b.onclick = () => {
        const w = state.inventory.find((x) => x.uid === b.dataset.forgeUid);
        if (!w || (state.stones.refine_low || 0) <= 0) return logCombat('หินตีบวกไม่พอ');
        state.stones.refine_low -= 1;
        w.forge = w.forge || { plus: 0, element: 'none' };
        w.forge.plus += 1;
        logCombat(`ตีบวก ${w.name} สำเร็จ -> +${w.forge.plus}`);
        sanitizeEquippedItemsForCurrentBuild();
        persist();
        openForgeModal();
      };
    });
  }

  // -------------------------------------------------------------------------
  // NPC "น้าหรั่ง" & REPUTATION QUEST
  // -------------------------------------------------------------------------
  function onMonsterDefeatedForReputation(enemy) {
    ensureReputationState();
    const q = state.repQuest;
    if (!q || !q.accepted || q.completed) return;
    const isBoss = Boolean(enemy?.isBoss);
    const matched = q.match === 'any' || (q.match === 'boss' && isBoss) || (q.match === 'normal' && !isBoss);
    if (!matched) return;
    q.kills = Math.min(q.required, q.kills + 1);
    if (q.kills >= q.required) {
      q.completed = true;
      logCombat(`เควสน้าหรั่งสำเร็จ! กลับไปส่งในเมืองรับ +${q.rewardRep} ชื่อเสียง`);
    }
    persist();
  }

  function openUncleRangModal() {
    ensureReputationState();
    const q = state.repQuest;
    const rank = getRepRank();
    const pct = Math.min(100, Math.round((q.kills / Math.max(1, q.required)) * 100));
    openModal('น้าหรั่ง • เควสชื่อเสียงเมือง', `
      <div class="space-y-3 text-left text-slate-900">
        <div class="p-3 rounded-xl bg-amber-50 border-2 border-amber-500 flex items-center justify-between">
          <div>
            <div class="text-xs font-bold text-amber-800">ระดับชื่อเสียง</div>
            <div class="text-base font-black">${rank.title}</div>
          </div>
          <div class="text-right">
            <div class="text-lg font-black text-amber-700">${state.reputation} REP</div>
            <div class="text-[11px] font-bold text-emerald-700">โบนัสพลัง +${rank.buffPct}%</div>
          </div>
        </div>
        <div class="p-3 rounded-xl bg-slate-100 border border-slate-300 space-y-2">
          <div class="flex items-center justify-between font-black text-sm">
            <span>${q.title}</span>
            <span class="text-amber-700">+${q.rewardRep} REP • +${q.rewardGold}G</span>
          </div>
          <div class="w-full h-3 rounded-full bg-slate-300 overflow-hidden"><div class="h-full bg-emerald-500" style="width:${pct}%"></div></div>
          <div class="text-xs font-bold text-slate-600">ความคืบหน้า: ${q.kills} / ${q.required}</div>
        </div>
        <div class="flex gap-2 justify-end">
          ${!q.accepted ? `<button type="button" id="btn-rep-accept" class="px-4 py-2 rounded-xl bg-emerald-600 text-white font-black">รับเควส</button>` : ''}
          ${q.completed ? `<button type="button" id="btn-rep-claim" class="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-black">ส่งเควส</button>` : ''}
          <button type="button" id="btn-rep-reroll" class="px-3 py-2 rounded-xl bg-slate-200 font-bold text-xs">เปลี่ยนเควส</button>
        </div>
      </div>
    `);
    mb.querySelector('#btn-rep-accept')?.addEventListener('click', () => { q.accepted = true; persist(); openUncleRangModal(); });
    mb.querySelector('#btn-rep-claim')?.addEventListener('click', () => {
      state.reputation += q.rewardRep;
      state.gold += q.rewardGold;
      state.statPoints += 1;
      state.repQuest = createNextRepQuest(state.wave);
      persist();
      logCombat(`ส่งเควสน้าหรั่งสำเร็จ! ได้ +${q.rewardRep} REP`);
      openUncleRangModal();
    });
    mb.querySelector('#btn-rep-reroll')?.addEventListener('click', () => { state.repQuest = createNextRepQuest(state.wave + 1); persist(); openUncleRangModal(); });
  }

  // -------------------------------------------------------------------------
  // 3D WORLD (THREE.JS)
  // -------------------------------------------------------------------------
  const container = document.getElementById('game-container');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0f172a);
  scene.fog = new THREE.Fog(0x0f172a, 24, 65);

  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 120);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffffff, 0.75));
  const dirLight = new THREE.DirectionalLight(0xfff1d6, 0.9);
  dirLight.position.set(12, 22, 10);
  scene.add(dirLight);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(30, 48),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 })
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // Player Mesh
  const player = new THREE.Group();
  const pBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.9, 6, 12), new THREE.MeshStandardMaterial({ color: 0x38bdf8 }));
  pBody.position.y = 0.9;
  player.add(pBody);
  scene.add(player);

  // NPC น้าหรั่ง
  const npcUncleRang = new THREE.Group();
  const nBody = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 1.5, 10), new THREE.MeshStandardMaterial({ color: 0x8b5a2b }));
  nBody.position.y = 0.75;
  const nHead = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 12), new THREE.MeshStandardMaterial({ color: 0xf1c27d }));
  nHead.position.y = 1.8;
  const nHat = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.45, 12), new THREE.MeshStandardMaterial({ color: 0xd97706 }));
  nHat.position.y = 2.25;
  npcUncleRang.add(nBody, nHead, nHat);
  npcUncleRang.position.set(-7, 0, -7);
  scene.add(npcUncleRang);

  // Enemies
  const enemies = [];
  function spawnWave(w) {
    const count = 4 + Math.min(8, w);
    const isBossWave = w % 5 === 0;
    for (let i = 0; i < count; i++) {
      const isBoss = isBossWave && i === 0;
      const mat = new THREE.MeshStandardMaterial({ color: isBoss ? 0xef4444 : 0x22c55e });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(isBoss ? 1.8 : 0.9, isBoss ? 1.8 : 0.9, isBoss ? 1.8 : 0.9), mat);
      const ang = (Math.PI * 2 * i) / count;
      mesh.position.set(Math.cos(ang) * 14, isBoss ? 0.9 : 0.45, Math.sin(ang) * 14);
      scene.add(mesh);
      enemies.push({ mesh, hp: isBoss ? 160 + w * 40 : 45 + w * 12, isBoss });
    }
    logCombat(`WAVE ${w} เริ่มแล้ว!`);
  }

  function dealDamageToEnemy(e, dmg) {
    e.hp -= dmg;
    if (e.hp <= 0) {
      scene.remove(e.mesh);
      const idx = enemies.indexOf(e);
      if (idx >= 0) enemies.splice(idx, 1);
      state.gold += e.isBoss ? 80 : 18;
      state.exp += e.isBoss ? 65 : 20;
      if (state.exp >= state.level * 60) {
        state.exp = 0;
        state.level += 1;
        state.statPoints += 4;
        state.skillPoints += 1;
        state.maxHp += 25;
        state.hp = state.maxHp;
        logCombat(`LEVEL UP! Lv.${state.level} (+4 Stat, +1 SP)`);
      }
      onMonsterDefeatedForReputation(e);
      persist();
      if (enemies.length === 0) {
        state.wave += 1;
        spawnWave(state.wave);
      }
    }
  }

  function castBasicAttack() {
    const dmg = Math.max(12, Math.round(getCombatPowerScore() * 0.45));
    enemies.slice().forEach((e) => {
      if (e.mesh.position.distanceTo(player.position) <= 4.2) dealDamageToEnemy(e, dmg);
    });
  }

  function castSkillAoE(sk) {
    const dmg = Math.round(getCombatPowerScore() * sk.mult * 0.65);
    let hits = 0;
    enemies.slice().forEach((e) => {
      if (e.mesh.position.distanceTo(player.position) <= 8.5) {
        dealDamageToEnemy(e, dmg);
        hits++;
      }
    });
    logCombat(`ใช้สกิล ${sk.name} (โดน ${hits} ตัว)`);
  }

  // Controls
  const keys = {};
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'KeyC') { bankHiddenInDuo = false; openCharacterAndBankModal(); }
    if (e.code === 'KeyK') openSkillTreeModal();
    if (e.code === 'KeyF' && player.position.distanceTo(npcUncleRang.position) <= 5.5) openUncleRangModal();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  document.getElementById('btn-char-info')?.addEventListener('click', () => { bankHiddenInDuo = false; openCharacterAndBankModal(); });
  document.getElementById('btn-skill-tree')?.addEventListener('click', openSkillTreeModal);
  document.getElementById('btn-class-branch')?.addEventListener('click', openClassBranchModal);
  document.getElementById('btn-forge')?.addEventListener('click', openForgeModal);
  document.getElementById('btn-talk-uncle-rang')?.addEventListener('click', openUncleRangModal);
  document.getElementById('btn-attack')?.addEventListener('click', castBasicAttack);
  document.getElementById('btn-potion')?.addEventListener('click', () => {
    if ((state.potions.hp_s || 0) <= 0) return logCombat('ยา HP หมด');
    state.potions.hp_s -= 1;
    state.hp = Math.min(state.maxHp, state.hp + 70);
    persist();
    logCombat('ดื่มยา HP +70');
  });

  // Main Loop
  let last = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (started && !paused) {
      let mx = 0, mz = 0;
      if (keys.KeyW || keys.ArrowUp) mz -= 1;
      if (keys.KeyS || keys.ArrowDown) mz += 1;
      if (keys.KeyA || keys.ArrowLeft) mx -= 1;
      if (keys.KeyD || keys.ArrowRight) mx += 1;
      if (mx || mz) {
        const len = Math.hypot(mx, mz);
        player.position.x += (mx / len) * 9 * dt;
        player.position.z += (mz / len) * 9 * dt;
      }

      enemies.forEach((e) => {
        const dir = new THREE.Vector3().subVectors(player.position, e.mesh.position);
        dir.y = 0;
        const d = dir.length();
        if (d > 1.3) {
          dir.normalize();
          e.mesh.position.addScaledVector(dir, (e.isBoss ? 2.2 : 2.8) * dt);
        }
      });

      Object.keys(cd).forEach((k) => { if (cd[k] > 0) cd[k] = Math.max(0, cd[k] - dt); });

      const nearNpc = player.position.distanceTo(npcUncleRang.position) <= 5.5;
      const talkBtn = document.getElementById('btn-talk-uncle-rang');
      if (talkBtn) {
        talkBtn.classList.toggle('hidden', !nearNpc);
        const q = state.repQuest;
        talkBtn.textContent = q.completed ? 'ส่งเควสน้าหรั่ง (?)' : q.accepted ? `น้าหรั่ง (${q.kills}/${q.required})` : 'คุยกับน้าหรั่ง (!)';
      }
    }

    camera.position.set(player.position.x, 12, player.position.z + 14);
    camera.lookAt(player.position.x, 0.8, player.position.z);
    renderer.render(scene, camera);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Boot
  sanitizeEquippedItemsForCurrentBuild();
  updateHud();
  buildHotbarOnce();
  spawnWave(state.wave);
  requestAnimationFrame(animate);
})();
