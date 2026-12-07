// ===== 成長予測：総当たりの欄（画面） =====
// 計算は search.js（makeSearch）。ここは欄の表示・候補の一覧・実行（Worker）・結果。ui.js が sweepUI(env) で作る。
// env：{$, esc, W, A, I, R, LBL, listOf, groupsOf, groupName, isRandom, presetsOf(t), presetGear(t, p),
//       cur()：そうびの欄の今の選択, render(), save(), putGear(t, v), putItem(k, name), beforeApply()：「反映」の前に呼ぶ}
function sweepUI(env){
  const {$, esc, W, A, I, R, LBL, listOf, groupsOf, groupName, isRandom, presetGear} = env;
  const n = v => v.toLocaleString("ja-JP");
  const SWEEP = ["w","a","i1","i2"];
  const swOn = {w:false, a:false, i1:false, i2:false};          // 入れ替える欄（総当たりの欄のボタンで切り替える）

  // 合成の合計レア度の上限。武器と防具の「合成も探す」の下に同じ欄を出し、値は1つ（保存は xcap）
  const CAPS = [[2],[3],[4],[5],[6,"今の上限"],[7,"過去の上限"],[8],[9],[10]];
  let cap = 6;
  const capSels = [...document.querySelectorAll(".xcap")];
  capSels.forEach(s => s.innerHTML = CAPS.map(([v, t]) => `<option value="${v}">${v}${t ? `（${t}）` : ""}</option>`).join(""));
  const setCap = v => { cap = v; capSels.forEach(s => s.value = String(v)); };
  setCap(cap);
  // 合成で固定する素材の選択（値は名前。保存も名前で持つ）
  ["w","a"].forEach(t => {
    $("xf"+t).innerHTML = `<option value="">固定しない</option>` + groupsOf(listOf(t)).map(([g, xs]) => `<optgroup label="${g}">` +
      xs.map(([x]) => `<option value="${esc(x.name)}">${esc(x.name)}</option>`).join("") + "</optgroup>").join("");
  });

  // ===== 候補 =====
  const CK = "yuke-calc-cands";                               // 候補から外した装備・道具・プリセットの名前と、指定した強化値（enh）
  // 道具の候補には、効果がランダムなもの（チョコ3種）と、ステータスも出発時レベルも変えないもの（銀の鍵。engine.js changesStats）を入れない
  const CL = {w:W, a:A, i:I.filter(x => !isRandom(x) && changesStats(x))};
  const rnd = I.filter(isRandom).map(x => x.name), same = I.filter(x => !isRandom(x) && !changesStats(x)).map(x => x.name);
  $("ci-note").hidden = !rnd.length && !same.length;
  $("ci-note").textContent = [rnd.length && `${rnd.join("・")}は効果がランダムなので`, same.length && `${same.join("・")}はステータスが変わらないので`]
    .filter(Boolean).join("、") + "入れていません。";
  // 保存内容は形を確かめてから使う（強化値は0以上の整数だけ）。
  // 保存がない（初めて使う）ときは、今のゲームにあるものだけを候補にする（メンテナー判断、2026-12。保存がある人はそのまま）
  const strs = v => Array.isArray(v) ? v.filter(x => typeof x === "string") : [];
  const enhs = v => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter(([, x]) => Number.isInteger(x) && x >= 0));
  const notInGame = t => CL[t].filter(x => x.in_game === false).map(x => x.name);
  // 保存のあとでマスタに足した「今のゲームにない」ものも外す。保存には、そのとき候補の一覧にあった名前（known）を入れておく。
  // known がない古い保存では、known を入れる前に足したもの（ADDED）を新しいものとみなし、すぐ known 付きで保存し直す
  const ADDED = ["短冊(白)"];
  const allNames = t => CL[t].map(x => x.name);
  let off = {w:notInGame("w"), a:notInGame("a"), i:notInGame("i"), enh:{w:{}, a:{}}, pre:{w:[], a:[]}}, resave = false;
  try{ const raw = localStorage.getItem(CK);
    if (raw != null){ const s = JSON.parse(raw) || {}, p = s.pre && typeof s.pre === "object" ? s.pre : {}, kn = s.known && typeof s.known === "object" ? s.known : null;
      off = {w:strs(s.w), a:strs(s.a), i:strs(s.i), enh:{w:enhs(s.enh && s.enh.w), a:enhs(s.enh && s.enh.a)}, pre:{w:strs(p.w), a:strs(p.a)}};
      ["w", "a", "i"].forEach(t => { const k = kn ? strs(kn[t]) : allNames(t).filter(n => !ADDED.includes(n));
        notInGame(t).forEach(n => { if (!k.includes(n) && !off[t].includes(n)) off[t].push(n); }); });
      resave = !kn; } }catch(e){}
  const candsOf = t => CL[t].filter(x => !off[t].includes(x.name));
  const PRE_G = "プリセット";                                  // 候補の一覧のまとまりの名前
  const presetsOf = t => t === "i" ? [] : env.presetsOf(t);
  const presetsOn = t => presetsOf(t).filter(p => !off.pre[t].includes(p.name)).map(p => presetGear(t, p)).filter(Boolean);
  const saveCands = () => { try{ localStorage.setItem(CK, JSON.stringify({...off, known:{w:allNames("w"), a:allNames("a"), i:allNames("i")}})); }catch(e){} };
  if (resave) saveCands();
  // 強化値の欄は「強化値を指定」にチェックしたときだけ出す。指定してある装備は、ふだんは名前の右に「+40」と出す
  const enhEdit = {w:false, a:false};
  function fillCands(t){
    // 合成装備のプリセットは一番上のまとまり。強化値は保存した値のまま（欄はない）
    const pre = presetsOf(t).length ? `<b data-g="${PRE_G}" role="button" tabindex="0">${PRE_G}</b>` + presetsOf(t).map(p =>
      `<label class="pre"><input type="checkbox" data-pre="${esc(p.name)}"${off.pre[t].includes(p.name) ? "" : " checked"}${presetGear(t, p) ? "" : " disabled"}> ${esc(p.name)} +${p.e}</label>`).join("") : "";
    const edit = t !== "i" && enhEdit[t];
    $("c"+t).querySelector(".clist").innerHTML = pre + groupsOf(CL[t], t === "i").map(([g, xs]) => `<b data-g="${g}" role="button" tabindex="0">${g}</b>` +
      xs.map(([x]) => {
        const ck = `<input type="checkbox" value="${esc(x.name)}"${off[t].includes(x.name) ? "" : " checked"}> ${esc(x.name)}`;
        if (t === "i") return `<label>${ck}</label>`;
        const v = off.enh[t][x.name], mx = x.max_enhance || 0;
        if (!edit) return `<label>${ck}${v == null ? "" : `<span class="ev">+${v}</span>`}</label>`;
        // 強化値の欄。空欄なら強化値MAX
        return `<div class="crow"><label>${ck}</label><input type="number" class="cenh" min="0" max="${mx}" inputmode="numeric" data-n="${esc(x.name)}" placeholder="MAX" value="${v == null ? "" : v}" aria-label="${esc(x.name)}の強化値（空欄なら上限+${mx}）" title="空欄なら上限+${mx}"></div>`;
      }).join("")).join("");
  }
  ["w","a","i"].forEach(t => {
    fillCands(t);
    const box = $("c"+t);
    box.querySelector(".clist").addEventListener("change", e => {
      if (e.target.classList.contains("cenh")){                // 強化値：上限を超えたら上限に、空欄なら指定なし（MAX）
        const name = e.target.dataset.n, mx = +e.target.max, v = parseInt(e.target.value, 10);
        if (isNaN(v)){ delete off.enh[t][name]; e.target.value = ""; }
        else { off.enh[t][name] = Math.max(0, Math.min(mx, v)); e.target.value = off.enh[t][name]; }
        saveCands(); info(); return;
      }
      if (e.target.dataset.pre != null){                       // プリセット
        const name = e.target.dataset.pre; off.pre[t] = off.pre[t].filter(x => x !== name); if (!e.target.checked) off.pre[t].push(name);
        saveCands(); info(); return;
      }
      const name = e.target.value; off[t] = off[t].filter(x => x !== name); if (!e.target.checked) off[t].push(name);
      saveCands(); info();
    });
    // まとまりの見出し（☆1・大葉など）：そのまとまりが全部入っていれば全部外し、そうでなければ全部入れる
    const toggleGroup = g => {
      if (g === PRE_G){
        const names = presetsOf(t).map(p => p.name), allOn = names.every(x => !off.pre[t].includes(x));
        off.pre[t] = allOn ? names : []; saveCands(); fillCands(t); info(); return;
      }
      const names = CL[t].filter(x => groupName(x, t === "i") === g).map(x => x.name);
      const allOn = names.every(x => !off[t].includes(x));
      off[t] = off[t].filter(x => !names.includes(x)); if (allOn) off[t].push(...names);
      saveCands(); fillCands(t); info();
    };
    box.querySelector(".clist").addEventListener("click", e => { const b = e.target.closest("b[data-g]"); if (b) toggleGroup(b.dataset.g); });
    box.querySelector(".clist").addEventListener("keydown", e => { const b = e.target.closest("b[data-g]"); if (b && (e.key === "Enter" || e.key === " ")){ e.preventDefault(); toggleGroup(b.dataset.g); } });
    box.querySelectorAll("[data-all]").forEach(b => b.addEventListener("click", () => {
      // 全部／なし／今あるものだけ（in_game が false のものを外す）
      const v = b.dataset.all;
      off[t] = v === "1" ? [] : v === "game" ? notInGame(t) : CL[t].map(x => x.name);
      if (t !== "i") off.pre[t] = v === "0" ? presetsOf(t).map(p => p.name) : [];   // プリセットは手持ちなので「今あるもの」
      saveCands(); fillCands(t); info();
    }));
    const es = box.querySelector("[data-enh]");
    if (es) es.addEventListener("change", () => { enhEdit[t] = es.checked; fillCands(t); });
  });

  // ===== 探す条件 =====
  // 並べ替えのレベル（1〜99）。空欄のあいだは、打ち直す前の値
  let xlvLast = 50, xlvBefore = 50, xlvEditing = false;
  const xlvVal = () => { const v = parseInt($("xlv").value, 10);
    xlvLast = isNaN(v) ? (xlvEditing ? xlvBefore : xlvLast) : Math.max(1, Math.min(99, v)); return xlvLast; };
  // 合成で片方の素材を固定：選んだ素材と強化値（空欄ならMAX、上限まで）。固定しないなら null
  function pinOf(t){
    const g = listOf(t).find(x => x.name === $("xf"+t).value);
    if (!g) return null;
    const v = parseInt($("xf"+t+"e").value, 10), mx = g.max_enhance || 0;
    return {g, e: isNaN(v) ? mx : Math.max(0, Math.min(mx, v))};
  }
  function spec(){
    const cur = env.cur(), x = k => swOn[k];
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
  const LONG_SEC = 30;                                        // これ以上かかりそうなら、通り数の行を赤にして ⚠ を付ける
  const perCombo = () => { try{ const v = +localStorage.getItem(SK); if (v > 0) return v; }catch(e){} return 11e-6 / nWorkers; };
  // 短い実行は Worker の起動時間が大きく効いて遅めに出るので、2秒以上かかったときだけ覚える
  const learnSpeed = (total, ms) => { if (total > 0 && ms >= 2000) try{ localStorage.setItem(SK, String(ms / 1000 / total)); }catch(e){} };
  let running = null;

  // ===== 欄の表示（そうびの欄が変わるたびにも呼ぶ） =====
  function info(){
    const cur = env.cur(); if (!cur) return;
    const on = k => swOn[k];
    // 合成の設定（上限・固定する素材）は「合成も探す」にチェックがあるときだけ。固定する素材の強化値は、素材を選んだときだけ
    const fm = [];
    ["w","a"].forEach(t => {
      const syn = $("xs"+t).checked, pin = pinOf(t);
      $("xso-"+t).hidden = !syn;
      $("xf"+t+"l").hidden = !pin;
      const g = listOf(t).find(x => x.name === $("xf"+t).value);
      $("xf"+t+"e").max = g ? g.max_enhance || 0 : "";
      if (on(t) && syn && pin && !candsOf(t).some(c => c.name !== pin.g.name && pin.g.rarity + c.rarity <= cap))
        fm.push(`固定した${pin.g.name}（☆${pin.g.rarity}）と組める${t === "w" ? "武器" : "防具"}が候補にありません。合計レア度の上限を上げるか、候補を見直してください。`);
    });
    $("xfm").hidden = !fm.length; $("xfm").textContent = fm.join(" ");
    SWEEP.forEach(k => $(k).closest(".field").classList.toggle("on", on(k)));   // そうびの欄で、入れ替える欄は金色の枠
    // 入れ替える欄のボタンと、欄ごとのまとまり。入れ替えない欄は「そのまま：…」の1つにまとめる（全部入れ替えるなら出さない）
    document.querySelectorAll("[data-sw]").forEach(b => b.setAttribute("aria-pressed", on(b.dataset.sw)));
    const gearTxt = s => s.g ? `${esc(s.g.name)} +${s.e}` : "なし";
    const fixed = [["w", "武器", gearTxt(cur.ws)], ["a", "防具", gearTxt(cur.as)],
                   ["i1", "道具1", cur.i1 ? esc(cur.i1.name) : "なし"], ["i2", "道具2", cur.i2 ? esc(cur.i2.name) : "なし"]].filter(([k]) => !on(k));
    $("xfix").hidden = !fixed.length;
    $("xfix").innerHTML = "そのまま：" + fixed.map(([, L, txt]) => `<span>${L} <b>${txt}</b></span>`).join(" ");
    ["w","a"].forEach(k => $("xsl-"+k).querySelector(".xbody").hidden = !on(k));
    const both = on("i1") && on("i2");
    $("xsl-i").querySelector(".xbody").hidden = !on("i1") && !on("i2");
    $("xh-i").firstChild.textContent = both ? "道具1・道具2" : on("i1") ? "道具1" : "道具2";
    // 候補の数：一覧のボタンには「入れたもの/全部」とプリセット、見出しの右には合成も足した数、「合成も探す」の右には合成の数
    ["w","a","i"].forEach(t => $("c"+t).querySelector("summary span").textContent = `${candsOf(t).length}/${CL[t].length}` +
      (presetsOf(t).length ? `・プリセット ${presetsOn(t).length}/${presetsOf(t).length}` : ""));
    $("xlvl").hidden = $("xs").value === "forest";
    const p = spec();
    const nSlot = {w:p.nW, a:p.nA};
    ["w","a"].forEach(t => {
      const plain = candsOf(t).length + presetsOn(t).length;
      $("xn-"+t).textContent = on(t) ? `候補 ${n(nSlot[t])}` : "";
      $("xns-"+t).textContent = on(t) && $("xs"+t).checked ? `＋${n(nSlot[t] - plain)}` : "";
    });
    $("xn-i").textContent = on("i1") || on("i2") ? `${both ? "組" : "候補"} ${n(p.nP)}` : "";
    if (running) return;
    if (!p.any){ $("xc").textContent = "入れ替える欄を選んでください。"; $("xc").classList.remove("long"); $("xgo").disabled = true; return; }
    const sec = p.total * perCombo();
    const est = sec < 1 ? "1秒未満" : sec < 90 ? `約${Math.ceil(sec)}秒` : `約${Math.ceil(sec/60)}分`;
    const long = sec >= LONG_SEC;
    // 通り数：入れ替える欄だけを掛ける（入れ替えない欄の「× 1」は出さない）
    const fs = [on("w") && `武器 ${n(p.nW)}`, on("a") && `防具 ${n(p.nA)}`, (on("i1") || on("i2")) && `${both ? "道具の組" : "道具"} ${n(p.nP)}`].filter(Boolean);
    $("xc").textContent = `${long ? "⚠ " : ""}${fs.length > 1 ? `${fs.join(" × ")} ＝ ${n(p.total)}` : fs[0]}通り（目安 ${est}）`;
    $("xc").classList.toggle("long", long);
    $("xgo").disabled = p.total === 0;
  }

  // ===== 結果 =====
  // 1件は「点数・入れ替えた欄の装備と道具」と「Lv14 の値・補足」の2段。入れ替えない欄は出さない（上の「そのまま」にある）。
  // 初めは10件だけ出し、残りは「もっと見る」で出す
  const FIRST = 10;
  function showResults(list, sp, all){
    const byForest = sp.sort.by === "forest";
    const sw = {w:!sp.w.fixed, a:!sp.a.fixed, i1:!!sp.i1.all, i2:!!sp.i2.all};   // 探したときに入れ替えた欄
    const ore = k => k ? `<span class="ore">合成鉱${k}</span>` : "";
    const gear = (pre, name, e, o) => `${esc(pre || name || "なし")} +${e}${pre ? "" : ore(o)}`;
    const row = (x, k) => {
      const v = byForest ? `${x.score}点` : x.key[0];
      const main = [];
      if (sw.w) main.push(gear(x.wPre, x.w, x.we, x.wOre));
      if (sw.a) main.push(gear(x.aPre, x.a, x.ae, x.aOre));
      if (sw.i1 || sw.i2) main.push(esc([sw.i1 && x.items[0], sw.i2 && x.items[1]].filter(Boolean).join("・") || "道具なし"));
      const syn = [sw.w && x.wParts && !x.wPre && "武器", sw.a && x.aParts && !x.aPre && "防具"].filter(Boolean).join("・");
      // プリセットは名前で出す（名前が素材名でなければ素材も添える）。もう作ってあるので合成鉱は出さない
      const pre = [["武器", sw.w && x.wPre, x.wParts], ["防具", sw.a && x.aPre, x.aParts]].filter(([, p]) => p)
        .map(([L, p, ps]) => p === ps.join("＋") ? `${L}はプリセット` : `${L}はプリセット（${ps.join("＋")}）`).join("・");
      const s = x.lv14;
      const sub = [`Lv14 HP${s.hp} 攻${s.atk} 防${s.def}` + (byForest ? "" : ` ／ Lv${sp.sort.lv} ${LBL[sp.sort.key]}${x.key[0]}`),
        syn && `${syn}は合成（祝福+${BLESS_MAX}）`, pre, x.res.length ? "共鳴：" + x.res.join("・") : "", x.start > 1 ? `出発Lv${x.start}` : ""].filter(Boolean).join("・");
      return `<li><span class="v">${v}</span><span class="m">${main.join(" ／ ")}</span><small>${esc(sub)}</small>` +
        `<button type="button" data-k="${k}">反映</button></li>`;
    };
    const shown = all ? list : list.slice(0, FIRST);
    $("xr").innerHTML = shown.map(row).join("");
    $("xmore").hidden = shown.length >= list.length;
    $("xmore").textContent = `もっと見る（あと${list.length - shown.length}件）`;
    $("xmore").onclick = () => showResults(list, sp, true);
    $("xr").onclick = e => {
      const b = e.target.closest("button[data-k]"); if (!b) return;
      const x = list[+b.dataset.k];
      env.beforeApply();
      // 合成の結果は、素材2つと合成後の強化値（祝福+3込み）を入れる
      const put = (t, name, e, parts) => env.putGear(t, parts ? {parts, e} : name ? {name, e} : null);
      if (sw.w) put("w", x.w, x.we, x.wParts);
      if (sw.a) put("a", x.a, x.ae, x.aParts);
      ["i1","i2"].forEach((k, j) => { if (sw[k]) env.putItem(k, x.items[j]); });
      env.render();
      $("h-eq").scrollIntoView({behavior:"smooth"});
    };
  }

  // ===== 実行 =====
  function finish(lists, sp, t0, stopped){
    const list = mergeResults(lists, sp.top);
    if (!stopped) learnSpeed(running && running.total, Date.now() - t0);
    showResults(list, sp, false);
    $("xmsg").textContent = (stopped ? "途中でやめました。ここまでの上位です。" : "") +
      (list.length ? "" : "条件に合う組み合わせがありません。");
    stopRun();
  }
  function stopRun(){
    if (running && running.workers) running.workers.forEach(w => w.terminate());
    if (running && running.timer) clearTimeout(running.timer);
    running = null; $("xgo").hidden = false; $("xstop").hidden = true; info();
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
    running = {total:p.total, sp}; $("xgo").hidden = true; $("xstop").hidden = false; $("xr").innerHTML = ""; $("xmore").hidden = true; progress(0, 1);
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
  // やめたときは、探し始めたときの条件で途中までの上位を出す
  $("xstop").addEventListener("click", () => { if (running) finish(running.partial ? running.partial() : [], running.sp, 0, true); });
  document.querySelectorAll("[data-sw]").forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.sw; swOn[k] = !swOn[k]; env.render();
  }));
  ["xs","xlv","xn4","xsw","xsa","xfw","xfa"].forEach(id => $(id).addEventListener(id === "xlv" ? "input" : "change", () => { info(); env.save(); }));
  capSels.forEach(s => s.addEventListener("change", () => { setCap(+s.value); info(); env.save(); }));
  // 固定する素材の強化値：欄から離れたら、空欄はそのまま（MAX）、数字は 0〜上限にそろえる
  ["xfwe","xfae"].forEach(id => $(id).addEventListener("change", () => {
    const v = parseInt($(id).value, 10), mx = +$(id).max || 0;
    $(id).value = isNaN(v) ? "" : Math.max(0, Math.min(mx, v)); info(); env.save();
  }));
  $("xlv").addEventListener("focus", () => { xlvEditing = true; xlvBefore = xlvLast; });
  $("xlv").addEventListener("focusout", () => { xlvEditing = false; $("xlv").value = xlvVal(); env.save(); });

  // ===== 保存（yuke-calc-v2 の中の総当たりの分） =====
  function saveTo(s){
    Object.assign(s, {sweep:SWEEP.filter(k => swOn[k]), xs:$("xs").value, xlv:String(xlvVal()), xn4:$("xn4").checked,
      xsw:$("xsw").checked, xsa:$("xsa").checked, xcap:String(cap),
      xfw:$("xfw").value, xfwe:$("xfwe").value, xfa:$("xfa").value, xfae:$("xfae").value});
  }
  function loadFrom(s){
    // 選択肢の欄は、選択肢にある値だけ入れる
    const setSel = (id, v) => { if ([...$(id).options].some(o => o.value === v)) $(id).value = v; };
    if (Array.isArray(s.sweep)) SWEEP.forEach(k => swOn[k] = s.sweep.includes(k));
    if (s.xs) setSel("xs", s.xs);
    if (s.xlv){ $("xlv").value = s.xlv; xlvVal(); }
    if (s.xn4 !== undefined) $("xn4").checked = s.xn4;
    if (s.xsw !== undefined) $("xsw").checked = s.xsw;
    if (s.xsa !== undefined) $("xsa").checked = s.xsa;
    if (CAPS.some(([v]) => String(v) === s.xcap)) setCap(+s.xcap);
    ["xfw","xfa"].forEach(k => { if (typeof s[k] === "string") setSel(k, s[k]); });
    ["xfwe","xfae"].forEach(k => { if (s[k] !== undefined) $(k).value = s[k]; });
  }
  // プリセットを消したら、候補から外した記録も消す
  function dropPreset(t, name){ off.pre[t] = off.pre[t].filter(x => x !== name); saveCands(); fillCands(t); }

  return {info, fillCands, dropPreset, saveTo, loadFrom};
}
