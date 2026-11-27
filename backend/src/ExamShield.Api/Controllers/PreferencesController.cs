using ExamShield.Api.DTOs;
using ExamShield.Core.Entities;
using ExamShield.Core.Enums;
using ExamShield.Core.Exceptions;
using ExamShield.Core.Interfaces;
using ExamShield.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ExamShield.Api.Controllers;

[ApiController]
[Route("api/my/preferences")]
public sealed class PreferencesController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly ICurrentUserService _currentUser;

    public PreferencesController(ExamDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    [HttpGet]
    public async Task<ActionResult<PreferencesDto>> Get(CancellationToken ct)
    {
        var userId = _currentUser.UserId ?? throw new UnauthorizedAppException();
        var pref = await _db.UserPreferences.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, ct);

        if (pref is null)
        {
            return Ok(new PreferencesDto(
                ThemePreference.light,
                FontSizePreference.md,
                LayoutPreference.paletteRight,
                false,
                GradingLayout.SplitScreen,
                true,
                false));
        }

        return Ok(new PreferencesDto(
            pref.Theme,
            pref.FontSize,
            pref.Layout,
            pref.HighContrast,
            pref.GradingLayout,
            pref.AutoAdvance,
            pref.BlindGrading));
    }

    [HttpPut]
    public async Task<ActionResult<PreferencesDto>> Update([FromBody] PreferencesDto req, CancellationToken ct)
    {
        var userId = _currentUser.UserId ?? throw new UnauthorizedAppException();
        var pref = await _db.UserPreferences.FirstOrDefaultAsync(p => p.UserId == userId, ct);

        if (pref is null)
        {
            pref = new UserPreference { UserId = userId };
            _db.UserPreferences.Add(pref);
        }

        pref.Theme = req.Theme;
        pref.FontSize = req.FontSize;
        pref.Layout = req.Layout;
        pref.HighContrast = req.HighContrast;
        if (req.GradingLayout.HasValue) pref.GradingLayout = req.GradingLayout.Value;
        if (req.AutoAdvance.HasValue) pref.AutoAdvance = req.AutoAdvance.Value;
        if (req.BlindGrading.HasValue) pref.BlindGrading = req.BlindGrading.Value;

        await _db.SaveChangesAsync(ct);

        return Ok(new PreferencesDto(
            pref.Theme,
            pref.FontSize,
            pref.Layout,
            pref.HighContrast,
            pref.GradingLayout,
            pref.AutoAdvance,
            pref.BlindGrading));
    }
}
