// Board rules ported from App/Assets/Hanbut/Rules.cs (Follow, CanStep, Walled, Neighbors, NextNumber,
// IndexOfNumber, StepToward) and the day count from Daily.cs. The web has no locks, mistakes or hints.

export const EPOCH = [2026, 8, 28]; // Monday 2026-09-28, local midnight (Daily.Epoch)
const DAY = 86400000;

// 오늘의 한붓 number for a local date: whole calendar days since the epoch, plus one, never below 1.
export function dayNumber(date = new Date()) {
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const days = Math.round((today - Date.UTC(...EPOCH)) / DAY);
  return Math.max(1, days + 1);
}

// Daily.Board: the pool repeats after its last board.
export const boardFor = (levels, number) => levels[(number - 1) % levels.length];

export function puzzle(raw) {
  let max = 0;
  for (const v of raw.numbers) if (v > max) max = v;
  return { id: raw.id, size: raw.size, total: raw.size * raw.size, max, numbers: raw.numbers, hWalls: raw.hWalls, vWalls: raw.vWalls };
}

export function walled(p, a, b) {
  const n = p.size, ar = Math.floor(a / n), ac = a % n, br = Math.floor(b / n), bc = b % n;
  if (ar === br && Math.abs(ac - bc) === 1) return p.hWalls[ar * (n - 1) + Math.min(ac, bc)] !== 0;
  if (ac === bc && Math.abs(ar - br) === 1) return p.vWalls[Math.min(ar, br) * n + ac] !== 0;
  return true;
}

export function neighbors(size, cell) {
  const list = [], r = Math.floor(cell / size), c = cell % size;
  if (c > 0) list.push(cell - 1);
  if (c + 1 < size) list.push(cell + 1);
  if (r > 0) list.push(cell - size);
  if (r + 1 < size) list.push(cell + size);
  return list;
}

export function nextNumber(p, path) {
  let seen = 0;
  for (const cell of path) if (p.numbers[cell] > seen) seen = p.numbers[cell];
  return seen + 1;
}

export const indexOfNumber = (p, number) => p.numbers.indexOf(number);

export function canStep(p, path, cell) {
  if (!Number.isInteger(cell) || cell < 0 || cell >= p.total) return false;
  if (path.length === 0) return p.numbers[cell] === 1;
  const head = path[path.length - 1];
  if (Math.abs(cell - head) !== 1 && Math.abs(cell - head) !== p.size) return false;
  if (walled(p, head, cell)) return false;
  if (path.includes(cell)) return false;
  const num = p.numbers[cell], need = nextNumber(p, path);
  if (num !== 0 && num !== need) return false;
  if (path.length + 1 === p.total && num !== p.max) return false;
  if (num === p.max && path.length + 1 !== p.total) return false;
  return true;
}

const manhattan = (size, a, b) => Math.abs(Math.floor(a / size) - Math.floor(b / size)) + Math.abs(a % size - b % size);

export function stepToward(p, head, finger) {
  const nbs = neighbors(p.size, head);
  if (nbs.includes(finger)) return finger;
  let best = -1, bestDistance = manhattan(p.size, head, finger);
  for (const cell of nbs) {
    const d = manhattan(p.size, cell, finger);
    if (d < bestDistance) { best = cell; bestDistance = d; }
  }
  return best;
}

export const isComplete = (p, path) => path.length === p.total && p.numbers[path[path.length - 1]] === p.max;

// One attempt. removed counts every cell taken back (rewind, undo, start over); 0 at the end is 일필휘지.
export const createPlay = p => ({ puzzle: p, path: [], removed: 0, done: false });

// Rules.Follow: walk from the head toward the finger one cell at a time. Dragging onto an earlier path cell
// rewinds to it; stepping back onto the previous cell lifts the head. Returns true when the path changed.
export function follow(play, finger) {
  const p = play.puzzle, path = play.path;
  if (!Number.isInteger(finger) || finger < 0 || finger >= p.total || play.done) return false;
  let changed = false;
  for (let guard = 0; guard < p.total; guard++) {
    if (path.length === 0) {
      if (finger === indexOfNumber(p, 1)) { path.push(finger); changed = true; }
      return changed;
    }
    const at = path.indexOf(finger);
    if (at >= 0 && at < path.length - 1) {
      play.removed += path.length - at - 1;
      path.length = at + 1;
      changed = true;
      continue;
    }
    const head = path[path.length - 1];
    if (finger === head) return changed;
    const toward = stepToward(p, head, finger);
    if (toward < 0) return changed;
    if (path.length >= 2 && toward === path[path.length - 2]) {
      play.removed += 1;
      path.pop();
      changed = true;
      continue;
    }
    if (!canStep(p, path, toward)) return changed;
    path.push(toward);
    changed = true;
    if (p.numbers[toward] > 0 && isComplete(p, path)) { play.done = true; return true; }
  }
  return changed;
}

// 되돌리기: lift one cell.
export function undo(play) {
  if (play.done || play.path.length === 0) return false;
  play.path.pop();
  play.removed += 1;
  return true;
}

// 처음부터 on the daily board: the ink goes, the clock and the count of taken-back cells stay.
export function restart(play) {
  if (play.done) return false;
  play.removed += play.path.length;
  play.path.length = 0;
  return true;
}
