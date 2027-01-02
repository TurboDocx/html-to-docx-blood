using System.IO.Compression;
using TurboDocx;

static void Check(bool ok, string what) { if (!ok) throw new Exception(what); }
static string Repeat(string text, int times) => string.Concat(Enumerable.Repeat(text, times));
static bool IsDocx(byte[] made) => made is [(byte)'P', (byte)'K', 3, 4, ..];

Check(IsDocx(HtmlToDocx.Convert("<h1>Hi 😀</h1>")), "converts");
Check(IsDocx(HtmlToDocx.Convert("<p>x</p>", "<p>top</p>", "<p>end</p>", new { header = true, footer = true })), "header and footer");
try { HtmlToDocx.Convert(string.Concat(Enumerable.Repeat("<div>", 5000))); Check(false, "refuses deep HTML"); }
catch (ArgumentException e) { Check(e.Message.Contains("Maximum call stack size exceeded"), e.Message); }
foreach (var (open, close, levels) in new[] { ("<table><tr><td>", "</td></tr></table>", 515), ("<span style='color:red'>", "</span>", 1625), ("<ul><li>", "</li></ul>", 826) })
    Check(IsDocx(HtmlToDocx.Convert(Repeat(open, levels) + "x" + Repeat(close, levels))), "nesting as deep as the original");
Check(IsDocx(HtmlToDocx.Convert(Repeat("<p>hello world</p>", 20000))), "a large document");
foreach (object date in new object[] { new DateTime(2020, 1, 2, 0, 0, 0, DateTimeKind.Utc), new DateTimeOffset(2020, 1, 2, 2, 0, 0, TimeSpan.FromHours(2)) })
{
    using var zip = new ZipArchive(new MemoryStream(HtmlToDocx.Convert("<p>x</p>", options: new { createdAt = date })));
    using var core = new StreamReader(zip.GetEntry("docProps/core.xml")!.Open());
    Check(core.ReadToEnd().Contains("2020-01-02T00:00:00"), "dates");
}
Parallel.For(0, 40, _ => Check(IsDocx(HtmlToDocx.Convert("<p>again</p>")), "threads"));
Console.WriteLine("The .NET package works");
