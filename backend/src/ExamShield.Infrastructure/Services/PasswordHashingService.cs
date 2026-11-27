using ExamShield.Core.Entities;
using ExamShield.Core.Interfaces;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;

namespace ExamShield.Infrastructure.Services;

public sealed class PasswordHashingService : IPasswordHashingService
{
    private readonly PasswordHasher<User> _hasher;
    public string DummyHash { get; }

    public PasswordHashingService()
    {
        _hasher = new PasswordHasher<User>(Options.Create(new PasswordHasherOptions
        {
            CompatibilityMode = PasswordHasherCompatibilityMode.IdentityV3,
            IterationCount = 120_000
        }));

        DummyHash = _hasher.HashPassword(new User { Id = Guid.Empty }, "Dummy@Password123!");
    }

    public string HashPassword(User user, string password)
        => _hasher.HashPassword(user, password);

    public (bool Verified, bool NeedsRehash) VerifyPassword(User user, string hash, string providedPassword)
    {
        var result = _hasher.VerifyHashedPassword(user, hash, providedPassword);
        return result switch
        {
            PasswordVerificationResult.Success => (true, false),
            PasswordVerificationResult.SuccessRehashNeeded => (true, true),
            _ => (false, false)
        };
    }
}
