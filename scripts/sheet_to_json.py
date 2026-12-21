"""scripts/raw_sheet.py（ゆけ!勇者 @ ウィキを転記した表）を data/*.json に変換する"""
import pathlib, sys
R = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(R/"scripts"))
import json, re
from raw_sheet import WEAPONS, ARMORS, ITEMS, ITEMS_WIKI
KEYS = ["hp","atk","def","eva","luk"]
isnum = lambda t: re.fullmatch(r"-?\d+", t) is not None

def take_stats(tok, i):
    txt = []
    while not isnum(tok[i]): txt.append(tok[i]); i += 1
    vals = [int(x) for x in tok[i:i+5]]
    assert all(isnum(x) for x in tok[i:i+5]), tok
    return (",".join(t for t in txt if t != "-") or None), dict(zip(KEYS, vals)), i+5

def split_prices(nums):
    # 「1,000」のようにカンマで割れた数値を、売値=価格/10 になる分け方で復元
    for k in range(1, len(nums)):
        p, s = int("".join(nums[:k])), int("".join(nums[k:]))
        if s * 10 == p and all(len(x) == 3 for x in nums[1:k]) and all(len(x) == 3 for x in nums[k+1:]):
            return p, s
    raise ValueError(nums)

def rarity(t): return int(t.replace("☆", ""))

def equip(raw, power_key):
    out = []
    for line in raw.splitlines():
        tok = line.split(",")
        r, name, power, mx = rarity(tok[0]), tok[1], int(tok[2]), int(tok[3])
        btxt, base, i = take_stats(tok, 4)
        gtxt, growth, i = take_stats(tok, i)
        rest = tok[i:]
        j = len(rest)
        while isnum(rest[j-1]): j -= 1
        words, price_toks = rest[:j], rest[j:]
        price, sell = split_prices(price_toks)
        ability, dung = (words[0], words[1]) if len(words) == 2 else (None, words[0])
        out.append({
            "rarity": r, "name": name, power_key: power, "max_enhance": mx,
            "base_text": btxt, "base": base,
            "growth_text": gtxt, "growth": growth,
            "ability": ability,
            "dungeons": [dung] if dung in ("イベント限定",) else list(dung),
            "price": price, "sell_price": sell,
        })
    return out

DUNGEON_ALIAS = {"鍛": "森"}   # 道具の元の表は鍛錬の森を「鍛」と書く。武器・防具の「森」にそろえる（メンテナー判断）

def items(raw):
    out = []
    for line in raw.splitlines():
        tok = line.split(",")
        name = tok[0]
        btxt, base, i = take_stats(tok, 1)
        gtxt, growth, i = take_stats(tok, i)
        j = i
        while isnum(tok[j]): j += 1
        price, sell = split_prices(tok[i:j])
        dungeons, r = [DUNGEON_ALIAS.get(d, d) for d in tok[j:-1]], rarity(tok[-1])
        out.append({"rarity": r, "name": name, "base_text": btxt, "base": base,
                    "growth_text": gtxt, "growth": growth,
                    "dungeons": dungeons, "price": price, "sell_price": sell})
    return out

STAT = {"HP": "hp", "攻": "atk", "防": "def", "回": "eva", "運": "luk"}
BASE_RE = r"\s*出発時補正(HP|攻|防|回|運)\+(\d+)"

def items_wiki(raw):
    # 「名前|効果|価格|売却価格|取得ダンジョン|☆」（ITEMS_WIKI）。効果の「出発時補正HP+80」は出発時補正にし、残りを effect に入れる
    out = []
    for line in raw.splitlines():
        name, eff, price, sell, dung, r = line.split("|")
        base = dict.fromkeys(KEYS, 0)
        for m in re.finditer(BASE_RE, eff): base[STAT[m[1]]] += int(m[2])
        btxt = ",".join(m[1] + "+" + m[2] for m in re.finditer(BASE_RE, eff)) or None
        price, sell = int(price.replace(",", "")), int(sell.replace(",", ""))
        assert sell * 10 == price, line
        out.append({"rarity": rarity(r), "name": name, "base_text": btxt, "base": base,
                    "growth_text": None, "growth": dict.fromkeys(KEYS, 0),
                    "dungeons": [DUNGEON_ALIAS.get(d, d) for d in dung.split()], "price": price, "sell_price": sell,
                    "effect": re.sub(BASE_RE, "", eff).strip()})
    return out

W = equip(WEAPONS, "base_attack")
A = equip(ARMORS, "base_defense")
unk = lambda: dict.fromkeys(KEYS, None)
W.append({"rarity":2,"name":"ふるびた剣2","base_attack":None,"max_enhance":None,"base_text":None,
          "base":{"hp":0,"atk":None,"def":0,"eva":0,"luk":0},"growth_text":None,"growth":unk(),
          "ability":None,"dungeons":[],"price":5000,"sell_price":500,"note":"元データ不明(？)、注記*12"})
A.append({"rarity":2,"name":"ふるびた鎧2","base_defense":None,"max_enhance":None,"base_text":None,
          "base":{"hp":0,"atk":0,"def":None,"eva":0,"luk":0},"growth_text":None,"growth":unk(),
          "ability":None,"dungeons":[],"price":5000,"sell_price":500,"note":"元データ不明(？)、注記*7"})
I = items(ITEMS) + items_wiki(ITEMS_WIKI)
assert len({x["name"] for x in I}) == len(I)

# 今のゲームにないもの（データは前作の wiki の写しなので、今のゲームにないものも入っている。メンテナー確認、#16）
# ここにないものは in_game: true。今のゲームに出たら、ここから名前を消す
NOT_IN_GAME = {
    "weapon": ["ふるびた剣2",                        # くないは忍の館（2026-11）、レイピア・漆黒の剣は漆黒の古城（2026-11）で解禁
               "オニの金棒", "チョコバー", "桜橘の刀", "流星の剣", "粋夏の刀", "粽大刀",
               "竹刀"],                                                       # イベント限定の7件（アニバーサリーソード・キャンディケインはイベントで解禁、2026-12）
    "armor":  ["ふるびた鎧2",                        # 忍装束・黒霧の衣・正宗紋の鎧は忍の館（2026-11）、チェインメイル・甲冑・漆黒の鎧は漆黒の古城（2026-11）で解禁
               "オニのパンツ", "菱餅大鎧", "クッキーメイル", "端午の鎧", "キッズマント"],
                                                    # イベント限定の5件（アニバーサリーメイル・ターキーメイルはイベントで解禁、2026-12）
    "item":   ["短冊(赤)", "短冊(青)", "短冊(黄)", "短冊(白)", "短冊(黒)", "短冊(金)", "白酒", "ふるびた小さな箱"],                # 桜餅・チョコ3種はイベントで解禁（2026-10）、熟実5種は忍の館で解禁（2026-11）、クリスマスケーキはイベントで解禁（2026-12）
}
for kind, d in [("weapon", W), ("armor", A), ("item", I)]:
    names = {x["name"] for x in d}
    missing = [n for n in NOT_IN_GAME[kind] if n not in names]
    assert not missing, (kind, missing)
    for x in d: x["in_game"] = x["name"] not in NOT_IN_GAME[kind]

for fn, d in [("weapons.json", W), ("armors.json", A), ("items.json", I)]:
    json.dump(d, open(R/"data"/fn, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(fn, len(d))
