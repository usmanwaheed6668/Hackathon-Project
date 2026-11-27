namespace ExamShield.Core.Exceptions;

public class AppException : Exception
{
    public int StatusCode { get; }
    public string Code { get; }
    public IReadOnlyDictionary<string, string[]>? Errors { get; }

    public AppException(int statusCode, string code, string message, IReadOnlyDictionary<string, string[]>? errors = null)
        : base(message)
    {
        StatusCode = statusCode;
        Code = code;
        Errors = errors;
    }
}

public sealed class ValidationAppException : AppException
{
    public ValidationAppException(string code, string message, IReadOnlyDictionary<string, string[]>? errors = null)
        : base(400, code, message, errors) { }
}

public sealed class UnauthorizedAppException : AppException
{
    public UnauthorizedAppException(string code = "Unauthorized", string message = "Authentication required.")
        : base(401, code, message) { }
}

public sealed class ForbiddenAppException : AppException
{
    public ForbiddenAppException(string code = "Forbidden", string message = "You do not have permission to perform this action.")
        : base(403, code, message) { }
}

public sealed class NotFoundAppException : AppException
{
    public NotFoundAppException(string code = "NotFound", string message = "Resource not found.")
        : base(404, code, message) { }
}

public sealed class ConflictAppException : AppException
{
    public ConflictAppException(string code, string message, IReadOnlyDictionary<string, string[]>? errors = null)
        : base(409, code, message, errors) { }
}

public sealed class TooManyRequestsAppException : AppException
{
    public TooManyRequestsAppException(string message = "Too many requests. Please try again later.")
        : base(429, "TooManyRequests", message) { }
}
