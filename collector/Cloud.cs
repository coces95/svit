using System.Diagnostics;
using System.Text.Json;

namespace Svit;

/// <summary>Збирає новини для телефона: той самий код, що й у програмі для Windows, але без вікон. Пише site/state.json.</summary>
static class Program
{
    public static void Log(Exception e) => Console.WriteLine("! " + e.GetType().Name + ": " + e.Message);

    static async Task<int> Main(string[] args)
    {
        var site = args.ElementAtOrDefault(0) ?? "site"; var sw = Stopwatch.StartNew();
        var s = new Store(); s.Cfg.Reg = [.. Sources.Regions.Keys]; // місцеве беремо для всіх країв, а вибирає кожен у себе в телефоні
        await s.Warm();
        await Task.WhenAll(s.CheckDigest(), s.RefreshRates(), s.RefreshTrends(), s.RefreshHistory(), s.RefreshHistUah());
        if (s.NewsAt == null) await s.RefreshNews();
        foreach (var (k, v) in s.Errors) Console.WriteLine($"не відповіло: {k}: {v}");
        foreach (var g in s.News.GroupBy(n => n.S).OrderByDescending(g => g.Count())) Console.Write($"{g.Key} {g.Count()}; ");
        Console.WriteLine($"\nновин {s.News.Count}, {sw.Elapsed.TotalSeconds:0} с");
        if (s.NewsAt == null || s.News.Count < 50) { Console.WriteLine("замало новин, стару сторінку не чіпаємо"); return 1; }
        await Translate(s);
        await s.Warm(); // після перекладу події впізнаються краще
        await File.WriteAllTextAsync(Path.Combine(site, "state.json"), s.Snapshot());
        Console.WriteLine($"готово, {sw.Elapsed.TotalSeconds:0} с");
        return 0;
    }

    static async Task Translate(Store s)
    {
        var todo = s.Untranslated(4000);
        if (todo.Count == 0) return;
        string a = Path.GetTempFileName(), b = a + ".out";
        await File.WriteAllTextAsync(a, JsonSerializer.Serialize(todo, Store.Json));
        using (var p = Process.Start(new ProcessStartInfo("node", ["translate.mjs", a, b]) { UseShellExecute = false })!) await p.WaitForExitAsync();
        if (File.Exists(b))
        {
            using var d = JsonDocument.Parse(await File.ReadAllTextAsync(b));
            var l = d.RootElement.EnumerateArray().Select(x => (x.GetProperty("u").GetString()!, x.GetProperty("k").GetString()!, x.GetProperty("x").GetString()!)).ToList();
            s.SetTranslations(l, true);
            Console.WriteLine($"перекладено {l.Count} з {todo.Count}");
            File.Delete(b);
        }
        File.Delete(a);
    }
}
