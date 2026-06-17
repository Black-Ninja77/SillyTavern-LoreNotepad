/**
 * Lore Notepad — SillyTavern Extension
 * Floating, resizable window live-linked to one lorebook entry.
 * Toggle with /lnote  |  /lnote on  |  /lnote off
 */

(async function () {
    'use strict';

    // ─── Import ST modules ────────────────────────────────────────────────────
    let loadWorldInfo, saveWorldInfo, world_names;
    try {
        const wi = await import('/scripts/world-info.js');
        loadWorldInfo = wi.loadWorldInfo;
        saveWorldInfo = wi.saveWorldInfo;
        world_names = wi.world_names;
    } catch (e) {
        console.error('[LoreNotepad] Could not import world-info.js:', e);
    }

    let SlashCommandParser, SlashCommand, ARGUMENT_TYPE, SlashCommandArgument;
    try {
        const scp = await import('/scripts/slash-commands/SlashCommandParser.js');
        const sc = await import('/scripts/slash-commands/SlashCommand.js');
        const scAt = await import('/scripts/slash-commands/SlashCommandArgument.js');
        SlashCommandParser = scp.SlashCommandParser;
        SlashCommand = sc.SlashCommand;
        ARGUMENT_TYPE = scAt.ARGUMENT_TYPE;
        SlashCommandArgument = scAt.SlashCommandArgument;
    } catch (e) {
        console.error('[LoreNotepad] Could not import slash-command modules:', e);
    }

    // ─── State ────────────────────────────────────────────────────────────────
    const EXT = 'lore-notepad';
    const state = {
        visible: false,
        worldName: '',
        entryUid: null,
        worldData: null, // CACHE: Stores the loaded lorebook to prevent desyncs
        saveTimer: null,
        isDragging: false,
        isResizing: false,
        dragOffsetX: 0,
        dragOffsetY: 0,
    };

    // ─── DOM helper ───────────────────────────────────────────────────────────
    function el(id) { return document.getElementById(id); }

    // ─── Build panel ──────────────────────────────────────────────────────────
    function buildPanel() {
        if (el('ln-panel')) return;

        const panel = document.createElement('div');
        panel.id = 'ln-panel';
        panel.innerHTML = `
            <div id="ln-titlebar">
                <span id="ln-title">Lore Notepad</span>
                <div id="ln-title-buttons">
                    <button id="ln-save-btn" title="Save now">💾</button>
                    <button id="ln-close-btn" title="Close">✕</button>
                </div>
            </div>
            <div id="ln-config">
                <label for="ln-book-select">Lorebook</label>
                <select id="ln-book-select"><option value="">— pick a lorebook —</option></select>
                <label for="ln-entry-select">Entry</label>
                <select id="ln-entry-select" disabled><option value="">— pick a lorebook first —</option></select>
            </div>
            <div id="ln-editor-wrap">
                <textarea id="ln-editor" spellcheck="true" placeholder="Select a lorebook and entry above…"></textarea>
            </div>
            <div id="ln-status"></div>
            <div id="ln-resize-handle"></div>
        `;
        document.body.appendChild(panel);

        const saved = loadPanelState();
        if (saved) {
            if (saved.left) panel.style.left = saved.left;
            if (saved.top) panel.style.top = saved.top;
            if (saved.width) panel.style.width = saved.width;
            if (saved.height) panel.style.height = saved.height;
        }

        el('ln-close-btn').addEventListener('click', hidePanel);
        el('ln-save-btn').addEventListener('click', () => saveEntry(true));
        el('ln-editor').addEventListener('input', onEditorInput);
        el('ln-book-select').addEventListener('change', onBookChange);
        el('ln-entry-select').addEventListener('change', onEntryChange);

        attachDrag(panel, el('ln-titlebar'));
        attachResize(panel, el('ln-resize-handle'));
    }

    // ─── World-info helpers ───────────────────────────────────────────────────
    function getWorldNames() {
        if (Array.isArray(world_names)) return [...world_names];
        return [];
    }

    async function getWorldData(name) {
        if (!loadWorldInfo) return null;
        try { return await loadWorldInfo(name); }
        catch (e) { console.error('[LoreNotepad] loadWorldInfo:', e); return null; }
    }

    async function putWorldData(name, data) {
        if (!saveWorldInfo) return false;
        try { await saveWorldInfo(name, data); return true; }
        catch (e) { console.error('[LoreNotepad] saveWorldInfo:', e); return false; }
    }

    // ─── Populate dropdowns ───────────────────────────────────────────────────
    async function populateBooks() {
        const sel = el('ln-book-select');
        if (!sel) return;
        const names = getWorldNames();
        sel.innerHTML = '<option value="">— pick a lorebook —</option>';
        if (!names.length) {
            sel.innerHTML = '<option value="">— no lorebooks found —</option>';
            setStatus('⚠ No lorebooks found. Create one in ST first.');
            return;
        }
        names.forEach(n => {
            const opt = document.createElement('option');
            opt.value = n;
            opt.textContent = n;
            if (n === state.worldName) opt.selected = true;
            sel.appendChild(opt);
        });
        if (state.worldName) await populateEntries(state.worldName);
    }

    async function populateEntries(worldName) {
        const sel = el('ln-entry-select');
        if (!sel) return;
        sel.innerHTML = '<option value="">— loading… —</option>';
        sel.disabled = true;

        const world = await getWorldData(worldName);
        if (!world || !world.entries) {
            sel.innerHTML = '<option value="">— no entries found —</option>';
            setStatus('⚠ Could not load entries.');
            return;
        }

        state.worldData = world; // Cache the data here

        const entries = Object.values(world.entries);
        if (!entries.length) {
            sel.innerHTML = '<option value="">— lorebook is empty —</option>';
            return;
        }
        sel.innerHTML = '<option value="">— pick an entry —</option>';
        entries.forEach(e => {
            const opt = document.createElement('option');
            opt.value = e.uid;
            const keys = Array.isArray(e.key) ? e.key : [];
            opt.textContent = e.comment || keys[0] || `Entry #${e.uid}`;
            if (e.uid === state.entryUid) opt.selected = true;
            sel.appendChild(opt);
        });
        sel.disabled = false;
        if (state.entryUid !== null) await loadEntryContent(worldName, state.entryUid);
    }

    // ─── Change handlers ──────────────────────────────────────────────────────
    async function onBookChange() {
        state.worldName = el('ln-book-select').value;
        state.entryUid = null;
        state.worldData = null; // Clear the cache when changing books

        el('ln-editor').value = '';
        el('ln-editor').disabled = true;
        el('ln-title').textContent = 'Lore Notepad';
        setStatus('');
        savePanelState();

        if (state.worldName) {
            await populateEntries(state.worldName);
        } else {
            const esel = el('ln-entry-select');
            esel.innerHTML = '<option value="">— pick a lorebook first —</option>';
            esel.disabled = true;
        }
    }

    async function onEntryChange() {
        const uid = parseInt(el('ln-entry-select').value, 10);
        if (isNaN(uid)) {
            state.entryUid = null;
            el('ln-editor').value = '';
            el('ln-editor').disabled = true;
            return;
        }
        state.entryUid = uid;
        savePanelState();
        await loadEntryContent(state.worldName, uid);
    }

    async function loadEntryContent(worldName, uid) {
        // Use the cache if it exists, otherwise fetch it
        if (!state.worldData) {
            state.worldData = await getWorldData(worldName);
        }
        const world = state.worldData;

        if (!world) { setStatus('⚠ Could not load lorebook.'); return; }
        const entry = Object.values(world.entries).find(e => e.uid === uid);
        if (!entry) { setStatus('⚠ Entry not found.'); return; }

        el('ln-editor').value = entry.content ?? '';
        el('ln-editor').disabled = false;
        const keys = Array.isArray(entry.key) ? entry.key : [];
        el('ln-title').textContent = `📖 ${entry.comment || keys[0] || `Entry #${uid}`}`;
        setStatus('Loaded — edits auto-save.');
    }

    // ─── Edit & save ──────────────────────────────────────────────────────────
    function onEditorInput() {
        setStatus('Unsaved…');
        clearTimeout(state.saveTimer);
        state.saveTimer = setTimeout(() => saveEntry(false), 1500);
    }

    async function saveEntry(manual) {
        clearTimeout(state.saveTimer);
        if (!state.worldName || state.entryUid === null) return;

        const newContent = el('ln-editor').value;

        // Use the CACHED world data instead of reloading from the server
        const world = state.worldData;
        if (!world) { setStatus('⚠ Save failed. No loaded data.'); return; }

        const key = Object.keys(world.entries).find(k => world.entries[k].uid === state.entryUid);
        if (key === undefined) { setStatus('⚠ Entry not found.'); return; }

        // Mutate the cache locally
        world.entries[key].content = newContent;

        // Push the mutated cache directly to SillyTavern
        const ok = await putWorldData(state.worldName, world);

        setStatus(ok ? (manual ? '✓ Saved!' : '✓ Auto-saved.') : '⚠ Save failed.');
        if (ok && manual) setTimeout(() => setStatus('Loaded — edits auto-save.'), 2000);
    }

    // ─── Show / hide / toggle ─────────────────────────────────────────────────
    function showPanel() {
        buildPanel();
        el('ln-panel').style.display = 'flex';
        state.visible = true;
        populateBooks();
    }

    function hidePanel() {
        const p = el('ln-panel');
        if (p) p.style.display = 'none';
        state.visible = false;
    }

    function togglePanel() {
        state.visible ? hidePanel() : showPanel();
    }

    // ─── Status bar ───────────────────────────────────────────────────────────
    function setStatus(msg) {
        const s = el('ln-status');
        if (s) s.textContent = msg;
    }

    // ─── Drag ─────────────────────────────────────────────────────────────────
    function attachDrag(panel, handle) {
        handle.addEventListener('mousedown', e => {
            if (e.target.tagName === 'BUTTON') return;
            state.isDragging = true;
            const r = panel.getBoundingClientRect();
            state.dragOffsetX = e.clientX - r.left;
            state.dragOffsetY = e.clientY - r.top;
            e.preventDefault();
        });
        document.addEventListener('mousemove', e => {
            if (!state.isDragging) return;
            panel.style.left = Math.max(0, e.clientX - state.dragOffsetX) + 'px';
            panel.style.top = Math.max(0, e.clientY - state.dragOffsetY) + 'px';
        });
        document.addEventListener('mouseup', () => {
            if (state.isDragging) { state.isDragging = false; savePanelState(); }
        });
    }

    // ─── Resize ───────────────────────────────────────────────────────────────
    function attachResize(panel, handle) {
        let sx, sy, sw, sh;
        handle.addEventListener('mousedown', e => {
            state.isResizing = true;
            sx = e.clientX; sy = e.clientY;
            sw = panel.offsetWidth; sh = panel.offsetHeight;
            e.preventDefault(); e.stopPropagation();
        });
        document.addEventListener('mousemove', e => {
            if (!state.isResizing) return;
            panel.style.width = Math.max(280, sw + (e.clientX - sx)) + 'px';
            panel.style.height = Math.max(220, sh + (e.clientY - sy)) + 'px';
        });
        document.addEventListener('mouseup', () => {
            if (state.isResizing) { state.isResizing = false; savePanelState(); }
        });
    }

    // ─── Persist panel state ──────────────────────────────────────────────────
    function savePanelState() {
        const p = el('ln-panel');
        if (!p) return;
        localStorage.setItem(EXT + '-panel', JSON.stringify({
            left: p.style.left, top: p.style.top,
            width: p.style.width, height: p.style.height,
            worldName: state.worldName, entryUid: state.entryUid,
        }));
    }

    function loadPanelState() {
        try {
            const raw = localStorage.getItem(EXT + '-panel');
            if (!raw) return null;
            const s = JSON.parse(raw);
            if (s.worldName) state.worldName = s.worldName;
            if (s.entryUid != null) state.entryUid = s.entryUid;
            return s;
        } catch { return null; }
    }

    // ─── Register slash command ───────────────────────────────────────────────
    function registerSlashCommand() {
        if (!SlashCommandParser || !SlashCommand) {
            console.warn('[LoreNotepad] SlashCommandParser not available — /lnote will not work.');
            return;
        }
        try {
            SlashCommandParser.addCommandObject(SlashCommand.fromProps({
                name: 'lnote',
                helpString: 'Toggle the Lore Notepad floating window. Use "on" or "off" to force.',
                unnamedArgumentList: SlashCommandArgument ? [
                    SlashCommandArgument.fromProps({
                        description: '"on" | "off" (optional)',
                        typeList: [ARGUMENT_TYPE?.STRING ?? 'string'],
                        isRequired: false,
                    }),
                ] : [],
                callback: (_args, value) => {
                    const v = String(value ?? '').trim().toLowerCase();
                    if (v === 'off') hidePanel();
                    else if (v === 'on') showPanel();
                    else togglePanel();
                    return '';
                },
            }));
            console.log('[LoreNotepad] /lnote registered.');
        } catch (e) {
            console.error('[LoreNotepad] Failed to register /lnote:', e);
        }
    }

    // ─── Init ─────────────────────────────────────────────────────────────────
    loadPanelState();
    registerSlashCommand();
    console.log('[LoreNotepad] Ready — /lnote to open.');

})();