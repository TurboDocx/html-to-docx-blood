using TurboDocx;

static void Check(bool ok, string what) { if (!ok) throw new Exception(what); }
static bool IsDocx(byte[] made) => made is [(byte)'P', (byte)'K', 3, 4, ..];

Check(IsDocx(HtmlToDocx.Convert("<h1>Hi 😀</h1>")), "converts");
Check(IsDocx(HtmlToDocx.Convert("<p>x</p>", "<p>top</p>", "<p>end</p>", new { header = true, footer = true })), "header and footer");
try { HtmlToDocx.Convert(string.Concat(Enumerable.Repeat("<div>", 5000))); Check(false, "refuses deep HTML"); }
catch (ArgumentException e) { Check(e.Message.Contains("nested more than 256"), e.Message); }
Parallel.For(0, 40, _ => Check(IsDocx(HtmlToDocx.Convert("<p>again</p>")), "threads"));
Console.WriteLine("The .NET package works");
