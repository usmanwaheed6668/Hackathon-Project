using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using ExamShield.Core.Interfaces;
using ExamShield.Infrastructure.Persistence;
using ExamShield.Infrastructure.Seeding;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace ExamShield.Tests;

public sealed class MutableTimeProvider : TimeProvider
{
    private DateTimeOffset _utcNow = DateTimeOffset.UtcNow;

    public override DateTimeOffset GetUtcNow() => _utcNow;

    public void SetUtcNow(DateTimeOffset utcNow) => _utcNow = utcNow.ToUniversalTime();

    public void Advance(TimeSpan delta) => _utcNow = _utcNow.Add(delta);
}

public sealed class ExamShieldTestFactory : WebApplicationFactory<Program>, IDisposable
{
    private readonly SqliteConnection _connection;
    public MutableTimeProvider Clock { get; } = new();

    public ExamShieldTestFactory()
    {
        Environment.SetEnvironmentVariable("Jwt__SigningKey", "TestOnly_ExamShield_SigningKey_AtLeast_32Bytes_Long_2026!");
        Environment.SetEnvironmentVariable("Jwt__Issuer", "ExamShield");
        Environment.SetEnvironmentVariable("Jwt__Audience", "ExamShield.Client");
        Environment.SetEnvironmentVariable("AllowedOrigins__0", "https://localhost");
        Clock.SetUtcNow(DateTimeOffset.UtcNow);
        _connection = new SqliteConnection("DataSource=:memory:");
        _connection.Open();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");

        builder.ConfigureAppConfiguration((_, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:SigningKey"] = "TestOnly_ExamShield_SigningKey_AtLeast_32Bytes_Long_2026!",
                ["Jwt:Issuer"] = "ExamShield",
                ["Jwt:Audience"] = "ExamShield.Client",
                ["Jwt:AccessMinutes"] = "15",
                ["Seed:Enabled"] = "false",
                ["AllowedOrigins:0"] = "http://localhost"
            });
        });

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(Clock);

            services.RemoveAll<DbContextOptions<ExamDbContext>>();
            services.AddDbContext<ExamDbContext>(opt => opt.UseSqlite(_connection));

            using var sp = services.BuildServiceProvider();
            using var scope = sp.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ExamDbContext>();
            var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHashingService>();
            var codeGen = scope.ServiceProvider.GetRequiredService<IVerificationCodeGenerator>();
            db.Database.EnsureCreated();
            DatabaseSeeder.SeedAsync(db, hasher, codeGen, Clock, "Demo@123", reset: false).GetAwaiter().GetResult();
        });
    }

    public HttpClient CreateApiClient()
    {
        var client = CreateClient(new WebApplicationFactoryClientOptions
        {
            AllowAutoRedirect = false,
            HandleCookies = true,
            BaseAddress = new Uri("https://localhost")
        });
        client.DefaultRequestHeaders.Add("X-CSRF", "1");
        return client;
    }

    public async Task<string> LoginAsAsync(HttpClient client, string email, string password = "Demo@123")
    {
        var res = await client.PostAsJsonAsync("/api/auth/login", new { email, password });
        res.EnsureSuccessStatusCode();
        var doc = await res.Content.ReadFromJsonAsync<JsonElement>();
        var token = doc.GetProperty("token").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return token;
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing)
        {
            _connection.Dispose();
        }
    }
}
