(function(){
  const W = JSON.parse(document.getElementById("data-w").textContent).filter(x=>x.base.atk!==null);
  const A = JSON.parse(document.getElementById("data-a").textContent).filter(x=>x.base.def!==null);
  // 道具は、計算に使うものだけを選べるようにする：ステータスか出発時レベルを変えるもの、効果がランダムなもの（チョコ3種。選ぶと計算に入れない旨を出す）、
  // 銀の宝箱を開けるもの（銀の鍵。沈没船の判定に使う）。煙玉・酒・金の鍵などは装備図鑑だけに出す（2026-12、メンテナーが貼った wiki の表から足した分）
  const I = JSON.parse(document.getElementById("data-i").textContent)
    .filter(x => changesStats(x) || /ランダム/.test(x.base_text || "") || opensSilver(null, null, [x]));
  const R = JSON.parse(document.getElementById("data-r").textContent);
  const TG = JSON.parse(document.getElementById("data-t").textContent);   // 目標ステータス（ダンジョンごと。{name, note?, floors:[{floor, lv, need}]}）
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

  const pick = id => { const v = $(id).value; return v === "" ? null : (id[0]==="i" ? I : listOf(id))[+v]; };
  const maxOf = x => x && x.max_enhance ? x.max_enhance : 0;
  // 合成（"ws"/"as"）の最大は、素材が強化値MAXのときの合成後の値＋神の祝福+3
  const synthOf = t => { const g1 = pick(t+"1"), g2 = pick(t+"2");
    return g1 && g2 ? synth(g1, maxOf(g1), g2, maxOf(g2), 0) : null; };
  const maxFor = t => { if (t.length === 2 && t[1] === "s"){ const s = synthOf(t[0]); return s ? s.enh + BLESS_MAX : 0; } return maxOf(pick(t)); };
  // 数字の欄：入力中（フォーカスがある間）は欄に書き戻さない。範囲外なら端の値で計算し、欄から離れたら整える。
  // 空欄のあいだは、打ち直す前（欄に入ったとき）の値で計算し、空欄のまま離れたらその値に戻す
  const lastEnh = {};                                         // 強化値の欄（"w"/"a"/"ws"/"as"）の最後に使った値
  let editing = null, beforeEnh = {};
  document.addEventListener("focusin", e => { editing = e.target; beforeEnh = {...lastEnh}; });
  function clampEnh(t){
    const inp = $(t+"e"), mx = maxFor(t);
    let v = parseInt(inp.value,10); if (isNaN(v)) v = (inp === editing ? beforeEnh[t] : lastEnh[t]) ?? 0;
    v = Math.max(0, Math.min(mx, v)); lastEnh[t] = v;
    if (inp !== editing) inp.value = v;
    inp.max = mx; return v;
  }
  const sgn = v => (v>0?"+":"") + v;
  const fmt = v => Number.isInteger(v) ? String(v) : v.toFixed(1);
  // ステータスの内訳：表の行 [キー, 名前, 値, 表示] と、表の下に出す効果の文。スクショ用画面でも使う。
  // 効果の文は「元になった装備・道具（効果）」の形（例：経験の木の葉（出発時レベル3）。2026-12、メンテナー判断）。s は {ws, as, its}
  function breakdown(r, s){
    const rows = [["base", "基本値", r.base, sgn], ["corr", "成長補正", r.corr, sgn], ["lv1", "Lv1", r.at(1), String], ["grow", "成長値", r.grow, fmt]];
    if (K.some(k=>r.resBase[k])) rows.splice(1, 0, ["res", "うち共鳴", r.resBase, sgn]);
    if (r.start > 1) rows.splice(rows.length-1, 0, ["start", `出発時 Lv${r.start}`, r.at(r.start), String]);
    const src = [s.ws.g, s.as.g, ...s.its].filter(Boolean);
    const from = f => [...new Set(src.filter(f).map(x => x.name))].join("・");   // 力餅2つは1つにまとめる
    const m = r.mods, fx = [];
    // 武器の倍率は武器なし、防具の倍率は防具なしのときは出さない（かける相手がなく、計算は変わらないので。2026-12、メンテナー判断）
    [["wBase", "武器の基本値", s.ws.g], ["wGrow", "武器の成長補正", s.ws.g], ["aBase", "防具の基本値", s.as.g], ["aGrow", "防具の成長補正", s.as.g]].forEach(([k, n, g]) => {
      if (m[k] !== 1 && g) fx.push(`${from(x => modKeys(x).includes(k))}（${n} ×${fmt(m[k])}）`); });
    if (r.exp) fx.push(`${from(x => startExp(null, null, [x]) > 0)}（出発時レベル${r.start}）`);
    if (r.kago.atk) fx.push("戦いの神様の加護（武器なし。攻+2〜3、計算は+2.5）");
    if (r.kago.def) fx.push("守りの神様の加護（防具なし。防+2〜3、計算は+2.5）");
    return {rows, fx};
  }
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
    // ステータス以外の効果（短冊(白)の各階のHP回復、銀の鍵）。銀の鍵はダンジョンの判定に使い、それ以外は計算に入れない
    if (x.effect) p.push(x.effect + (opensSilver(null, null, [x]) ? "" : "（計算には入れていません）"));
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
    // 合成の結果は「☆4 +71」の1行だけ出し（上限に届いていないときだけ「（最大 +71）」を添える）、合成鉱・時間・金額は「合成の費用と時間」に折りたたむ（2026-12、メンテナー判断）。
    // 開いた状態が描き直しで閉じないように、折りたたみの枠は書き換えず、中身だけ入れ替える
    $(t+"srd").hidden = !s;
    if (!s){
      $(t+"sr").textContent = "素材を2つ選ぶと合成結果が出ます。";
      $(t+"h").textContent = "";
      return {g:null, e:0};
    }
    const mx = s.enh + BLESS_MAX;
    $(t+"sr").innerHTML = `<span class="big">☆${s.gear.rarity} +${e}</span>${e >= mx ? "" : `<span class="mx">（最大 +${mx}）</span>`}`;
    $(t+"srl").innerHTML = `<dt>合成鉱</dt><dd>合成鉱${s.ore}以上</dd>` +
      `<dt>合成時間</dt><dd>${duration(s.minutes)}（素材が強化値MAXのとき）</dd>` +
      `<dt>合成金額</dt><dd>${s.cost.toLocaleString("ja-JP")}G（同上）</dd>`;
    $(t+"h").textContent = gearHint(s.gear, main);
    return {g: s.gear, e};
  }

  const FIELDS = ["w","we","a","ae","i1","i2","w1","w2","wse","a1","a2","ase"];
  const PICKS = ["w","a","i1","i2","w1","w2","a1","a2"];
  const listFor = k => k[0]==="i" ? I : listOf(k);
  // 名前で保存する前の保存内容は、道具を番号で持っている。その並びは、グミ・キャンディを戻した今の並びの先頭46件と同じ
  // （そのあとの道具は後ろに足したので、番号はずれない）。道具の行を途中に足したり消したりするときは、ここを前の並びのまま残す
  const OLD_ITEMS = I.slice(0, 46).map(g=>g.name);
  function save(){
    const s = {mode};
    sw.saveTo(s);                                             // 総当たりの欄（入れ替える欄・条件）
    shot.saveTo(s);                                           // スクショ用画面で選んだもの（ss）
    FIELDS.forEach(k=>s[k]=$(k).value);
    ["w","a","ws","as"].forEach(t=>{ if (s[t+"e"] === "" && lastEnh[t] != null) s[t+"e"] = String(lastEnh[t]); });   // 入力中の空欄は直前の値で保存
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
    sw.loadFrom(s);
    shot.loadFrom(s);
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
  // ダンジョン1つ分の表。行が階（その階のレベルを添える）、値は「今の値/必要な値」で、足りない値は赤。右に達成／未達。
  // 必要な値がないステータスの列は出さない。sets：[[印, {s, r}]…]（2つのときは階ごとに A・B の2行）。スクショ用画面でも使う。
  // 銀の宝箱を開けられるセット（engine.js opensSilver）は、到達レベル（lv_silver）で判定し、レベルを金色にする
  function goalHtml(d, sets){
    const ks = K.filter(k => d.floors.some(f => f.need[k] != null)), two = sets.length > 1;
    const silver = sets.map(([, x]) => opensSilver(x.s.ws.g, x.s.as.g, x.s.its));
    const lvTag = (f, j) => { const sv = silver[j] && f.lv_silver != null; return `<span class="lv${sv ? " sv" : ""}">Lv${sv ? f.lv_silver : f.lv}</span>`; };
    const rows = d.floors.map(f => sets.map(([c, x], j) => {
      const sv = silver[j] && f.lv_silver != null, s = x.r.at(sv ? f.lv_silver : f.lv), ok = ks.every(k => f.need[k] == null || s[k] >= f.need[k]);
      return `<tr${j ? ' class="sub"' : ""}>${j ? "" : `<td class="f" rowspan="${sets.length}">${esc(f.floor)}${two ? "" : lvTag(f, 0)}</td>`}` +
        (two ? `<td class="ab"><span class="bdg">${c}</span>${lvTag(f, j)}</td>` : "") +
        ks.map(k => f.need[k] == null ? "<td></td>" : `<td${s[k] >= f.need[k] ? "" : ' class="ng"'}>${s[k]}<span class="nd">/${f.need[k]}</span></td>`).join("") +
        `<td class="r ${ok ? "ok" : "ng"}">${ok ? "達成" : "未達"}</td></tr>`;
    }).join("")).join("");
    return `<div class="dg"><h3>${esc(d.name)}</h3>${d.note ? `<p class="dn">${esc(d.note)}</p>` : ""}<table class="stat"><thead><tr><th>階</th>${two ? '<th class="ab"></th>' : ""}` +
      ks.map(k => `<th>${LBL[k]}</th>`).join("") + `<th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  function renderGoals(A, B){
    $("goal").hidden = !TG.length;
    $("goals").innerHTML = TG.map(d => goalHtml(d, [["A", A], ...(B ? [["B", B]] : [])])).join("");
  }

  let cur = null;                                             // 今の選択（総当たりで固定する欄に使う）
  let abNow = null;                                           // A・B の装備と計算結果（スクショ用画面が使う）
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
    const bd = breakdown(r, {ws, as, its:[i1, i2]});
    $("fx").textContent = bd.fx.join("、");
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

    $("st").innerHTML = bd.rows.map(([,n,v,f2])=>`<tr><td class="lbl">${n}</td>${K.map(k=>`<td>${f2(v[k])}</td>`).join("")}</tr>`).join("");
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
    abNow = {A, B};                                           // スクショ用画面が使う
    renderAB(A, B);
    renderGoals(A, B);
    sw.info();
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
  // ===== 総当たり（sweep-ui.js） =====
  const sw = sweepUI({$, esc, W, A, I, R, LBL, listOf, groupsOf, groupName, isRandom,
    presetsOf: t => presets[t], presetGear, cur: () => cur, render, save, putGear, putItem,
    beforeApply: () => { if (active === "b" && !sets.b) sets.b = snapNow(); }});   // B を選んでいて B がまだないときは、A をコピーした B に入れる
  // ===== スクショ用画面（shot-ui.js） =====
  const shot = shotUI({$, esc, TG, goalHtml, breakdown, ab: () => abNow, save});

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
      savePresets(); $(t+"pn").value = ""; fillPresets(t); sw.fillCands(t); render();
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
      presets[t].splice(k, 1); sw.dropPreset(t, p.name);
      savePresets(); fillPresets(t); render();
    });
  });
  $("mkB0").addEventListener("click", () => { sets.b = {w:null, a:null, i:[null, null]}; putSet(sets.b); render(); });
  $("delB").addEventListener("click", () => { sets.b = null; putSet(sets.a); active = "a"; render(); });

  load(); render();
})();
