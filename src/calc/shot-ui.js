// ===== 成長予測：スクショ用画面 =====
// LINE の攻略グループや X に貼るための1枚のカード（Issue #50）。ページの上の「スクショ用画面」で、出すもの（セット・ダンジョン・レベルごとの値）を
// 選ぶポップアップを出し、「表示」でカードだけの画面にする。選んだものは yuke-calc-v2 の ss に保存する（ui.js の save / load から呼ぶ）。
// env：{$, esc, TG：目標（data/targets.json。ダンジョンごと）, goalHtml(d, sets)：ダンジョン1つ分の表（ui.js と同じ）,
//   breakdown(r, s)：ステータスの内訳 {rows:[[キー, 名前, 値, 表示]…], fx:[効果の文…]}（ui.js と同じ）, ab()：{A, B}（そうびの A・B。B がなければ null。各 {s:{ws, as, its}, r, f}）, save()}
function shotUI(env){
  const {$, esc, TG} = env;
  const SITE = "yuyumiayu.github.io/yuke-yusya-tools";        // カードの右下に出すアドレス（貼ったのを見た人がツールにたどり着けるように）
  const KEY_FOREST = [8, 10, 12, 14];                          // 森の採点に使うレベル（出発時レベルと合わせて金色）
  const LVS = [8, 10, 12, 14, 50];                             // レベルごとの値に出すレベル（出発時レベルを足す。ダンジョンの各階のレベルは表に判定があるので足さない）
  const ST = [["hp","HP"],["atk","攻"],["def","防"],["eva","回"],["luk","運"]];
  let opt = {set:"A", dun:"forest", lv:true, st:false};        // set：A／B／AB、dun："forest"・"t:ダンジョンの名前"・""（出さない）、st：ステータスの内訳

  // ダンジョンの選択肢：鍛錬の森 4F、目標ステータスのダンジョン（全部）、なし
  $("ssDun").innerHTML = `<option value="forest">鍛錬の森 4F</option>` +
    TG.map(t => `<option value="t:${esc(t.name)}">${esc(t.name)}</option>`).join("") + `<option value="">なし</option>`;
  const target = v => v && v.startsWith("t:") ? TG.find(t => t.name === v.slice(2)) || null : null;
  const okDun = v => v === "forest" || v === "" || !!target(v);

  // ===== ポップアップ =====
  function syncDlg(){
    const hasB = !!env.ab().B;
    if (!hasB) opt.set = "A";                                  // B がないときは「A だけ」
    document.querySelectorAll("[data-ss]").forEach(b => {
      b.setAttribute("aria-pressed", String(b.dataset.ss === opt.set)); b.disabled = !hasB && b.dataset.ss !== "A";
    });
    $("ssDun").value = opt.dun; $("ssLv").checked = opt.lv; $("ssSt").checked = opt.st;
  }
  function openDlg(){ $("ssView").hidden = true; syncDlg(); $("ssDlg").hidden = false; $("ssShow").focus(); }
  const closeAll = () => { $("ssDlg").hidden = $("ssView").hidden = true; $("ssOpen").focus(); };
  document.querySelectorAll("[data-ss]").forEach(b => b.addEventListener("click", () => { opt.set = b.dataset.ss; syncDlg(); }));
  $("ssOpen").addEventListener("click", openDlg);
  $("ssCancel").addEventListener("click", closeAll);
  $("ssShow").addEventListener("click", () => {
    opt.dun = $("ssDun").value; opt.lv = $("ssLv").checked; opt.st = $("ssSt").checked; env.save();
    $("ssDlg").hidden = true; $("ssCard").innerHTML = card(); $("ssView").hidden = false; $("ssEdit").focus();
  });
  $("ssEdit").addEventListener("click", openDlg);
  $("ssClose").addEventListener("click", closeAll);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && (!$("ssDlg").hidden || !$("ssView").hidden)) closeAll(); });

  // ===== カード =====
  // 装備・道具・共鳴 → ステータスの内訳 → 選んだダンジョン → レベルごとの値。
  // A と B のときは装備を2列、ダンジョンは2行、内訳とレベルの値は A の値の下に B との差
  // B との差（A−B）。成長値は小数なので0.1の位で丸める
  const dif = (v, w) => { const d = Math.round((v - w) * 10) / 10, a = Math.abs(d);
    return d ? `<small class="${d > 0 ? "ok" : "ng"}">${d > 0 ? "+" : "−"}${Number.isInteger(a) ? a : a.toFixed(1)}</small>` : ""; };
  function card(){
    const {A, B} = env.ab(), two = opt.set === "AB" && !!B, X = opt.set === "B" && B ? B : A;
    const gear = s => s.g ? `${esc(s.g.name)} +${s.e}` : "なし";
    const items = x => x.s.its.filter(Boolean).map(i => esc(i.name)).join("・") || "なし";
    const res = x => x.r.res.length ? x.r.res.map(r => esc(r.name)).join("・") : "なし";
    const rows = [["武器", x => gear(x.s.ws)], ["防具", x => gear(x.s.as)], ["道具", items], ["共鳴", res]];
    const eq = two
      ? `<dl class="ss-eq ab"><dt></dt><dd class="h">A</dd><dd class="h">B</dd>` + rows.map(([L, f]) => `<dt>${L}</dt><dd>${f(A)}</dd><dd>${f(B)}</dd>`).join("") + `</dl>`
      : `<dl class="ss-eq">` + rows.map(([L, f]) => `<dt>${L}</dt><dd>${f(X)}</dd>`).join("") + `</dl>`;
    // ステータスの内訳（そうびの「ステータスの内訳」と同じ行と、表の下の効果の文）。A と B のときは、どちらかにある行を出す。
    // 出発時レベルの行は A と B の出発時レベルが同じときだけ（違うときは効果の文で分かる）
    let st = "";
    if (opt.st){
      const a = env.breakdown(X.r, X.s), b = two ? env.breakdown(B.r, B.s) : null, row = (bd, k) => bd.rows.find(r => r[0] === k);
      const keys = !two ? a.rows.map(r => r[0]) : ["base", "res", "corr", "lv1", "start", "grow"]
        .filter(k => k === "start" ? row(a, k) && A.r.start === B.r.start : row(a, k) || row(b, k));
      const vec = (bd, k, r) => (row(bd, k) || [])[2] || r.resBase;   // 共鳴の行だけは片方にしかないことがある（ないほうは0）
      st = `<table class="ss-lv ss-st"><thead><tr><th></th>${ST.map(([, n]) => `<th>${n}</th>`).join("")}</tr></thead><tbody>` +
        keys.map(k => { const [, name, , f] = row(a, k) || row(b, k), s = vec(a, k, X.r), o = two ? vec(b, k, B.r) : null;
          return `<tr><td class="lbl">${name}</td>${ST.map(([q]) => `<td>${f(s[q])}${o ? dif(s[q], o[q]) : ""}</td>`).join("")}</tr>`; }).join("") +
        `</tbody></table>`;
      const fx = two ? [["A", a], ["B", b]].filter(([, x]) => x.fx.length).map(([n, x]) => `${n}：${x.fx.join("、")}`)
        : a.fx.length ? [a.fx.join("、")] : [];
      st += fx.map(x => `<p class="ss-fx">${esc(x)}</p>`).join("");
    }
    // ダンジョン
    const t = target(opt.dun);
    let dun = "";
    if (opt.dun === "forest"){
      // 4F・8F切捨基準は、満たしていなくても出す（✓ は緑、✗ は赤。1行ずつ。2026-12、メンテナー判断）
      const cut = x => [["4F", x.f.ok4], ["8F", x.f.ok8]].map(([n, ok]) => `<span class="${ok ? "ok" : "ng"}">${n}切捨基準 ${ok ? "✓" : "✗"}</span>`).join("<br>");
      dun = two
        ? `<div class="ss-d ss-f2"><span class="lab">鍛錬の森 4F</span><span class="n">A ${A.f.score}</span><span class="n">B ${B.f.score}</span>` +
          `<span></span><span class="cc">${cut(A)}</span><span class="cc">${cut(B)}</span></div>`
        : `<div class="ss-d ss-f"><span class="lab">鍛錬の森 4F</span><span class="n">${X.f.score}</span><span class="of">/ 99</span><span class="c">${cut(X)}</span></div>`;
    } else if (t){
      dun = `<div class="ss-d">${env.goalHtml(t, two ? [["A", A], ["B", B]] : [["", X]])}</div>`;
    }
    // レベルごとの値（出発時レベル・8・10・12・14・50）。森を選んだときは採点に使うレベルを金色にする
    let lv = "";
    if (opt.lv){
      const start = X.r.start || 1, key = new Set(opt.dun === "forest" ? [start, ...KEY_FOREST] : []);
      const L = [...new Set([start, ...LVS])].filter(v => v >= start && v <= 99).sort((x, y) => x - y);
      lv = `<table class="ss-lv"><thead><tr><th>Lv</th>${ST.map(([, n]) => `<th>${n}</th>`).join("")}</tr></thead><tbody>` +
        L.map(v => { const s = X.r.at(v), o = two ? B.r.at(v) : null;
          return `<tr class="${key.has(v) ? "key" : ""}"><td>${v}</td>${ST.map(([k]) => `<td>${s[k]}${o ? dif(s[k], o[k]) : ""}</td>`).join("")}</tr>`; }).join("") +
        `</tbody></table>`;
    }
    // 右上の注記は A と B のときだけ（A だけ・B だけのときは何も出さない。2026-12、メンテナー判断）
    const tag = two ? `<small>小さい数字：B との差</small>` : "";
    return `<div class="ss-t">ゆけ！勇者 成長予測${tag}</div>${eq}${st}${dun}${lv}<div class="ss-u">${SITE}</div>`;
  }

  // ===== 保存（yuke-calc-v2 の ss） =====
  const saveTo = s => { s.ss = {...opt}; };
  function loadFrom(s){
    const v = s.ss && typeof s.ss === "object" ? s.ss : {};
    if (["A","B","AB"].includes(v.set)) opt.set = v.set;
    if (typeof v.dun === "string" && okDun(v.dun)) opt.dun = v.dun;
    if (typeof v.lv === "boolean") opt.lv = v.lv;
    if (typeof v.st === "boolean") opt.st = v.st;
  }
  return {saveTo, loadFrom};
}
