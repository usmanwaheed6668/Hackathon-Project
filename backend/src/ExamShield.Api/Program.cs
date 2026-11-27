using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using ExamShield.Api.DTOs;
using ExamShield.Api.Middleware;
using ExamShield.Api.Services;
using ExamShield.Core.Interfaces;
using ExamShield.Infrastructure.Persistence;
using ExamShield.Infrastructure.Seeding;
using ExamShield.Infrastructure.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

var isCliCommand = args.Length > 0 && (args[0] is "migrate" or "seed");

// Configuration & startup validation
var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "ExamShield";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "ExamShield.Client";
var jwtKey = builder.Configuration["Jwt:SigningKey"] ?? string.Empty;
if (Encoding.UTF8.GetByteCount(jwtKey) < 32)
{
    throw new InvalidOperationException("Jwt:SigningKey must be configured and at least 32 bytes.");
}
if (builder.Environment.IsProduction() && jwtKey.StartsWith("REPLACE_WITH", StringComparison.OrdinalIgnoreCase))
{
    throw new InvalidOperationException("Jwt:SigningKey must not use a placeholder in Production.");
}

var appConn = builder.Configuration.GetConnectionString("App");
if (string.IsNullOrWhiteSpace(appConn) && !builder.Environment.IsEnvironment("Testing"))
{
    throw new InvalidOperationException("ConnectionStrings:App is required.");
}

// Services
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddMemoryCache();
builder.Services.AddHttpContextAccessor();

if (!builder.Environment.IsEnvironment("Testing"))
{
    var conn = isCliCommand && args[0] == "migrate"
        ? (builder.Configuration.GetConnectionString("Migrator") ?? appConn!)
        : appConn!;
    var dbProvider = builder.Configuration["Database:Provider"];
    var useSqlite = string.Equals(dbProvider, "Sqlite", StringComparison.OrdinalIgnoreCase)
        || (string.IsNullOrWhiteSpace(dbProvider) && conn.Contains("Data Source=", StringComparison.OrdinalIgnoreCase) && !conn.Contains("Server=", StringComparison.OrdinalIgnoreCase));

    if (useSqlite)
    {
        builder.Services.AddDbContext<ExamDbContext>(opt => opt.UseSqlite(conn));
    }
    else
    {
        builder.Services.AddDbContext<ExamDbContext>(opt => opt.UseSqlServer(conn));
    }
}

builder.Services.AddSingleton<IPasswordHashingService, PasswordHashingService>();
builder.Services.AddSingleton<ITokenService, TokenService>();
builder.Services.AddSingleton<IVerificationCodeGenerator, VerificationCodeGenerator>();
builder.Services.AddSingleton<IPdfReportService, PdfReportService>();
builder.Services.AddSingleton<UserSecurityCache>();
builder.Services.AddSingleton<IUserSecurityCache>(sp => sp.GetRequiredService<UserSecurityCache>());
builder.Services.AddScoped<ICurrentUserService, CurrentUserService>();
builder.Services.AddScoped<MustChangePasswordFilter>();

if (!isCliCommand && !builder.Environment.IsEnvironment("Testing"))
{
    builder.Services.AddHostedService<AttemptExpiryWorker>();
}

builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddProblemDetails();

builder.Services.AddControllers(options =>
{
    options.Filters.AddService<MustChangePasswordFilter>();
})
.AddJsonOptions(options =>
{
    options.JsonSerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter(null, allowIntegerValues: false));
})
.ConfigureApiBehaviorOptions(options =>
{
    options.InvalidModelStateResponseFactory = context =>
    {
        var errors = context.ModelState
            .Where(kvp => kvp.Value?.Errors.Count > 0)
            .ToDictionary(
                kvp => ToCamelCase(kvp.Key),
                kvp => kvp.Value!.Errors.Select(e => e.ErrorMessage).ToArray());

        var body = new ErrorResponse(400, "ValidationFailed", "One or more validation errors occurred.", errors, context.HttpContext.TraceIdentifier);
        return new BadRequestObjectResult(body);
    };
});

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

// CORS
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy =>
    {
        if (allowedOrigins.Length > 0)
        {
            policy.WithOrigins(allowedOrigins)
                .AllowAnyHeader()
                .AllowAnyMethod()
                .AllowCredentials()
                .WithExposedHeaders("Content-Disposition");
        }
    });
});

// JWT Bearer
var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey));
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtIssuer,
            ValidateAudience = true,
            ValidAudience = jwtAudience,
            ValidateLifetime = true,
            RequireExpirationTime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = signingKey,
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            ClockSkew = TimeSpan.FromSeconds(30),
            NameClaimType = JwtRegisteredClaimNames.Sub,
            RoleClaimType = ClaimTypes.Role,
        };

        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = async ctx =>
            {
                var sub = ctx.Principal?.FindFirstValue(JwtRegisteredClaimNames.Sub);
                var stamp = ctx.Principal?.FindFirstValue("stamp");
                if (!Guid.TryParse(sub, out var userId) || string.IsNullOrEmpty(stamp))
                {
                    ctx.Fail("Invalid token claims");
                    return;
                }

                var cache = ctx.HttpContext.RequestServices.GetRequiredService<UserSecurityCache>();
                var db = ctx.HttpContext.RequestServices.GetRequiredService<ExamDbContext>();
                var tp = ctx.HttpContext.RequestServices.GetRequiredService<TimeProvider>();

                var sec = await cache.GetUserSecurityAsync(userId, db, tp, ctx.HttpContext.RequestAborted);
                if (sec is null || !sec.Value.IsActive || sec.Value.Stamp != stamp)
                {
                    ctx.Fail("Session invalidated");
                }
            },
            OnChallenge = async ctx =>
            {
                ctx.HandleResponse();
                if (!ctx.Response.HasStarted)
                {
                    ctx.Response.StatusCode = 401;
                    ctx.Response.ContentType = "application/json";
                    await ctx.Response.WriteAsJsonAsync(
                        new ErrorResponse(401, "Unauthorized", "Authentication required.", null, ctx.HttpContext.TraceIdentifier));
                }
            },
            OnForbidden = async ctx =>
            {
                if (!ctx.Response.HasStarted)
                {
                    ctx.Response.StatusCode = 403;
                    ctx.Response.ContentType = "application/json";
                    await ctx.Response.WriteAsJsonAsync(
                        new ErrorResponse(403, "Forbidden", "You do not have permission to access this resource.", null, ctx.HttpContext.TraceIdentifier));
                }
            }
        };
    });

builder.Services.AddAuthorization(options =>
{
    options.FallbackPolicy = new AuthorizationPolicyBuilder()
        .RequireAuthenticatedUser()
        .Build();
});

// Rate Limiting
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = 429;
    options.OnRejected = async (context, ct) =>
    {
        context.HttpContext.Response.Headers["Retry-After"] = "60";
        context.HttpContext.Response.ContentType = "application/json";
        await context.HttpContext.Response.WriteAsJsonAsync(
            new ErrorResponse(429, "TooManyRequests", "Too many requests. Please try again later.", null, context.HttpContext.TraceIdentifier),
            ct);
    };

    options.AddPolicy("login-ip", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 100, Window = TimeSpan.FromMinutes(1) }));

    options.AddPolicy("refresh", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            $"{httpContext.Connection.RemoteIpAddress}:{httpContext.Request.Cookies["es_rt"] ?? ""}",
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1) }));

    options.AddPolicy("change-password", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.User.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? "anon",
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 5, Window = TimeSpan.FromMinutes(1) }));

    options.AddPolicy("admin-write", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.User.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? "anon",
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 20, Window = TimeSpan.FromMinutes(1) }));

    options.AddPolicy("verify", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));

    options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
    {
        var userKey = httpContext.User.FindFirstValue(JwtRegisteredClaimNames.Sub)
            ?? httpContext.Connection.RemoteIpAddress?.ToString()
            ?? "anon";
        return RateLimitPartition.GetFixedWindowLimiter(
            userKey,
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 600, Window = TimeSpan.FromMinutes(1) });
    });
});

var app = builder.Build();

// Handle CLI migrate / seed
if (isCliCommand)
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<ExamDbContext>();
    if (args[0] == "migrate")
    {
        if (db.Database.IsSqlite())
        {
            await db.Database.EnsureCreatedAsync();
            Console.WriteLine("SQLite database schema created.");
        }
        else
        {
            await db.Database.MigrateAsync();
            Console.WriteLine("Migrations applied.");
        }
        return;
    }
    if (args[0] == "seed")
    {
        if (db.Database.IsSqlite())
        {
            await db.Database.EnsureCreatedAsync();
        }
        var reset = args.Contains("--reset");
        if (reset && app.Environment.IsProduction() && !app.Configuration.GetValue<bool>("Seed:AllowReset"))
        {
            throw new InvalidOperationException("Seed --reset is forbidden in Production unless Seed:AllowReset=true.");
        }
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHashingService>();
        var codeGen = scope.ServiceProvider.GetRequiredService<IVerificationCodeGenerator>();
        var tp = scope.ServiceProvider.GetRequiredService<TimeProvider>();
        var demoPw = app.Configuration["Seed:DemoPassword"] ?? "Demo@123";
        await DatabaseSeeder.SeedAsync(db, hasher, codeGen, tp, demoPw, reset);
        Console.WriteLine("Database seeded.");
        return;
    }
}

app.UseExceptionHandler();
app.UseForwardedHeaders(new ForwardedHeadersOptions
{
    ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto
});
app.UseMiddleware<SecurityHeadersMiddleware>();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
else
{
    app.UseHsts();
    app.UseHttpsRedirection();
}

app.UseDefaultFiles();
app.UseStaticFiles();

app.UseCors("Frontend");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

// Unknown /api routes return JSON 404, not index.html
app.Map("/api/{**catchall}", (HttpContext ctx) =>
    Results.Json(
        new ErrorResponse(404, "NotFound", "Endpoint not found.", null, ctx.TraceIdentifier),
        statusCode: 404))
    .AllowAnonymous();

// SPA fallback for frontend routes
app.MapFallbackToFile("index.html").AllowAnonymous();

if (app.Configuration.GetValue<bool>("Seed:Enabled") && !app.Environment.IsEnvironment("Testing"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<ExamDbContext>();
    if (db.Database.IsSqlite())
    {
        await db.Database.EnsureCreatedAsync();
    }
    var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHashingService>();
    var codeGen = scope.ServiceProvider.GetRequiredService<IVerificationCodeGenerator>();
    var tp = scope.ServiceProvider.GetRequiredService<TimeProvider>();
    var demoPw = app.Configuration["Seed:DemoPassword"] ?? "Demo@123";
    await DatabaseSeeder.SeedAsync(db, hasher, codeGen, tp, demoPw, reset: false);
}

app.Run();

static string ToCamelCase(string key)
{
    if (string.IsNullOrEmpty(key)) return key;
    var parts = key.Split('.');
    return string.Join('.', parts.Select(p => string.IsNullOrEmpty(p) ? p : char.ToLowerInvariant(p[0]) + p[1..]));
}

public partial class Program { }
