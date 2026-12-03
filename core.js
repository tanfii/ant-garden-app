export function rng(seed) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }; }
export function state(l) { return { board: l.board.slice(), queues: l.queues.map(q => q.map(b => ({ ...b }))), active: [], left: l.board.reduce((n, c) => n + (c >= 0 ? 1 : 0), 0), w: l.w, h: l.h, slots: l.slots, rules: l.rules }; }
export function clone(s) { return { ...s, board: s.board.slice(), queues: s.queues.map(q => q.map(b => ({ ...b }))), active: s.active.map(b => ({ ...b })) }; }
// Each cell is discovered at most once per move; frontier is a linked stack per color.
class Frontier {
    s;
    seen;
    next;
    head;
    work;
    tail = 0;
    cursor = 0;
    distance;
    constructor(s) {
        this.s = s;
        const n = s.board.length;
        this.seen = new Uint8Array(n);
        this.next = new Int32Array(n);
        this.head = new Int32Array(256).fill(-1);
        this.work = new Int32Array(n);
        for (let x = 0; x < s.w; x++) {
            this.visit(x);
            this.visit((s.h - 1) * s.w + x);
        }
        for (let y = 0; y < s.h; y++) {
            this.visit(y * s.w);
            this.visit(y * s.w + s.w - 1);
        }
        this.drain();
        if (s.rules === 2) {
            this.distance = new Uint16Array(n).fill(65535);
            const q = [];
            for (let x = 0; x < s.w; x++) {
                this.relaxDistance(x, s.h + 2 + Math.min(x + 1, s.w - x), q);
                this.relaxDistance((s.h - 1) * s.w + x, 1, q);
            }
            for (let y = 0; y < s.h; y++) {
                this.relaxDistance(y * s.w, s.h - y + 1, q);
                this.relaxDistance(y * s.w + s.w - 1, s.h - y + 1, q);
            }
            this.drainDistance(q);
        }
    }
    // Distance to the nearest point of the bottom entrance, via empty cells or the outside.
    relaxDistance(i, d, q) { if (d >= this.distance[i])
        return; this.distance[i] = d; if (this.s.board[i] < 0)
        q.push(i); }
    drainDistance(q) { const { w, h } = this.s; for (let j = 0; j < q.length; j++) {
        const i = q[j], d = this.distance[i] + 1;
        if (i % w)
            this.relaxDistance(i - 1, d, q);
        if (i % w < w - 1)
            this.relaxDistance(i + 1, d, q);
        if (i >= w)
            this.relaxDistance(i - w, d, q);
        if (i < w * (h - 1))
            this.relaxDistance(i + w, d, q);
    } }
    visit(i) { if (this.seen[i])
        return; this.seen[i] = 1; const c = this.s.board[i]; if (c < 0)
        this.work[this.tail++] = i;
    else {
        this.next[i] = this.head[c];
        this.head[c] = i;
    } }
    adjacent(i) { const { w, h } = this.s; if (i % w)
        this.visit(i - 1); if (i % w < w - 1)
        this.visit(i + 1); if (i >= w)
        this.visit(i - w); if (i < w * (h - 1))
        this.visit(i + w); }
    drain() { while (this.cursor < this.tail)
        this.adjacent(this.work[this.cursor++]); }
    take(c) { let i = this.head[c]; if (i < 0)
        return -1; let prev = -1; if (this.distance) {
        let p = i;
        for (let j = this.next[i]; j >= 0; p = j, j = this.next[j]) {
            if (this.distance[j] < this.distance[i] || (this.distance[j] === this.distance[i] && j < i)) {
                i = j;
                prev = p;
            }
        }
    } if (prev < 0)
        this.head[c] = this.next[i];
    else
        this.next[prev] = this.next[i]; this.s.board[i] = -1; this.s.left--; this.adjacent(i); this.drain(); if (this.distance)
        this.drainDistance([i]); return i; }
}
export function move(s, col) { if (!Number.isInteger(col) || !s.queues[col]?.length || s.active.length >= s.slots || !s.left)
    throw Error('illegal move'); s.active.push(s.queues[col].shift()); const f = new Frontier(s), out = []; let changed = true; while (changed) {
    changed = false;
    for (let k = 0; k < s.active.length; k++) {
        const b = s.active[k], i = f.take(b.color);
        if (i < 0)
            continue;
        out.push({ i, color: b.color, id: b.id });
        changed = true;
        if (!--b.n) {
            s.active.splice(k, 1);
            k--;
        }
    }
} return out; }
export function legal(s) { return !s.left || s.active.length >= s.slots ? [] : s.queues.flatMap((q, i) => q.length ? [i] : []); }
export function won(s) { return s.left === 0 && !s.active.length && s.queues.every(q => !q.length); }
export function verify(l) { if ((l.rules !== 1 && l.rules !== 2) || !Number.isInteger(l.w) || !Number.isInteger(l.h) || l.w < 1 || l.h < 1 || l.w > 128 || l.h > 128 || l.board.length !== l.w * l.h || l.pixels.length !== l.board.length || l.palette.length < 1 || l.palette.length > 255 || !Number.isInteger(l.slots) || l.slots < 1 || l.slots > 7 || !l.queues.length || l.queues.length > 8)
    throw Error('invalid dimensions'); const counts = new Int32Array(l.palette.length), ids = new Set(); for (const c of l.board) {
    if (c < -1 || c >= counts.length)
        throw Error('invalid color');
    if (c >= 0)
        counts[c]++;
} if (!counts.some(n => n > 0))
    throw Error('empty picture'); let total = 0; for (const q of l.queues)
    for (const b of q) {
        if (!Number.isInteger(b.id) || ids.has(b.id) || !Number.isInteger(b.n) || b.n < 1 || !Number.isInteger(b.color) || b.color < 0 || b.color >= counts.length)
            throw Error('invalid box');
        ids.add(b.id);
        counts[b.color] -= b.n;
        total++;
    } if (counts.some(n => n !== 0) || l.solution.length !== total)
    throw Error('imbalance'); const s = state(l); for (const col of l.solution)
    move(s, col); if (!won(s))
    throw Error('no certified solution'); return true; }
export function generate(w, h, board, pixels, palette, seed = 1, columns = 4, slots = 5, batch = 32, rules = 1) {
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > 128 || h > 128 || board.length !== w * h || pixels.length !== board.length || !palette.length || palette.length > 255 || board.some(c => c < -1 || c >= palette.length) || !board.some(c => c >= 0) || !Number.isInteger(columns) || columns < 1 || columns > 8 || !Number.isInteger(slots) || slots < 1 || slots > 7 || !Number.isInteger(batch) || batch < 1)
        throw Error('invalid picture');
    const l = { w, h, board, pixels, palette, queues: Array.from({ length: columns }, () => []), slots, solution: [], seed, rules };
    const s = state(l), f = new Frontier(s), r = rng(seed);
    let id = 0;
    while (s.left) {
        const colors = palette.map((_, c) => c).filter(c => f.head[c] >= 0);
        const color = colors[Math.floor(r() * colors.length)];
        if (color === undefined)
            throw Error('empty frontier');
        const cap = Math.max(1, Math.round(batch * (.7 + .6 * r())));
        let n = 0;
        while (n < cap && f.take(color) >= 0)
            n++;
        const col = Math.floor(r() * columns);
        l.queues[col].push({ id: id++, color, n });
        l.solution.push(col);
    } // Frontier ordering can change between moves: verify exact replay, fallback to single-step replay generation.
    try {
        verify(l);
        return l;
    }
    catch {
        const s = state({ ...l, queues: Array.from({ length: columns }, () => []) });
        l.queues = Array.from({ length: columns }, () => []);
        l.solution = [];
        id = 0;
        while (s.left) {
            const f = new Frontier(s), colors = palette.map((_, c) => c).filter(c => f.head[c] >= 0), color = colors[Math.floor(r() * colors.length)], cap = Math.max(1, Math.round(batch * (.7 + .6 * r())));
            let n = 0;
            while (n < cap && f.take(color) >= 0)
                n++;
            const col = Math.floor(r() * columns);
            l.queues[col].push({ id: id++, color, n });
            l.solution.push(col);
        }
        verify(l);
        return l;
    }
}
// Bounded depth-first lookahead; never equate timeout with impossibility.
export function hint(s, preferred = [], budget = 300) { if (!legal(s).length)
    return null; let visited = 0; const work = clone(s); try {
    for (const col of preferred) {
        if (!legal(work).includes(col))
            throw Error();
        move(work, col);
    }
    if (won(work) && preferred.length)
        return { col: preferred[0], proven: true };
}
catch { } const choices = legal(s).map(col => { const t = clone(s), removed = move(t, col).length; return { col, removed }; }).sort((a, b) => b.removed - a.removed); const estimated = s.board.byteLength + s.queues.reduce((n, q) => n + q.length * 100, 0) + 2048, maxStack = Math.max(1, Math.floor(6 * 1024 * 1024 / estimated)); for (const c of choices) {
    const first = clone(s);
    move(first, c.col);
    const stack = [{ s: first, depth: 0 }];
    while (stack.length && visited++ < budget) {
        const a = stack.pop();
        if (won(a.s))
            return { col: c.col, proven: true };
        if (a.depth >= 12)
            continue;
        for (const col of legal(a.s)) {
            if (stack.length >= maxStack)
                break;
            const t = clone(a.s);
            move(t, col);
            stack.push({ s: t, depth: a.depth + 1 });
        }
    }
} return { col: choices[0].col, proven: false }; }
// Rebuild from the remainder, including all waiting ants, with a new certified queue. Same total per color, no extra ants.
export function reshuffle(l, s, seed, batch) { if (!s.left)
    throw Error('empty'); return generate(l.w, l.h, s.board.slice(), l.pixels, l.palette, seed, l.queues.length, l.slots, batch, l.rules); }
// Difficulty is a property of the queues, not of image colors. Try a bounded
// number of earlier releases, replay the candidate, and keep only a certified
// queue with more actual contention. No runtime assistance or secret moves.
export function challenge(l, intensity) {
    if (intensity <= 0 || l.solution.length < 6 || l.slots < 2)
        return l;
    const cursor = l.queues.map(() => 0), steps = l.solution.map(col => ({ col, box: l.queues[col][cursor[col]++] })), r = rng(l.seed ^ 0x9e3779b9), limit = Math.min(steps.length, 20), window = Math.min(steps.length, 48);
    function build(a) { const queues = l.queues.map(() => []); for (const { col, box } of a)
        queues[col].push(box); return { ...l, queues, solution: a.map(x => x.col) }; }
    function score(x) { const s = state(x); let waits = 0, pressure = 0; try {
        for (const col of x.solution.slice(0, limit)) {
            move(s, col);
            waits += s.active.length;
            pressure = Math.max(pressure, s.active.length);
        }
    }
    catch {
        return -1;
    } return pressure * limit + waits; }
    let best = l, bestScore = score(l);
    for (let attempt = 0; attempt < (intensity > 1 ? 10 : 6); attempt++) {
        const a = steps.slice();
        for (let j = 0; j < (intensity > 1 ? 3 : 2); j++) {
            const from = 4 + Math.floor(r() * Math.max(1, window - 4)), to = Math.floor(r() * Math.min(10, from));
            a.splice(to, 0, a.splice(from, 1)[0]);
        }
        const candidate = build(a), value = score(candidate);
        if (value <= bestScore)
            continue;
        try {
            verify(candidate);
            best = candidate;
            bestScore = value;
        }
        catch { }
    }
    return best;
}
