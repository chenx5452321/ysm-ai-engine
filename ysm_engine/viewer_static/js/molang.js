/**
 * Bedrock / YSM Molang expression & keyframe animation evaluator.
 * Matches ysm_engine/renderer.py semantics (degree-based trig, catmullrom & linear keyframes).
 */

const DEG2RAD = Math.PI / 180;
const MAX_EXPR_LEN = 2048;
const MAX_PARSE_DEPTH = 32;
const exprCache = new Map();

const MOLANG_FUNCS = Object.freeze({
  __proto__: null,
  "math.sin": (d) => Math.sin(d * DEG2RAD),
  "math.cos": (d) => Math.cos(d * DEG2RAD),
  "math.tan": (d) => Math.tan(d * DEG2RAD),
  "math.asin": (v) => Math.asin(Math.max(-1, Math.min(1, v))) / DEG2RAD,
  "math.acos": (v) => Math.acos(Math.max(-1, Math.min(1, v))) / DEG2RAD,
  "math.atan": (v) => Math.atan(v) / DEG2RAD,
  "math.atan2": (y, x) => Math.atan2(y, x) / DEG2RAD,
  "math.abs": Math.abs,
  "math.clamp": (x, lo, hi) => Math.max(lo, Math.min(hi, x)),
  "math.min": Math.min,
  "math.max": Math.max,
  "math.floor": Math.floor,
  "math.ceil": Math.ceil,
  "math.round": Math.round,
  "math.sqrt": (v) => Math.sqrt(Math.max(0, v)),
  "math.pow": Math.pow,
  "math.mod": (a, b) => (b === 0 ? 0 : a % b),
  "math.lerp": (a, b, t) => a + (b - a) * t,
});

function tokenizeMolang(src) {
  const tokens = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    // Number literal (including leading dot and optional exponent)
    if ((ch >= "0" && ch <= "9") || (ch === "." && i + 1 < n && src[i + 1] >= "0" && src[i + 1] <= "9")) {
      const start = i;
      while (i < n && src[i] >= "0" && src[i] <= "9") i++;
      if (i < n && src[i] === ".") {
        i++;
        while (i < n && src[i] >= "0" && src[i] <= "9") i++;
      }
      if (i < n && (src[i] === "e" || src[i] === "E")) {
        i++;
        if (i < n && (src[i] === "+" || src[i] === "-")) i++;
        const expStart = i;
        while (i < n && src[i] >= "0" && src[i] <= "9") i++;
        if (i === expStart) return null;
      }
      const val = Number(src.slice(start, i));
      if (!Number.isFinite(val)) return null;
      tokens.push({ type: "num", value: val });
      continue;
    }
    // Identifier / dotted Molang path (e.g. q.anim_time, math.sin)
    if ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_") {
      const start = i;
      while (i < n && /[a-zA-Z0-9_.]/.test(src[i])) i++;
      tokens.push({ type: "id", value: src.slice(start, i).toLowerCase() });
      continue;
    }
    // Two-character operators
    const two = src.slice(i, i + 2);
    if (two === "<=" || two === ">=" || two === "==" || two === "!=" || two === "&&" || two === "||") {
      tokens.push({ type: "op", value: two });
      i += 2;
      continue;
    }
    // Single-character operators and punctuation
    if ("+-*/%()?,:<>!".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    return null;
  }
  return tokens;
}

function resolveIdentifier(name, ctx) {
  switch (name) {
    case "query.anim_time":
    case "q.anim_time":
    case "query.life_time":
    case "q.life_time":
      return ctx.t;
    case "query.modified_distance_moved":
    case "q.modified_distance_moved":
      return ctx.t * 4.5;
    case "query.modified_move_speed":
    case "q.modified_move_speed":
      return 1.0;
    case "query.ground_speed":
    case "q.ground_speed":
      return 4.3;
    case "query.head_x_rotation":
    case "q.head_x_rotation":
      return ctx.headPitch;
    case "query.head_y_rotation":
    case "q.head_y_rotation":
      return ctx.headYaw;
    case "query.is_on_ground":
    case "q.is_on_ground":
      return 1;
    case "query.is_in_water":
    case "q.is_in_water":
    case "query.is_sneaking":
    case "q.is_sneaking":
      return 0;
    case "math.pi":
      return Math.PI;
    case "true":
      return 1;
    case "false":
      return 0;
    default:
      if (/^(?:query|q|variable|v)\.[a-z0-9_]+$/.test(name)) {
        return 0;
      }
      throw new Error(`Unsupported Molang identifier: ${name}`);
  }
}

function parseMolang(tokens) {
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];
  const matchOp = (op) => {
    if (pos < tokens.length && tokens[pos].type === "op" && tokens[pos].value === op) {
      pos++;
      return true;
    }
    return false;
  };

  function parseTernary(depth) {
    if (depth > MAX_PARSE_DEPTH) throw new Error("Expression too deep");
    const cond = parseOr(depth + 1);
    if (matchOp("?")) {
      const consequent = parseTernary(depth + 1);
      if (!matchOp(":")) throw new Error("Expected ':' in ternary");
      const alternate = parseTernary(depth + 1);
      return (ctx) => (cond(ctx) ? consequent(ctx) : alternate(ctx));
    }
    return cond;
  }

  function parseOr(depth) {
    let left = parseAnd(depth + 1);
    while (matchOp("||")) {
      const right = parseAnd(depth + 1);
      const prev = left;
      left = (ctx) => ((prev(ctx) || right(ctx)) ? 1 : 0);
    }
    return left;
  }

  function parseAnd(depth) {
    let left = parseEquality(depth + 1);
    while (matchOp("&&")) {
      const right = parseEquality(depth + 1);
      const prev = left;
      left = (ctx) => ((prev(ctx) && right(ctx)) ? 1 : 0);
    }
    return left;
  }

  function parseEquality(depth) {
    let left = parseComparison(depth + 1);
    while (pos < tokens.length && tokens[pos].type === "op" && (tokens[pos].value === "==" || tokens[pos].value === "!=")) {
      const op = consume().value;
      const right = parseComparison(depth + 1);
      const prev = left;
      left = op === "==" ? (ctx) => (prev(ctx) === right(ctx) ? 1 : 0) : (ctx) => (prev(ctx) !== right(ctx) ? 1 : 0);
    }
    return left;
  }

  function parseComparison(depth) {
    let left = parseAdditive(depth + 1);
    while (pos < tokens.length && tokens[pos].type === "op" && ["<", "<=", ">", ">="].includes(tokens[pos].value)) {
      const op = consume().value;
      const right = parseAdditive(depth + 1);
      const prev = left;
      if (op === "<") left = (ctx) => (prev(ctx) < right(ctx) ? 1 : 0);
      else if (op === "<=") left = (ctx) => (prev(ctx) <= right(ctx) ? 1 : 0);
      else if (op === ">") left = (ctx) => (prev(ctx) > right(ctx) ? 1 : 0);
      else left = (ctx) => (prev(ctx) >= right(ctx) ? 1 : 0);
    }
    return left;
  }

  function parseAdditive(depth) {
    let left = parseMultiplicative(depth + 1);
    while (pos < tokens.length && tokens[pos].type === "op" && (tokens[pos].value === "+" || tokens[pos].value === "-")) {
      const op = consume().value;
      const right = parseMultiplicative(depth + 1);
      const prev = left;
      left = op === "+" ? (ctx) => prev(ctx) + right(ctx) : (ctx) => prev(ctx) - right(ctx);
    }
    return left;
  }

  function parseMultiplicative(depth) {
    let left = parseUnary(depth + 1);
    while (pos < tokens.length && tokens[pos].type === "op" && (tokens[pos].value === "*" || tokens[pos].value === "/" || tokens[pos].value === "%")) {
      const op = consume().value;
      const right = parseUnary(depth + 1);
      const prev = left;
      if (op === "*") left = (ctx) => prev(ctx) * right(ctx);
      else if (op === "/") left = (ctx) => { const d = right(ctx); return d === 0 ? 0 : prev(ctx) / d; };
      else left = (ctx) => { const d = right(ctx); return d === 0 ? 0 : prev(ctx) % d; };
    }
    return left;
  }

  function parseUnary(depth) {
    if (depth > MAX_PARSE_DEPTH) throw new Error("Expression too deep");
    if (matchOp("+")) {
      const inner = parseUnary(depth + 1);
      return (ctx) => +inner(ctx);
    }
    if (matchOp("-")) {
      const inner = parseUnary(depth + 1);
      return (ctx) => -inner(ctx);
    }
    if (matchOp("!")) {
      const inner = parseUnary(depth + 1);
      return (ctx) => (inner(ctx) ? 0 : 1);
    }
    return parsePrimary(depth + 1);
  }

  function parsePrimary(depth) {
    if (depth > MAX_PARSE_DEPTH) throw new Error("Expression too deep");
    const tok = peek();
    if (!tok) throw new Error("Unexpected end of expression");

    if (tok.type === "num") {
      consume();
      const val = tok.value;
      return () => val;
    }

    if (tok.type === "id") {
      consume();
      const name = tok.value;
      if (matchOp("(")) {
        const fn = Object.prototype.hasOwnProperty.call(MOLANG_FUNCS, name) ? MOLANG_FUNCS[name] : null;
        if (!fn) throw new Error(`Unsupported Molang function: ${name}`);
        const argFns = [];
        if (!matchOp(")")) {
          do {
            argFns.push(parseTernary(depth + 1));
          } while (matchOp(","));
          if (!matchOp(")")) throw new Error("Expected ')' after arguments");
        }
        return (ctx) => fn(...argFns.map((f) => f(ctx)));
      }
      // Validate identifier eagerly at compile time
      resolveIdentifier(name, { t: 0, headYaw: 0, headPitch: 0 });
      return (ctx) => resolveIdentifier(name, ctx);
    }

    if (matchOp("(")) {
      const inner = parseTernary(depth + 1);
      if (!matchOp(")")) throw new Error("Expected ')'");
      return inner;
    }

    throw new Error(`Unexpected token: ${tok.value}`);
  }

  const evaluator = parseTernary(0);
  if (pos !== tokens.length) throw new Error("Trailing tokens in expression");
  return evaluator;
}

function compileMolang(rawExpr) {
  if (exprCache.has(rawExpr)) return exprCache.get(rawExpr);

  const src = String(rawExpr).trim();
  if (!src || src.length > MAX_EXPR_LEN) {
    const zero = () => 0;
    exprCache.set(rawExpr, zero);
    return zero;
  }

  let fn;
  try {
    const tokens = tokenizeMolang(src);
    if (!tokens || tokens.length === 0) {
      fn = () => 0;
    } else {
      const evaluator = parseMolang(tokens);
      fn = (t, headYaw, headPitch) => Number(evaluator({ t, headYaw, headPitch })) || 0;
    }
  } catch {
    fn = () => 0;
  }
  exprCache.set(rawExpr, fn);
  return fn;
}

export function evalMolang(val, t, headYaw = 0, headPitch = 0) {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (typeof val === "string") {
    const n = Number(val);
    if (!Number.isNaN(n) && val.trim() !== "") return n;
    try {
      const r = compileMolang(val)(t, headYaw, headPitch);
      return Number.isFinite(r) ? r : 0;
    } catch {
      return 0;
    }
  }
  return 0;
}

function evalVec3(raw, t, def, headYaw, headPitch) {
  if (raw == null) return [def[0], def[1], def[2]];
  if (typeof raw === "number" || typeof raw === "string") {
    const v = evalMolang(raw, t, headYaw, headPitch);
    return [v, v, v];
  }
  if (Array.isArray(raw)) {
    return [
      evalMolang(raw[0] ?? def[0], t, headYaw, headPitch),
      evalMolang(raw[1] ?? def[1], t, headYaw, headPitch),
      evalMolang(raw[2] ?? def[2], t, headYaw, headPitch),
    ];
  }
  if (typeof raw === "object") {
    if ("vector" in raw) return evalVec3(raw.vector, t, def, headYaw, headPitch);
    if ("post" in raw) return evalVec3(raw.post, t, def, headYaw, headPitch);

    // Keyframe map { "0.0": ..., "0.25": ... }
    const kfs = [];
    for (const [k, v] of Object.entries(raw)) {
      const kt = parseFloat(k);
      if (!Number.isNaN(kt)) kfs.push([kt, v]);
    }
    if (!kfs.length) return [def[0], def[1], def[2]];
    kfs.sort((a, b) => a[0] - b[0]);

    if (t <= kfs[0][0]) {
      const v0 = kfs[0][1];
      return evalVec3(v0 && typeof v0 === "object" && "post" in v0 ? v0.post : v0, t, def, headYaw, headPitch);
    }
    if (t >= kfs[kfs.length - 1][0]) {
      const vl = kfs[kfs.length - 1][1];
      return evalVec3(vl && typeof vl === "object" && "post" in vl ? vl.post : vl, t, def, headYaw, headPitch);
    }

    for (let i = 0; i < kfs.length - 1; i++) {
      const [t0, v0] = kfs[i];
      const [t1, v1] = kfs[i + 1];
      if (t >= t0 && t <= t1) {
        const p0 = evalVec3(v0 && typeof v0 === "object" && "post" in v0 ? v0.post : v0, t, def, headYaw, headPitch);
        const p1 = evalVec3(v1 && typeof v1 === "object" && "pre" in v1 ? v1.pre : v1, t, def, headYaw, headPitch);
        const dt = Math.max(1e-6, t1 - t0);
        let u = (t - t0) / dt;
        if (v0 && typeof v0 === "object" && v0.lerp_mode === "catmullrom") {
          u = u * u * (3 - 2 * u);
        }
        return [
          p0[0] + (p1[0] - p0[0]) * u,
          p0[1] + (p1[1] - p0[1]) * u,
          p0[2] + (p1[2] - p0[2]) * u,
        ];
      }
    }
  }
  return [def[0], def[1], def[2]];
}

export function getAnimationLength(anim) {
  if (!anim) return 1.0;
  if (typeof anim.animation_length === "number" && anim.animation_length > 0) {
    return anim.animation_length;
  }
  let maxT = 0;
  const bones = anim.bones || {};
  for (const track of Object.values(bones)) {
    if (!track || typeof track !== "object") continue;
    for (const ch of ["rotation", "position", "scale"]) {
      const raw = track[ch];
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        for (const k of Object.keys(raw)) {
          const kt = parseFloat(k);
          if (!Number.isNaN(kt) && kt > maxT) maxT = kt;
        }
      }
    }
  }
  return maxT > 0 ? maxT : 2.0;
}

export function evaluateAnimation(anim, rawTime, headYaw = 0, headPitch = 0, forceLoop = true) {
  if (!anim || !anim.bones) return {};
  const len = getAnimationLength(anim);
  let t = rawTime;
  const loopMode = anim.loop;

  if (len > 1e-6) {
    if (loopMode === true || (forceLoop && loopMode !== "hold_on_last_frame")) {
      t = ((t % len) + len) % len;
    } else if (loopMode === "hold_on_last_frame") {
      t = Math.min(Math.max(0, t), len);
    } else {
      t = Math.min(Math.max(0, t), len);
    }
  }

  const out = {};
  for (const [bname, tracks] of Object.entries(anim.bones)) {
    if (!tracks || typeof tracks !== "object") continue;
    out[bname] = {
      rotation: evalVec3(tracks.rotation, t, [0, 0, 0], headYaw, headPitch),
      position: evalVec3(tracks.position, t, [0, 0, 0], headYaw, headPitch),
      scale: evalVec3(tracks.scale, t, [1, 1, 1], headYaw, headPitch),
    };
  }
  return out;
}

export function mergePoses(basePose, overlayPose) {
  const merged = {};
  for (const [b, p] of Object.entries(basePose || {})) {
    merged[b] = {
      rotation: [...p.rotation],
      position: [...p.position],
      scale: [...p.scale],
    };
  }
  for (const [b, p] of Object.entries(overlayPose || {})) {
    if (!merged[b]) {
      merged[b] = {
        rotation: [...p.rotation],
        position: [...p.position],
        scale: [...p.scale],
      };
    } else {
      merged[b].rotation[0] += p.rotation[0];
      merged[b].rotation[1] += p.rotation[1];
      merged[b].rotation[2] += p.rotation[2];
      merged[b].position[0] += p.position[0];
      merged[b].position[1] += p.position[1];
      merged[b].position[2] += p.position[2];
      merged[b].scale[0] *= p.scale[0];
      merged[b].scale[1] *= p.scale[1];
      merged[b].scale[2] *= p.scale[2];
    }
  }
  return merged;
}
