using System.IO;
using System.Text.RegularExpressions;

namespace Svit;

/// <summary>Сповістити, коли курс (або прибуток, C = "MY") стане вищим чи нижчим за V.</summary>
class Alert { public string Id { get; set; } = ""; public string C { get; set; } = "USD"; public bool Up { get; set; } = true; public string? S { get; set; } public double V { get; set; } }

/// <summary>Що вже показали користувачу.</summary>
class Marks
{
    public DateTimeOffset Closed { get; set; }
    /// <summary>Новини, старіші за це, він уже бачив минулого разу</summary>
    public DateTimeOffset Seen { get; set; }
    public Dictionary<string, DateTimeOffset> Fired { get; set; } = [];
    /// <summary>Новини, про які вже було термінове сповіщення; null = програма ще жодного разу не дивилась</summary>
    public List<string>? Told { get; set; }
}

/// <param name="Go">що відкрити після натискання, готове повідомлення для сторінки</param>
record Note(string Tag, string Title, string Body, object Go);

partial class Store
{
    public Marks Marks { get; } = Load<Marks>("marks.json") ?? new();
    public event Action<Note>? Say;
    /// <summary>Клавіші не вдалося зайняти: ними вже користується інша програма.</summary>
    public bool KeyBusy { get; set; }

    void SaveMarks() { try { Save("marks.json", Marks); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Program.Log(e); } }

    /// <summary>Лінія «що нового» пересувається, лише якщо панель була закрита довше ніж 5 хвилин.</summary>
    public void Opened() { if (DateTimeOffset.Now - Marks.Closed > TimeSpan.FromMinutes(5)) Marks.Seen = Marks.Closed; }
    public void Closed() { Marks.Closed = DateTimeOffset.Now; SaveMarks(); }

    public static bool InQuiet(List<string> q, TimeOnly now) =>
        q.Count == 2 && TimeOnly.TryParse(q[0], out var a) && TimeOnly.TryParse(q[1], out var b) && a != b && now.IsBetween(a, b);
    bool Hush => InQuiet(Cfg.Quiet, TimeOnly.FromDateTime(DateTime.Now));

    // ---------- переклад ----------

    /// <summary>Заголовок для показу: переклад, якщо він увімкнений і вже готовий.</summary>
    public string Title(Item i) => Cfg.Tr && i.Uk is { Length: > 0 } t ? t : i.T;

    HashSet<string> low = []; DateTimeOffset? lowAt;
    /// <summary>
    /// Американські видання пишуть Кожне Слово Заголовка З Великої, і перекладач бере звичайні слова за назви.
    /// Зменшуємо ті, які в описах англійських новин трапляються з малої: імена й назви лишаються.
    /// </summary>
    string Calm(Item i)
    {
        var w = Regex.Matches(i.T, @"\p{L}{4,}");
        if (w.Count < 3 || w.Count(m => char.IsUpper(m.Value[0])) < 0.7 * w.Count || Sources.Lang(i) != "en") return i.T;
        if (lowAt != NewsAt || low.Count == 0)
        {
            low = [.. News.Where(n => Sources.Lang(n) == "en").SelectMany(n => Regex.Matches(n.D, @"(?<=\s)\p{Ll}{2,}\b").Select(m => m.Value))];
            lowAt = NewsAt;
        }
        return Regex.Replace(i.T, @"(?<=[\s-])\p{Lu}\p{Ll}*\b", m => m.Value == "A" || low.Contains(m.Value.ToLowerInvariant()) ? m.Value.ToLowerInvariant() : m.Value);
    }

    /// <summary>Що ще перекласти: спершу дайджест і збережене, потім заголовки від найновішого, потім описи.</summary>
    public List<object> Untranslated(int max)
    {
        if (!Cfg.Tr) return [];
        var pool = Digests.Take(1).SelectMany(d => d.News).Concat(Saved).SelectMany(c => c.Items).Concat(Cfg.Hype ? Trends.SelectMany(t => t.News) : [])
            .Concat(News.Concat(World).Where(n => n.Top.Count == 0 || n.Top.Any(Cfg.Top.Contains))).DistinctBy(i => i.U).Where(i => Sources.Lang(i) != "uk").OrderBy(i => i.X).ToList();
        return [.. pool.Where(i => i.Uk == null).Select(i => (object)new { u = i.U, l = Sources.Lang(i), x = Calm(i), k = "t" })
            .Concat(pool.Where(i => i.Ud == null && i.D != "").Select(i => (object)new { u = i.U, l = Sources.Lang(i), x = i.D, k = "d" })).Take(max)];
    }

    /// <summary>Початки статей, які ще не перекладено, від найновішого</summary>
    public List<object> UntranslatedTexts(int max) => !Cfg.Tr ? [] : [.. News.Concat(World).Concat(Digests.SelectMany(d => d.News).Concat(Saved).SelectMany(c => c.Items)).DistinctBy(i => i.U)
        .Where(i => Texts.TryGetValue(i.U, out var t) && t.Ub == null && Sources.Lang(i) != "uk").Take(max).Select(i => (object)new { u = i.U, l = Sources.Lang(i), x = Texts[i.U].B, k = "b" })];
    public void SetTexts(List<(string U, string K, string X)> list)
    {
        foreach (var (u, _, x) in list) if (Texts.TryGetValue(u, out var t)) t.Ub = x;
        Save("texts.json", Texts);
    }
    /// <summary>Для телефона: адреса, початок статті і його переклад</summary>
    public string TextsJson() => System.Text.Json.JsonSerializer.Serialize(Texts.ToDictionary(t => t.Key, t => t.Value.Ub is { Length: > 0 } u ? new[] { t.Value.B, u } : [t.Value.B]), Json);

    int batches;
    /// <param name="list">адреса, "t" або "d", переклад; порожній = не вийшло, вдруге не пробуємо</param>
    public void SetTranslations(List<(string U, string K, string X)> list, bool last)
    {
        var all = News.Concat(World).Concat(Digests.SelectMany(d => d.News).Concat(Saved).SelectMany(c => c.Items)).Concat(Trends.SelectMany(t => t.News)).ToLookup(i => i.U);
        foreach (var (u, k, x) in list) foreach (var i in all[u]) if (k == "t") i.Uk = x; else i.Ud = x;
        if (last || ++batches % 15 == 0) // зберігаємо й дорогою, щоб робота не пропала, якщо програму закриють
            try { Save("news.json", News); Save("world.json", World); Save("digest.json", Digests); Save("saved.json", Saved); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Program.Log(e); }
        CheckTopics();
        if (last) _ = Reheat();
    }

    /// <summary>Після перекладу новини різними мовами легше впізнати як одну подію, тож гаряче рахуємо ще раз.</summary>
    async Task Reheat()
    {
        var g = groups; var a = full;
        var h = await Task.Run(() => Sources.Heat(g, a, DateTimeOffset.Now));
        if (g == groups) { heat = h; Changed?.Invoke(); }
    }

    // ---------- курс ----------

    /// <summary>Скільки прибутку дають «Мої валюти» просто зараз. null, якщо бракує хоч одного курсу.</summary>
    double? Gain()
    {
        if (Cfg.My.Count == 0) return null;
        double sum = 0;
        lock (Rates) lock (Nbp)
            foreach (var m in Cfg.My)
            {
                double? s = Rates.TryGetValue(Cfg.Src, out var r) && r.TryGetValue(m.C, out var v) ? v[0] : Nbp.TryGetValue(m.C, out var n) ? n : null;
                if (s == null) return null;
                sum += m.A / (m.C == "UAH" ? 100 : 1) * (s.Value - m.P);
            }
        return sum;
    }

    public void CheckRates()
    {
        if (Hush) return;
        foreach (var a in Cfg.Al.Where(a => !Marks.Fired.ContainsKey(a.Id)))
        {
            if ((a.C == "MY" ? Gain() : Price(a.C, a.S)) is not { } v || (a.Up ? v < a.V : v > a.V)) continue;
            Marks.Fired[a.Id] = DateTimeOffset.Now; SaveMarks();
            var uk = System.Globalization.CultureInfo.GetCultureInfo("uk-UA");
            var name = a.C switch { "USD" => "Долар", "EUR" => "Євро", "GBP" => "Фунт", "CHF" => "Франк", "UAH" => "100 гривень", "PLN" => "1 злотий", _ => "" };
            if (a.C is not ("MY" or "UAH") && (Cfg.Src != "nbpa" || a.C == "PLN")) name += (a.S ?? Cfg.Side) == "buy" ? ", продаю" : ", купую";
            Say?.Invoke(new("rate" + a.Id, a.C == "MY" ? $"Мої валюти: {v.ToString("+0.00;−0.00;0.00", uk)} zł" : $"{name}: {v.ToString("0.00##", uk)} {(a.C == "PLN" ? "₴" : "zł")}",
                $"Ти просив сповістити, коли буде {(a.Up ? "вище" : "нижче")} ніж {a.V.ToString("0.####", uk).Replace('-', '−')} {(a.C == "PLN" ? "₴" : "zł")}.", new { t = "go", to = "cur", v = a.C == "PLN" ? "UAH" : a.C }));
        }
    }

    // ---------- теми, за якими стежимо ----------

    readonly HashSet<string> fresh = [], told = [];
    readonly Dictionary<string, List<Item>> hits = [];
    readonly Dictionary<string, DateTime> sent = [];
    static readonly TimeSpan Pause = TimeSpan.FromMinutes(30);

    static string Norm(string s) => s.ToLowerInvariant().Replace("київ", "києв").Replace("харків", "харков").Replace("львів", "львов");

    /// <summary>Усі слова запиту є в тексті. Довгі слова порівнюємо без закінчення, короткі лише цілими, щоб «ШІ» не знаходило «інші».</summary>
    public static bool Fits(string phrase, string text)
    {
        var t = Norm(text);
        var words = Norm(phrase).Split([' ', ',', '«', '»', '"'], StringSplitOptions.RemoveEmptyEntries);
        return words.Length > 0 && words.All(w => Regex.IsMatch(t, @"(?<![\p{L}\d])" + Regex.Escape(w.Length > 7 ? w[..^2] : w.Length > 4 ? w[..^1] : w) + (w.Length > 4 ? "" : @"(?![\p{L}\d])")));
    }

    void CheckTopics()
    {
        foreach (var k in hits.Keys.Where(k => !Cfg.Wt.Contains(k)).ToList()) hits.Remove(k);
        if (Cfg.Wt.Count == 0) return;
        foreach (var i in News.Where(i => fresh.Contains(i.U) && !Muted(i)))
            foreach (var w in Cfg.Wt)
                if (!told.Contains(w + "|" + i.U) && Fits(w, $"{i.T} {i.D} {i.Uk} {i.Ud}"))
                {
                    told.Add(w + "|" + i.U);
                    if (!hits.TryGetValue(w, out var l)) hits[w] = l = [];
                    l.Add(i);
                }
        if (Hush) return;
        foreach (var (w, l) in hits.Where(h => h.Value.Count > 0 && DateTime.Now - sent.GetValueOrDefault(h.Key) > Pause).ToList())
        {
            var top = l.MaxBy(i => i.Time)!;
            sent[w] = DateTime.Now; hits.Remove(w);
            Say?.Invoke(new("topic" + w.GetHashCode(), l.Count > 1 ? $"{w}: нових новин {l.Count}" : $"{w}: є нова новина", $"{Title(top)}\n{top.S}", new { t = "go", to = "q", v = w }));
        }
    }

    // ---------- термінове ----------

    DateTime burstAt;
    /// <summary>Подія вважається терміновою, коли вона гаряча або коли за 4 години саме про це написали щонайменше 4 різні видання.</summary>
    public const int Many = 4;

    void CheckBurst()
    {
        var from = DateTimeOffset.Now.AddHours(-4);
        var hot = Clusters().Where(c => c.Mood >= 0 && c.Items[0].Fc == null && c.Top.Any(Cfg.Top.Contains)
            && (c.Storm != null || c.Items.Where(i => !i.Tg && i.Time > from).Select(Sources.Owner).Distinct().Count() >= Many)).ToList();
        IEnumerable<string> Urls(Cluster c) => c.Items.Select(i => i.U).Union(c.Storm?.News.Select(i => i.U) ?? []);
        if (Marks.Told == null) { Marks.Told = [.. hot.SelectMany(Urls)]; SaveMarks(); return; } // перший запуск: про старе не сповіщаємо
        if (!Cfg.Burst || Hush || DateTime.Now - burstAt < Pause) return;
        if (hot.Where(c => !Urls(c).Any(Marks.Told.Contains)).MaxBy(c => Math.Max(c.Own, c.Hot)) is not { } best) return;
        burstAt = DateTime.Now;
        Marks.Told = [.. Urls(best).Concat(Marks.Told).Take(800)]; SaveMarks();
        var many = Math.Max(best.Own, best.Hot);
        Say?.Invoke(new("burst", Title(best.Items.FirstOrDefault(i => !i.Tg) ?? best.Items[0]), $"Про це пишуть {many} {(many % 10 is > 1 and < 5 && many % 100 is < 12 or > 14 ? "різні видання" : "різних видань")}.", new { t = "go", to = "card", v = best.Items[^1].U }));
    }
}
