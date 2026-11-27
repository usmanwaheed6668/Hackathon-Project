using System.Collections.Concurrent;
using ExamShield.Core.Interfaces;
using ExamShield.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ExamShield.Infrastructure.Services;

public sealed class UserSecurityCache : IUserSecurityCache
{
    private readonly ConcurrentDictionary<Guid, (bool IsActive, string Stamp, DateTime CachedAt)> _cache = new();
    private static readonly TimeSpan Ttl = TimeSpan.FromSeconds(15);

    public async Task<(bool IsActive, string Stamp)?> GetUserSecurityAsync(
        Guid userId,
        ExamDbContext db,
        TimeProvider timeProvider,
        CancellationToken ct)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (_cache.TryGetValue(userId, out var entry) && now - entry.CachedAt < Ttl)
        {
            return (entry.IsActive, entry.Stamp);
        }

        var row = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.IsActive, u.SecurityStamp })
            .FirstOrDefaultAsync(ct);

        if (row is null) return null;

        _cache[userId] = (row.IsActive, row.SecurityStamp, now);
        return (row.IsActive, row.SecurityStamp);
    }

    public void Invalidate(Guid userId)
    {
        _cache.TryRemove(userId, out _);
    }
}
