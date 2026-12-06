// ===== 成長予測：スクショ用画面 =====
// LINE の攻略グループや X に貼るための1枚のカード（Issue #50）。ページの上の「スクショ用画面」で、出すもの（セット・ダンジョン・レベルごとの値）を
// 選ぶポップアップを出し、「表示」でカードだけの画面にする。選んだものは yuke-calc-v2 の ss に保存する（ui.js の save / load から呼ぶ）。
// env：{$, esc, TG：目標（data/targets.json）, ab()：{A, B}（そうびの A・B。B がなければ null。各 {s:{ws, as, its}, r, f}）, save()}
function shotUI(env){
  const {$, esc, TG} = env;
  const SITE = "yuyumiayu.github.io/yuke-yusya-tools";        // カードの右下に出すアドレス（貼ったのを見た人がツールにたどり着けるように）
  const KEY_FOREST = [8, 10, 12, 14];                          // 森の採点に使うレベル（出発時レベルと合わせて金色）
  const LVS = [8, 10, 12, 14, 50];                             // レベルごとの値に出すレベル（出発時レベルと、選んだ目標のレベルを足す）
  const ST = [["hp","HP"],["atk","攻"],["def","防"],["eva","回"],["luk","運"]];
  let opt = {set:"A", dun:"forest", lv:true};                  // set：A／B／AB、dun："forest"・"t:目標の名前"・""（出さない）

  // ダンジョンの選択肢：鍛錬の森 4F、目標ステータス（全部）、なし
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
    $("ssDun").value = opt.dun; $("ssLv").checked = opt.lv;
  }
  function openDlg(){ $("ssView").hidden = true; syncDlg(); $("ssDlg").hidden = false; $("ssShow").focus(); }
  const closeAll = () => { $("ssDlg").hidden = $("ssView").hidden = true; $("ssOpen").focus(); };
  document.querySelectorAll("[data-ss]").forEach(b => b.addEventListener("click", () => { opt.set = b.dataset.ss; syncDlg(); }));
  $("ssOpen").addEventListener("click", openDlg);
  $("ssCancel").addEventListener("click", closeAll);
  $("ssShow").addEventListener("click", () => {
    opt.dun = $("ssDun").value; opt.lv = $("ssLv").checked; env.save();
    $("ssDlg").hidden = true; $("ssCard").innerHTML = card(); $("ssView").hidden = false; $("ssEdit").focus();
  });
  $("ssEdit").addEventListener("click", openDlg);
  $("ssClose").addEventListener("click", closeAll);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && (!$("ssDlg").hidden || !$("ssView").hidden)) closeAll(); });

  // ===== カード =====
  // 装備・道具・共鳴 → 選んだダンジョン → レベルごとの値。A と B のときは装備を2列、ダンジョンは2行、レベルの値は A の値の下に B との差
  function card(){
    const {A, B} = env.ab(), two = opt.set === "AB" && !!B, X = opt.set === "B" && B ? B : A;
    const gear = s => s.g ? `${esc(s.g.name)} +${s.e}` : "なし";
    const items = x => x.s.its.filter(Boolean).map(i => esc(i.name)).join("・") || "なし";
    const res = x => x.r.res.length ? x.r.res.map(r => esc(r.name)).join("・") : "なし";
    const rows = [["武器", x => gear(x.s.ws)], ["防具", x => gear(x.s.as)], ["道具", items], ["共鳴", res]];
    const eq = two
      ? `<dl class="ss-eq ab"><dt></dt><dd class="h">A</dd><dd class="h">B</dd>` + rows.map(([L, f]) => `<dt>${L}</dt><dd>${f(A)}</dd><dd>${f(B)}</dd>`).join("") + `</dl>`
      : `<dl class="ss-eq">` + rows.map(([L, f]) => `<dt>${L}</dt><dd>${f(X)}</dd>`).join("") + `</dl>`;
    // ダンジョン
    const t = target(opt.dun);
    let dun = "";
    if (opt.dun === "forest"){
      const cut = x => [x.f.ok4 && "4F切捨基準 ✓", x.f.ok8 && "8F切捨基準 ✓"].filter(Boolean).join("<br>");
      dun = two
        ? `<div class="ss-d ss-f2"><span class="lab">鍛錬の森 4F</span><span class="n">A ${A.f.score}</span><span class="n">B ${B.f.score}</span>` +
          `<span></span><span class="cc ok">${cut(A).replace("<br>", " ")}</span><span class="cc ok">${cut(B).replace("<br>", " ")}</span></div>`
        : `<div class="ss-d ss-f"><span class="lab">鍛錬の森 4F</span><span class="n">${X.f.score}</span><span class="of">/ 99</span><span class="c ok">${cut(X)}</span></div>`;
    } else if (t){
      const ks = ST.filter(([k]) => t.need[k] != null);
      const tr = (x, tag) => {
        const s = x.r.at(t.lv), ok = ks.every(([k]) => s[k] >= t.need[k]);
        return `<tr>${two ? `<td class="ab"><span class="bdg">${tag}</span></td>` : ""}` +
          ks.map(([k]) => s[k] >= t.need[k] ? `<td>${s[k]}</td>` : `<td class="ng">${s[k]}<small>−${t.need[k] - s[k]}</small></td>`).join("") +
          `<td class="r ${ok ? "ok" : "ng"}">${ok ? "達成" : "未達"}</td></tr>`;
      };
      dun = `<div class="ss-d gt"><h3>${esc(t.name)}<span>Lv${t.lv}</span></h3><table class="stat"><thead><tr>${two ? '<th class="ab"></th>' : ""}` +
        ks.map(([k, L]) => `<th>${L}≥${t.need[k]}</th>`).join("") + `<th></th></tr></thead><tbody>${two ? tr(A, "A") + tr(B, "B") : tr(X, "")}</tbody></table></div>`;
    }
    // レベルごとの値（出発時レベル・8・10・12・14・50 と、選んだ目標のレベル）
    let lv = "";
    if (opt.lv){
      const start = X.r.start || 1, key = new Set(opt.dun === "forest" ? [start, ...KEY_FOREST] : t ? [t.lv] : []);
      const L = [...new Set([start, ...LVS, ...(t ? [t.lv] : [])])].filter(v => v >= start && v <= 99).sort((x, y) => x - y);
      const dif = (v, w) => { const d = v - w; return d ? `<small class="${d > 0 ? "ok" : "ng"}">${d > 0 ? "+" : "−"}${Math.abs(d)}</small>` : ""; };
      lv = `<table class="ss-lv"><thead><tr><th>Lv</th>${ST.map(([, n]) => `<th>${n}</th>`).join("")}</tr></thead><tbody>` +
        L.map(v => { const s = X.r.at(v), o = two ? B.r.at(v) : null;
          return `<tr class="${key.has(v) ? "key" : ""}"><td>${v}</td>${ST.map(([k]) => `<td>${s[k]}${o ? dif(s[k], o[k]) : ""}</td>`).join("")}</tr>`; }).join("") +
        `</tbody></table>`;
    }
    const tag = two ? "小さい数字：B との差" : B ? (X === B ? "B" : "A") : "";
    return `<div class="ss-t">ゆけ！勇者 成長予測<small>${tag}</small></div>${eq}${dun}${lv}<div class="ss-u">${SITE}</div>`;
  }

  // ===== 保存（yuke-calc-v2 の ss） =====
  const saveTo = s => { s.ss = {...opt}; };
  function loadFrom(s){
    const v = s.ss && typeof s.ss === "object" ? s.ss : {};
    if (["A","B","AB"].includes(v.set)) opt.set = v.set;
    if (typeof v.dun === "string" && okDun(v.dun)) opt.dun = v.dun;
    if (typeof v.lv === "boolean") opt.lv = v.lv;
  }
  return {saveTo, loadFrom};
}
