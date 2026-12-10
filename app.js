// ひらがな れんしゅう v0.4
(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const ROWS = window.KANA_ROWS, WORDS = window.KANA_WORDS;
    const ASSETS = window.HIRAGANA_ASSETS || { images: {}, audio: {} };
    const ALL = ROWS.flat();
    const FONT = '"Klee One", "UD デジタル 教科書体 NK-R", "UD Digi Kyokasho NK-R", "Hiragino Maru Gothic ProN", "BIZ UDPGothic", "Yu Gothic", sans-serif';
    const KEY = 'hiragana-renshu-v1';

    // ---------- 設定 ----------
    const defaults = { kana: ROWS[0].slice(), count: '5', choices: '3', wordMode: 'touch', extra: '0', model: 'on', traceLevel: 'easy', order: 'random', voice: true };
    let set = Object.assign({}, defaults);
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && typeof s === 'object') set = Object.assign(set, s); } catch (e) { /* 保存が使えない時は既定のまま */ }
    if (!Array.isArray(set.kana)) set.kana = defaults.kana.slice();
    set.kana = set.kana.filter(k => ALL.includes(k));
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch (e) { /* 保存できなくても続ける */ } };

    // ---------- 音 ----------
    let actx = null;
    const tone = (freq, at, len, vol) => {
        try {
            actx = actx || new (window.AudioContext || window.webkitAudioContext)();
            const o = actx.createOscillator(), g = actx.createGain();
            o.type = 'sine'; o.frequency.value = freq;
            const t = actx.currentTime + at;
            g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + len);
            o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + len + 0.05);
        } catch (e) { /* 音が出せなくても続ける */ }
    };
    const chime = () => { tone(784, 0, 0.25, 0.18); tone(1047, 0.12, 0.4, 0.18); };
    const fanfare = () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.45, 0.16)); };
    const tap = () => tone(520, 0, 0.08, 0.08);

    // 声：録音（assets.js）があればそれを、無ければ端末の読み上げを使う。いくつか渡すと順に言う。
    let player = null, sayId = 0;
    const stopVoice = () => { sayId++; try { if (player) { player.pause(); player = null; } if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* 止められなくても続ける */ } };
    const say = (...parts) => {
        stopVoice();
        parts = parts.filter(Boolean);
        if (!set.voice || !parts.length) return;
        const id = sayId;
        const step = i => {
            if (id !== sayId || i >= parts.length) return;
            const next = () => setTimeout(() => step(i + 1), 180);
            try {
                const file = ASSETS.audio[parts[i]];
                if (file) { player = new Audio(file); player.onended = next; player.onerror = next; player.play().catch(() => {}); return; }
                if (!window.speechSynthesis) { next(); return; }
                const u = new SpeechSynthesisUtterance(parts[i]);
                u.lang = 'ja-JP'; u.rate = 0.8; u.pitch = 1.1; u.onend = next; u.onerror = next;
                speechSynthesis.speak(u);
            } catch (e) { /* 声が出せなくても続ける */ }
        };
        step(0);
    };
    let sayTimer = 0;
    const sayLater = (text, ms) => { clearTimeout(sayTimer); sayTimer = setTimeout(() => say(text), ms); };
    // ---------- 共通 ----------
    const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const screens = ['home', 'play', 'finish', 'settings'];
    let current = 'home';
    const show = name => {
        current = name;
        screens.forEach(s => { $(s).hidden = s !== name; });
        $('home-btn').hidden = name === 'home';
        $('settings-btn').hidden = name !== 'home';
        if (name !== 'play') { $('word-input').blur(); }
        window.scrollTo(0, 0);
    };
    const setPic = (el, kana) => {
        el.textContent = '';
        const src = ASSETS.images[kana];
        if (src) { const img = document.createElement('img'); img.src = src; img.alt = ''; el.appendChild(img); }
        else { const s = document.createElement('span'); s.className = 'emoji'; s.textContent = WORDS[kana] ? WORDS[kana].e : kana; el.appendChild(s); }
    };
    const message = (text, kind) => { const m = $('message'); m.textContent = text || ''; m.className = 'message' + (kind ? ' ' + kind : ''); };
    const PRAISE = ['せいかい！', 'すごい！', 'やったね！', 'いいね！', 'ばっちり！'];
    const praise = () => PRAISE[Math.floor(Math.random() * PRAISE.length)];

    // ---------- 1回の流れ ----------
    let mode = 'first', queue = [], index = 0, q = null;
    const pool = m => set.kana.filter(k => m === 'trace' || WORDS[k]);
    const start = m => {
        mode = m;
        const p = pool(m);
        if (!p.length) { $('home-note').textContent = '設定で、れんしゅうする文字を えらんでください。'; return; }
        $('home-note').textContent = '';
        const n = Number(set.count);
        let list = set.order === 'kana' ? p.slice() : shuffle(p);
        while (list.length < n) list = list.concat(set.order === 'kana' ? p : shuffle(p));
        queue = list.slice(0, n);
        index = 0;
        show('play');
        ask();
    };
    const drawProgress = () => {
        const box = $('progress'); box.textContent = '';
        queue.forEach((_, i) => { const d = document.createElement('i'); d.className = i < index ? 'done' : i === index ? 'now' : ''; box.appendChild(d); });
    };
    const ask = () => {
        drawProgress(); message(''); $('next-btn').hidden = true;
        ['first', 'word', 'trace'].forEach(m => { $('q-' + m).hidden = m !== mode; });
        const kana = queue[index];
        if (mode === 'first') askFirst(kana); else if (mode === 'word') askWord(kana); else askTrace(kana);
    };
    const solved = text => {
        q.done = true; chime(); message(text || praise(), 'good');
        const b = $('next-btn'); b.textContent = index + 1 >= queue.length ? 'おわり ▶' : 'つぎへ ▶'; b.hidden = false;
    };
    const next = () => {
        if (!q || !q.done) return;
        index++;
        if (index >= queue.length) { finish(); return; }
        ask();
    };
    const finish = () => {
        const box = $('finish-stars'); box.textContent = '';
        queue.forEach((_, i) => { const s = document.createElement('span'); s.textContent = '⭐'; s.style.animationDelay = (i * 0.12) + 's'; box.appendChild(s); });
        show('finish'); fanfare(); setTimeout(() => say('できました'), 700);
    };

    // ---------- はじめの もじ ----------
    const askFirst = kana => {
        const word = WORDS[kana].w;
        q = { kana, word, miss: 0, done: false };
        setPic($('first-pic'), kana);
        const line = $('first-word'); line.textContent = '';
        [...word].forEach((c, i) => { const s = document.createElement('span'); s.className = i ? 'ch' : 'ch blank'; s.textContent = i ? c : ''; line.appendChild(s); });
        const n = Number(set.choices);
        const others = shuffle(ALL.filter(k => k !== kana && k !== 'を' && k !== 'ん')).slice(0, n - 1);
        const box = $('first-choices'); box.textContent = '';
        shuffle([kana, ...others]).forEach(k => {
            const b = document.createElement('button'); b.className = 'choice'; b.textContent = k; b.dataset.k = k;
            b.onclick = () => pickFirst(b);
            box.appendChild(b);
        });
        say(word);
    };
    const pickFirst = b => {
        if (q.done || b.disabled) return;
        const all = [...$('first-choices').children];
        if (b.dataset.k === q.kana) {
            b.classList.add('right'); all.forEach(x => { if (x !== b) x.disabled = true; });
            const blank = $('first-word').firstChild; blank.textContent = q.kana; blank.classList.remove('blank'); blank.classList.add('filled');
            say(q.kana, q.word);
            solved();
        } else {
            q.miss++; tap(); b.disabled = true; b.classList.add('rest');
            message('もういちど えらんでみよう');
            say(q.word);
            if (q.miss >= 2) all.find(x => x.dataset.k === q.kana).classList.add('hint');
        }
    };

    // ---------- ことばを つくる ----------
    const askWord = kana => {
        const word = WORDS[kana].w, letters = [...word];
        q = { kana, word, letters, pos: 0, miss: 0, done: false };
        setPic($('word-pic'), kana);
        const slots = $('word-slots'); slots.textContent = '';
        letters.forEach(c => { const s = document.createElement('span'); s.className = 'slot'; if (set.model === 'on') { s.dataset.model = c; } slots.appendChild(s); });
        const typing = set.wordMode === 'type';
        $('word-ask').textContent = typing ? 'キーボードで ことばを うとう' : 'もじを ならべて ことばを つくろう';
        const box = $('word-tiles'); box.textContent = ''; box.hidden = typing;
        const input = $('word-input'); input.hidden = !typing; input.value = ''; input.disabled = false;
        if (typing) { setTimeout(() => input.focus(), 50); }
        else {
            const extra = shuffle(ALL.filter(k => !letters.includes(k) && k !== 'を' && k !== 'ん')).slice(0, Number(set.extra));
            let tiles = shuffle([...letters, ...extra]);
            if (tiles.length > 1 && tiles.slice(0, letters.length).join('') === word) tiles = tiles.reverse();
            tiles.forEach(c => {
                const b = document.createElement('button'); b.className = 'choice tile'; b.textContent = c; b.dataset.k = c;
                b.onclick = () => pickTile(b);
                box.appendChild(b);
            });
        }
        markSlot();
        say(word);
    };
    const markSlot = () => { [...$('word-slots').children].forEach((s, i) => s.classList.toggle('now', !q.done && i === q.pos)); };
    const fillSlot = c => {
        const s = $('word-slots').children[q.pos]; s.textContent = c; s.classList.add('filled'); q.pos++; q.miss = 0;
        [...$('word-tiles').children].forEach(x => x.classList.remove('hint'));
        if (q.pos >= q.letters.length) { q.done = true; markSlot(); say(q.word); solved(); } else { markSlot(); say(c); }
    };
    const pickTile = b => {
        if (q.done || b.disabled) return;
        const want = q.letters[q.pos];
        if (b.dataset.k === want) { b.disabled = true; b.classList.add('used'); fillSlot(want); }
        else {
            q.miss++; tap(); b.classList.remove('wiggle'); void b.offsetWidth; b.classList.add('wiggle');
            message('つぎの もじは どれかな？');
            if (q.miss >= 2) { const t = [...$('word-tiles').children].find(x => !x.disabled && x.dataset.k === want); if (t) t.classList.add('hint'); }
        }
    };
    const onType = () => {
        if (!q || mode !== 'word' || q.done) return;
        const input = $('word-input');
        const kana = [...input.value].filter(c => c >= 'ぁ' && c <= 'ん').join('');
        const rest = q.word.slice(q.letters.slice(0, q.pos).join('').length);
        let i = 0; const typed = [...kana];
        // 入力した文字を、今の続きから順に照らす
        const from = typed.slice(q.pos);
        while (i < from.length && q.pos < q.letters.length && from[i] === q.letters[q.pos]) { fillSlot(from[i]); i++; if (q.done) break; }
        if (q.done) { input.disabled = true; input.blur(); return; }
        if (i < from.length && rest) {
            // 続きと違う文字が入った時は、見本を光らせて入れ直してもらう
            message('つぎの もじは「' + q.letters[q.pos] + '」だよ');
            const s = $('word-slots').children[q.pos]; s.dataset.model = q.letters[q.pos]; s.classList.add('show-model');
            input.blur(); input.value = q.letters.slice(0, q.pos).join(''); setTimeout(() => input.focus(), 60);
        }
    };

    // ---------- なぞりがき（書き順つき） ----------
    // 線のデータは KanjiVG（strokes.js）。109×109 の枠の座標で持つ。
    const STROKES = window.KANA_STROKES || {};
    const B = 109;
    let trace = null;
    const pathPoints = d => {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
        const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.appendChild(p); document.body.appendChild(svg);
        const len = p.getTotalLength(), n = Math.max(2, Math.ceil(len / 1.5)), pts = [];
        for (let i = 0; i <= n; i++) { const a = p.getPointAtLength(len * i / n); pts.push([a.x, a.y]); }
        svg.remove();
        return { pts, len };
    };
    const askTrace = kana => {
        const word = WORDS[kana] ? WORDS[kana].w : '';
        q = { kana, word, done: false };
        const pic = $('trace-pic'), line = $('trace-word');
        pic.hidden = line.hidden = !word;
        if (word) { setPic(pic, kana); line.textContent = word; }
        say(kana, word);
        setupTrace(kana, true);
    };
    const setupTrace = (kana, fresh) => {
        const box = $('trace-box'), guide = $('trace-guide'), ink = $('trace-ink');
        const size = Math.round(box.clientWidth), dpr = Math.min(window.devicePixelRatio || 1, 2);
        [guide, ink].forEach(c => { c.width = c.height = Math.max(1, size * dpr); });
        if (fresh || !trace || trace.kana !== kana) {
            if (trace) cancelAnimationFrame(trace.raf);
            trace = { kana, strokes: (STROKES[kana] || []).map(d => Object.assign({ path: new Path2D(d) }, pathPoints(d))), n: 0, user: [], cur: null, miss: 0, raf: 0, demo: -1 };
        }
        trace.size = size; trace.dpr = dpr; trace.k = size / B;
        drawGuide(); drawInk();
    };
    const drawGuide = () => {
        const t = trace, g = $('trace-guide').getContext('2d'), size = t.size;
        g.setTransform(t.dpr, 0, 0, t.dpr, 0, 0); g.clearRect(0, 0, size, size);
        g.strokeStyle = '#eadfca'; g.lineWidth = 2; g.setLineDash([8, 8]);
        g.beginPath(); g.moveTo(size / 2, 8); g.lineTo(size / 2, size - 8); g.moveTo(8, size / 2); g.lineTo(size - 8, size / 2); g.stroke(); g.setLineDash([]);
        g.save(); g.scale(t.k, t.k); g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 8;
        t.strokes.forEach((s, i) => { if (i !== t.n) { g.strokeStyle = '#e4ddcf'; g.stroke(s.path); } });
        const s = t.strokes[t.n];
        if (s && !q.done) {
            g.strokeStyle = '#ffd08f'; g.stroke(s.path);
            // 進む向きの小さな矢じるし
            const a = s.pts[Math.min(s.pts.length - 1, 6)], b = s.pts[Math.min(s.pts.length - 1, 9)];
            if (s.len > 22 && a !== b) {
                const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
                g.save(); g.translate(b[0], b[1]); g.rotate(ang); g.fillStyle = '#e8862a';
                g.beginPath(); g.moveTo(3.2, 0); g.lineTo(-2.2, -2.8); g.lineTo(-2.2, 2.8); g.closePath(); g.fill(); g.restore();
            }
            // 書きはじめの丸い印（中に何画目かの数字）
            g.fillStyle = '#ff7a1a'; g.beginPath(); g.arc(s.pts[0][0], s.pts[0][1], 5, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#fff'; g.font = '700 6.5px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(t.n + 1), s.pts[0][0], s.pts[0][1] + 0.4);
            if (t.demo >= 0) { const p = s.pts[Math.min(s.pts.length - 1, t.demo)]; g.fillStyle = '#2f6fd6'; g.beginPath(); g.arc(p[0], p[1], 4.5, 0, Math.PI * 2); g.fill(); }
        }
        g.restore();
    };
    const drawInk = () => {
        const t = trace, x = $('trace-ink').getContext('2d');
        x.setTransform(t.dpr, 0, 0, t.dpr, 0, 0); x.clearRect(0, 0, t.size, t.size);
        x.save(); x.scale(t.k, t.k); x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = 6.5;
        const line = (pts, color) => { x.strokeStyle = color; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); pts.forEach(p => x.lineTo(p[0], p[1])); if (pts.length === 1) x.lineTo(pts[0][0] + 0.1, pts[0][1]); x.stroke(); };
        t.user.forEach(u => line(u, '#2f6fd6'));
        if (t.cur) line(t.cur, '#5b93ea');
        x.restore();
    };
    const playDemo = () => {
        const t = trace; if (!t || q.done || !t.strokes[t.n]) return;
        cancelAnimationFrame(t.raf);
        const n = t.strokes[t.n].pts.length, t0 = performance.now(), dur = Math.min(2200, 500 + t.strokes[t.n].len * 14);
        const step = now => {
            if (trace !== t || q.done) return;
            const r = (now - t0) / dur;
            t.demo = r >= 1 ? -1 : Math.floor(r * (n - 1));
            drawGuide();
            if (r < 1) t.raf = requestAnimationFrame(step);
        };
        t.raf = requestAnimationFrame(step);
    };
    const tracePoint = e => { const r = $('trace-ink').getBoundingClientRect(); return [(e.clientX - r.left) / trace.k, (e.clientY - r.top) / trace.k]; };
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const resample = pts => {
        const out = [pts[0]];
        for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], d = dist(a, b), n = Math.ceil(d / 1.5); for (let j = 1; j <= n; j++) out.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); }
        return out;
    };
    const near = (from, to, tol) => from.filter(p => to.some(o => dist(p, o) < tol)).length / from.length;
    const traceJudge = () => {
        const t = trace, s = t.strokes[t.n], U = resample(t.cur), S = s.pts;
        const easy = set.traceLevel === 'easy', tol = easy ? 13 : 9;
        let drawn = 0; for (let i = 1; i < U.length; i++) drawn += dist(U[i - 1], U[i]);
        if (drawn < 4 && s.len > 14) return 'tap';
        const startOK = dist(U[0], S[0]) < tol * 1.4, endOK = dist(U[U.length - 1], S[S.length - 1]) < tol * 1.6;
        const cover = near(S, U, tol), on = near(U, S, tol * 1.2);
        if (startOK && endOK && cover >= (easy ? 0.7 : 0.85) && on >= (easy ? 0.65 : 0.8)) return 'ok';
        if (!startOK) return 'start';
        if (on < (easy ? 0.65 : 0.8)) return 'off';
        return 'end';
    };
    const ink = $('trace-ink');
    ink.addEventListener('pointerdown', e => {
        if (!trace || !q || q.done || mode !== 'trace' || !trace.strokes[trace.n]) return;
        e.preventDefault(); try { ink.setPointerCapture(e.pointerId); } catch (err) { /* つかめなくても続ける */ }
        cancelAnimationFrame(trace.raf); if (trace.demo >= 0) { trace.demo = -1; drawGuide(); }
        trace.cur = [tracePoint(e)]; drawInk();
    });
    ink.addEventListener('pointermove', e => {
        if (!trace || !trace.cur) return;
        e.preventDefault(); trace.cur.push(tracePoint(e)); drawInk();
    });
    const traceUp = () => {
        const t = trace; if (!t || !t.cur || !q || q.done) return;
        const result = traceJudge();
        if (result === 'ok') {
            t.user.push(t.cur); t.cur = null; t.n++; t.miss = 0;
            if (t.n >= t.strokes.length) { q.done = true; drawGuide(); drawInk(); say(q.kana); q.done = false; solved('じょうずに かけたね！'); }
            else { tone(880, 0, 0.12, 0.12); message(''); drawGuide(); drawInk(); }
            return;
        }
        t.cur = null; drawInk();
        if (result === 'tap') return;
        t.miss++;
        message(result === 'start' ? 'まるい しるしから はじめよう' : result === 'off' ? 'いろの ついた せんの うえを なぞろう' : 'せんの さいごまで なぞってみよう');
        if (t.miss >= 2) playDemo();
    };
    ink.addEventListener('pointerup', traceUp); ink.addEventListener('pointercancel', traceUp);
    $('trace-clear').onclick = () => { if (q && !q.done && trace) { tap(); message(''); setupTrace(trace.kana, true); } };
    $('trace-demo').onclick = () => playDemo();

    // ---------- ボタン ----------
    document.querySelectorAll('.menu-card').forEach(b => { b.onclick = () => { tap(); start(b.dataset.mode); }; });
    $('home-btn').onclick = () => { stopVoice(); show('home'); };
    $('settings-btn').onclick = () => { drawSettings(); show('settings'); };
    $('next-btn').onclick = next;
    $('again-btn').onclick = () => start(mode);
    $('finish-home').onclick = () => show('home');
    $('first-pic').onclick = () => q && say(q.word);
    $('word-pic').onclick = () => { if (q) { say(q.word); if (set.wordMode === 'type' && !q.done) $('word-input').focus(); } };
    $('trace-pic').onclick = () => { if (q) { say(q.kana, q.word); } };
    $('word-input').addEventListener('input', onType);
    $('word-input').addEventListener('compositionend', onType);
    const voiceBtn = $('voice-btn');
    const drawVoice = () => { voiceBtn.setAttribute('aria-pressed', String(!!set.voice)); voiceBtn.textContent = set.voice ? '🔊 こえ' : '🔇 こえ'; };
    voiceBtn.onclick = () => { set.voice = !set.voice; save(); drawVoice(); if (!set.voice) stopVoice(); };
    drawVoice();
    document.addEventListener('keydown', e => {
        if (current === 'play' && q && q.done && (e.key === 'Enter' || e.key === ' ') && !e.isComposing) { e.preventDefault(); next(); }
    });
    window.addEventListener('resize', () => { if (current === 'play' && mode === 'trace' && q && trace && Math.round($('trace-box').clientWidth) !== trace.size) setupTrace(trace.kana, false); });

    // ---------- 設定の画面 ----------
    const drawSettings = () => {
        const grid = $('kana-grid'); grid.textContent = '';
        ROWS.forEach(row => {
            const line = document.createElement('div'); line.className = 'kana-row';
            const head = document.createElement('button'); head.className = 'row-btn'; head.textContent = row[0] + '行';
            head.onclick = () => { const on = row.every(k => set.kana.includes(k)); set.kana = set.kana.filter(k => !row.includes(k)); if (!on) set.kana = set.kana.concat(row); save(); drawSettings(); };
            line.appendChild(head);
            row.forEach(k => {
                const b = document.createElement('button'); b.className = 'kana-btn' + (set.kana.includes(k) ? ' on' : ''); b.textContent = k;
                b.setAttribute('aria-pressed', String(set.kana.includes(k)));
                b.onclick = () => { set.kana = set.kana.includes(k) ? set.kana.filter(x => x !== k) : set.kana.concat(k); save(); drawSettings(); };
                line.appendChild(b);
            });
            grid.appendChild(line);
        });
        set.kana = ALL.filter(k => set.kana.includes(k));
        document.querySelectorAll('.seg').forEach(seg => {
            const key = seg.dataset.key;
            [...seg.children].forEach(b => {
                b.classList.toggle('on', String(set[key]) === b.dataset.v);
                b.onclick = () => { set[key] = b.dataset.v; save(); drawSettings(); };
            });
        });
    };
    $('kana-all').onclick = () => { set.kana = ALL.slice(); save(); drawSettings(); };
    $('kana-none').onclick = () => { set.kana = []; save(); drawSettings(); };

    show('home');
    // アドレスの最後に #first・#word・#trace を付けると、そのあそびから始まる（#settings は設定）
    const open = location.hash.slice(1);
    if (['first', 'word', 'trace'].includes(open)) start(open);
    else if (open === 'settings') { drawSettings(); show('settings'); }
})();
