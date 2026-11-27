using ExamShield.Core.Exceptions;
using ExamShield.Core.Interfaces;
using ExamShield.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;

namespace ExamShield.Api.Middleware;

public sealed class MustChangePasswordFilter : IAsyncActionFilter
{
    private static readonly HashSet<string> AllowedActions = new(StringComparer.OrdinalIgnoreCase)
    {
        "Auth.Login",
        "Auth.Refresh",
        "Auth.Logout",
        "Auth.Me",
        "Auth.ChangePassword",
        "Health.Get",
        "Reports.Verify"
    };

    private readonly ExamDbContext _db;
    private readonly ICurrentUserService _currentUser;

    public MustChangePasswordFilter(ExamDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        if (context.ActionDescriptor.EndpointMetadata.OfType<IAllowAnonymous>().Any())
        {
            await next();
            return;
        }

        var controller = context.RouteData.Values["controller"]?.ToString();
        var action = context.RouteData.Values["action"]?.ToString();
        if (AllowedActions.Contains($"{controller}.{action}"))
        {
            await next();
            return;
        }

        if (_currentUser.IsAuthenticated && _currentUser.UserId is Guid userId)
        {
            var mustChange = await _db.Users
                .AsNoTracking()
                .Where(u => u.Id == userId)
                .Select(u => u.MustChangePassword)
                .FirstOrDefaultAsync(context.HttpContext.RequestAborted);

            if (mustChange)
            {
                throw new ForbiddenAppException("PasswordChangeRequired", "You must change your password before continuing.");
            }
        }

        await next();
    }
}
