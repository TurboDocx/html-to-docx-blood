using System.Runtime.ExceptionServices;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Wasmtime;

namespace TurboDocx;

/// <summary>Turns HTML into Word documents.</summary>
public static class HtmlToDocx
{
    private static readonly object Gate = new();
    private const long Keep = 128 * 1024 * 1024; // WebAssembly memory never shrinks: above this, start a new instance
    // HTML as deep as the original takes needs 2 MB, the most wasmtime allows.
    private static readonly Engine Engine = new(new Config().WithMaximumStackSize(2 * 1024 * 1024));
    private static readonly JsonSerializerOptions Json = new() { Converters = { new Date(), new DateOffset() } };
    private static readonly Lazy<Module> Module = new(Load);
    private static (Store Store, Instance Instance)? running;

    /// <summary>Returns the Word document. Linked pictures are left out: use <c>data:</c> addresses.</summary>
    /// <param name="html">The HTML of the document.</param>
    /// <param name="header">The HTML of the header. Needs the option <c>header</c>.</param>
    /// <param name="footer">The HTML of the footer. Needs the option <c>footer</c>.</param>
    /// <param name="options">The options of @turbodocx/html-to-docx, as an object that turns into their JSON.</param>
    /// <exception cref="ArgumentException">The HTML or an option is refused.</exception>
    public static byte[] Convert(string html, string? header = null, string? footer = null, object? options = null)
    {
        ArgumentNullException.ThrowIfNull(html);
        var given = JsonSerializer.SerializeToUtf8Bytes(new Dictionary<string, object?>
        {
            ["html"] = html,
            ["header"] = header,
            ["footer"] = footer,
            ["options"] = options ?? new { },
            ["now"] = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
            ["id"] = Guid.NewGuid().ToString("N"),
            ["maxDepth"] = 2000,
        }, Json);
        byte[] answer = [];
        ExceptionDispatchInfo? failed = null;
        // In a thread whose stack has room for what Engine allows: the caller's may not.
        var thread = new Thread(() =>
        {
            try { answer = Converted(given); }
            catch (Exception error) { failed = ExceptionDispatchInfo.Capture(error); }
        }, 8 * 1024 * 1024);
        thread.Start();
        thread.Join();
        failed?.Throw();
        return answer[0] == 0 ? answer[1..] : throw new ArgumentException(Encoding.UTF8.GetString(answer, 1, answer.Length - 1));
    }

    private static byte[] Converted(byte[] given)
    {
        lock (Gate)
        {
            try
            {
                var answer = Ask(given);
                if (running?.Instance.GetMemory("memory")!.GetLength() > Keep) Stop();
                return answer;
            }
            catch
            {
                // It stopped for good: start a new one next time.
                Stop();
                throw;
            }
        }
    }

    private static void Stop()
    {
        running?.Store.Dispose();
        running = null;
    }

    private static void WriteDate(Utf8JsonWriter writer, DateTime utc)
    {
        writer.WriteStartObject();
        writer.WriteString("$date", utc.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", System.Globalization.CultureInfo.InvariantCulture));
        writer.WriteEndObject();
    }

    private sealed class Date : JsonConverter<DateTime>
    {
        public override DateTime Read(ref Utf8JsonReader reader, Type type, JsonSerializerOptions options) => throw new NotSupportedException();
        public override void Write(Utf8JsonWriter writer, DateTime value, JsonSerializerOptions options) => WriteDate(writer, value.ToUniversalTime());
    }

    private sealed class DateOffset : JsonConverter<DateTimeOffset>
    {
        public override DateTimeOffset Read(ref Utf8JsonReader reader, Type type, JsonSerializerOptions options) => throw new NotSupportedException();
        public override void Write(Utf8JsonWriter writer, DateTimeOffset value, JsonSerializerOptions options) => WriteDate(writer, value.UtcDateTime);
    }

    private static byte[] Ask(byte[] given)
    {
        if (running is null)
        {
            var store = new Store(Engine);
            running = (store, new Instance(store, Module.Value));
        }
        var instance = running.Value.Instance;
        var memory = instance.GetMemory("memory")!;
        var alloc = instance.GetFunction<int, int, int>("blood_alloc")!;
        var free = instance.GetAction<int, int>("blood_free")!;

        var at = Room(alloc, given.Length);
        given.CopyTo(memory.GetSpan((uint)at, given.Length));
        var handle = instance.GetFunction<int, int, long>("html_to_docx_convert")!(at, given.Length);
        free(at, given.Length);

        var size = checked((int)instance.GetFunction<long, long>("html_to_docx_size")!(handle));
        if (size == 0) throw new InsufficientMemoryException("the converter ran out of memory");
        at = Room(alloc, size);
        instance.GetFunction<long, int, int, long>("html_to_docx_take")!(handle, at, size);
        var answer = memory.GetSpan((uint)at, size).ToArray();
        free(at, size);
        return answer;
    }

    private static int Room(Func<int, int, int> alloc, int size)
    {
        var at = alloc(size, 16);
        return at != 0 ? at : throw new InsufficientMemoryException("the converter ran out of memory");
    }

    private static Module Load()
    {
        using var file = typeof(HtmlToDocx).Assembly.GetManifestResourceStream("html-to-docx.wasm")!;
        return Wasmtime.Module.FromStream(Engine, "html-to-docx", file);
    }
}
