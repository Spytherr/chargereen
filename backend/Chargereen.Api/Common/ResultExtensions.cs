namespace Chargereen.Api.Common;

public static class ResultExtensions
{
    public static IResult ToHttpResult<T>(this ServiceResult<T> result) where T : class =>
        result.Error is { } error ? Problem(error) : Results.Ok(result.Data);

    public static IResult ToHttpResult(this ServiceResult result) =>
        result.Error is { } error ? Problem(error) : Results.NoContent();

    public static IResult ToCreatedHttpResult<T>(this ServiceResult<T> result, string route, Func<T, object> values)
        where T : class => result.Error is { } error
            ? Problem(error)
            : Results.CreatedAtRoute(route, values(result.Data!), result.Data);

    private static IResult Problem(ServiceError error) => Results.Problem(
        statusCode: error.Type switch
        {
            ErrorType.ServiceUnavailable => StatusCodes.Status503ServiceUnavailable,
            ErrorType.NotFound => StatusCodes.Status404NotFound,
            ErrorType.Conflict => StatusCodes.Status409Conflict,
            ErrorType.Validation => StatusCodes.Status400BadRequest,
            _ => throw new InvalidOperationException("Unknown service error type.")
        },
        detail: error.Message,
        extensions: new Dictionary<string, object?> { ["code"] = error.Code });
}
