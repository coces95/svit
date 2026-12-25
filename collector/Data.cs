using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Xml;
using System.Xml.Linq;

namespace Svit;

class City { public string Name { get; set; } = ""; public double Lat { get; set; } public double Lon { get; set; } }
class Buy { public string C { get; set; } = "USD"; public double A { get; set; } public double P { get; set; } }

/// <summary>Продаж: B це ціна, за яку продане було куплено, D це день продажу</summary>
class Sale : Buy { public double B { get; set; } public string D { get; set; } = ""; }

/// <summary>Курс Kantor, який користувач вписав із застосунку банку: B купівля, S продаж, M ринковий курс у ту мить (0 = ще не прив'язано), T коли</summary>
class Kantor
{
    public double B { get; set; }
    public double S { get; set; }
    public double M { get; set; }
    public DateTimeOffset T { get; set; }
}

class Cfg
{
    public Dictionary<string, Kantor> Kan { get; set; } = [];
    public City? City { get; set; }
    public List<string> Cur { get; set; } = ["USD", "EUR", "UAH"];
    public string Side { get; set; } = "sell";
    public string Src { get; set; } = "mill";
    public List<string> Top { get; set; } = [.. Sources.Topics];
    public List<string> Ch { get; set; } = [];
    /// <summary>Telegram-канали, з яких беремо всі новини, а не лише за вибраними темами</summary>
    public List<string> All { get; set; } = [];
    /// <summary>Які канали за замовчуванням уже додано: щоб прибрані користувачем не поверталися</summary>
    public int Ver { get; set; }
    public List<Buy> My { get; set; } = [];
    public List<Sale> Sold { get; set; } = [];
    /// <summary>Пришпилене вікно не згортається від клацань поза ним</summary>
    public bool Pin { get; set; }
    public Dictionary<string, int> Rel { get; set; } = [];
    /// <summary>Преса: 1 = цікаве видання, його новини вище; -1 = нецікаве, його новин не показуємо</summary>
    public Dictionary<string, int> Press { get; set; } = [];
    public bool Auto { get; set; }
    /// <summary>О котрій робити дайджест; порожній список вимикає його</summary>
    public List<string> Dig { get; set; } = ["10:00", "16:00", "19:00", "23:00"];
    /// <summary>Чи показувати сповіщення про дайджест</summary>
    public bool Note { get; set; } = true;
    /// <summary>Перекладати новини українською</summary>
    public bool Tr { get; set; } = true;
    /// <summary>Показувати, що люди найбільше шукають (Google Trends)</summary>
    public bool Hype { get; set; } = true;
    /// <summary>Що ставити вище за все: "law" справи українців у Польщі, "def" захист Польщі від Росії</summary>
    public List<string> Prio { get; set; } = ["law", "def"];
    /// <summary>Краї, місцеві новини яких цікаві (Sources.Regions)</summary>
    public List<string> Reg { get; set; } = [];
    /// <summary>Сповіщати про термінове</summary>
    public bool Burst { get; set; } = true;
    /// <summary>Слова й теми, за якими стежимо</summary>
    public List<string> Wt { get; set; } = [];
    public List<Alert> Al { get; set; } = [];
    /// <summary>Тихі години, від і до; порожній список = немає. На дайджест не діють: його час користувач вибрав сам</summary>
    public List<string> Quiet { get; set; } = ["23:00", "07:00"];
    /// <summary>Клавіші, що відкривають панель; порожньо = вимкнено</summary>
    public string Key { get; set; } = "F10";
    /// <summary>Номер зміни, його веде сторінка</summary>
    public int Rev { get; set; }
}

class Item
{
    public string T { get; set; } = "";
    public string U { get; set; } = "";
    public string S { get; set; } = "";
    public string D { get; set; } = "";
    public string? Img { get; set; }
    public DateTimeOffset Time { get; set; }
    public List<string> Top { get; set; } = [];
    public bool Tg { get; set; }
    /// <summary>Новина поза темами користувача, взята лише заради видання</summary>
    public bool X { get; set; }
    /// <summary>"fake", "part" або "check" (без оцінки), якщо це розбір фактчекерів</summary>
    public string? Fc { get; set; }
    /// <summary>Край, якщо це місцева новина</summary>
    public string? R { get; set; }
    /// <summary>Переклад заголовка й опису українською. null = ще не перекладали, порожньо = не вийшло</summary>
    public string? Uk { get; set; }
    public string? Ud { get; set; }
    /// <summary>Важливе для українця в Польщі: "law", "def" або null. Рахуємо самі, у файлі не читаємо</summary>
    string? prio; bool prioDone;
    public string? P { get { if (!prioDone) { prio = Sources.Prio(this); prioDone = true; } return prio; } }
    /// <summary>Мова, визначена один раз: її питають дуже часто</summary>
    [System.Text.Json.Serialization.JsonIgnore] public string? Lang { get; set; }
    /// <summary>Початок статті, до 100 слів, якщо видання саме дає його у своїй стрічці. Лежить окремо, у Store.Texts</summary>
    [System.Text.Json.Serialization.JsonIgnore] public string? B { get; set; }
}

/// <summary>Початок статті: мовою видання і українською (null = ще не перекладали)</summary>
class Body
{
    public string B { get; set; } = "";
    public string? Ub { get; set; }
}

/// <summary>Запит, який зараз часто шукають: G країна, N приблизно скільки разів</summary>
record Trend(string G, string Q, int N, List<Item> News);

class Weather
{
    public double Now { get; set; }
    public int Code { get; set; }
    /// <summary>Надворі день: уночі замість сонця малюємо місяць</summary>
    public bool Day { get; set; } = true;
    /// <summary>Котра година була в місті, коли прийшов прогноз</summary>
    public string At { get; set; } = "";
    public List<object[]> Days { get; set; } = [];
    /// <summary>Погодинно: час, температура, погода, ймовірність опадів, вітер км/год, 1 = день</summary>
    public List<object[]> Hours { get; set; } = [];
}

/// <summary>Останні відомі курси й погода: після запуску видно одразу, поки вантажаться свіжі.</summary>
class Last
{
    public DateTimeOffset RatesAt { get; set; }
    public Dictionary<string, Dictionary<string, double[]>> Rates { get; set; } = [];
    public Dictionary<string, double> Nbp { get; set; } = [];
    public double[]? Uah { get; set; }
    public string UahAt { get; set; } = "";
    public Dictionary<string, List<object[]>> HistNbp { get; set; } = [];
    public Dictionary<string, List<object[]>> HistC { get; set; } = [];
    public DateTimeOffset WeatherAt { get; set; }
    public City? City { get; set; }
    public Weather? Weather { get; set; }
}

/// <summary>Усе, що програма знає: налаштування, новини, курси, погода.</summary>
partial class Store
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    /// <summary>Для перевірок папку даних можна підмінити, щоб не чіпати справжніх налаштувань</summary>
    static readonly string? TestDir = Environment.GetEnvironmentVariable("SVIT_DATA");
    public static readonly string Dir = TestDir ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Svit");
    public static readonly string WebDir = Path.Combine(TestDir ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Svit"), "WebView2");
    static readonly string[] Codes = ["USD", "EUR", "GBP", "CHF"];
    static readonly CultureInfo Inv = CultureInfo.InvariantCulture;

    readonly HttpClient http = new(new SocketsHttpHandler { AutomaticDecompression = DecompressionMethods.All, PooledConnectionLifetime = TimeSpan.FromMinutes(10) }) { Timeout = TimeSpan.FromSeconds(20), MaxResponseContentBufferSize = 12_000_000 };
    readonly SemaphoreSlim newsGate = new(1, 1), ratesGate = new(1, 1), histGate = new(1, 1), weatherGate = new(1, 1);

    public Cfg Cfg { get; private set; }
    public List<Item> News { get; private set; }
    /// <summary>Світові новини за добу, лише для карти подій</summary>
    public List<Item> World { get; private set; }
    /// <summary>Початки статей за адресою. Окремо від новин, щоб список лишався легким</summary>
    public Dictionary<string, Body> Texts { get; private set; } = [];
    public Dictionary<string, Dictionary<string, double[]>> Rates { get; } = [];
    public Dictionary<string, double> Nbp { get; } = [];
    public Dictionary<string, List<object[]>> HistNbp { get; } = [];
    /// <summary>NBP, таблиця C: дата, купівля, продаж</summary>
    public Dictionary<string, List<object[]>> HistC { get; } = [];
    public SortedDictionary<string, Dictionary<string, double[]>> HistMill { get; private set; }
    public Weather? Weather { get; private set; }
    public Dictionary<string, string> Errors { get; } = [];
    public DateTimeOffset? NewsAt { get; private set; }
    public DateTimeOffset? RatesAt { get; private set; }
    public bool Loading { get; private set; }

    /// <summary>Викликається після кожної зміни даних.</summary>
    public event Action? Changed;

    public Store()
    {
        Directory.CreateDirectory(Dir);
        http.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Svit/0.1");
        Cfg = Load<Cfg>("settings.json") ?? new();
        if (Cfg.Ver < 1)
        {
            Cfg.Ch = [.. Cfg.Ch.Union(["@Ateobreaking", "@voynareal"], StringComparer.OrdinalIgnoreCase)];
            Cfg.All = [.. Cfg.All.Union(Cfg.Ch.Where(c => c.Equals("@Ateobreaking", StringComparison.OrdinalIgnoreCase)))];
            Cfg.Ver = 1;
        }
        if (Cfg.Ver < 2) { Cfg.Top = [.. Cfg.Top.Union([Sources.Tech])]; Cfg.Ver = 2; }
        if (Cfg.Ver < 3) { Cfg.Top = [.. Cfg.Top.Union([Sources.Life])]; Cfg.Ver = 3; }
        if (Cfg.Ver < 4) { Cfg.Top = [.. Cfg.Top.Union([Sources.Play])]; Cfg.Ver = 4; }
        // «Реальна Війна»: дописи без упізнаної теми теж потрібні
        if (Cfg.Ver < 5) { Cfg.All = [.. Cfg.All.Union(Cfg.Ch.Where(c => c.Equals(Sources.Home, StringComparison.OrdinalIgnoreCase)))]; Cfg.Top = [.. Cfg.Top.Union([Sources.World])]; Cfg.Ver = 5; }
        // чотири дайджести на день; свої години й вимкнений дайджест не чіпаємо
        if (Cfg.Ver < 6) { if (Cfg.Dig is ["10:00", "23:00"]) Cfg.Dig = ["10:00", "16:00", "19:00", "23:00"]; Cfg.Ver = 6; }
        News = Load<List<Item>>("news.json") ?? [];
        World = Load<List<Item>>("world.json") ?? [];
        Texts = Load<Dictionary<string, Body>>("texts.json") ?? [];
        Tastes = Load<List<Taste>>("taste.json") ?? [];
        Digests = Load<List<Digest>>("digest.json") ?? [];
        Saved = Load<List<Cluster>>("saved.json") ?? [];
        Redo();
        HistMill = Load<SortedDictionary<string, Dictionary<string, double[]>>>("millennium.json") ?? [];
        histUah = Load<SortedDictionary<string, double[]>>("privat.json") ?? [];
        if (Load<Last>("last.json") is { } l)
        {
            foreach (var (k, v) in l.HistNbp) HistNbp[k] = v;
            foreach (var (k, v) in l.HistC) HistC[k] = v;
            if (DateTimeOffset.Now - l.RatesAt < TimeSpan.FromHours(12))
            {
                foreach (var (k, v) in l.Rates) Rates[k] = v;
                foreach (var (k, v) in l.Nbp) Nbp[k] = v;
                Uah = l.Uah is { Length: 2 } ? l.Uah : null; uahAt = l.UahAt; RatesAt = l.RatesAt;
                FillKan(false);
            }
            if (DateTimeOffset.Now - l.WeatherAt < TimeSpan.FromHours(3) && l.City?.Lat == Cfg.City?.Lat && l.City?.Lon == Cfg.City?.Lon) { Weather = l.Weather; weatherAt = l.WeatherAt; }
        }
    }

    DateTimeOffset weatherAt;
    void Keep()
    {
        try
        {
            lock (Rates) lock (Nbp) lock (HistNbp)
                Save("last.json", new Last { RatesAt = RatesAt ?? default, Rates = Rates, Nbp = Nbp, Uah = Uah, UahAt = uahAt, HistNbp = HistNbp, HistC = HistC, WeatherAt = weatherAt, City = Cfg.City, Weather = Weather });
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Program.Log(e); }
    }

    /// <summary>Збережені новини показуємо одразу, не чекаючи інтернету.</summary>
    public async Task Warm() { await Regroup(); Changed?.Invoke(); }

    bool Failed(string what) { lock (Errors) return Errors.Keys.Any(k => k.StartsWith(what)); }
    public bool NewsOld(double minutes) => !(DateTimeOffset.Now - NewsAt < TimeSpan.FromMinutes(minutes));
    int wait = 1, left = 1;

    /// <summary>Щохвилини: якщо щось не завантажилось (не було мережі, комп'ютер спав), пробуємо ще раз, щоразу рідше.</summary>
    public void Heal()
    {
        bool news = NewsOld(12) && !Loading, rates = Failed("Курс"), sky = Failed("Погода"), hist = Failed("Історія");
        if (!news && !rates && !sky && !hist) { wait = left = 1; return; }
        if (--left > 0) return;
        wait = Math.Min(wait * 2, 30); left = wait;
        if (news) _ = RefreshNews();
        if (rates) _ = RefreshRates();
        if (sky) _ = RefreshWeather();
        if (hist) { _ = RefreshHistory(); _ = RefreshHistUah(); }
    }

    /// <summary>Старі переклади, у яких загубилося слово зі словничка (tr/worker.js), перекладемо ще раз</summary>
    void Redo()
    {
        static bool Bad(string? from, string? uk) => from != null && uk is { Length: > 0 } &&
            (Regex.IsMatch(from, @"(?i)\brozejm") && !Regex.IsMatch(uk, "(?i)перемир") || Regex.IsMatch(from, "Królew(iec|c)|królewieck") && !uk.Contains("Калінінград"));
        foreach (var i in News.Concat(World).Concat(Digests.SelectMany(d => d.News).Concat(Saved).SelectMany(c => c.Items)))
        {
            if (Bad(i.T, i.Uk)) i.Uk = null;
            if (Bad(i.D, i.Ud)) i.Ud = null;
        }
        foreach (var b in Texts.Values) if (Bad(b.B, b.Ub)) b.Ub = null;
    }

    static T? Load<T>(string name) where T : class
    {
        var f = Path.Combine(Dir, name);
        try { return File.Exists(f) ? JsonSerializer.Deserialize<T>(File.ReadAllText(f), Json) : null; }
        catch (Exception e) when (e is JsonException or IOException)
        {
            // зіпсований файл не губимо: там можуть бути покупки користувача
            try { File.Copy(f, f + ".bad", true); } catch (IOException) { }
            return null;
        }
    }

    static void Save(string name, object data)
    {
        var f = Path.Combine(Dir, name);
        File.WriteAllText(f + ".tmp", JsonSerializer.Serialize(data, Json));
        File.Move(f + ".tmp", f, true);
    }

    public void SetCfg(Cfg c)
    {
        var old = Cfg;
        c.Ch = [.. c.Ch.Where(x => Regex.IsMatch(x, @"^@\w{3,64}$")).Distinct()];
        c.All = [.. c.All.Where(c.Ch.Contains).Distinct()];
        c.Dig = [.. c.Dig.Where(x => Regex.IsMatch(x, @"^([01]\d|2[0-3]):[0-5]\d$")).Distinct().Order()];
        c.Reg = [.. c.Reg.Where(Sources.Regions.ContainsKey).Distinct()];
        c.Prio = [.. c.Prio.Where(p => p is "law" or "def").Distinct()];
        c.Press = c.Press.Where(p => p.Value is 1 or -1).ToDictionary();
        c.Kan = c.Kan.Where(k => Codes.Contains(k.Key) && k.Value.B > 0 && k.Value.S >= k.Value.B).ToDictionary();
        foreach (var (k, v) in c.Kan) if (v.M == 0 && old.Kan.TryGetValue(k, out var o) && o.B == v.B && o.S == v.S && o.T == v.T) v.M = o.M;
        if (c.Src == "kan" && c.Kan.Count == 0) c.Src = "mill";
        c.My = [.. c.My.Where(m => m.A > 0 && m.P > 0)];
        c.Sold = [.. c.Sold.Where(m => m.A > 0 && m.P > 0 && m.B > 0)];
        c.Wt = [.. c.Wt.Select(x => x.Trim()).Where(x => x.Length is > 1 and < 60).Distinct().Take(20)];
        c.Al = [.. c.Al.Where(a => a.Id != "" && double.IsFinite(a.V)).Take(20)];
        c.Quiet = [.. c.Quiet.Where(x => Regex.IsMatch(x, @"^([01]\d|2[0-3]):[0-5]\d$"))]; if (c.Quiet.Count != 2) c.Quiet = [];
        foreach (var a in c.Al) if (a.S is not ("buy" or "sell")) a.S = old.Side; // старі сповіщення лишаються на тому курсі, для якого їх створили
        foreach (var id in Marks.Fired.Keys.Where(k => !c.Al.Exists(a => a.Id == k)).ToList()) Marks.Fired.Remove(id);
        Cfg = c;
        FillKan(false);
        Save("settings.json", c);
        if (c.Kan.Values.Any(k => k.M == 0)) _ = RefreshRates();
        if (old.City?.Lat != c.City?.Lat || old.City?.Lon != c.City?.Lon) { Weather = null; _ = RefreshWeather(); }
        if (!old.Reg.SequenceEqual(c.Reg)) _ = RefreshNews();
        if (c.Hype && !old.Hype) _ = RefreshTrends();
        if (!old.Ch.SequenceEqual(c.Ch) || !old.All.SequenceEqual(c.All))
        {
            News = [.. News.Where(n => !n.Tg || c.Ch.Contains(n.S) && (n.Top.Count > 0 || c.All.Contains(n.S)))];
            _ = Regroup().ContinueWith(_ => RefreshNews(), TaskScheduler.FromCurrentSynchronizationContext());
        }
        Changed?.Invoke();
    }

    async Task Guard(string what, Func<Task> work)
    {
        try { await work(); lock (Errors) Errors.Remove(what); }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or XmlException or JsonException or FormatException or KeyNotFoundException or InvalidOperationException or IOException or ArgumentException or IndexOutOfRangeException)
        { lock (Errors) Errors[what] = e.Message; }
    }

    // ---------- новини ----------

    public async Task RefreshNews()
    {
        await newsGate.WaitAsync();
        try
        {
            Loading = true; Changed?.Invoke();
            List<Item> got = [], wide = [];
            var ch = Cfg.Ch.ToArray(); var every = Cfg.All.ToHashSet();
            await Task.WhenAll(
                Sources.All.Where(f => f.Reg == null || Cfg.Reg.Contains(f.Reg)).Select(f => Guard(f.Reg == null ? f.Name : $"{f.Name}, {Sources.Regions[f.Reg]}", async () => { var b = await http.GetByteArrayAsync(f.Url); var l = await Task.Run(() => ParseFeed(b, f)); lock (got) (f.Map ? wide : got).AddRange(l); }))
                .Concat(ch.Select(c => Guard(c, async () => { var l = await Channel(c, every.Contains(c)); lock (got) got.AddRange(l); }))));
            lock (Errors) foreach (var k in Errors.Keys.Where(k => k[0] == '@' && !Cfg.Ch.Contains(k)).ToList()) Errors.Remove(k);
            // розбори фактчекерів виходять рідко, тому тримаємо їх тиждень
            DateTimeOffset now = DateTimeOffset.Now, from = now.AddHours(-48), week = now.AddDays(-7);
            var had = News.DistinctBy(n => n.U).ToDictionary(n => n.U);
            foreach (var n in got)
                if (had.TryGetValue(n.U, out var o)) { if (o.T == n.T) n.Uk = o.Uk; if (o.D == n.D) n.Ud = o.Ud; } // переклад не втрачаємо
                else if (had.Count > 0 && n.Fc == null && n.Time > now.AddHours(-6)) fresh.Add(n.U);
            // та сама новина буває і в загальній стрічці, і в місцевій
            var local = got.Where(n => n.R != null).GroupBy(n => n.U).ToDictionary(g => g.Key, g => g.First().R);
            foreach (var n in got) if (n.R == null && local.TryGetValue(n.U, out var where)) n.R = where; else if (n.R != null && got.Find(m => m.U == n.U && m.Top.Count > 0) is { } main) { n.Top = main.Top; n.X = false; }
            // поради для українців теж виходять рідко
            var all = got.Concat(News).Where(n => n.Time > (n.Fc != null || Sources.All.Any(f => f.Life && f.Name == n.S) ? week : from) && (!n.Tg || Cfg.Ch.Contains(n.S) && (n.Top.Count > 0 || Cfg.All.Contains(n.S)))).Where(n => n.R == null || n.Top.Count > 0 || Cfg.Reg.Contains(n.R)).DistinctBy(n => n.U).OrderByDescending(n => n.Time).ToList();
            News = [.. all.Where(n => n.Fc == null).Take(2200).Concat(all.Where(n => n.Fc != null)).OrderByDescending(n => n.Time)];
            var kept = World.DistinctBy(n => n.U).ToDictionary(n => n.U); var main2 = News.Select(n => n.U).ToHashSet();
            foreach (var n in wide) if (kept.TryGetValue(n.U, out var o)) { if (o.T == n.T) n.Uk = o.Uk; if (o.D == n.D) n.Ud = o.Ud; }
            World = [.. wide.Concat(World).Where(n => n.Time > now.AddHours(-24) && !main2.Contains(n.U)).DistinctBy(n => n.U).OrderByDescending(n => n.Time).Take(400)];
            got.AddRange(wide); // далі потрібні лише початки статей
            await Regroup();
            if (got.Count > 0) { NewsAt = DateTimeOffset.Now; Save("news.json", News); Save("world.json", World); KeepTexts(got); CheckTopics(); CheckBurst(); }
        }
        finally { Loading = false; newsGate.Release(); }
        Changed?.Invoke();
    }

    /// <summary>Дописи каналу. Сторінка показує лише останні 20, тож гортаємо назад, доки не дійдемо до вже відомих, але не далі 48 годин.</summary>
    async Task<List<Item>> Channel(string c, bool every)
    {
        var had = News.Where(n => n.S == c).Select(n => n.Time).ToList();
        DateTimeOffset now = DateTimeOffset.Now, last = had.Count > 0 && had.Min() < now.AddHours(-36) ? had.Max() : now.AddHours(-48);
        var res = new List<Item>(); string at = "https://t.me/s/" + c[1..], url = at;
        for (int page = 0; page < 10; page++)
        {
            string h;
            try { h = await http.GetStringAsync(url); var l = await Task.Run(() => ParseTelegram(h, c, every)); res.AddRange(l); }
            catch (Exception e) when (page > 0 && e is HttpRequestException or TaskCanceledException or FormatException) { break; }
            var ids = Regex.Matches(h, "data-post=\"\\w+/(\\d+)\"").Select(m => long.Parse(m.Groups[1].Value, Inv)).ToList();
            var times = Regex.Matches(h, "<time[^>]*datetime=\"([^\"]+)\"").Select(m => DateTimeOffset.TryParse(m.Groups[1].Value, Inv, DateTimeStyles.AssumeUniversal, out var t) ? t : now).ToList();
            if (ids.Count == 0 || times.Count == 0 || times.Min() <= last) break;
            url = at + "?before=" + ids.Min().ToString(Inv);
            await Task.Delay(300);
        }
        return res;
    }

    /// <summary>Що люди зараз найбільше шукають у Google, і новини про це</summary>
    public List<Trend> Trends { get; private set; } = [];

    public async Task RefreshTrends()
    {
        if (!Cfg.Hype) return;
        var got = new Dictionary<string, List<Trend>>();
        await Task.WhenAll(new[] { "PL", "UA" }.Select(g => Guard("Тренди " + g, async () =>
        {
            var l = ParseTrends(await http.GetByteArrayAsync("https://trends.google.com/trending/rss?geo=" + g), g);
            lock (got) got[g] = l;
        })));
        if (got.Count == 0) return;
        var had = Trends.SelectMany(t => t.News).DistinctBy(i => i.U).ToDictionary(i => i.U);
        foreach (var i in got.Values.SelectMany(l => l).SelectMany(t => t.News)) if (had.TryGetValue(i.U, out var o) && o.T == i.T) i.Uk = o.Uk;
        List<Trend> Of(string g) => got.GetValueOrDefault(g) ?? Trends.Where(t => t.G == g).ToList();
        List<Trend> pl = Of("PL"), ua = Of("UA");
        // країни по черзі, щоб більша Польща не витіснила Україну
        Trends = [.. Enumerable.Range(0, Math.Max(pl.Count, ua.Count)).SelectMany(n => pl.Skip(n).Take(1).Concat(ua.Skip(n).Take(1)))];
        Changed?.Invoke();
    }

    public static List<Trend> ParseTrends(byte[] xml, string geo)
    {
        using var r = XmlReader.Create(new MemoryStream(xml), new XmlReaderSettings { DtdProcessing = DtdProcessing.Ignore, XmlResolver = null, CheckCharacters = false });
        var res = new List<Trend>();
        foreach (var e in XDocument.Load(r).Descendants("item"))
        {
            static string V(XElement x, string n) => x.Elements().FirstOrDefault(y => y.Name.LocalName == n)?.Value ?? "";
            var news = new List<Item>();
            foreach (var x in e.Elements().Where(x => x.Name.LocalName == "news_item"))
            {
                var url = HttpUrl(V(x, "news_item_url")); var title = Clean(V(x, "news_item_title"), 200);
                // російські сайти тут не показуємо
                if (url == null || title == "" || Regex.IsMatch(new Uri(url).Host, @"\.(ru|su|by|xn--p1ai)$")) continue;
                var i = new Item { T = title, U = url, S = Clean(V(x, "news_item_source"), 40), Time = DateTimeOffset.Now };
                if (geo == "PL" && !title.Any(c => c is >= 'А' and <= 'я')) i.Lang = "pl";
                news.Add(i);
            }
            var q = Clean(V(e, "title"), 60);
            if (q != "" && news.Count > 0) res.Add(new(geo, q, int.TryParse(Regex.Replace(V(e, "approx_traffic"), @"\D", ""), out var n) ? n : 0, news));
        }
        return [.. res.OrderByDescending(t => t.N).Take(6)];
    }

    void KeepTexts(List<Item> got)
    {
        foreach (var n in got) if (n.B != null && (!Texts.TryGetValue(n.U, out var t) || t.B != n.B)) Texts[n.U] = new Body { B = n.B };
        var live = News.Concat(World).Concat(Digests.SelectMany(d => d.News).Concat(Saved).SelectMany(c => c.Items)).Select(n => n.U).ToHashSet();
        foreach (var u in Texts.Keys.Where(u => !live.Contains(u)).ToList()) Texts.Remove(u);
        Save("texts.json", Texts);
    }

    /// <summary>Перші 100 слів; обриваємо на кінці речення, якщо він недалеко</summary>
    public static string Start(string s)
    {
        var w = s.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (w.Length <= 110) return string.Join(' ', w);
        for (int i = 109; i >= 70; i--) if (Regex.IsMatch(w[i], "[.!?…][»”\"]?$") && w[i].Length > 3) return string.Join(' ', w[..(i + 1)]);
        return string.Join(' ', w[..100]).TrimEnd(',', ';', ':', '-', '–', '—') + "…";
    }
    /// <summary>Службове, яке сайти додають до тексту: прохання про пожертву, меню, «допис уперше з'явився на…»</summary>
    static string Tidy(string s)
    {
        if (s.Contains("Search Select Category")) return "";
        s = Regex.Replace(s, @"^Keep our news free from paywalls.*?(cannot do what we do without your support\.|donat\w+ (here|now)\W*|without your support\W*)\s*", "", RegexOptions.IgnoreCase);
        if (s.StartsWith("Keep our news free")) return "";
        s = Regex.Replace(s, @"\s*(The post .{3,300} (appeared first on|first appeared on) .*|Artykuł .{3,300} pochodzi z serwisu .*|(Запис|Допис|Сообщение) .{3,300} (вперше з.явив?|появил|сначала).*)$", "");
        return Regex.Replace(s, @"\s+([,.;:!?])", "$1").Trim();
    }
    static string? More(string desc, params string?[] full)
    {
        var best = full.Select(x => Start(Tidy(Clean(x, 6000)))).MaxBy(x => x.Length)!;
        return best.Length > desc.Length + 40 ? best : null;
    }

    static string Clean(string? html, int max)
    {
        if (string.IsNullOrEmpty(html)) return "";
        var s = WebUtility.HtmlDecode(html);
        s = Regex.Replace(s, @"<(script|style)[^>]*>.*?</\1>", " ", RegexOptions.Singleline | RegexOptions.IgnoreCase);
        s = WebUtility.HtmlDecode(Regex.Replace(s, "<[^>]+>", " "));
        s = Regex.Replace(s, @"\s+", " ").Trim();
        if (s.Length <= max) return s;
        var cut = s.LastIndexOf(' ', max);
        return s[..(cut > max / 2 ? cut : max)] + "…";
    }

    static string? HttpUrl(string? u, bool secure = false) =>
        Uri.TryCreate(u?.Trim(), UriKind.Absolute, out var x) && (x.Scheme == "https" || !secure && x.Scheme == "http") ? x.AbsoluteUri : null;

    public static List<Item> ParseFeed(byte[] xml, Feed f)
    {
        using var r = XmlReader.Create(new MemoryStream(xml), new XmlReaderSettings { DtdProcessing = DtdProcessing.Ignore, XmlResolver = null, CheckCharacters = false });
        var res = new List<Item>();
        foreach (var e in XDocument.Load(r).Descendants().Where(e => e.Name.LocalName is "item" or "entry"))
        {
            string? V(string n) => e.Elements().FirstOrDefault(x => x.Name.LocalName == n && x.Name.NamespaceName is "" or "http://www.w3.org/2005/Atom" && x.Name.LocalName == n)?.Value;
            var url = HttpUrl(V("link")) ?? HttpUrl(e.Elements().FirstOrDefault(x => x.Name.LocalName == "link")?.Attribute("href")?.Value);
            var title = Clean(V("title"), 300);
            if (url == null || title == "" || !DateTimeOffset.TryParse(V("pubDate") ?? V("published") ?? V("updated") ?? e.Elements().FirstOrDefault(x => x.Name.LocalName == "date")?.Value, Inv, DateTimeStyles.AssumeUniversal, out var time)) continue;
            var raw = V("description") ?? V("summary");
            var desc = Regex.Replace(Clean(raw, 320), @"^\[CDATA\[\s*|\s*\]\]>?$", "");
            if (Regex.IsMatch(desc, "^Artykuł .*pochodzi z serwisu")) desc = ""; // службовий рядок Demagog
            // повний текст деякі видання самі кладуть у стрічку під різними назвами
            var more = More(desc, [raw, .. e.Elements().Where(x => x.Name.LocalName is "encoded" or "fulltext" or "full-text" || x.Name.LocalName == "content" && x.Name.NamespaceName.EndsWith("Atom")).Select(x => x.Value)]);
            var top = Sources.Classify(title, desc, url, f.Home);
            if (f.Tech && !top.Contains(Sources.Tech)) top.Add(Sources.Tech);
            if (f.Life && !top.Contains(Sources.Life)) top.Add(Sources.Life);
            if (f.Play) top = [Sources.Play];
            if (f.Reg != null)
            {
                if (f.Reg == "lviv" && !Sources.Lviv.IsMatch(title + " " + desc)) continue;
                top = []; // місцеве показуємо лише на вкладці «Для мене», щоб дрібні аварії не заступали головного
            }
            string? fc = null;
            if (f.Check)
            {
                fc = Sources.Verdict(title);
                if (top.Count == 0 && f.Name == "StopFake") top.Add("Україна");
            }
            if (top.Count == 0 && f.Reg == null || f.Reg != null && Sources.Dull(title, url)) continue;
            url = Regex.Replace(url, @"\?mod=rss\w*$", ""); // та сама стаття WSJ у різних стрічках має різний хвіст
            var img = e.Elements().FirstOrDefault(x => x.Name.LocalName == "enclosure" && (x.Attribute("type")?.Value.StartsWith("image") ?? false))?.Attribute("url")?.Value
                ?? e.Descendants().FirstOrDefault(x => x.Name.LocalName is "thumbnail" or "content" && x.Name.NamespaceName.Contains("mrss", StringComparison.OrdinalIgnoreCase))?.Attribute("url")?.Value
                ?? (raw == null ? null : Regex.Match(raw, "<img[^>]+src=[\"']([^\"']+)", RegexOptions.IgnoreCase) is { Success: true } m ? WebUtility.HtmlDecode(m.Groups[1].Value) : null);
            var now = DateTimeOffset.Now;
            res.Add(new Item { T = title, U = url, S = f.Name, D = desc == title ? "" : desc, B = more, Img = HttpUrl(img, true), Time = time > now ? now : time, Top = top, X = top.Count == 0, Fc = fc, R = f.Reg });
        }
        return f.Play || f.Reg != null ? [.. res.OrderByDescending(i => i.Time).Take(f.Play ? 15 : 25)] : res;
    }

    public static List<Item> ParseTelegram(string html, string ch, bool every)
    {
        var res = new List<Item>();
        foreach (var part in Regex.Split(html, "(?=data-post=\")").Skip(1))
        {
            var post = Regex.Match(part, "^data-post=\"([\\w]+/\\d+)\"");
            // у відповіді першим стоїть текст чужого допису (js-message_reply_text), він нам не потрібен
            var text = Regex.Match(part, "js-message_text\\b[^>]*>(.*?)</div>", RegexOptions.Singleline);
            var time = Regex.Match(part, "<time[^>]*datetime=\"([^\"]+)\"");
            if (!post.Success || !text.Success || !DateTimeOffset.TryParse(time.Groups[1].Value, Inv, DateTimeStyles.AssumeUniversal, out var t)) continue;
            var lines = Regex.Split(text.Groups[1].Value, @"<br\s*/?>").Select(x => Sources.Unsign(Clean(x, 400))).Where(x => x.Length > 2).ToList();
            if (lines.Count == 0 || lines.Any(l => Sources.Ad.IsMatch(l))) continue;
            var title = Clean(lines[0], 180);
            var body = Clean(string.Join(" ", lines.Skip(1)), 320); var more = More(body, string.Join(" ", lines.Skip(1)));
            // канал про все пише не лише про Україну, тож «війна» там ще не означає війну в Україні
            var top = Sources.Classify(title, body, "", every && !ch.Equals(Sources.Home, StringComparison.OrdinalIgnoreCase) ? "" : "UA");
            if (top.Count == 0 && !every) continue;
            res.Add(new Item { T = title, U = "https://t.me/" + post.Groups[1].Value, S = ch, D = body, B = more, Time = t, Top = top, Tg = true });
        }
        if (res.Count == 0 && !html.Contains("tgme_widget_message_text")) throw new FormatException("Канал закритий або не існує");
        return res;
    }

    /// <summary>Однакові новини в одній картці, найновіші вгорі. Рахуємо у фоні, щоб панель не гальмувала.</summary>
    List<List<Item>> groups = [], full = [], wideGroups = [];
    double[] near = [];
    Dictionary<int, Storm> heat = [];
    async Task Regroup()
    {
        var n = News; var w = World; var t = Tastes;
        // у картці від кожного джерела лишаємо найновіше
        var (a, g, r, h) = await Task.Run(() => { foreach (var i in n) _ = i.P; var a = Sources.Group(n); var g = a.Select(x => x.DistinctBy(i => i.S).ToList()).ToList(); return (a, g, Sources.Near(g, t), Sources.Heat(g, a, DateTimeOffset.Now)); });
        // світові групуємо разом зі звичайними: про що вже є картка у стрічці, того на карті не повторюємо
        var wg = w.Count == 0 ? [] : await Task.Run(() => { var only = w.ToHashSet(); return Sources.Group([.. n.Where(i => i.Fc == null && i.Time > w[^1].Time.AddHours(-24)).Concat(w).OrderByDescending(i => i.Time)]).Where(g => g.All(only.Contains)).Select(x => x.DistinctBy(i => i.S).ToList()).ToList(); });
        if (n != News || w != World) { await Regroup(); return; } // поки рахували, новини змінилися
        full = a; groups = g; near = r; heat = h; wideGroups = wg;
        if (t != Tastes) await Retaste(); // поки рахували, користувач щось позначив
    }

    // ---------- що цікаво, а що ні ----------

    /// <summary>Позначені новини, найновіша перша.</summary>
    public List<Taste> Tastes { get; private set; } = [];

    async Task Retaste()
    {
        var g = groups; var t = Tastes;
        var r = await Task.Run(() => Sources.Near(g, t));
        if (g == groups && t == Tastes) near = r;
    }

    /// <param name="v">1 = цікаво, -1 = не цікаво, 0 = забути позначку</param>
    public async Task SetTaste(string url, int v)
    {
        var rest = Tastes.Where(t => t.U != url).ToList();
        if (v != 0)
        {
            var i = groups.Concat(wideGroups).FirstOrDefault(g => g.Any(i => i.U == url))?[0];
            if (i == null) return;
            rest.Insert(0, new Taste { U = url, T = i.T, D = i.D, Good = v > 0 });
        }
        Tastes = [.. rest.Take(300)];
        Save("taste.json", Tastes);
        await Retaste();
        Changed?.Invoke();
    }

    int Mood(List<Item> g, double s) =>
        Tastes.Find(t => g.Exists(i => i.U == t.U)) is { } own ? own.Good ? 1 : -1 : s >= Sources.Raise ? 1 : s <= -Sources.Hide ? -1 : 0;

    /// <summary>own = скільки різних видань пише про подію, без Telegram; видання одного власника рахуються за одне.</summary>
    bool Muted(Item i) => Cfg.Press.GetValueOrDefault(i.S) < 0;
    IEnumerable<Cluster> Clusters() => groups.Select((all, i) => (g: Cfg.Press.ContainsValue(-1) ? all.Where(x => !Muted(x)).ToList() : all, i)).Where(x => x.g.Count > 0).Select(x => (x.g, x.i)).Select(x => Make(x.g, x.i));
    IEnumerable<Cluster> Wide() => wideGroups.Select(g => g.Where(x => !Muted(x)).ToList()).Where(g => g.Count > 0)
        .Select(g => new Cluster { Mood = Mood(g, 0), Top = [.. g.SelectMany(i => i.Top).Distinct()], Own = g.Select(Sources.Owner).Distinct().Count(), Items = g });
    Cluster Make(List<Item> g, int i) => new() { Mood = Mood(g, near[i]), Top = [.. g.SelectMany(i => i.Top).Distinct()], Own = g.Where(i => !i.Tg).Select(Sources.Owner).Distinct().Count(), Items = g, Storm = heat.GetValueOrDefault(i), Hot = heat.GetValueOrDefault(i)?.N ?? 0, Heat = heat.GetValueOrDefault(i)?.Heat ?? 0 };

    /// <summary>Чи є просто зараз гаряча подія за темами користувача: тоді на панелі завдань горить вогник.</summary>
    public (string Title, int Heat)? HotNow => Clusters().Where(c => c.Hot > 0 && c.Mood >= 0 && c.Top.Any(Cfg.Top.Contains)).MaxBy(c => c.Heat) is { } h ? (Title(h.Items[0]), h.Heat) : null;

    // ---------- збережені новини ----------

    /// <summary>Закладки користувача, найновіша перша. Зберігаються без строку, поки він сам не прибере.</summary>
    public List<Cluster> Saved { get; private set; } = [];
    readonly List<Cluster> dropped = []; // щойно прибрані, щоб їх можна було повернути

    /// <param name="url">адреса найстарішої новини картки: за нею картку впізнає і сторінка</param>
    public void SetSaved(string url, bool on)
    {
        bool Is(Cluster c) => c.Items[^1].U == url;
        var old = Saved.FirstOrDefault(Is);
        if (on == (old != null)) return;
        List<Cluster> next;
        if (on)
        {
            if (dropped.Concat(Clusters()).Concat(Wide()).Concat(Digests.SelectMany(d => d.News)).FirstOrDefault(Is) is not { } c) return;
            next = [c, .. Saved];
        }
        else { next = [.. Saved.Where(c => !Is(c))]; dropped.Add(old!); }
        Save("saved.json", next);
        Saved = next;
    }

    // ---------- віджет Windows ----------

    string widgetShown = "";

    /// <summary>Файл для віджета на заблокованому екрані: погода, курс і головні новини. «Мої валюти» туди не пишемо, екран видно всім.</summary>
    public void SaveWidget()
    {
        if (NewsAt is not { } at) return;
        var uk = CultureInfo.GetCultureInfo("uk-UA");
        var info = new List<string>();
        if (Weather is { } w) info.Add($"{Math.Round(w.Now):0}°".Replace('-', '−'));
        foreach (var c in Cfg.Cur.Where(c => c is "USD" or "EUR"))
            if (Price(c) is { } p) info.Add((c == "USD" ? "$ " : "€ ") + p.ToString("0.00", uk));
        var news = Digest.Pick(Clusters(), Cfg.Top, Level, DateTime.Now.AddHours(-12), [], Cfg.Prio).Take(5).Select(c => Title(c.Items[0])).ToList();
        var line = string.Join("   ", info);
        var key = $"{at:O}|{line}|{string.Join('|', news)}";
        if (key == widgetShown) return;
        try { Save("widget.json", new { at, info = line, news }); widgetShown = key; }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { } // віджет саме читає файл, запишемо наступного разу
    }

    // ---------- дайджест ----------

    /// <summary>Останні чотири, найновіший перший.</summary>
    public List<Digest> Digests { get; private set; } = [];
    public event Action<Digest>? DigestReady;
    DateTime digestTry;
    bool digestBusy;

    /// <summary>Викликається щопівхвилини. Якщо комп'ютер спав або програма була закрита, дайджест вийде, щойно це стане можливо.</summary>
    public async Task CheckDigest()
    {
        if (digestBusy || Digest.Slots(Cfg.Dig, DateTime.Now) is not { } s || Digests.Any(d => d.Slot >= s.Last) || DateTime.Now - digestTry < TimeSpan.FromMinutes(2)) return;
        digestBusy = true; digestTry = DateTime.Now;
        try
        {
            var start = DateTimeOffset.Now;
            await RefreshNews();
            if (NewsAt is not { } at || at < start) return; // немає інтернету, спробуємо ще раз
            var seen = Digests.SelectMany(d => d.News).SelectMany(c => c.Items).Select(i => i.U).ToHashSet();
            var news = Digest.Pick(Clusters(), Cfg.Top, Level, s.Before, seen, Cfg.Prio);
            if (news.Count == 0) return;
            var made = new Digest { Slot = s.Last, News = news };
            Digests = [made, .. Digests.Take(3)];
            Save("digest.json", Digests);
            Changed?.Invoke();
            DigestReady?.Invoke(made);
        }
        finally { digestBusy = false; }
    }

    // ---------- курси ----------

    static double D(JsonElement e) => e.GetDouble();

    async Task<JsonElement> Get(string url) { using var d = JsonDocument.Parse(await http.GetStringAsync(url)); return d.RootElement.Clone(); }

    void Put(string src, Dictionary<string, double[]> r)
    {
        // захист від сміття: купівля не може бути вищою за продаж
        var ok = r.Where(x => x.Value[0] > 0 && x.Value[0] <= x.Value[1]).ToDictionary();
        if (ok.Count == 0) throw new FormatException("Немає курсів");
        lock (Rates) Rates[src] = ok;
    }

    /// <summary>
    /// Приблизний курс Kantor: вписані числа рухаються разом із ринком (середина Walutomat). live = ринковий курс щойно отримано, можна прив'язувати.
    /// Для невписаних валют беремо таблицю банку.
    /// </summary>
    void FillKan(bool live)
    {
        lock (Rates)
        {
            if (Cfg.Kan.Count == 0) { Rates.Remove("kan"); return; }
            var walu = Rates.GetValueOrDefault("walu");
            var res = new Dictionary<string, double[]>(Rates.GetValueOrDefault("mill") ?? []);
            var tied = false;
            foreach (var (c, k) in Cfg.Kan)
            {
                var now = walu != null && walu.TryGetValue(c, out var w) ? (w[0] + w[1]) / 2 : 0;
                if (k.M == 0 && live && now > 0) { k.M = now; tied = true; }
                var x = k.M > 0 && now > 0 ? now / k.M : 1;
                res[c] = [Math.Round(k.B * x, 4), Math.Round(k.S * x, 4)];
            }
            Rates["kan"] = res;
            if (tied) Save("settings.json", Cfg);
        }
    }

    public async Task RefreshRates()
    {
        var live = false;
        await ratesGate.WaitAsync();
        try
        {
            async Task Pairs(string src, string url, string obj, string buy, string sell)
            {
                var l = await Task.WhenAll(Codes.Select(async c => { var o = (await Get(url + c + "_PLN")).GetProperty(obj); return (c, v: new[] { D(o.GetProperty(buy)), D(o.GetProperty(sell)) }); }));
                Put(src, l.ToDictionary(x => x.c, x => x.v));
            }
            await Task.WhenAll(
                Guard("Курс Bank Millennium", async () => Put("mill", (await Get("https://portal.api.bankmillennium.pl/bm/app/portal/views/public/fxrates/getMainFxRates")).GetProperty("items").EnumerateArray()
                    .Where(i => Codes.Contains(i.GetProperty("currency").GetString())).ToDictionary(i => i.GetProperty("currency").GetString()!, i => new[] { D(i.GetProperty("foreignExchangeBuy")), D(i.GetProperty("foreignExchangeSale")) }))),
                Guard("Курс Walutomat", async () => { await Pairs("walu", "https://user.walutomat.pl/api/public/marketBrief/", "bestOffers", "bid_now", "ask_now"); live = true; }),
                Guard("Курс InternetowyKantor", () => Pairs("kant", "https://klient.internetowykantor.pl/api/public/marketBrief/", "directExchangeOffers", "buyNow", "sellNow")),
                Guard("Курс гривні", RefreshUah),
                Guard("Курс NBP", async () =>
                {
                    Put("nbpc", (await Get("https://api.nbp.pl/api/exchangerates/tables/c/?format=json"))[0].GetProperty("rates").EnumerateArray()
                        .Where(i => Codes.Contains(i.GetProperty("code").GetString())).ToDictionary(i => i.GetProperty("code").GetString()!, i => new[] { D(i.GetProperty("bid")), D(i.GetProperty("ask")) }));
                    foreach (var i in (await Get("https://api.nbp.pl/api/exchangerates/tables/a/?format=json"))[0].GetProperty("rates").EnumerateArray())
                    {
                        var c = i.GetProperty("code").GetString()!;
                        if (Codes.Contains(c) || c == "UAH") lock (Nbp) Nbp[c] = D(i.GetProperty("mid")) * (c == "UAH" ? 100 : 1);
                    }
                }));
            RatesAt = DateTimeOffset.Now;
            FillKan(live);
            CheckRates(); Keep();
        }
        finally { ratesGate.Release(); }
        Changed?.Invoke();
    }

    public async Task RefreshHistory()
    {
        await histGate.WaitAsync();
        try
        {
            var today = DateTime.Today;
            string S(DateTime d) => d.ToString("yyyy-MM-dd", Inv);
            await Task.WhenAll(Codes.Append("UAH").Select(c => Guard("Історія NBP " + c, async () =>
            {
                var r = await Get($"https://api.nbp.pl/api/exchangerates/rates/a/{c.ToLowerInvariant()}/{S(today.AddDays(-366))}/{S(today)}/?format=json");
                var k = c == "UAH" ? 100 : 1;
                lock (HistNbp) HistNbp[c] = [.. r.GetProperty("rates").EnumerateArray().Select(x => new object[] { x.GetProperty("effectiveDate").GetString()!, Math.Round(D(x.GetProperty("mid")) * k, 4) })];
            })).Concat(Codes.Select(c => Guard("Історія NBP, купівля і продаж " + c, async () =>
            {
                var r = await Get($"https://api.nbp.pl/api/exchangerates/rates/c/{c.ToLowerInvariant()}/{S(today.AddDays(-366))}/{S(today)}/?format=json");
                lock (HistNbp) HistC[c] = [.. r.GetProperty("rates").EnumerateArray().Select(x => new object[] { x.GetProperty("effectiveDate").GetString()!, D(x.GetProperty("bid")), D(x.GetProperty("ask")) })];
            }))));
            Keep(); Changed?.Invoke();

            // Millennium віддає один день за запит: за рік беремо точку на тиждень, за останні 5 тижнів кожен робочий день
            var days = Enumerable.Range(0, 367).Select(i => today.AddDays(-i)).Where(d => d.DayOfWeek is not (DayOfWeek.Saturday or DayOfWeek.Sunday) && (d >= today.AddDays(-35) || d.DayOfWeek == DayOfWeek.Wednesday));
            var need = days.Where(d => d < today && !HistMill.ContainsKey(S(d))).ToList();
            using var four = new SemaphoreSlim(4);
            await Task.WhenAll(need.Select(async d =>
            {
                await four.WaitAsync();
                try
                {
                    await Guard("Історія Bank Millennium", async () =>
                    {
                        var r = await Get($"https://portal.api.bankmillennium.pl/bm/app/portal/views/public/fxrates/getFxRates?date={S(d)}&language=pl");
                        var row = r.GetArrayLength() == 0 ? [] : r[0].GetProperty("items").EnumerateArray().Where(i => Codes.Contains(i.GetProperty("currencyCode").GetString()))
                            .ToDictionary(i => i.GetProperty("currencyCode").GetString()!, i => new[] { D(i.GetProperty("foreignExchangeBuy")), D(i.GetProperty("foreignExchangeSale")) });
                        lock (HistMill) HistMill[S(d)] = row; // порожній рядок = свято, вдруге не питаємо
                    });
                }
                finally { four.Release(); }
            }));
            lock (HistMill)
            {
                foreach (var old in HistMill.Keys.Where(k => string.CompareOrdinal(k, S(today.AddDays(-367))) < 0).ToList()) HistMill.Remove(old);
                if (need.Count > 0) Save("millennium.json", HistMill);
            }
        }
        finally { histGate.Release(); }
        Changed?.Invoke();
    }

    // ---------- погода ----------

    public async Task RefreshWeather()
    {
        var c = Cfg.City;
        if (c == null) return;
        await weatherGate.WaitAsync();
        try
        {
            await Guard("Погода", async () =>
            {
                var r = await Get(string.Create(Inv, $"https://api.open-meteo.com/v1/forecast?latitude={c.Lat:0.###}&longitude={c.Lon:0.###}&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,weather_code,precipitation_probability,wind_speed_10m,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=7&models=icon_seamless,ecmwf_ifs"));
                // німецька (DWD) та європейська (ECMWF) служби: їх називає серед своїх джерел і Apple. Температуру усереднюємо, небо беремо в DWD
                static double Mix(JsonElement e, string k, int i)
                {
                    var v = new[] { "_icon_seamless", "_ecmwf_ifs" }.Select(m => e.TryGetProperty(k + m, out var a) && a[i].ValueKind == JsonValueKind.Number ? a[i].GetDouble() : double.NaN).Where(x => !double.IsNaN(x)).ToList();
                    return v.Count > 0 ? Math.Round(v.Average(), 1) : double.NaN;
                }
                static int First(JsonElement e, string k, int i)
                {
                    foreach (var m in new[] { "_icon_seamless", "_ecmwf_ifs" }) if (e.TryGetProperty(k + m, out var a) && a[i].ValueKind == JsonValueKind.Number) return (int)a[i].GetDouble();
                    return 0;
                }
                static double Zero(double x) => double.IsNaN(x) ? 0 : x;
                var d = r.GetProperty("daily");
                var w = new Weather { Now = D(r.GetProperty("current").GetProperty("temperature_2m")), Code = r.GetProperty("current").GetProperty("weather_code").GetInt32(), Day = r.GetProperty("current").GetProperty("is_day").GetInt32() != 0, At = r.GetProperty("current").GetProperty("time").GetString()! };
                for (var i = 0; i < d.GetProperty("time").GetArrayLength(); i++)
                    if (Mix(d, "temperature_2m_max", i) is var hi && Mix(d, "temperature_2m_min", i) is var lo && !double.IsNaN(hi + lo))
                        w.Days.Add([d.GetProperty("time")[i].GetString()!, First(d, "weather_code", i), hi, lo]);
                var h = r.GetProperty("hourly");
                for (var i = 0; i < h.GetProperty("time").GetArrayLength(); i++)
                    if (Mix(h, "temperature_2m", i) is var temp && !double.IsNaN(temp))
                        w.Hours.Add([h.GetProperty("time")[i].GetString()!, temp, First(h, "weather_code", i), Math.Round(Zero(Mix(h, "precipitation_probability", i))), Zero(Mix(h, "wind_speed_10m", i)), First(h, "is_day", i)]);
                if (Cfg.City?.Lat == c.Lat && Cfg.City?.Lon == c.Lon) { Weather = w; weatherAt = DateTimeOffset.Now; Keep(); }
            });
        }
        finally { weatherGate.Release(); }
        Changed?.Invoke();
    }

    public async Task<List<object>> FindCity(string q)
    {
        var res = new List<object>();
        var seen = new HashSet<long>();
        await Guard("Пошук міста", async () =>
        {
            foreach (var lang in new[] { "uk", "pl" })
            {
                var r = await Get($"https://geocoding-api.open-meteo.com/v1/search?name={Uri.EscapeDataString(q)}&count=5&language={lang}");
                if (r.TryGetProperty("results", out var l))
                    foreach (var x in l.EnumerateArray())
                        if (seen.Add(x.GetProperty("id").GetInt64()))
                            res.Add(new { name = x.GetProperty("name").GetString(), lat = D(x.GetProperty("latitude")), lon = D(x.GetProperty("longitude")), where = string.Join(", ", new[] { "admin1", "country" }.Select(k => x.TryGetProperty(k, out var v) ? v.GetString() : null).Where(v => v != null)) });
            }
        });
        return [.. res.Take(6)];
    }

    // ---------- для інтерфейсу ----------

    public string Snapshot()
    {
        lock (Rates) lock (Nbp) lock (HistNbp) lock (HistMill) lock (Errors)
            return JsonSerializer.Serialize(new
            {
                t = "state",
                cfg = Cfg,
                news = Clusters(),
                world = Wide(),
                waves = Clusters().Where(c => c.Storm != null).ToDictionary(c => c.Items[^1].U, c => c.Storm!.News.Where(i => !Muted(i)).Select(i => new { i.T, i.Uk, i.D, i.Ud, i.S, i.U, i.Time, i.Tg })),
            counts = News.GroupBy(i => i.S).ToDictionary(g => g.Key, g => g.Count()),
                digests = Digests,
                saved = Saved,
                tastes = Tastes.Select(t => new { t.U, T = News.Find(n => n.U == t.U) is { } n ? Title(n) : t.T, t.Good }),
                seen = Marks.Seen,
                fired = Marks.Fired,
                keyBusy = KeyBusy,
                rates = Rates,
                nbp = Nbp,
                histNbp = HistNbp,
                histC = HistC,
                histMill = Codes.ToDictionary(c => c, c => HistMill.Where(h => h.Value.ContainsKey(c)).Select(h => new object[] { h.Key, h.Value[c][0], h.Value[c][1] })),
                uah = Uah,
                uahAt,
                histUah = HistUah(),
                weather = Weather,
                trends = Cfg.Hype ? Trends : [],
                errors = Errors.Keys,
                newsAt = NewsAt,
                ratesAt = RatesAt,
                loading = Loading,
                topics = Sources.Topics,
            regions = Sources.Regions,
                sources = Sources.All.DistinctBy(f => f.Name).Select(f => new { n = f.Name, l = f.Level, w = f.Why, m = f.Map }),
            }, Json);
    }

    /// <summary>Ціна в злотих для смужки: з вибраного джерела, інакше середній курс NBP.</summary>
    public double? Price(string c, string? side = null)
    {
        if (c == "PLN") return Uah?[(side ?? Cfg.Side) == "buy" ? 0 : 1]; // 1 злотий у гривнях
        lock (Rates) lock (Nbp)
            return Rates.TryGetValue(Cfg.Src, out var r) && r.TryGetValue(c, out var v) ? v[(side ?? Cfg.Side) == "buy" ? 0 : 1] : Nbp.TryGetValue(c, out var n) ? n : null;
    }

    public int Level(string src) => Cfg.Rel.TryGetValue(src, out var l) ? l : Sources.All.FirstOrDefault(f => f.Name == src)?.Level ?? 0;
}
