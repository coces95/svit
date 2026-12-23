using System.IO;

namespace Svit;

/// <summary>Скільки гривень коштує 1 злотий: ПриватБанк, купівля і продаж, з історією за рік.</summary>
partial class Store
{
    readonly SemaphoreSlim uahGate = new(1, 1);
    /// <summary>[банк купує 1 zł, банк продає 1 zł] у гривнях</summary>
    public double[]? Uah { get; private set; }
    string uahAt = "";
    SortedDictionary<string, double[]> histUah = [];

    async Task<double[]> Privat(DateTime d)
    {
        var r = await Get($"https://api.privatbank.ua/p24api/exchange_rates?json&date={d.ToString("dd.MM.yyyy", Inv)}");
        foreach (var i in r.GetProperty("exchangeRate").EnumerateArray())
            if (i.TryGetProperty("currency", out var c) && c.GetString() == "PLN" && i.TryGetProperty("purchaseRate", out var b) && i.TryGetProperty("saleRate", out var s) && D(b) > 0 && D(s) > 0)
                return [D(b), D(s)];
        return []; // курсу на цей день немає
    }

    static string Day(DateTime d) => d.ToString("yyyy-MM-dd", Inv);

    async Task RefreshUah()
    {
        // уночі сьогоднішнього курсу ще може не бути, тоді беремо останній відомий
        for (var i = 0; i < 4; i++)
        {
            var d = DateTime.Today.AddDays(-i);
            if (await Privat(d) is { Length: 2 } v) { Uah = v; uahAt = Day(d); return; }
        }
    }

    /// <summary>Один день за запит: останні 5 тижнів щодня, далі точка на тиждень. Отримане зберігаємо й удруге не питаємо.</summary>
    public async Task RefreshHistUah()
    {
        await uahGate.WaitAsync();
        try
        {
            var today = DateTime.Today;
            var need = Enumerable.Range(1, 366).Select(i => today.AddDays(-i)).Where(d => (d >= today.AddDays(-35) || d.DayOfWeek == DayOfWeek.Wednesday) && !histUah.ContainsKey(Day(d))).ToList();
            if (need.Count == 0) return;
            foreach (var part in need.Chunk(3))
            {
                await Task.WhenAll(part.Select(d => Guard("Історія гривні", async () => { var v = await Privat(d); lock (uahGate) histUah[Day(d)] = v; })));
                lock (Errors) if (Errors.ContainsKey("Історія гривні")) break; // банк не відповідає: решту доберемо наступного разу
            }
            lock (uahGate)
            {
                foreach (var old in histUah.Keys.Where(k => string.CompareOrdinal(k, Day(today.AddDays(-367))) < 0).ToList()) histUah.Remove(old);
                Save("privat.json", histUah);
            }
        }
        catch (IOException e) { Program.Log(e); }
        finally { uahGate.Release(); }
        Changed?.Invoke();
    }

    object[] HistUah() { lock (uahGate) return [.. histUah.Where(h => h.Value.Length == 2).Select(h => new object[] { h.Key, h.Value[0], h.Value[1] })]; }
}