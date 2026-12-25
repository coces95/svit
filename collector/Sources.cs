using System.Text.RegularExpressions;

namespace Svit;

/// <param name="Level">0 = без оцінки, 1..3 = полоски надійності</param>
/// <param name="Check">чи це фактчекери: їхні розбори не змішуємо зі звичайними новинами</param>
/// <param name="Tech">видання про технології: усі його новини йдуть у цю тему</param>
/// <param name="Life">пише для українців у Польщі: усі його новини йдуть у «Побут»</param>
/// <param name="Wide">новини поза темами теж беремо: їх видно, якщо відкрити видання в «Пресі» або позначити його цікавим</param>
/// <param name="Play">ігри й кіно: усі новини йдуть у цю тему</param>
/// <param name="Reg">місцеві новини: беремо, лише якщо цей край вибрано</param>
/// <param name="Map">світові новини: показуємо лише на карті подій, у стрічку, дайджест і «Гаряче» вони не потрапляють</param>
/// <param name="Owner">спільний власник: його видання рахуємо за одне джерело</param>
record Feed(string Name, string Url, string Home, int Level, string Why, bool Check = false, string? Owner = null, bool Tech = false, bool Life = false, bool Wide = false, bool Play = false, string? Reg = null, bool Map = false);

/// <summary>Гаряча подія: N = скільки різних видань про неї пише, News = усі новини хвилі від найстарішої</summary>
record Storm(int N, int Heat, List<Item> News);

static class Sources
{
    const string Imi = "Білий список ІМІ, перше півріччя 2026";
    const string High = "Media Bias/Fact Check: висока достовірність";
    const string Mostly = "Media Bias/Fact Check: здебільшого достовірне";
    const string None = "Рейтингу не знайдено";
    const string New = "Ще не оцінено";
    const string Official = "Офіційне джерело: позиція влади, а не незалежна перевірка";

    public static readonly Feed[] All =
    [
        new("Українська правда", "https://www.pravda.com.ua/rss/view_news/", "UA", 3, Imi, Owner: "УП"),
        new("Укрінформ", "https://www.ukrinform.ua/rss/block-lastnews", "UA", 3, Imi),
        new("Радіо Свобода", "https://www.radiosvoboda.org/api/zrqiteuuir", "UA", 3, Imi),
        new("LB.ua", "https://lb.ua/rss/ukr/news.xml", "UA", 3, Imi),
        new("Європейська правда", "https://www.eurointegration.com.ua/rss/view_news/", "UA", 0, None, Owner: "УП"),
        new("Економічна правда", "https://epravda.com.ua/rss/", "UA", 0, None, Owner: "УП"),
        new("РБК-Україна", "https://www.rbc.ua/static/rss/ukrnet.strong.ukr.rss.xml", "UA", 0, New),
        new("ТСН", "https://tsn.ua/rss/full.rss", "UA", 0, New),
        new("DW Україна", "https://rss.dw.com/xml/rss-ukr-all", "UA", 0, None),
        new("BBC Україна", "https://feeds.bbci.co.uk/ukrainian/rss.xml", "UA", 3, Mostly, Owner: "BBC"),
        new("TVN24", "https://tvn24.pl/najnowsze.xml", "PL", 3, High),
        new("Rzeczpospolita", "https://www.rp.pl/rss_main", "PL", 3, High),
        new("OKO.press", "https://oko.press/feed", "PL", 3, High),
        new("RMF24", "https://www.rmf24.pl/feed", "PL", 0, None),
        new("Polsat News", "https://www.polsatnews.pl/rss/wszystkie.xml", "PL", 0, None),
        new("Bankier.pl", "https://www.bankier.pl/rss/wiadomosci.xml", "PL", 0, None),
        new("Notes from Poland", "https://notesfrompoland.com/feed/", "PL", 3, Mostly),
        new("BBC News", "https://feeds.bbci.co.uk/news/world/rss.xml", "", 3, Mostly, Owner: "BBC"),
        new("The Moscow Times", "https://www.themoscowtimes.com/rss/news", "", 3, High),
        new("Politico Europe", "https://www.politico.eu/feed/", "", 0, None),
        new("Bloomberg", "https://feeds.bloomberg.com/markets/news.rss", "", 3, Mostly, Wide: true),
        new("Bloomberg", "https://feeds.bloomberg.com/economics/news.rss", "", 3, Mostly, Wide: true),
        new("Bloomberg", "https://feeds.bloomberg.com/politics/news.rss", "", 3, Mostly, Wide: true),
        new("Bloomberg", "https://feeds.bloomberg.com/technology/news.rss", "", 3, Mostly, Tech: true, Wide: true),
        new("Wall Street Journal", "https://feeds.content.dowjones.io/public/rss/RSSWorldNews", "", 3, Mostly, Wide: true),
        new("Wall Street Journal", "https://feeds.content.dowjones.io/public/rss/RSSMarketsMain", "", 3, Mostly, Wide: true),
        new("Wall Street Journal", "https://feeds.content.dowjones.io/public/rss/WSJcomUSBusiness", "", 3, Mostly, Wide: true),
        new("Wall Street Journal", "https://feeds.content.dowjones.io/public/rss/RSSWSJD", "", 3, Mostly, Tech: true, Wide: true),
        new("Білий дім", "https://www.whitehouse.gov/news/feed/", "", 0, Official),
        new("ФРС США", "https://www.federalreserve.gov/feeds/press_monetary.xml", "", 0, Official),
        new("ITC.ua", "https://itc.ua/ua/feed/", "", 0, None, Tech: true),
        new("dev.ua", "https://dev.ua/rss", "", 0, None, Tech: true),
        new("Mezha", "https://mezha.ua/feed/", "", 0, None, Owner: "УП", Tech: true),
        new("Antyweb", "https://antyweb.pl/feed", "", 0, None, Tech: true),
        new("TechCrunch, ШІ", "https://techcrunch.com/category/artificial-intelligence/feed/", "", 3, High, Tech: true),
        new("The Verge, ШІ", "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml", "", 3, High, Tech: true),
        new("BBC Technology", "https://feeds.bbci.co.uk/news/technology/rss.xml", "", 3, Mostly, Owner: "BBC", Tech: true),
        new("inPoland", "https://inpoland.net.pl/feed/", "PL", 0, None),
        new("Наш вибір", "https://naszwybir.pl/feed/", "PL", 0, None),
        new("Ukrainian in Poland", "https://ukrainianinpoland.pl/uk/feed/", "PL", 0, None, Life: true),
        new("PlayUA", "https://playua.net/feed/", "", 0, New, Play: true),
        new("GRY-Online", "https://www.gry-online.pl/rss/news.xml", "", 0, New, Play: true),
        new("Eurogamer", "https://www.eurogamer.net/feed", "", 0, New, Play: true),
        new("TVN24", "https://tvn24.pl/katowice.xml", "PL", 3, High, Reg: "kat"),
        new("TVN24", "https://tvn24.pl/tvnwarszawa.xml", "PL", 3, High, Reg: "waw"),
        new("TVN24", "https://tvn24.pl/krakow.xml", "PL", 3, High, Reg: "krk"),
        new("TVN24", "https://tvn24.pl/wroclaw.xml", "PL", 3, High, Reg: "wro"),
        new("TVN24", "https://tvn24.pl/poznan.xml", "PL", 3, High, Reg: "poz"),
        new("TVN24", "https://tvn24.pl/trojmiasto.xml", "PL", 3, High, Reg: "tri"),
        new("TVN24", "https://tvn24.pl/lodz.xml", "PL", 3, High, Reg: "lod"),
        new("Zaxid.net", "https://zaxid.net/rss", "UA", 0, New, Reg: "lviv"),
        new(Sip, "https://ukraina.interwencjaprawna.pl/uk/feed/", "PL", 0, None, Life: true),
        new("Defence24", "https://defence24.pl/_rss", "PL", 0, None),
        new("StopFake", "https://www.stopfake.org/uk/feed/", "", 3, High, Check: true),
        new("Demagog", "https://demagog.org.pl/fake_news/feed/", "", 3, High, Check: true),
        new("Demagog про політиків", "https://demagog.org.pl/wypowiedzi/feed/", "", 3, High, Check: true),
        new("BBC News", "https://feeds.bbci.co.uk/news/world/africa/rss.xml", "", 3, Mostly, Owner: "BBC", Map: true),
        new("BBC News", "https://feeds.bbci.co.uk/news/world/latin_america/rss.xml", "", 3, Mostly, Owner: "BBC", Map: true),
        new("BBC News", "https://feeds.bbci.co.uk/news/world/asia/rss.xml", "", 3, Mostly, Owner: "BBC", Map: true),
        new("BBC News", "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml", "", 3, Mostly, Owner: "BBC", Map: true),
        new("Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml", "", 0, New, Map: true),
        new("France 24", "https://www.france24.com/en/rss", "", 0, New, Map: true),
        new("France 24", "https://www.france24.com/en/africa/rss", "", 0, New, Map: true),
        new("France 24", "https://www.france24.com/en/americas/rss", "", 0, New, Map: true),
        new("France 24", "https://www.france24.com/en/asia-pacific/rss", "", 0, New, Map: true),
        new("France 24", "https://www.france24.com/en/middle-east/rss", "", 0, New, Map: true),
        new("CNA", "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6511", "", 0, New, Map: true),
        new("Africanews", "https://www.africanews.com/feed/rss", "", 0, New, Map: true),
        new("MercoPress", "https://en.mercopress.com/rss/", "", 0, New, Map: true),
        new("The Rio Times", "https://www.riotimesonline.com/feed/", "", 0, New, Map: true),
    ];

    public static readonly string[] Topics = ["Україна", "Польща", Life, "Війна", "Росія", "США", "ЄС", World, "Валюта", Tech, Play];

    /// <summary>Краї, для яких є місцеві новини</summary>
    public static readonly Dictionary<string, string> Regions = new() { ["kat"] = "Катовіце й Сілезія", ["waw"] = "Варшава", ["krk"] = "Краків", ["wro"] = "Вроцлав", ["poz"] = "Познань", ["tri"] = "Гданськ і Тримісто", ["lod"] = "Лодзь", ["lviv"] = "Львівщина, Шептицький" };
    /// <summary>Zaxid пише про весь захід, тож для Львівщини беремо лише те, де вона названа</summary>
    public static readonly Regex Lviv = R(@"львів|львов|шептицьк\w* (район|громад|міськ|лікарн)|(у|в|з|біля|до) шептицьк|\bшептицький\b|червоноград|дрогобич|\bстри(й|ю|я|єм)\b|трускав|борислав|самбор|золочів|жовкв|сокаль|моршин|яворів");
    public const string Tech = "Технології", Life = "Побут", World = "Світ", Play = "Ігри й кіно";

    /// <summary>Висновок фактчекерів, лише якщо він прямо названий у заголовку. Інакше "check": перевірка без оцінки.</summary>
    public static string Verdict(string title) =>
        Regex.IsMatch(title, @"^фейк|\bfałsz|sfałszowan|\bfake\b", RegexOptions.IgnoreCase) ? "fake" : Regex.IsMatch(title, @"^маніпул|\bmanipul", RegexOptions.IgnoreCase) ? "part" : "check";

    static Regex R(string p) => new(p, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);

    static readonly Regex
        Ua = R(@"украин|\bкиев|одесс|харьков|запорож|донецк|\bвсу\b|днепропетр|зеленск|україн|\bкиє?[вї]|зеленськ|харк[іо]в|\bодес|запоріж|херсон|донеч|донбас|\bльв[іо]в|дніпр|\bзсу\b|верховн\w+ рад|\bнабу\b|\bсбу\b|ukrai|zełensk|zelensk|kyiv|kijów|kijow|kharkiv|odesa|donbas"),
        Pl = R(@"\bпольш|\bпольск|сикорск|навроцк|\bпольщ|\bпольськ|\bполяк|варшав|\bтуск|навроцьк|сікорськ|polsk|\bpolac|\bpolak|warszaw|\btusk|nawrock|\bsejm|\bpoland|\bpolish|warsaw"),
        Ru = R(@"росси[яийюе]|российск|\bпутин|росі[яїйюс]|російськ|\bрф\b|путін|кремл|москв|\bлавров|rosj|rosyj|putin|\bkreml|moskw|ławrow|russia|kremlin|moscow"),
        Us = R(@"американск|госдеп|\bсша\b|американськ|вашингтон|пентагон|держдеп|\busa\b|amerykańsk|waszyngton|pentagon|washington|\bu\.?s\.?\b|american|state department"),
        Trump = R(@"трамп|\bбел(ый|ого|ому|ом) дом|біл(ий|ого|ому) д(ім|ом)|\btrump|biał(y|ego|ym) dom|white house"),
        Eu = R(@"\bес\b|евросоюз|европарламент|еврокомисс|\bєс\b|євросоюз|європарламент|єврокоміс|\bкаллас|фон дер ляєн|брюссел|uni[aięą]+ europ|\bue\b|komisj\w+ europ|europarlament|bruksel|european (union|commission|parliament)|\beu\b|brussels|\bkallas|von der leyen"),
        War = R(@"\bвойн|обстрел|\bбпла\b|перемири|\bвоенн|оружи|\bпво\b|истребител|війн|атак|обстріл|штурм|ракет|дрон|шахед|фронт|окупан|окупов|перемир|\bнато\b|мобіліз|військ|\bппо\b|зброї|зброя|\bwojn|\batak|rakiet|\bdron|\bfront|\bnato\b|wojsk|zbroj|rozejm|\bwar\b|missile|drone|\battack|\bstrikes?\b|frontline|troops|ceasefire|military|weapons|invasion"),
        Fx = R(@"курс(а|у|ом|ы)? (валют|доллар|евро|гривн|злот|рубл)|\bинфляц|(ключев|учетн)\w+ ставк|курс(у|ом|и)? (валют|долар|євро|гривн|злот)|валютн|міжбанк|\bнбу\b|інфляц|обліков\w+ ставк|\bфрс\b|kurs(y|u|em)? (walut|dolar|euro|złot|frank)|walut|\bnbp\b|inflacj|stop[yaę]? procentow|\brpp\b|federal reserve|\bfomc\b|interest rate|inflation|exchange rate|currenc"),
        Techy = R(@"\bші\b|\bшi\b|\bии\b|\bai\b|штучн\w+ інтелект|искусствен\w+ интеллект|sztuczn\w+ inteligen|artificial intelligence|openai|chatgpt|anthropic|\bgemini\b|deepseek|\bnvidia\b|\bgoogle\b|\bapple\b|\bmicrosoft\b|\biphone\b|\bandroid\b|нейромереж|нейросет|смартфон|smartfon|кібератак|кибератак|cyberatak|cyberattack|хакер|хакерськ|\bhaker|\bhacker|spacex|starship|starlink|стартап|startup|мікрочип|напівпровідник|półprzewodnik|semiconductor|суперкомп|квантов\w+ комп|криптовалют|kryptowalut|\bbitcoin|майнинг"),
        // документи, робота, податки й кордон для українців у Польщі
        Living = R(@"карт\w+ побит|карт\w+ побуту|\bpesel\b|\bcukr\b|cudzoziem|іноземц\w+ (у|в) польщ|українц\w+ (у|в) польщ|ukraiń?[nc]\w+ w polsce|obywatel\w+ ukrain|status\w* ukr\b|статус\w* ukr\b|тимчасов\w+ захист|ochron\w+ czasow|дозв\w+ на (роботу|проживання)|zezwoleni\w+ na (prac|pobyt)|kart\w+ pobytu|кордон\w* (з|із) польщ|польськ\w+ кордон|granic\w+ z ukrain|przejści\w+ graniczn|ukrainians in poland|ukrainian refugees"),
        LivingPl = R(@"управлінн\w+ у справах іноземц|магазин|закуп|торгов\w+ неділ|штраф|укрзалізниц|\bпотяг|автобус|оповіщен|готівк|документ|паспорт|\bвіз[аиу]\b|страхув|оренд|зарплат|працівник|працедав|вакансі|евакуатор|депорт|податк|пенсі|\bлікар|\bzus\b|\b800 ?(\+|plus)|podat(ek|k)\w* dochod|ulg\w+ podatk|urz[ąę]d\w* skarbow|\bpit-?\d*\b|płac\w+ minimaln|minimaln\w+ (płac|wynagrodz)|umow\w+ (o pracę|zleceni)|\bnfz\b"),
        Abroad = R(@"/swiat|zagranic|/world"),
        // решта країн: такі новини йдуть на вкладку «Світ», а не до країни видання
        Rest = R(@"\bкита[йєїюя]|китайськ|китайск|тайван|япон|\bкоре[яїюйи]|корейськ|корейск|\bкндр\b|\bінді[яїю]\b|індійськ|\bинди[яию]\b|пакистан|афган|\bіран|\bиран|\bірак|\bирак|ізраїл|израил|палестин|\bгаз[іиау]\b.{0,20}(сектор|хамас)|сектор\w* газ|хамас|хезбол|ліван|\bливан|\bсирі[яїю]|\bсири[яию]\b|єгипет|єгипт|египет|египт|туреччин|турец|турци|саудів|саудов|емірат|эмират|\bоае\b|катар|ємен|йемен|\bкуб(а|и|і|у|ою|ы|е|ой)\b|гуантанамо|венесуел|венесуэл|бразил|аргентин|мексик|колумб|\bчилі\b|\bперу\b|канад|австрал|африк|судан|нігері|нигери|\bлівії\b|марокк|алжир|ефіоп|британ|лондон|франц|париж|макрон|німеч|німец|герман|берлін|берлин|італ|итали|іспан|испан|португал|греці|греци|румун|болгар|серб|хорват|угорщ|угорськ|венгр|орбан|словач|словак|словац|чехі|чехи[ия]|чеськ|чешск|австрі|австри|швейцар|швец|швед|норве|фінлянд|финлянд|данськ|\bданія|\bдани[яию]\b|гренланд|естоні|эстони|латві|латви|литв[аиоуі]|литов|ісланд|ірланд|молдов|грузі[яїю]|грузи[яию]|вірмен|армени|азербайдж|казахстан|узбек|киргиз|кыргыз|\bоон\b|\bchin(y|ach|a|ese)\b|chińsk|tajwan|taiwan|japan|japo[nń]|korea|\bindi[ea]\b|pakistan|afgan|afghan|\biran|\birak|\biraq|izrael|israel|gaza|hamas|hezbollah|hezbollah|liban|leban|syri|egip|egypt|turcj|turec|turkey|turkish|saudi|\bkub(a|y|ie|ę|ą)\b|\bcuba|wenezuel|venezuel|brazyl|brazil|argent|meksyk|mexic|kanad|canad|austral|afryk|africa|brytyj|britain|british|london|\bfranc|paris|macron|niem(cy|ie|c)|german|berlin|włosk|włosze|italy|italian|hiszpa|spain|spanish|portugal|grecj|greece|rumuń|roman|bułgar|bulgar|\bserb|węg(ier|ry|rz)|hungar|orban|słowac|slovak|czech|austri|szwajcar|swiss|switzer|szwec|szwedz|swed|norweg|norway|finland|finlandi|duńsk|denmark|danish|grenland|greenland|estoni|łotw|łotew|latvia|\blitw|\blitew|lithuan|mołdaw|moldov|gruzj|georgian|armeni|azerb|kazach|kazakh|\bonz\b|united nations");
    static readonly Regex Noise = R(@"sport|pilka|piłka nożna|eurosport|/kultura|rozrywk|gwiazd|horoskop|гороскоп|футбол|хокей|рецепт|lotto|/moto|skoki narciarskie");

    /// <summary>Спорт, гороскопи, рецепти: таке не показуємо ніде</summary>
    public static bool Dull(string title, string url) => Noise.IsMatch(url) || Noise.IsMatch(title);

    /// <summary>Теми новини. Порожній список означає, що новина користувача не стосується.</summary>
    public static List<string> Classify(string title, string text, string url, string home)
    {
        var s = title + " " + text;
        var res = new List<string>();
        if (Dull(title, url)) return res;
        bool ua = Ua.IsMatch(s), pl = Pl.IsMatch(s), ru = Ru.IsMatch(s), us = Us.IsMatch(s), tr = Trump.IsMatch(s), eu = Eu.IsMatch(s), war = War.IsMatch(s), fx = Fx.IsMatch(s), rest = Rest.IsMatch(s);
        // видання пише про свою країну, якщо в тексті немає закордону
        var foreign = Abroad.IsMatch(url) || ru || us || tr || eu || rest;
        if (home == "UA" && !foreign && !pl) ua = true;
        if (home == "PL" && !foreign && !ua) pl = true;
        var ours = ua || pl || ru || eu;
        if (ua) res.Add("Україна");
        if (pl) res.Add("Польща");
        if (war && ours) res.Add("Війна");
        if (ru) res.Add("Росія");
        if (tr || us) res.Add("США");
        if (eu) res.Add("ЄС");
        if (fx) res.Add("Валюта");
        if (Living.IsMatch(s) && (pl || home == "PL" || home == "UA") || pl && home == "PL" && LivingPl.IsMatch(s)) res.Add(Life);
        if (Techy.IsMatch(s)) res.Add(Tech);
        // нічого не викидаємо: що не підійшло жодній країні, те про світ
        if (rest || res.Count == 0) res.Add(World);
        return res;
    }

    // ---------- важливе для українця в Польщі ----------

    static readonly Regex
        LawSure = R(@"карт\w+ побит|карт\w+ побуту|kart\w+ pobytu|\bcukr\b|pesel\w* ukr|status\w* ukr\b|статус\w* ukr\b|cudzoziem|legaliz\w+ (pobyt|prac)|легаліз\w+ (перебув|побут|прац|в польщ|у польщ)|українц\w+ (у|в|з) польщ|(ukraiń?[nc]\w+|uchodźc\w+( z ukrainy)?) w polsce|ukrainians in poland|obywatel\w+ ukrain|specustaw\w+.{0,40}ukrai|управлінн\w+ у справах іноземц|(іноземц|біженц|переселенц|мігрант)\w* (у|в|з) польщ|тимчасов\w+ захист\w*.{0,80}(польщ|єс\b|європ|українц)|ochron\w+ czasow\w+.{0,80}(ukrai|\bue\b|uchodź)|(дозв\w+|zezwoleni\w+) (на|na) (роботу|проживання|прац|prac|pobyt)"),
        Who = R(@"ukraiń?[nc](y|ów|om|ami|ach|ka|ki|iec|ca)\b|українц|українк|uchodź|біженц|migra(nt|cj|ci)|мігрант|міграц|іноземц|imigra|refugee|ukrainians|foreigners"),
        LawWord = R(@"ustaw|przepis|\bpraw(o|a|em)\b|pobyt|legaln|nielegaln|zezwoleni|dokument|\bpesel|\bzus\b|800 ?(\+|plus)|świadcze|zasił|obywatelstw|deport|wydale|azyl|\bwiz[aęy]?\b|zatrudn|\bprac[aęyo]|szk[oó]ł|podat|ubezpiecz|закон|прав[аио]\b|легал|дозв[оі]л|документ|виплат|допомог|громадянств|депорт|видвор|притул|\bвіз[аиу]\b|прац|робот|догов[оі]р|школ|податк|страхув|кордон|law\b|permit|benefits|residence|citizenship|asylum|deport"),
        DefSure = R(@"tarcz\w+ wsch[oó]d|східн\w+ щит|щит\w* .?схід|east shield|(wschodni\w* flan\w+|flan\w+ wschodni\w*)( nato)?|східн\w+ фланг|eastern flank|(szef|minister\w*) (mon\b|obrony narodow)|\bmon (podpisa|kupi|zamówi|zamawia|planuje)|міністр\w* оборони польщ|(баз\w* (сша|нато)|baz\w* (usa|nato|amerykań\w+)).{0,60}(польщ|країні|polsc)|granic\w+ (z|polsko-?)\s?(białorus|rosj)|(кордон\w*) (з|із) білорус|wojsk\w* polski|\bwot\b|sił\w* zbrojn\w+ rp|військ\w+ польщ|польськ\w+ (військ|арм)|арм\w+ польщ|polish (army|military|armed forces)|poderwan\w* .{0,30}(myśliw|lotnict)|polsk\w+ przestrze\w+ powietrzn|повітрян\w+ прост\w+ польщ|польськ\w+ повітрян"),
        DefWord = R(@"obron|obronn|zbroj|wojsk|\barmi|\bnato\b|\bdron|rakiet|myśliw|patriot|himars|\bschron|sabota|dywers|szpieg|hybryd|cyberatak|prowokacj|оборон|озбро|військ|\bармі|\bнато\b|дрон|ракет|винищув|укритт|саботаж|диверс|шпигун|гібридн|кібератак|провокац|defen[cs]e|military|troops|sabotage|\bspy|hybrid|missile|airspace"),
        Threat = R(@"rosj|rosyj|\bputin|kreml|białorus|bałty|росі[яїйюс]|російськ|путін|кремл|білорус|балті|russia|kremlin|belarus|baltic");
    /// <summary>Український канал: «війна» там означає війну в Україні</summary>
    public const string Home = "@voynareal";
    static readonly Regex
        // уряд радить готуватися: готівка, пальне, запаси, евакуація
        Prep = R(@"(запас|мати|тримати|зняти|закли|порад|радить|рекоменд).{0,70}(готівк|пальн|запас\w* (вод|їж|продукт))|готівк.{0,60}(пальн|заправ|запас|кібератак)|(zapas|trzyma|mie[ćc] |przygotuj|wypła[ćc]|apel|zaleca|radz[iąa]).{0,70}(gotówk|paliw|zapas\w* (wod|żywn))|gotówk.{0,60}(paliw|tankow|zapas|bezpiecze|cyberatak)|(keep|hold|stock|stash).{0,40}cash|cash.{0,50}(fuel|fill|cars)|блекаут|\bblackout|alert\w* rcb|\brcb (ostrzeg|alarm)|poradnik\w* bezpieczeń|plecak\w* ewakuac|план\w* евакуац|plan\w* ewakuac");
    const string Sip = "Правова допомога, SIP";
    static readonly HashSet<string> Guides = [.. All.Where(f => f.Life).Select(f => f.Name)];
    static readonly HashSet<string> PlHome = [.. All.Where(f => f.Home == "PL").Select(f => f.Name)];

    /// <summary>"law": документи, права й гроші українців у Польщі; "def": захист Польщі від Росії й поради готуватися; null: звичайна новина.</summary>
    public static string? Prio(Item i)
    {
        if (i.Fc != null) return null;
        var s = i.T + " " + i.D;
        // порадник пише й про подарунки та знижки, тож дивимось на заголовок; юридична допомога вся про справу
        if (i.S == Sip || Guides.Contains(i.S) && LawWord.IsMatch(i.T) || LawSure.IsMatch(i.S == "Ukrainian in Poland" ? i.T : s)) return "law";
        if (DefSure.IsMatch(s)) return "def";
        bool pl = Pl.IsMatch(s), home = PlHome.Contains(i.S);
        if ((pl || home && !Us.IsMatch(s) && !Trump.IsMatch(s)) && Who.IsMatch(s) && LawWord.IsMatch(s) && (Who.IsMatch(i.T) || LawWord.IsMatch(i.T)) && !War.IsMatch(i.T)) return "law";
        if (pl && DefWord.IsMatch(i.T) && Threat.IsMatch(s)) return "def";
        if ((pl || home) && Prep.IsMatch(i.T)) return "def";
        return null;
    }

    static readonly HashSet<string> Polish = ["Antyweb", "GRY-Online", "Demagog", "Demagog про політиків"];
    static readonly Regex RuLetters = R("[ыэъё]"), UkLetters = R("[іїєґ]"), RuWords = R(@"\b(и|что|как|из|или|его|от|после|если|только|года|году|будет|был|сегодня|война|войны|войне|войну|заявил|сообщил|украин\p{L}*|росси\p{L}*|путин\p{L}*)\b|\p{L}(ция|ции|ние|ния|ский|ского|ской|ские|ских|скую)\b"), Cyr = R("[а-яіїєґ]");

    /// <summary>Мова новини: uk, ru, pl або en. Потрібна перекладачу.</summary>
    public static string Lang(Item i) => i.Lang ??= FindLang(i);
    static string FindLang(Item i)
    {
        var s = i.T + " " + i.D;
        int cyr = Cyr.Count(i.T), all = i.T.Count(char.IsLetter);
        if (cyr * 2 > all)
        {
            int ru = RuLetters.Count(s), uk = UkLetters.Count(s);
            // «Челябинск официально стал культурной столицей»: жодної літери, яка є лише в російській
            return ru > uk || ru == uk && (RuWords.IsMatch(i.T) || uk == 0 && i.S == "@Ateobreaking") ? "ru" : "uk";
        }
        if (all == 0) return "uk"; // самі емодзі чи цифри
        return Polish.Contains(i.S) || i.S != "Notes from Poland" && All.Any(f => f.Name == i.S && f.Home == "PL") ? "pl" : "en";
    }

    /// <summary>Підпис каналу в кінці допису: «🇺🇦 Назва | Підписатись». Без цього назва каналу впливала б на тему.</summary>
    static readonly Regex Signature = R(@"(?:^|[^\p{L}\p{P}\d\s]+)\s*[\p{L}\d ]{1,40}\|\s*(підписат|подписат|підпис|subscribe).*$");
    public static string Unsign(string line) => Signature.Replace(line, "").Trim();

    /// <summary>Лише позначена реклама: приховану за словами надійно не впізнати.</summary>
    public static readonly Regex Ad = R(@"#(реклама|промо|ad)\b|\berid\b|промокод|розіграш|розыгрыш|на правах реклам");

    static readonly HashSet<string> Stop = ["after", "about", "their", "which", "oraz", "przez", "został", "після", "через", "проти", "щодо", "будут", "буде", "which", "says", "said"];

    /// <summary>Корені слів заголовка: перші 5 літер, щоб відмінки не заважали.</summary>
    public static HashSet<string> Stems(string title) =>
        [.. Regex.Matches(title.ToLowerInvariant(), @"[\p{L}\d]{3,}").Select(m => m.Value).Where(w => (w.Length > 3 || char.IsDigit(w[0])) && !Stop.Contains(w)).Select(w => w.Length > 5 ? w[..5] : w)];

    /// <summary>
    /// Групує новини про ту саму подію (список від найновішої). Порівнює заголовок і опис окремо,
    /// рідкісні слова важать більше. Поріг підібраний на живих новинах: краще дубль, ніж злиті різні події.
    /// </summary>
    public static List<List<Item>> Group(List<Item> news)
    {
        const double Need = 0.7, Average = 0.5;
        var n = news.Count;
        var title = news.Select(i => Stems(i.T)).ToArray();
        var full = news.Select(i => Stems(i.T + " " + i.D)).ToArray();
        var df = new Dictionary<string, int>();
        foreach (var w in full.SelectMany(s => s)) df[w] = df.GetValueOrDefault(w) + 1;
        double W(string w) { var v = Math.Log((double)n / df[w]); return v * v; }
        double[] Norm(HashSet<string>[] s) => [.. s.Select(x => Math.Sqrt(x.Sum(W)))];
        double[] nt = Norm(title), nf = Norm(full);
        Dictionary<string, List<int>> it = [], jf = [];
        var group = new int[n];
        var res = new List<(List<Item> Items, List<int> Ids)>();
        for (var i = 0; i < n; i++)
        {
            var score = new Dictionary<int, double>();
            void Add(HashSet<string> words, Dictionary<string, List<int>> index, double[] norm)
            {
                foreach (var w in words)
                {
                    if (index.TryGetValue(w, out var l)) { var v = W(w); foreach (var j in l) if (norm[i] * norm[j] > 0) score[j] = score.GetValueOrDefault(j) + v / (norm[i] * norm[j]); }
                    else index[w] = l = [];
                    l.Add(i);
                }
            }
            var best = -1;
            if (news[i].Fc == null)
            {
                Add(title[i], it, nt); Add(full[i], jf, nf);
                foreach (var (j, s) in score.OrderByDescending(x => x.Value).TakeWhile(x => x.Value >= Need))
                {
                    var g = res[group[j]];
                    if (g.Items[0].Time - news[i].Time < TimeSpan.FromHours(24) && g.Ids.Average(k => score.GetValueOrDefault(k)) >= Average) { best = group[j]; break; }
                }
            }
            if (best < 0) { best = res.Count; res.Add(([], [])); }
            group[i] = best; res[best].Ids.Add(i); res[best].Items.Add(news[i]);
        }
        return [.. res.Select(g => g.Items)];
    }

    public static string Owner(Item i) => All.FirstOrDefault(f => f.Name == i.S)?.Owner ?? i.S;

    /// <summary>Подія гаряча, коли за стільки годин про неї написало щонайменше стільки різних видань. Підібрано на живих новинах.</summary>
    public const int HotHours = 5, HotPapers = 8;

    /// <summary>Скільки видань треба для 100°. Решту градусів дають мови: українська, польська й решта світу, по 10° кожна.</summary>
    public const int FullPapers = 14;
    static int Degrees(int papers, int worlds) => (int)Math.Round(70 * Math.Min(1, papers / (double)FullPapers) + 10 * worlds);

    /// <summary>
    /// Гарячі події: номер головної картки і хвиля навколо неї. Велика подія розсипається на багато карток
    /// (удар, наслідки, реакції), тому рахуємо видання разом зі схожими картками, а позначаємо лише одну.
    /// </summary>
    /// <param name="all">ті самі картки, але з усіма новинами: для хронології</param>
    public static Dictionary<int, Storm> Heat(List<List<Item>> groups, List<List<Item>> all, DateTimeOffset now)
    {
        var from = now.AddHours(-HotHours);
        var cards = groups.Select((g, i) => (g, i)).Where(x => x.g[0].Fc == null && x.g.Exists(i => i.Top.Count > 0)).Select(x =>
        {
            // переклад зводить українські, польські й англійські заголовки до однієї мови
            string t = string.Join(' ', x.g.Take(4).Select(i => i.Uk is { Length: > 0 } u ? u : i.T)), d = string.Join(' ', x.g.Take(4).Select(i => i.Ud is { Length: > 0 } u ? u : i.D));
            return (x.g, x.i, T: Stems(t), F: Stems(t + " " + d));
        }).ToList();
        var df = new Dictionary<string, int>();
        foreach (var w in cards.SelectMany(c => c.F)) df[w] = df.GetValueOrDefault(w) + 1;
        var weight = df.ToDictionary(x => x.Key, x => Math.Pow(Math.Log((cards.Count + 1.0) / x.Value), 2));
        (double, int) Share(HashSet<string> title, HashSet<string> full)
        {
            double all = 0, hit = 0; var both = 0;
            foreach (var w in title) { var v = weight[w]; all += v; if (full.Contains(w)) { hit += v; both++; } }
            return (all > 0 ? hit / all : 0, both);
        }
        var live = cards.Where(c => c.g[0].Time > from).ToList();
        var near = live.Select((_, i) => new HashSet<int> { i }).ToArray();
        for (var a = 0; a < live.Count; a++)
            for (var b = a + 1; b < live.Count; b++)
            {
                var (p, n) = Share(live[a].T, live[b].F); var (q, m) = Share(live[b].T, live[a].F);
                if (Math.Max(n, m) > 1 && (p + q) / 2 >= 0.2) { near[a].Add(b); near[b].Add(a); }
            }
        int Papers(IEnumerable<Item> l) => l.Where(i => !i.Tg && i.Time > from).Select(Owner).Distinct().Count();
        var res = new Dictionary<int, Storm>(); var taken = new List<HashSet<int>>();
        foreach (var (n, i) in near.Select((s, i) => (n: Papers(s.SelectMany(j => live[j].g)), i)).Where(x => x.n >= HotPapers)
            .OrderByDescending(x => x.n).ThenByDescending(x => Papers(live[x.i].g)).ThenByDescending(x => live[x.i].g[0].Time))
        {
            if (res.Count == 3) break;
            if (taken.Exists(t => near[i].Count(t.Contains) * 3 >= near[i].Count)) continue; // та сама хвиля
            taken.Add(near[i]);
            var worlds = near[i].SelectMany(j => live[j].g).Where(x => !x.Tg && x.Time > from).Select(x => Lang(x) is "uk" or "pl" ? Lang(x) : "").Distinct().Count();
            res[live[i].i] = new(n, Degrees(n, worlds), [.. near[i].SelectMany(j => all[live[j].i]).OrderBy(x => x.Time)]);
        }
        return res;
    }

    /// <summary>Від якої схожості новина на ту саму тему, яку користувач позначив. Ховаємо обережніше, ніж піднімаємо. Підібрано на живих новинах.</summary>
    public const double Raise = 0.22, Hide = 0.28;

    /// <summary>
    /// Для кожної картки: наскільки вона схожа на найближчу позначену новину, зі знаком (мінус = не цікаво).
    /// Схожість: яка частка рідкісних слів одного заголовка є в другій новині, в обидва боки.
    /// </summary>
    public static double[] Near(List<List<Item>> groups, List<Taste> tastes)
    {
        var res = new double[groups.Count];
        if (tastes.Count == 0) return res;
        var cards = groups.Select(g => g.Take(4).Select(i => (T: Stems(i.T), F: Stems(i.T + " " + i.D))).ToList()).ToList();
        var df = new Dictionary<string, int>();
        foreach (var w in cards.SelectMany(c => c.SelectMany(x => x.F).Distinct())) df[w] = df.GetValueOrDefault(w) + 1;
        var weight = df.ToDictionary(x => x.Key, x => Math.Pow(Math.Log((groups.Count + 1.0) / x.Value), 2));
        var rare = Math.Pow(Math.Log(groups.Count + 1.0), 2);
        double W(string w) => weight.TryGetValue(w, out var v) ? v : rare;
        double Share(HashSet<string> title, HashSet<string> full, out int both)
        {
            double all = 0, hit = 0; both = 0;
            foreach (var w in title) { var v = W(w); all += v; if (full.Contains(w)) { hit += v; both++; } }
            return all > 0 ? hit / all : 0;
        }
        foreach (var t in tastes)
        {
            HashSet<string> tt = Stems(t.T), tf = Stems(t.T + " " + t.D);
            for (var i = 0; i < cards.Count; i++)
                foreach (var (ct, cf) in cards[i])
                {
                    var s = (Share(tt, cf, out var x) + Share(ct, tf, out var y)) / 2;
                    if (Math.Max(x, y) > 1 && s > Math.Abs(res[i])) res[i] = t.Good ? s : -s;
                }
        }
        return res;
    }
}
