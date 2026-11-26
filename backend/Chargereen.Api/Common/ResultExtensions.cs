namespace Chargereen.Api.Common;

public static class ResultExtensions
{
    public static IResult ToHttpResult<T>(this ServiceResult<T> result) where T : class =>
        result.Error switch
        {
            null => Results.Ok(result.Data),
            { Type: ErrorType.ServiceUnavailable } error => Results.Problem(
                statusCode: StatusCodes.Status503ServiceUnavailable,
                detail: error.Message,
                extensions: new Dictionary<string, object?> { ["code"] = error.Code }),
            _ => throw new InvalidOperationException("Unknown service error type.")
        };
}
