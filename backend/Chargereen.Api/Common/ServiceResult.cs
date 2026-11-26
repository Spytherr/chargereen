namespace Chargereen.Api.Common;

public enum ErrorType { ServiceUnavailable }
public sealed record ServiceError(ErrorType Type, string Code, string Message);

public sealed class ServiceResult<T> where T : class
{
    private ServiceResult(T? data, ServiceError? error) => (Data, Error) = (data, error);

    public T? Data { get; }
    public ServiceError? Error { get; }
    public bool IsSuccess => Error is null;

    public ServiceResult<TResult> Map<TResult>(Func<T, TResult> transform) where TResult : class =>
        Error is null ? ServiceResult<TResult>.Success(transform(Data!)) : new(null, Error);

    public static ServiceResult<T> Success(T data) => new(data, null);
    public static ServiceResult<T> ServiceUnavailable(string code, string message) =>
        new(null, new ServiceError(ErrorType.ServiceUnavailable, code, message));
}
