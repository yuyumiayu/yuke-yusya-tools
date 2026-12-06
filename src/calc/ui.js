(function(){
  const W = JSON.parse(document.getElementById("data-w").textContent).filter(x=>x.base.atk!==null);
  const A = JSON.parse(document.getElementById("data-a").textContent).filter(x=>x.base.def!==null);
  const I = JSON.parse(document.getElementById("data-i").textContent);
  const R = JSON.parse(document.getElementById("data-r").textContent);
  const TG = JSON.parse(document.getElementById("data-t").textContent);   // 目標ステータス
  const $ = id => document.getElementById(id);
  const LBL = {hp:"HP",atk:"攻",def:"防",eva:"回",luk:"運"};
  const KEY_LV = new Set([1,8,10,12,14,50]);
  const listOf = t => t[0]==="w" ? W : A;
  const mode = {w:"plain", a:"plain"};
  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

  // 選択肢と候補の一覧のまとまり。武器・防具はレア度ごと。道具は葉・大葉・実・熟実・グミ・キャンディを種類ごと（レア度は見ない）に
  // まとめ、それ以外はレア度ごと（メンテナー判断：道具はレア度を意識しない）。データにあるまとまりだけを、種類→☆の小さい順に並べる
  const KINDS = [["葉","の木の葉"], ["大葉","の木の大葉"], ["実","の木の実"], ["熟実","の木の熟実"], ["グミ","グミ"], ["キャンディ","キャンディ"]];   // [名前, 道具の名前の終わり]
  const groupName = (x, byKind) => (byKind && (KINDS.find(([, end]) => x.name.endsWith(end)) || [])[0]) || "☆" + x.rarity;
  function groupsOf(list, byKind){                            // [[まとまりの名前, [[装備, 番号]…]]…]。中は元の順
    const g = new Map();
    list.forEach((x, idx) => { const n = groupName(x, byKind); if (!g.has(n)) g.set(n, []); g.get(n).push([x, idx]); });
    const order = n => { const k = KINDS.findIndex(([m]) => m === n); return k >= 0 ? k - KINDS.length : +n.slice(1); };
    return [...g].sort((p, q) => order(p[0]) - order(q[0]));
  }
  function fill(sel, list, none, byKind){
    sel.innerHTML = `<option value="">${none}</option>` + groupsOf(list, byKind).map(([n, xs]) =>
      `<optgroup label="${n}">` + xs.map(([x,idx])=>`<option value="${idx}">${esc(x.name)}</option>`).join("") + "</optgroup>").join("");
  }
  ["w","a"].forEach(t=>{ fill($(t), listOf(t), "なし"); fill($(t+"1"), listOf(t), "選ぶ"); fill($(t+"2"), listOf(t), "選ぶ"); });
  fill($("i1"), I, "なし", true); fill($("i2"), I, "なし", true);
  // 総当たりの合成で固定する素材の選択（値は名前。保存も名前で持つ）
  ["w","a"].forEach(t => {
    $("xf"+t).innerHTML = `<option value="">固定しない</option>` + groupsOf(listOf(t)).map(([n, xs]) => `<optgroup label="${n}">` +
      xs.map(([x]) => `<option value="${esc(x.name)}">${esc(x.name)}</option>`).join("") + "</optgroup>").join("");
  });

  const pick = id => { const v = $(id).value; return v === "" ? null : (id[0]==="i" ? I : listOf(id))[+v]; };
  const maxOf = x => x && x.max_enhance ? x.max_enhance : 0;
  // 合成（"ws"/"as"）の最大は、素材が強化値MAXのときの合成後の値＋神の祝福+3
  const synthOf = t => { const g1 = pick(t+"1"), g2 = pick(t+"2");
    return g1 && g2 ? synth(g1, maxOf(g1), g2, maxOf(g2), 0) : null; };
  const maxFor = t => { if (t.length === 2 && t[1] === "s"){ const s = synthOf(t[0]); return s ? s.enh + BLESS_MAX : 0; } return maxOf(pick(t)); };
  // 数字の欄：入力中（フォーカスがある間）は欄に書き戻さない。範囲外なら端の値で計算し、欄から離れたら整える。
  // 空欄のあいだは、打ち直す前（欄に入ったとき）の値で計算し、空欄のまま離れたらその値に戻す
  const lastEnh = {};                                         // 強化値の欄（"w"/"a"/"ws"/"as"）の最後に使った値
  let editing = null, beforeEnh = {}, beforeXlv = 50;
  document.addEventListener("focusin", e => { editing = e.target; beforeEnh = {...lastEnh}; beforeXlv = xlvLast; });
  function clampEnh(t){
    const inp = $(t+"e"), mx = maxFor(t);
    let v = parseInt(inp.value,10); if (isNaN(v)) v = (inp === editing ? beforeEnh[t] : lastEnh[t]) ?? 0;
    v = Math.max(0, Math.min(mx, v)); lastEnh[t] = v;
    if (inp !== editing) inp.value = v;
    inp.max = mx; return v;
  }
  const sgn = v => (v>0?"+":"") + v;
  const fmt = v => Number.isInteger(v) ? String(v) : v.toFixed(1);
  const vecText = (v, main) => K.filter(k=>k!==main && v[k]!==0).map(k=>LBL[k]+sgn(v[k])).join(" ");
  const strip = s => s.replace(/\*\d+/g,"");
  function gearHint(x, main){
    if(!x) return "";
    const p = [(main==="atk" ? "攻撃力" : "防御力") + x.base[main]];
    const b = vecText(x.base, main); if (b) p.push("出発時 " + b);
    const g = vecText(x.growth); if (g) p.push("成長 " + g);
    if (x.ability) p.push(strip(x.ability));
    return p.join(" ／ ");
  }
  // 効果がランダムな道具（チョコ3種）は計算に入れられない。選んだときはそう出し、総当たりの候補にも入れない（メンテナー判断）
  const isRandom = x => /ランダム/.test(x.base_text || "");
  function itemHint(x){
    if(!x) return "";
    const p = [];
    if (x.base_text) p.push(strip(x.base_text));
    if (x.growth_text) p.push("成長 " + x.growth_text);
    if (isRandom(x)) p.push("※この効果は計算に入れていません");
    return p.join(" ／ ");
  }
  function duration(min){
    const h = Math.floor(min/60), m = min%60;
    let s = (h ? `${h}時間` : "") + (m || !h ? `${m}分` : "");
    if (h >= 48) s += `（約${(min/1440).toFixed(1)}日）`;
    return s;
  }

  // 武器・防具スロットの装備と強化値を決める
  function slot(t){
    const main = t==="w" ? "atk" : "def";
    if (mode[t] === "plain"){
      const g = pick(t), e = clampEnh(t);
      $(t+"h").textContent = g ? gearHint(g, main) + ` ／ 最大+${maxOf(g)}` : "";
      return {g, e};
    }
    const s = synthOf(t), e = clampEnh(t+"s");
    if (!s){
      $(t+"sr").innerHTML = "素材を2つ選ぶと合成結果が出ます。";
      $(t+"h").textContent = "";
      return {g:null, e:0};
    }
    const mx = s.enh + BLESS_MAX;
    $(t+"sr").innerHTML =
      `<span class="big">☆${s.gear.rarity} +${e}</span>` +
      `<dl><dt>強化値</dt><dd>+${e}${e >= mx ? "（MAX）" : `（最大 +${mx}）`}</dd>` +
      `<dt>合成鉱</dt><dd>合成鉱${s.ore}以上</dd>` +
      `<dt>合成時間</dt><dd>${duration(s.minutes)}（素材が強化値MAXのとき）</dd>` +
      `<dt>合成金額</dt><dd>${s.cost.toLocaleString("ja-JP")}G（同上）</dd></dl>`;
    $(t+"h").textContent = gearHint(s.gear, main);
    return {g: s.gear, e};
  }

  let xlvLast = 50;                                           // 並べ替えのレベル（1〜99）。空欄なら打ち直す前の値
  const xlvVal = () => { const v = parseInt($("xlv").value,10);
    xlvLast = isNaN(v) ? ($("xlv") === editing ? beforeXlv : xlvLast) : Math.max(1, Math.min(99, v)); return xlvLast; };
  const FIELDS = ["w","we","a","ae","i1","i2","w1","w2","wse","a1","a2","ase"];
  const PICKS = ["w","a","i1","i2","w1","w2","a1","a2"];
  const listFor = k => k[0]==="i" ? I : listOf(k);
  // 名前で保存する前の保存内容は、道具を番号で持っている。その並びは、グミ・キャンディを戻した今の並びと同じ。
  // 道具の行を途中に足したり消したりするときは、ここを前の並び（今の46件）のまま残す
  const OLD_ITEMS = I.map(g=>g.name);
  const SWEEP = ["w","a","i1","i2"];
  function save(){
    const s = {mode, sweep:SWEEP.filter(k=>$(k+"x").checked), xs:$("xs").value, xlv:$("xlv").value, xn4:$("xn4").checked,
               xsw:$("xsw").checked, xsa:$("xsa").checked, xcap:$("xcap").value,
               xfw:$("xfw").value, xfwe:$("xfwe").value, xfa:$("xfa").value, xfae:$("xfae").value};
    FIELDS.forEach(k=>s[k]=$(k).value);
    ["w","a","ws","as"].forEach(t=>{ if (s[t+"e"] === "" && lastEnh[t] != null) s[t+"e"] = String(lastEnh[t]); });   // 入力中の空欄は直前の値で保存
    s.xlv = String(xlvVal());
    // 装備・道具は名前でも保存する（データの行が増減しても選択がずれないように）
    s.names = {}; PICKS.forEach(k=>{ const g = pick(k); s.names[k] = g ? g.name : ""; });
    s.ab = {a:sets.a, b:sets.b, on:active};                   // A・B の装備と、選んでいる方（欄に出ているのは選んでいる方）
    s.lvd = lvDiff;                                           // レベル別の予測でもう一方との差を出すか
    try{ localStorage.setItem("yuke-calc-v2", JSON.stringify(s)); }catch(e){}
  }
  function load(){
    let s=null; try{ s = JSON.parse(localStorage.getItem("yuke-calc-v2")||"null"); }catch(e){}
    if (!s || typeof s !== "object" || Array.isArray(s)) s = null;      // こわれた保存内容は使わない
    if(!s){ s = {w:String(W.findIndex(x=>x.name==="正宗")),we:"0",a:String(A.findIndex(x=>x.name==="ハイランドメイル")),ae:"60",i1:String(I.findIndex(x=>x.name==="生命の木の大葉")),i2:String(I.findIndex(x=>x.name==="体力の木の大葉"))}; }
    if (s.names && typeof s.names === "object") PICKS.forEach(k=>{ const n = s.names[k]; if (typeof n === "string") s[k] = n ? String(listFor(k).findIndex(g=>g.name===n)) : ""; });
    else ["i1","i2"].forEach(k=>{ if (s[k]) s[k] = String(I.findIndex(g=>g.name===OLD_ITEMS[+s[k]])); });
    FIELDS.forEach(k=>{ if(s[k]!==undefined) $(k).value = s[k] === "-1" ? "" : s[k]; });
    ["w","a"].forEach(t=>{ const m = s.mode && s.mode[t]; if (m === "plain" || m === "synth") mode[t] = m; });
    if (Array.isArray(s.sweep)) SWEEP.forEach(k=>$(k+"x").checked = s.sweep.includes(k));
    // 選択肢の欄は、選択肢にある値だけ入れる
    const setSel = (id, v) => { if ([...$(id).options].some(o => o.value === v)) $(id).value = v; };
    if (s.xs) setSel("xs", s.xs);
    if (s.xlv) $("xlv").value = s.xlv;
    if (s.xn4 !== undefined) $("xn4").checked = s.xn4;
    if (s.xsw !== undefined) $("xsw").checked = s.xsw;
    if (s.xsa !== undefined) $("xsa").checked = s.xsa;
    if (s.xcap) setSel("xcap", s.xcap);
    ["xfw","xfa"].forEach(k => { if (typeof s[k] === "string") setSel(k, s[k]); });
    ["xfwe","xfae"].forEach(k => { if (s[k] !== undefined) $(k).value = s[k]; });
    // 前の形（cmp：比較用に残した B。欄は A）も読む
    const ab = s.ab && typeof s.ab === "object" ? s.ab : null;
    sets = {a: ab && snapOK(ab.a) ? ab.a : null, b: ab ? (snapOK(ab.b) ? ab.b : null) : (snapOK(s.cmp) ? s.cmp : null)};
    active = ab && ab.on === "b" ? "b" : "a";
    lvDiff = s.lvd === true;
  }
  function syncControls(){
    ["w","a"].forEach(t=>{
      $(t+"-plain").hidden = mode[t] !== "plain"; $(t+"-synth").hidden = mode[t] !== "synth";
      document.querySelectorAll(`[data-slot="${t}"]`).forEach(b=>b.setAttribute("aria-checked", b.dataset.mode===mode[t]));
    });
  }

  // ===== 比較（A・B の2セット） =====
  // そうびの欄に出すのは選んでいる方（active）。もう一方は装備の名前と強化値で持つ（データの行が増減してもずれない）。
  // 武器・防具は null（なし）、{name, e}（そのまま）、{parts:[素材1, 素材2], e}（合成。e は祝福込み）。道具は名前か null
  let sets = {a:null, b:null}, active = "a";
  const shown = () => active === "b" && !sets.b ? "a" : active;
  let lvDiff = false;                                          // レベル別の予測でもう一方との差を出すか   // B がないまま B を選んでいるときは、欄は A のまま
  const gearSnap = s => !s.g ? null : s.g.parts ? {parts:[...s.g.parts], e:s.e} : {name:s.g.name, e:s.e};
  const snapNow = () => ({w:gearSnap(cur.ws), a:gearSnap(cur.as), i:[cur.i1, cur.i2].map(x => x ? x.name : null)});
  // 保存内容から読むときは形を確かめる（合わなければ、そのセットはなし）
  function snapOK(x){
    const g = v => v === null || (!!v && typeof v === "object" && Number.isInteger(v.e) && v.e >= 0 &&
      (typeof v.name === "string" || (Array.isArray(v.parts) && v.parts.length === 2 && v.parts.every(n => typeof n === "string"))));
    return !!x && typeof x === "object" && g(x.w) && g(x.a) && Array.isArray(x.i) && x.i.length === 2 && x.i.every(n => n === null || typeof n === "string");
  }
  // 残した装備を計算に使える形にする。データにない名前は「なし」、強化値は上限まで
  function gearOf(t, v){
    const find = n => listOf(t).find(g => g.name === n), lim = (e, mx) => Math.max(0, Math.min(mx, e));
    if (!v) return {g:null, e:0};
    if (v.parts){
      const [g1, g2] = v.parts.map(find); if (!g1 || !g2) return {g:null, e:0};
      const s = synth(g1, maxOf(g1), g2, maxOf(g2), 0); return {g:s.gear, e:lim(v.e, s.enh + BLESS_MAX)};
    }
    const g = find(v.name); return g ? {g, e:lim(v.e, maxOf(g))} : {g:null, e:0};
  }
  // 装備を「そうび」の欄に入れる（A と B を切り替えるときと、総当たりの「反映」で使う）
  function putGear(t, v){
    const L = listOf(t), idx = n => { const k = L.findIndex(g => g.name === n); return k < 0 ? "" : String(k); };
    if (v && v.parts){ mode[t] = "synth"; v.parts.forEach((n, j) => $(t+(j+1)).value = idx(n)); $(t+"se").value = v.e; }
    else { mode[t] = "plain"; $(t).value = v ? idx(v.name) : ""; $(t+"e").value = v ? v.e : 0; }
  }
  const putItem = (k, n) => { const j = n ? I.findIndex(g => g.name === n) : -1; $(k).value = j < 0 ? "" : String(j); };

  // ===== 合成装備のプリセット（localStorage yuke-calc-presets） =====
  // 武器・防具ごとに [{name, parts:[素材1, 素材2], e}]（e は合成後の強化値、祝福込み）。名前は重ならない（同じ名前で保存すると上書き）。
  // 名前が空欄なら「素材1＋素材2」。総当たりでは候補の「プリセット」のまとまりに入り、強化値はそのまま使う
  const PK = "yuke-calc-presets";
  const presetOK = p => !!p && typeof p === "object" && typeof p.name === "string" && !!p.name.trim() && p.name.length <= 40 &&
    Array.isArray(p.parts) && p.parts.length === 2 && p.parts.every(n => typeof n === "string") && Number.isInteger(p.e) && p.e >= 0;
  let presets = {w:[], a:[]};
  try{ const s = JSON.parse(localStorage.getItem(PK) || "{}") || {};
    ["w","a"].forEach(t => { if (Array.isArray(s[t])) presets[t] = s[t].filter(presetOK); }); }catch(e){}
  const savePresets = () => { try{ localStorage.setItem(PK, JSON.stringify(presets)); }catch(e){} };
  // 計算に使う形 {g, e, pre}。素材がデータにないものは null（gearOf が「なし」にする）
  const presetGear = (t, p) => { const v = gearOf(t, {parts:p.parts, e:p.e}); return v.g ? {g:v.g, e:v.e, pre:p.name} : null; };
  const sameParts = (x, y) => x.length === y.length && [...x].sort().join("\n") === [...y].sort().join("\n");
  function fillPresets(t){
    $(t+"pre").innerHTML = `<option value="">${presets[t].length ? "呼び出す" : "（まだありません）"}</option>` +
      presets[t].map((p, k) => `<option value="${k}"${presetGear(t, p) ? "" : " disabled"}>${esc(p.name)} +${p.e}</option>`).join("");
  }
  // 削除の1回目を押した状態（押したプリセットの名前）。戻すとボタンは「削除」
  const delArm = {w:null, a:null}, delTimer = {w:0, a:0};
  const disarm = t => { clearTimeout(delTimer[t]); delArm[t] = null; $(t+"pdel").textContent = "削除"; $(t+"pdel").classList.remove("arm"); };
  // 欄の合成装備がプリセットと同じなら、そのプリセットを選んだ状態にする。保存は素材が2つそろっているときだけ
  function syncPresets(){
    ["w","a"].forEach(t => {
      if (delArm[t]) disarm(t);                                  // 欄が変わったら削除の1回目は取り消す
      const s = t === "w" ? cur.ws : cur.as, on = mode[t] === "synth" && !!s.g;
      const k = on ? presets[t].findIndex(p => sameParts(p.parts, s.g.parts) && p.e === s.e) : -1;
      $(t+"pre").value = k < 0 ? "" : String(k);
      $(t+"pdel").disabled = k < 0; $(t+"psave").disabled = !on;
      $(t+"pn").placeholder = on ? `名前（空欄なら ${s.g.name}）` : "名前";
    });
  }
  // セットを欄に入れる。使っていない方のモード（そのまま／合成）の欄は空にする（前のセットの装備を残さない）
  const clearGear = t => { [t, t+"1", t+"2"].forEach(id => $(id).value = ""); $(t+"e").value = $(t+"se").value = 0; };
  const putSet = x => { ["w", "a"].forEach(t => { clearGear(t); putGear(t, x[t]); }); putItem("i1", x.i[0]); putItem("i2", x.i[1]); };
  const setOf = x => ({ws:gearOf("w", x.w), as:gearOf("a", x.a), its:x.i.map(n => n && I.find(g => g.name === n) || null)});
  // A・B：{s:装備, r, f}。B がなければ null。切り替えのボタン、森の欄の差、比較の欄を出す
  function renderAB(A, B){
    const sh = shown(), empty = active === "b" && !sets.b;
    $("taba").innerHTML = `<b>A</b>${A.f.score}点`; $("tabb").innerHTML = B ? `<b>B</b>${B.f.score}点` : "<b>B</b>なし";
    ["a", "b"].forEach(k => $("tab"+k).setAttribute("aria-selected", String(active === k)));
    $("eqbody").hidden = empty; $("eqnew").hidden = !empty; $("delb").hidden = !(active === "b" && sets.b);
    $("vsb").hidden = $("cmp").hidden = !B;
    if (!B) return;
    const [me, ot, OT] = sh === "a" ? [A, B, "B"] : [B, A, "A"], d = me.f.score - ot.f.score;
    $("vsb").innerHTML = d === 0 ? `${OT} と同じ点数` : `${OT} より <span class="${d > 0 ? "ok" : "ng"}">${Math.abs(d)}点${d > 0 ? "高い" : "低い"}</span>`;
    const gt = s => s.g ? `${esc(s.g.name)} +${s.e}` : "なし";
    const it = s => s.its.filter(Boolean).map(x => esc(x.name)).join("・") || "なし";
    const card = (k, x) => `<div class="cset${sh === k ? " on" : ""}"><div class="ct"><span class="bdg">${k.toUpperCase()}</span></div>` +
      `<div class="cs"><span class="n">${x.f.score}</span><span class="of">/ 99</span></div>` +
      `<ul><li><span>武器</span>${gt(x.s.ws)}</li><li><span>防具</span>${gt(x.s.as)}</li><li><span>道具</span>${it(x.s)}</li></ul>` +
      (x.r.start > 1 ? `<p class="c4">出発 Lv${x.r.start}（経験値+${x.r.exp}）</p>` : "") +
      `<p class="c4 ${x.f.ok4 ? "ok" : "ng"}">${x.f.ok4 ? "4F切捨基準クリア" : "4F切捨基準に届かない"}</p></div>`;
    $("cmpcards").innerHTML = card("a", A) + card("b", B);
    // 片方だけが満たす採点の項目。「Lv1」の条件は出発時レベルで判定するので、出発時レベルが上がっているときは「出発時」と書く
    // （ほかの条件は Lv8 以上、出発時レベルは Lv6 まで）
    const lv = L => L < 8 && (A.r.start > 1 || B.r.start > 1) ? "出発時" : "Lv" + L;
    const yn = ok => `<span class="${ok ? "y" : "n"}">${ok ? "✓" : "・"}</span>`;
    const diffs = A.f.crit.map((x, k) => [x, B.f.crit[k]]).filter(([x, y]) => x.ok !== y.ok);
    $("cmpdh").textContent = "点数が違う項目";
    $("cmpdiff").innerHTML = diffs.length ? diffs.map(([x, y]) => `<li><span class="who">A${yn(x.ok)} B${yn(y.ok)}</span>` +
      `<span>${LBL[x.key]} ${x.conds.map(([L, v]) => `${lv(L)}≥${v}`).join(" かつ ")}<small>${x.note}（A ${x.vals.join("・")} ／ B ${y.vals.join("・")}）</small></span>` +
      `<span class="pt ${x.ok ? "ok" : "ng"}">${x.ok ? "+" : "−"}${x.pt}点</span></li>`).join("")
      : `<li class="none">なし</li>`;
  }

  // ===== 目標ステータス（data/targets.json） =====
  // 目標のレベルでの値を A（と B）について出す。届かない値は赤にして、足りない分を添える
  function renderGoals(ra, rb){
    $("goal").hidden = !TG.length;
    const sets = [["a", ra], ...(rb ? [["b", rb]] : [])];
    $("goals").innerHTML = TG.map(t => {
      const ks = K.filter(k => t.need[k] != null);
      const rows = sets.map(([c, r]) => {
        const s = r.at(t.lv), ok = ks.every(k => s[k] >= t.need[k]);
        return `<tr>${rb ? `<td class="ab"><span class="bdg">${c.toUpperCase()}</span></td>` : ""}` +
          ks.map(k => s[k] >= t.need[k] ? `<td>${s[k]}</td>` : `<td class="ng">${s[k]}<small>−${t.need[k] - s[k]}</small></td>`).join("") +
          `<td class="r ${ok ? "ok" : "ng"}">${ok ? "達成" : "未達"}</td></tr>`;
      }).join("");
      return `<div class="gt"><h3>${esc(t.name)}<span>Lv${t.lv}</span></h3><table class="stat"><thead><tr>${rb ? '<th class="ab"></th>' : ""}` +
        ks.map(k => `<th>${LBL[k]}≥${t.need[k]}</th>`).join("") + `<th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
    }).join("");
  }

  let cur = null;                                             // 今の選択（総当たりで固定する欄に使う）
  function render(){
    syncControls();
    const ws = slot("w"), as = slot("a");
    const i1 = pick("i1"), i2 = pick("i2");
    cur = {ws, as, i1, i2};
    syncPresets();
    $("i1h").textContent = itemHint(i1); $("i2h").textContent = itemHint(i2);
    if (MOCHI_ONCE && isMochi(i1) && isMochi(i2)){                 // 力餅は2つ持っても効果は1つ分（engine.js MOCHI_ONCE）
      const w = document.createElement("span"); w.className = "ng"; w.textContent = "※2つ目の力餅は効果が出ません";
      $("i2h").append(document.createElement("br"), w);
    }
    const res = resonances(ws.g, as.g, R);
    const r = build(ws.g, ws.e, as.g, as.e, [i1,i2], res);
    const m = r.mods, fx = [];
    if (m.wBase!==1) fx.push(`武器の基本値 ×${fmt(m.wBase)}`);
    if (m.wGrow!==1) fx.push(`武器の成長補正 ×${fmt(m.wGrow)}`);
    if (m.aBase!==1) fx.push(`防具の基本値 ×${fmt(m.aBase)}`);
    if (m.aGrow!==1) fx.push(`防具の成長補正 ×${fmt(m.aGrow)}`);
    if (r.exp) fx.push(`出発時レベル Lv${r.start}（経験値+${r.exp}）`);
    if (r.kago.atk) fx.push("戦いの神様の加護（武器なし。攻+2〜3、計算は+2.5）");
    if (r.kago.def) fx.push("守りの神様の加護（防具なし。防+2〜3、計算は+2.5）");
    $("fx").textContent = fx.length ? "効果中：" + fx.join("、") : "";
    const resTxt = x => x.calc && x.calc.pending ? `${x.name}（ステータスへの効果は未反映）`
      : x.calc ? `${x.name}（${x.effect}）` : x.name;
    $("rx").textContent = res.length ? "共鳴：" + res.map(resTxt).join("、") : "";

    const f = forest(r);
    $("scn").textContent = f.score;
    $("sc").classList.toggle("off", !f.ok4);
    const cutTxt = arr => arr.map(c=>`${c.name} ${c.conds.map(([L,v],j)=>`Lv${L} ${c.vals[j]}/${v}`).join("・")}`).join("、");
    $("c4").innerHTML = f.ok4 ? `<b class="ok">4F切捨基準クリア</b>`
      : `<b class="ng">4F切捨基準に届かない</b><br><span class="ng">${cutTxt(f.cut4.filter(c=>!c.ok))}</span>`;
    $("c8").innerHTML = (f.ok8 ? `<b class="ok">8F切捨基準クリア</b>` : `<b class="ng">8F切捨基準に届かない</b>`) + `<br><span style="color:var(--muted)">${cutTxt(f.cut8)}</span>`;
    const maxes = {hp:26, atk:37, def:36};
    $("bars").innerHTML = ["hp","atk","def"].map(k=>`<span>${LBL[k]}</span><span class="bar"><i style="width:${f.sub[k]/maxes[k]*100}%"></i></span><span class="v">${f.sub[k]}/${maxes[k]}</span>`).join("");
    $("crit").innerHTML = f.crit.map(c=>`<li class="${c.ok?"":"off"}"><span>${c.ok?"✓":"・"}</span><span class="pt">${c.pt}点</span><span>${LBL[c.key]} ${c.conds.map(([L,v],j)=>`Lv${L}≥${v}（${c.vals[j]}）`).join(" かつ ")}<small>${c.note}</small></span></li>`).join("");

    const rows = [["基本値", r.base, sgn], ["成長補正", r.corr, sgn], ["Lv1", r.at(1), String], ["成長値", r.grow, fmt]];
    if (K.some(k=>r.resBase[k])) rows.splice(1, 0, ["うち共鳴", r.resBase, sgn]);
    if (r.start > 1) rows.splice(rows.length-1, 0, [`出発時 Lv${r.start}`, r.at(r.start), String]);
    $("st").innerHTML = rows.map(([n,v,f2])=>`<tr><td class="lbl">${n}</td>${K.map(k=>`<td>${f2(v[k])}</td>`).join("")}</tr>`).join("");
    // 欄に出ている方は欄から、もう一方は持っている装備から計算する
    const sh = shown(), ok = sh === "a" ? "b" : "a";
    sets[sh] = snapNow();
    if (!sets.a) sets.a = sets[sh];
    const here = {s:{ws:cur.ws, as:cur.as, its:[cur.i1, cur.i2]}, r, f};
    const other = sets[ok] && (x => { const s = setOf(x), ro = build(s.ws.g, s.ws.e, s.as.g, s.as.e, s.its, resonances(s.ws.g, s.as.g, R)); return {s, r:ro, f:forest(ro)}; })(sets[ok]);
    // レベル別の予測。B があるときは「A だけ／B との差」を切り替える。差は選んでいる方−もう一方で、値の下に小さく出す（0なら出さない）
    $("lvsw").hidden = !other;
    $("lvone").textContent = `${sh.toUpperCase()} だけ`; $("lvdiff").textContent = `${ok.toUpperCase()} との差`;
    $("lvone").setAttribute("aria-pressed", String(!lvDiff)); $("lvdiff").setAttribute("aria-pressed", String(lvDiff));
    const ro = lvDiff && other ? other.r : null;
    const dif = (v, w) => { const d = v - w; return d ? `<small class="${d > 0 ? "ok" : "ng"}">${d > 0 ? "+" : "−"}${Math.abs(d)}</small>` : ""; };
    let h = "";
    for (let L=r.start; L<=99; L++){ const s = r.at(L), o = ro && ro.at(L); h += `<tr class="${KEY_LV.has(L)||L===r.start?"key":""}"><td>${L}${L===r.start && L>1 ? "（出発）" : ""}</td>${K.map(k=>`<td>${s[k]}${o ? dif(s[k], o[k]) : ""}</td>`).join("")}</tr>`; }
    $("lv").innerHTML = h;
    const A = sh === "a" ? here : other, B = sh === "a" ? other : here;
    renderAB(A, B);
    renderGoals(A.r, B && B.r);
    sweepInfo();
    save();
  }

  document.querySelectorAll(".enh button").forEach(b=>b.addEventListener("click",()=>{
    const t = b.dataset.t, inp = $(t+"e"), cur = parseInt(inp.value,10);
    inp.value = b.dataset.d==="max" ? maxFor(t) : (isNaN(cur) ? beforeEnh[t] ?? lastEnh[t] ?? 0 : cur) + (+b.dataset.d);
    render();
  }));
  document.querySelectorAll("[data-slot]").forEach(b=>b.addEventListener("click",()=>{ mode[b.dataset.slot] = b.dataset.mode; render(); }));
  FIELDS.forEach(id=>$(id).addEventListener(/e$/.test(id) ? "input" : "change", render));
  FIELDS.filter(id=>/e$/.test(id)).forEach(id=>$(id).addEventListener("focusout", () => { editing = null; render(); }));
  // ===== 総当たり =====
  const CK = "yuke-calc-cands";                               // 候補から外した装備・道具の名前と、指定した強化値（enh）
  const CL = {w:W, a:A, i:I.filter(x => !isRandom(x))};
  const rnd = I.filter(isRandom).map(x => x.name);
  $("ci-note").hidden = !rnd.length;
  $("ci-note").textContent = `${rnd.join("・")}は効果がランダムなので入れていません。`;
  // 保存内容は形を確かめてから使う（こわれた部分は初めの状態に戻す。強化値は0以上の整数だけ）
  const strs = v => Array.isArray(v) ? v.filter(x => typeof x === "string") : [];
  const enhs = v => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter(([, x]) => Number.isInteger(x) && x >= 0));
  let off = {w:[], a:[], i:[], enh:{w:{}, a:{}}, pre:{w:[], a:[]}};     // pre：候補から外したプリセットの名前
  try{ const s = JSON.parse(localStorage.getItem(CK) || "{}") || {}, p = s.pre && typeof s.pre === "object" ? s.pre : {};
    off = {w:strs(s.w), a:strs(s.a), i:strs(s.i), enh:{w:enhs(s.enh && s.enh.w), a:enhs(s.enh && s.enh.a)}, pre:{w:strs(p.w), a:strs(p.a)}}; }catch(e){}
  const candsOf = t => CL[t].filter(x => !off[t].includes(x.name));
  const PRE_G = "プリセット";                                  // 候補の一覧のまとまりの名前
  const presetsOf = t => t === "i" ? [] : presets[t];
  const presetsOn = t => presetsOf(t).filter(p => !off.pre[t].includes(p.name)).map(p => presetGear(t, p)).filter(Boolean);
  const saveCands = () => { try{ localStorage.setItem(CK, JSON.stringify(off)); }catch(e){} };
  function fillCands(t){
    // 合成装備のプリセットは一番上のまとまり。強化値は保存した値のまま（欄はない）
    const pre = presetsOf(t).length ? `<b data-g="${PRE_G}" role="button" tabindex="0">${PRE_G}</b>` + presetsOf(t).map(p =>
      `<label class="pre"><input type="checkbox" data-pre="${esc(p.name)}"${off.pre[t].includes(p.name) ? "" : " checked"}${presetGear(t, p) ? "" : " disabled"}> ${esc(p.name)} +${p.e}</label>`).join("") : "";
    $("c"+t).querySelector(".clist").innerHTML = pre + groupsOf(CL[t], t === "i").map(([n, xs]) => `<b data-g="${n}" role="button" tabindex="0">${n}</b>` +
      xs.map(([x]) => {
        const ck = `<label><input type="checkbox" value="${esc(x.name)}"${off[t].includes(x.name) ? "" : " checked"}> ${esc(x.name)}</label>`;
        if (t === "i") return ck;
        // 武器・防具：強化値の欄。空欄なら強化値MAX
        const v = off.enh[t][x.name], mx = x.max_enhance || 0;
        return `<div class="crow">${ck}<input type="number" class="cenh" min="0" max="${mx}" inputmode="numeric" data-n="${esc(x.name)}" placeholder="MAX" value="${v == null ? "" : v}" aria-label="${esc(x.name)}の強化値（空欄なら上限+${mx}）" title="空欄なら上限+${mx}"></div>`;
      }).join("")).join("");
  }
  ["w","a","i"].forEach(t => {
    fillCands(t);
    const box = $("c"+t);
    box.querySelector(".clist").addEventListener("change", e => {
      if (e.target.classList.contains("cenh")){                // 強化値：上限を超えたら上限に、空欄なら指定なし（MAX）
        const n = e.target.dataset.n, mx = +e.target.max, v = parseInt(e.target.value, 10);
        if (isNaN(v)){ delete off.enh[t][n]; e.target.value = ""; }
        else { off.enh[t][n] = Math.max(0, Math.min(mx, v)); e.target.value = off.enh[t][n]; }
        saveCands(); return;
      }
      if (e.target.dataset.pre != null){                       // プリセット
        const n = e.target.dataset.pre; off.pre[t] = off.pre[t].filter(x => x !== n); if (!e.target.checked) off.pre[t].push(n);
        saveCands(); sweepInfo(); return;
      }
      const n = e.target.value; off[t] = off[t].filter(x => x !== n); if (!e.target.checked) off[t].push(n);
      saveCands(); sweepInfo();
    });
    // まとまりの見出し（☆1・大葉など）：そのまとまりが全部入っていれば全部外し、そうでなければ全部入れる
    const toggleGroup = g => {
      if (g === PRE_G){
        const names = presetsOf(t).map(p => p.name), allOn = names.every(n => !off.pre[t].includes(n));
        off.pre[t] = allOn ? names : []; saveCands(); fillCands(t); sweepInfo(); return;
      }
      const names = CL[t].filter(x => groupName(x, t === "i") === g).map(x => x.name);
      const allOn = names.every(n => !off[t].includes(n));
      off[t] = off[t].filter(n => !names.includes(n)); if (allOn) off[t].push(...names);
      saveCands(); fillCands(t); sweepInfo();
    };
    box.querySelector(".clist").addEventListener("click", e => { const b = e.target.closest("b[data-g]"); if (b) toggleGroup(b.dataset.g); });
    box.querySelector(".clist").addEventListener("keydown", e => { const b = e.target.closest("b[data-g]"); if (b && (e.key === "Enter" || e.key === " ")){ e.preventDefault(); toggleGroup(b.dataset.g); } });
    box.querySelectorAll("[data-all]").forEach(b => b.addEventListener("click", () => {
      // 全部選ぶ／全部外す／今のゲームにあるものだけ（in_game が false のものを外す）
      const v = b.dataset.all;
      off[t] = v === "1" ? [] : v === "game" ? CL[t].filter(x => x.in_game === false).map(x => x.name) : CL[t].map(x => x.name);
      if (t !== "i") off.pre[t] = v === "0" ? presetsOf(t).map(p => p.name) : [];   // プリセットは手持ちなので「今のゲームにある」
      saveCands(); fillCands(t); sweepInfo();
    }));
  });

  function spec(){
    const x = k => $(k+"x").checked, cap = +$("xcap").value;
    const s = {
      w: x("w") ? {cands:candsOf("w"), synth:$("xsw").checked ? {cap, pin:pinOf("w")} : null, enh:off.enh.w, presets:presetsOn("w")} : {fixed:{g:cur.ws.g, e:cur.ws.e}},
      a: x("a") ? {cands:candsOf("a"), synth:$("xsa").checked ? {cap, pin:pinOf("a")} : null, enh:off.enh.a, presets:presetsOn("a")} : {fixed:{g:cur.as.g, e:cur.as.e}},
      i1: x("i1") ? {all:true} : {fixed:cur.i1},
      i2: x("i2") ? {all:true} : {fixed:cur.i2},
      items: candsOf("i"),
      sort: $("xs").value === "forest" ? {by:"forest"} : {by:"stat", key:$("xs").value, lv:xlvVal()},
      need4: $("xn4").checked, top: 30,
    };
    const nP = itemPairs(s).length, nW = slotList(s.w).length, nA = slotList(s.a).length;
    return {s, nW, nA, nP, total: nW * nA * nP, any: SWEEP.some(x)};
  }
  const nWorkers = Math.max(1, Math.min(navigator.hardwareConcurrency || 2, 8));
  // 1通りあたりの秒数。前に回したときの実測（この端末・ブラウザ）があればそれを使う。なければ 11µs を並列数で割る
  const SK = "yuke-calc-speed";
  const LONG_SEC = 30;                                        // これ以上かかりそうなら注意を出す
  const perCombo = () => { try{ const v = +localStorage.getItem(SK); if (v > 0) return v; }catch(e){} return 11e-6 / nWorkers; };
  // 短い実行は Worker の起動時間が大きく効いて遅めに出るので、2秒以上かかったときだけ覚える
  const learnSpeed = (total, ms) => { if (total > 0 && ms >= 2000) try{ localStorage.setItem(SK, String(ms / 1000 / total)); }catch(e){} };
  let running = null;
  // 合成で片方の素材を固定：選んだ素材と強化値（空欄ならMAX、上限まで）。固定しないなら null
  function pinOf(t){
    const g = listOf(t).find(x => x.name === $("xf"+t).value);
    if (!g) return null;
    const v = parseInt($("xf"+t+"e").value, 10), mx = g.max_enhance || 0;
    return {g, e: isNaN(v) ? mx : Math.max(0, Math.min(mx, v))};
  }
  function sweepInfo(){
    if (!cur) return;
    // 固定の欄：合成を探すときだけ使える。組める相方がいなければ知らせる
    const fm = [];
    ["w","a"].forEach(t => {
      const on = $(t+"x").checked && $("xs"+t).checked, pin = pinOf(t);
      $("xf"+t+"b").classList.toggle("off", !$("xs"+t).checked);
      const g = listOf(t).find(x => x.name === $("xf"+t).value);
      $("xf"+t+"e").max = g ? g.max_enhance || 0 : "";
      if (on && pin && !candsOf(t).some(c => c.name !== pin.g.name && pin.g.rarity + c.rarity <= +$("xcap").value))
        fm.push(`固定した${pin.g.name}（☆${pin.g.rarity}）と組める${t === "w" ? "武器" : "防具"}が候補にありません。合計レア度の上限を上げるか、候補を見直してください。`);
    });
    $("xfm").hidden = !fm.length; $("xfm").textContent = fm.join(" ");
    SWEEP.forEach(k => $(k).closest(".field").classList.toggle("on", $(k+"x").checked));
    // 入れ替える欄のボタンと、欄ごとのまとまり（入れ替えない欄は、何で固定されるかを1行で出す）
    const on = k => $(k+"x").checked;
    document.querySelectorAll("[data-sw]").forEach(b => b.setAttribute("aria-pressed", on(b.dataset.sw)));
    const gearTxt = s => s.g ? `${esc(s.g.name)} +${s.e}` : "なし";
    [["w", "武器", gearTxt(cur.ws)], ["a", "防具", gearTxt(cur.as)]].forEach(([k, L, txt]) => {
      $("xo-"+k).hidden = on(k); $("xo-"+k).innerHTML = `${L}　入れ替えない：<b>${txt}</b> のまま`;
      $("xsl-"+k).querySelector(".xbody").hidden = !on(k);
    });
    [["i1", "道具1"], ["i2", "道具2"]].forEach(([k, L]) => {
      $("xo-"+k).hidden = on(k); $("xo-"+k).innerHTML = `${L}　入れ替えない：<b>${cur[k] ? esc(cur[k].name) : "なし"}</b> のまま`;
    });
    $("xsl-i").querySelector(".xbody").hidden = !on("i1") && !on("i2");
    $("xh-i").firstChild.textContent = on("i1") && on("i2") ? "道具1・道具2" : on("i1") ? "道具1" : "道具2";
    $("xsyn").hidden = !((on("w") && $("xsw").checked) || (on("a") && $("xsa").checked));   // 合計レア度の上限は合成を探すときだけ
    ["w","a","i"].forEach(t => $("c"+t).querySelector("summary span").textContent = `${candsOf(t).length + (t === "i" ? 0 : presetsOn(t).length)}/${CL[t].length + presetsOf(t).length}`);
    $("xlvl").hidden = $("xs").value === "forest";
    if (running) return;
    const p = spec(), n = v => v.toLocaleString("ja-JP");
    if (!p.any){ $("xc").textContent = "入れ替える欄を選んでください。"; $("xc").classList.remove("long"); $("xw").hidden = true; $("xgo").disabled = true; return; }
    const sec = p.total * perCombo();
    const est = sec < 1 ? "1秒未満" : sec < 90 ? `約${Math.ceil(sec)}秒` : `約${Math.ceil(sec/60)}分`;
    const long = sec >= LONG_SEC;
    $("xc").textContent = `${long ? "⚠ " : ""}武器 ${n(p.nW)} × 防具 ${n(p.nA)} × 道具 ${n(p.nP)} ＝ ${n(p.total)}通り（目安 ${est}）`;
    $("xc").classList.toggle("long", long); $("xw").hidden = !long;
    $("xgo").disabled = p.total === 0;
  }

  function showResults(list, sp){
    const byForest = sp.sort.by === "forest";
    $("xr").innerHTML = list.map((x, k) => {
      const v = byForest ? `${x.score}点` : x.key[0];
      const it = x.items.filter(Boolean).join("・") || "道具なし";
      const syn = [x.wParts && !x.wPre && "武器は合成", x.aParts && !x.aPre && "防具は合成"].filter(Boolean).join("・");
      // プリセットは名前で出す（名前が素材名でなければ素材も添える）。もう作ってあるので合成鉱は出さない
      const pre = [["武器", x.wPre, x.wParts], ["防具", x.aPre, x.aParts]].filter(([, n]) => n)
        .map(([L, n, ps]) => n === ps.join("＋") ? `${L}はプリセット` : `${L}はプリセット（${ps.join("＋")}）`).join("・");
      const sub = [it, syn && `${syn}（祝福+${BLESS_MAX}込み）`, pre, x.res.length ? "共鳴：" + x.res.join("・") : "", x.start > 1 ? `出発Lv${x.start}` : ""].filter(Boolean).join(" ／ ");
      const s = x.lv14;
      const ore = n => n ? ` <span class="ore">合成鉱${n}</span>` : "";
      return `<li><span class="v">${v}</span><span>${esc(x.wPre || x.w || "武器なし")} +${x.we}${x.wPre ? "" : ore(x.wOre)} ／ ${esc(x.aPre || x.a || "防具なし")} +${x.ae}${x.aPre ? "" : ore(x.aOre)}` +
        `<small>${esc(sub)}</small><small>Lv14 HP${s.hp} 攻${s.atk} 防${s.def}${byForest ? "" : ` ／ Lv${sp.sort.lv} ${LBL[sp.sort.key]}${x.key[0]}`}</small></span>` +
        `<button type="button" data-k="${k}">反映</button></li>`;
    }).join("");
    $("xr").onclick = e => {
      const b = e.target.closest("button[data-k]"); if (!b) return;
      const x = list[+b.dataset.k];
      if (active === "b" && !sets.b) sets.b = snapNow();          // B を選んでいて B がまだないときは、A をコピーした B に入れる
      // 合成の結果は、素材2つと合成後の強化値（祝福+3込み）を入れる
      const put = (t, name, e, parts) => putGear(t, parts ? {parts, e} : name ? {name, e} : null);
      if ($("wx").checked) put("w", x.w, x.we, x.wParts);
      if ($("ax").checked) put("a", x.a, x.ae, x.aParts);
      ["i1","i2"].forEach((k, j) => { if ($(k+"x").checked) putItem(k, x.items[j]); });
      render();
      $("h-eq").scrollIntoView({behavior:"smooth"});
    };
  }

  function finish(lists, sp, t0, stopped){
    const list = mergeResults(lists, sp.top);
    if (!stopped) learnSpeed(running && running.total, Date.now() - t0);
    showResults(list, sp);
    $("xmsg").textContent = (stopped ? "途中でやめました。ここまでの上位です。" : "") +
      (list.length ? "" : "条件に合う組み合わせがありません。");
    stopRun();
  }
  function stopRun(){
    if (running && running.workers) running.workers.forEach(w => w.terminate());
    if (running && running.timer) clearTimeout(running.timer);
    running = null; $("xgo").hidden = false; $("xstop").hidden = true; sweepInfo();
  }
  function progress(done, total){ $("xp").style.width = (total ? done / total * 100 : 100) + "%"; }

  // 画面側で少しずつ回す（Worker が使えないときの予備）
  function runHere(sp, t0){
    const s = makeSearch(sp, R);
    const tick = () => {
      if (!running) return;
      const fin = s.step(20000); progress(s.done, s.total);
      if (fin) finish([s.results()], sp, t0); else running.timer = setTimeout(tick, 0);
    };
    running.partial = () => [s.results()];
    tick();
  }
  function run(){
    const p = spec(); if (!p.any || !p.total) return;
    const sp = p.s, t0 = Date.now();
    running = {total:p.total}; $("xgo").hidden = true; $("xstop").hidden = false; $("xr").innerHTML = ""; progress(0, 1);
    $("xmsg").textContent = "探しています…";
    let url;
    try{
      url = URL.createObjectURL(new Blob([$("core").textContent], {type:"text/javascript"}));
      running.workers = [...Array(nWorkers)].map(() => new Worker(url));
    }catch(e){ running.workers = null; }
    if (!running.workers){ runHere(sp, t0); return; }
    const done = Array(nWorkers).fill(0), lists = Array(nWorkers).fill(null).map(() => []);
    let fin = 0, got = false;
    running.workers.forEach((w, k) => {
      w.onmessage = e => {
        got = true;
        done[k] = e.data.done;
        progress(done.reduce((a,b)=>a+b,0), p.total);
        lists[k] = e.data.results;                            // 途中経過の上位も毎回届く（「やめる」用）
        if (e.data.type === "done" && ++fin === nWorkers) finish(lists, sp, t0);
      };
      w.onerror = () => { if (!got && running && running.workers){ running.workers.forEach(x => x.terminate()); running.workers = null; runHere(sp, t0); } };
      w.postMessage({spec:{...sp, shard:k, shards:nWorkers}, R});
    });
    running.partial = () => lists;
  }
  $("xgo").addEventListener("click", run);
  $("xstop").addEventListener("click", () => { if (running) finish(running.partial ? running.partial() : [], spec().s, 0, true); });
  // 入れ替える欄：そうびの「総当たり」のチェックと、総当たりの欄のボタンは同じもの
  SWEEP.forEach(k => $(k+"x").addEventListener("change", render));
  document.querySelectorAll("[data-sw]").forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.sw; $(k+"x").checked = !$(k+"x").checked; render();
  }));
  ["xs","xlv","xn4","xsw","xsa","xcap","xfw","xfa"].forEach(id => $(id).addEventListener(id === "xlv" ? "input" : "change", () => { sweepInfo(); save(); }));
  // 固定する素材の強化値：欄から離れたら、空欄はそのまま（MAX）、数字は 0〜上限にそろえる
  ["xfwe","xfae"].forEach(id => $(id).addEventListener("change", () => {
    const v = parseInt($(id).value, 10), mx = +$(id).max || 0;
    $(id).value = isNaN(v) ? "" : Math.max(0, Math.min(mx, v)); sweepInfo(); save();
  }));
  $("xlv").addEventListener("focusout", () => { editing = null; $("xlv").value = xlvVal(); save(); });

  // 比較：A・B の切り替え（欄の装備を持ってから、もう一方を欄に入れる）、B を作る（A をコピー／空欄から）、B を消す
  document.querySelectorAll("[data-lvd]").forEach(b => b.addEventListener("click", () => { lvDiff = b.dataset.lvd === "1"; render(); }));
  document.querySelectorAll("[data-set]").forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.set; if (k === active) return;
    sets[shown()] = snapNow();
    if (sets[k]) putSet(sets[k]);
    active = k; render();
  }));
  $("mkB").addEventListener("click", () => { sets.b = snapNow(); render(); });
  // プリセット：選ぶと欄に入れる。保存は今の欄の合成装備（同じ名前があれば上書き）。削除は選んでいるもの
  ["w","a"].forEach(t => {
    fillPresets(t);
    $(t+"pre").addEventListener("change", () => {
      const p = presets[t][+$(t+"pre").value]; if (!p) return;
      putGear(t, {parts:[...p.parts], e:p.e}); render();
    });
    $(t+"psave").addEventListener("click", () => {
      const s = t === "w" ? cur.ws : cur.as; if (mode[t] !== "synth" || !s.g) return;
      const name = $(t+"pn").value.trim().slice(0, 40) || s.g.name, p = {name, parts:[...s.g.parts], e:s.e};
      const k = presets[t].findIndex(x => x.name === name);
      if (k < 0) presets[t].push(p); else presets[t][k] = p;
      savePresets(); $(t+"pn").value = ""; fillPresets(t); fillCands(t); render();
    });
    // 削除は2回押す（1回目でボタンが「本当に削除」になり、4秒たつか欄が変わると戻る）。
    // confirm() は使わない：アーティファクトのプレビューなど sandbox の中では無視されて、消せなくなるため
    $(t+"pdel").addEventListener("click", () => {
      const k = +$(t+"pre").value, p = presets[t][k]; if (!p) return;
      if (delArm[t] !== p.name){
        disarm(t); delArm[t] = p.name; $(t+"pdel").textContent = "本当に削除"; $(t+"pdel").classList.add("arm");
        delTimer[t] = setTimeout(() => disarm(t), 4000); return;
      }
      disarm(t);
      presets[t].splice(k, 1); off.pre[t] = off.pre[t].filter(n => n !== p.name);
      savePresets(); saveCands(); fillPresets(t); fillCands(t); render();
    });
  });
  $("mkB0").addEventListener("click", () => { sets.b = {w:null, a:null, i:[null, null]}; putSet(sets.b); render(); });
  $("delB").addEventListener("click", () => { sets.b = null; putSet(sets.a); active = "a"; render(); });

  load(); render();
})();
