using System.ComponentModel.DataAnnotations;
using ExamShield.Core.Enums;

namespace ExamShield.Api.DTOs;

public record ErrorResponse(
    int Status,
    string Code,
    string Message,
    IReadOnlyDictionary<string, string[]>? Errors,
    string TraceId);

public record PagedResponse<T>(
    IReadOnlyList<T> Items,
    int Total,
    int Page,
    int PageSize);

public record UserDto(
    Guid Id,
    string FullName,
    string Email,
    Role Role);

public record LoginRequest(
    [Required, EmailAddress, MaxLength(254)] string Email,
    [Required, MaxLength(128)] string Password);

public record AuthResponse(
    string Token,
    DateTime ExpiresAt,
    UserDto User,
    bool MustChangePassword);

public record MeResponse(
    Guid Id,
    string FullName,
    string Email,
    Role Role,
    bool MustChangePassword);

public record ChangePasswordRequest(
    [Required, MaxLength(128)] string CurrentPassword,
    [Required, MaxLength(128)] string NewPassword);

public record PreferencesDto(
    ThemePreference Theme,
    FontSizePreference FontSize,
    LayoutPreference Layout,
    bool HighContrast,
    GradingLayout? GradingLayout,
    bool? AutoAdvance,
    bool? BlindGrading);
