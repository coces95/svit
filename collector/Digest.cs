using System.Globalization;

namespace Svit;

/// <summary>Одна подія: усі новини про неї. Own = скільки різних видань пише, без Telegram.</summary>
class Cluster
{
    public List<string> Top { get; set; } = [];
    public int Own { get; set; }
    public List<Item> Items { get; set; } = [];
    /// <summary>1 = користувачу дуже цікаво, -1 = не цікаво, 0 = не знаємо</summary>
    public int Mood { get; set; }
    /// <summary>Скільки видань пише про гарячу подію; 0 = не гаряча</summary>
    public int Hot { get; set; }
    /// <summary>Наскільки гаряча, до 100°. 100 = пише майже кожне видання і в Україні, і в Польщі, і у світі</summary>
    public int Heat { get; set; }
    [System.Text.Json.Serialization.JsonIgnore] public Storm? Storm { get; set; }
}

/// <summary>Новина, яку користувач потягнув: вправо (Good) або вліво. За нею впізнаємо схожі.</summary>
class Taste
{
    public string U { get; set; } = "";
    public string T { get; set; } = "";
    public string D { get; set; } = "";
    public bool Good { get; set; }
}

/// <summary>Десять головних новин за час від попереднього дайджесту.</summary>
class Digest
{
    public DateTime Slot { get; set; }
    public List<Cluster> News { get; set; } = [];

    /// <summary>Два останні моменти, коли дайджест мав вийти: останній і той, що перед ним.</summary>
    public static (DateTime Last, DateTime Before)? Slots(IEnumerable<string> times, DateTime now)
    {
        var t = times.Select(x => TimeOnly.TryParseExact(x, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var v) ? v : (TimeOnly?)null).OfType<TimeOnly>().Distinct().ToList();
        if (t.Count == 0) return null;
        var past = Enumerable.Range(0, 3).SelectMany(d => t.Select(x => now.Date.AddDays(-d) + x.ToTimeSpan())).Where(x => x <= now).OrderDescending().Take(2).ToList();
        return (past[0], past[1]);
    }

    /// <summary>
    /// Головне без ШІ: що більше різних видань пише про подію, то вона вища; далі надійність джерела й кількість тем.
    /// Кожна наступна новина з тієї самої теми трохи втрачає, щоб десятка не була про одне. Лише Telegram і розбори фактчекерів не беремо.
    /// </summary>
    public static List<Cluster> Pick(IEnumerable<Cluster> all, List<string> topics, Func<string, int> level, DateTime from, HashSet<string> seen, List<string> prio)
    {
        var pool = all.Where(c => c.Own > 0 && c.Items[0].Fc == null && c.Items[0].Time.LocalDateTime > from && c.Top.Any(t => t != Sources.Play && topics.Contains(t)) && !c.Items.Any(i => seen.Contains(i.U)))
            .Select(c => (c, s: 3.0 * c.Own + c.Items.Max(i => level(i.S)) + 0.5 * Math.Min(3, c.Top.Count) + (c.Items.Any(i => i.P != null && prio.Contains(i.P)) ? 3 : 0))).ToList();
        var res = new List<Cluster>();
        while (res.Count < 10 && pool.Count > 0)
        {
            var best = pool.MaxBy(x => x.s - 0.8 * res.Count(r => r.Top[0] == x.c.Top[0]));
            pool.Remove(best); res.Add(best.c);
        }
        return res;
    }
}
