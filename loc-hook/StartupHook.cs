using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.Loader;
using System.Diagnostics;
using System.Text;
using System.Text.Json;
using HarmonyLib;

public static class StartupHook
{
    private static readonly object Gate = new();
    private static readonly string DataDirectory = GetDataDirectory();
    private static LocationSnapshot? _latest;
    private static Harmony? _harmony;
    private static MethodInfo? _vehicleMapPosition;
    private static bool _serverStarted;
    private static string _status = "Waiting for the game networking client";
    private static long _lastCaptureTicks;

    public static void Initialize()
    {
        try
        {
            Directory.CreateDirectory(DataDirectory);
            var hookDirectory = Path.GetDirectoryName(typeof(StartupHook).Assembly.Location)!;
            AssemblyLoadContext.Default.Resolving += (_, name) =>
            {
                var dependency = Path.Combine(hookDirectory, $"{name.Name}.dll");
                return File.Exists(dependency) ? AssemblyLoadContext.Default.LoadFromAssemblyPath(dependency) : null;
            };
            var harmonyAssembly = Path.Combine(hookDirectory, "0Harmony.dll");
            if (File.Exists(harmonyAssembly)) AssemblyLoadContext.Default.LoadFromAssemblyPath(harmonyAssembly);
            Log("Location hook loaded. Waiting for the game networking client.");
            _ = Task.Run(RunAsync);
        }
        catch (Exception exception)
        {
            Log($"Startup failed: {exception}");
        }
    }

    private static async Task RunAsync()
    {
        while (true)
        {
            try
            {
                InstallPatchWhenReady();
                await WriteSnapshotAsync();
                if (!_serverStarted)
                {
                    _serverStarted = true;
                    _ = Task.Run(ServeAsync);
                }
            }
            catch (Exception exception)
            {
                Log($"Update failed: {exception.Message}");
            }

            await Task.Delay(TimeSpan.FromSeconds(1));
        }
    }

    private static void InstallPatchWhenReady()
    {
        if (_harmony is not null) return;
        var clientType = AccessTools.TypeByName("Core.Net.NetClient");
        var target = clientType is null ? null : AccessTools.Method(clientType, "UpdateOwnPrediction");
        if (target is null) return;

        var harmony = new Harmony("com.gruntzmapper.location-hook");
        var postfix = new HarmonyMethod(typeof(StartupHook).GetMethod(nameof(AfterOwnPrediction), BindingFlags.NonPublic | BindingFlags.Static)!);
        harmony.Patch(target, postfix: postfix);
        _harmony = harmony;
        _status = "Connected to the game";
        Log($"Patched {target.DeclaringType?.FullName}.{target.Name}.");
    }

    private static void AfterOwnPrediction(object __instance)
    {
        try
        {
            var now = Stopwatch.GetTimestamp();
            var previousCapture = Interlocked.Read(ref _lastCaptureTicks);
            if (now - previousCapture < Stopwatch.Frequency || Interlocked.CompareExchange(ref _lastCaptureTicks, now, previousCapture) != previousCapture) return;
            if (GetMember(__instance, "State")?.ToString() != "InGame")
            {
                lock (Gate) _latest = null;
                return;
            }
            var map = GetMember(__instance, "Map");
            var mapId = GetMember(map, "Id")?.ToString();
            var prediction = GetMember(__instance, "Prediction");
            var character = GetMember(__instance, "OwnCharacter");
            var replica = GetMember(__instance, "Replica");
            var entities = GetMember(replica, "Entities");
            var positions = GetMember(entities, "Positions");
            var hasMethod = positions?.GetType().GetMethods(BindingFlags.Instance | BindingFlags.Public)
                .FirstOrDefault(method => method.Name == "Has" && method.GetParameters().Length == 1);
            if (string.IsNullOrWhiteSpace(mapId) || prediction is null || positions is null || hasMethod is null || character is null)
            {
                lock (Gate) _latest = null;
                return;
            }
            if (hasMethod.Invoke(positions, [character]) is not true)
            {
                lock (Gate) _latest = null;
                return;
            }

            var authPosition = GetMember(prediction, "AuthRow");
            var tile = GetMember(authPosition, "Tile");
            var mapLayer = GetMember(authPosition, "Layer");
            if (replica is not null && authPosition is not null)
            {
                _vehicleMapPosition ??= AccessTools.Method(AccessTools.TypeByName("Core.Net.Replica.VehicleView"), "MapPosition");
                var clock = GetMember(__instance, "Clock");
                var renderTick = GetMember(clock, "RenderTick");
                if (_vehicleMapPosition is not null && renderTick is not null)
                {
                    var args = new object?[] { replica, authPosition, renderTick, null, null, null };
                    _vehicleMapPosition.Invoke(null, args);
                    if (args[3] is not null && args[4] is not null)
                    {
                        tile = args[3];
                        mapLayer = args[4];
                    }
                }
            }
            if (!TryInt(GetMember(tile, "X"), out var x) || !TryInt(GetMember(tile, "Y"), out var y) || !TryInt(mapLayer, out var layer)) return;

            lock (Gate)
            {
                _latest = new LocationSnapshot(mapId, layer + 1, x, y, DateTimeOffset.UtcNow);
            }
        }
        catch (Exception exception)
        {
            Log($"Could not read player position: {exception.Message}");
        }
    }

    private static object? GetMember(object? instance, string name)
    {
        if (instance is null) return null;
        var type = instance.GetType();
        return type.GetProperty(name, BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic)?.GetValue(instance)
            ?? type.GetField(name, BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic)?.GetValue(instance);
    }

    private static bool TryInt(object? value, out int result)
    {
        if (value is null) { result = 0; return false; }
        var raw = GetMember(value, "Value") ?? value;
        try { result = Convert.ToInt32(raw); return true; }
        catch { result = 0; return false; }
    }

    private static string GetDataDirectory()
    {
        if (Environment.GetEnvironmentVariable("GRUNTZ_MAPPER_LOCATION_DIR") is { Length: > 0 } overrideDirectory) return overrideDirectory;
        var localData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        if (string.IsNullOrWhiteSpace(localData))
        {
            var userDirectory = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            localData = string.IsNullOrWhiteSpace(userDirectory) ? Path.GetTempPath() : Path.Combine(userDirectory, ".local", "share");
        }
        return Path.Combine(localData, "GruntzMapper", "LocationHook");
    }

    private static async Task WriteSnapshotAsync()
    {
        LocationSnapshot? snapshot;
        lock (Gate) snapshot = _latest;
        var document = new LocationDocument("gruntzmapper-location-v1", snapshot, _status);
        var path = Path.Combine(DataDirectory, "player-location.json");
        var temporaryPath = path + ".tmp";
        await File.WriteAllTextAsync(temporaryPath, JsonSerializer.Serialize(document, JsonOptions));
        File.Move(temporaryPath, path, overwrite: true);
    }

    private static async Task ServeAsync()
    {
        var listener = new TcpListener(IPAddress.Loopback, 8765);
        try
        {
            listener.Start();
            Log("Local bridge listening at http://127.0.0.1:8765/location.json.");
            while (true)
            {
                var client = await listener.AcceptTcpClientAsync();
                _ = Task.Run(() => RespondAsync(client));
            }
        }
        catch (Exception exception)
        {
            _status = "Local bridge unavailable";
            Log($"Bridge stopped: {exception.Message}");
        }
    }

    private static async Task RespondAsync(TcpClient client)
    {
        using (client)
        {
            try
            {
                using var stream = client.GetStream();
                using var reader = new StreamReader(stream, Encoding.ASCII, leaveOpen: true);
                var requestLine = await reader.ReadLineAsync();
                var origin = "";
                string? line;
                while (!string.IsNullOrEmpty(line = await reader.ReadLineAsync()))
                {
                    if (line.StartsWith("Origin:", StringComparison.OrdinalIgnoreCase)) origin = line[7..].Trim();
                }

                var allowedOrigin = origin is "http://localhost:5173" or "http://127.0.0.1:5173";
                var ok = allowedOrigin && requestLine?.StartsWith("GET /location.json ", StringComparison.Ordinal) == true;
                LocationSnapshot? snapshot;
                lock (Gate) snapshot = _latest;
                var body = ok
                    ? JsonSerializer.Serialize(new LocationDocument("gruntzmapper-location-v1", snapshot, _status), JsonOptions)
                    : "{\"error\":\"local origin required\"}";
                var status = ok ? "200 OK" : "403 Forbidden";
                var headers = new StringBuilder()
                    .Append($"HTTP/1.1 {status}\r\n")
                    .Append("Content-Type: application/json; charset=utf-8\r\n")
                    .Append($"Content-Length: {Encoding.UTF8.GetByteCount(body)}\r\n")
                    .Append("Cache-Control: no-store\r\n")
                    .Append("Connection: close\r\n");
                if (allowedOrigin)
                {
                    headers.Append($"Access-Control-Allow-Origin: {origin}\r\n")
                        .Append("Vary: Origin\r\n");
                }
                headers.Append("\r\n").Append(body);
                var response = Encoding.UTF8.GetBytes(headers.ToString());
                await stream.WriteAsync(response);
            }
            catch (Exception exception)
            {
                Log($"Bridge request failed: {exception.Message}");
            }
        }
    }

    private static void Log(string message)
    {
        try
        {
            Directory.CreateDirectory(DataDirectory);
            File.AppendAllText(Path.Combine(DataDirectory, "location-hook.log"), $"{DateTimeOffset.UtcNow:O} {message}{Environment.NewLine}");
        }
        catch { }
    }

    private static readonly JsonSerializerOptions JsonOptions = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
    private sealed record LocationSnapshot(string MapId, int Floor, int X, int Y, DateTimeOffset UpdatedAt);
    private sealed record LocationDocument(string Schema, LocationSnapshot? Player, string Status);
}
