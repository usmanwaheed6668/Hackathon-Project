using ExamShield.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExamShield.Api.Controllers;

[ApiController]
[Route("api/health")]
public sealed class HealthController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly TimeProvider _timeProvider;

    public HealthController(ExamDbContext db, TimeProvider timeProvider)
    {
        _db = db;
        _timeProvider = timeProvider;
    }

    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        bool dbUp;
        try
        {
            dbUp = await _db.Database.CanConnectAsync(ct);
        }
        catch
        {
            dbUp = false;
        }

        return Ok(new
        {
            status = dbUp ? "Healthy" : "Degraded",
            database = dbUp ? "Up" : "Down",
            serverNow = _timeProvider.GetUtcNow().UtcDateTime
        });
    }
}
