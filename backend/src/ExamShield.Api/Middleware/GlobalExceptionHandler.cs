using ExamShield.Api.DTOs;
using ExamShield.Core.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.EntityFrameworkCore;

namespace ExamShield.Api.Middleware;

public sealed class GlobalExceptionHandler : IExceptionHandler
{
    private readonly ILogger<GlobalExceptionHandler> _logger;

    public GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger)
    {
        _logger = logger;
    }

    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var traceId = httpContext.TraceIdentifier;

        if (exception is AppException appEx)
        {
            var body = new ErrorResponse(appEx.StatusCode, appEx.Code, appEx.Message, appEx.Errors, traceId);
            httpContext.Response.StatusCode = appEx.StatusCode;
            httpContext.Response.ContentType = "application/json";
            await httpContext.Response.WriteAsJsonAsync(body, cancellationToken);
            return true;
        }

        if (exception is DbUpdateConcurrencyException)
        {
            var body = new ErrorResponse(409, "ConcurrencyConflict", "The record was modified by another request. Reload and try again.", null, traceId);
            httpContext.Response.StatusCode = 409;
            httpContext.Response.ContentType = "application/json";
            await httpContext.Response.WriteAsJsonAsync(body, cancellationToken);
            return true;
        }

        if (exception is OperationCanceledException)
        {
            return true;
        }

        _logger.LogError(exception, "Unhandled exception. TraceId={TraceId}", traceId);
        var serverError = new ErrorResponse(500, "ServerError", "An unexpected error occurred.", null, traceId);
        httpContext.Response.StatusCode = 500;
        httpContext.Response.ContentType = "application/json";
        await httpContext.Response.WriteAsJsonAsync(serverError, cancellationToken);
        return true;
    }
}
