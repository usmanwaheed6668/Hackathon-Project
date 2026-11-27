using System.ComponentModel.DataAnnotations;
using ExamShield.Core.Enums;

namespace ExamShield.Api.DTOs;

public record AdminUserListItemDto(
    Guid Id,
    string FullName,
    string Email,
    Role Role,
    bool IsActive,
    DateTime CreatedAt,
    DateTime? LastLoginAt);

public record UserImpactDto(
    int InProgressAttempts,
    int UpcomingEnrollments,
    int OwnedOpenExams);

public record AdminUserDetailDto(
    Guid Id,
    string FullName,
    string Email,
    Role Role,
    bool IsActive,
    DateTime CreatedAt,
    DateTime? LastLoginAt,
    UserImpactDto Impact);

public record CreateAdminUserRequest(
    [Required, MinLength(2), MaxLength(100)] string FullName,
    [Required, EmailAddress, MaxLength(254)] string Email,
    [Required] Role Role,
    [Required, MaxLength(128)] string TemporaryPassword,
    bool MustChangePassword = true);

public record UpdateAdminUserRequest(
    [Required, MinLength(2), MaxLength(100)] string FullName,
    [Required] Role Role,
    bool IsActive);

public record AdminResetPasswordRequest(
    [Required, MaxLength(128)] string TemporaryPassword,
    bool MustChangePassword = true);

public record ImportErrorDto(int Row, string Field, string? Value, string Message);

public record ImportedCredentialDto(string Email, string TemporaryPassword);

public record AdminUserImportPreviewRowDto(int Row, string FullName, string Email, Role Role);

public record AdminUserImportResponse(
    string FileName,
    long SizeBytes,
    int TotalRows,
    int ValidRows,
    IReadOnlyList<ImportErrorDto> Errors,
    IReadOnlyList<AdminUserImportPreviewRowDto> Preview,
    int Imported,
    IReadOnlyList<ImportedCredentialDto> Credentials);
