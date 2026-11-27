namespace Chargereen.Api.Common;

public enum ErrorType { ServiceUnavailable, NotFound, Conflict, Validation }
public sealed record ServiceError(ErrorType Type, string Code, string Message);

public class ServiceResult
{
    protected ServiceResult(ServiceError? error) => Error = error;
    public ServiceError? Error { get; }
    public bool IsSuccess => Error is null;
    public static ServiceResult Success() => new(null);
    public static ServiceResult NotFound(string code, string message) => new(new(ErrorType.NotFound, code, message));
    public static ServiceResult Conflict(string code, string message) => new(new(ErrorType.Conflict, code, message));
}

public sealed class ServiceResult<T> : ServiceResult where T : class
{
    private ServiceResult(T? data, ServiceError? error) : base(error) => Data = data;
    public T? Data { get; }

    public ServiceResult<TResult> Map<TResult>(Func<T, TResult> transform) where TResult : class =>
        Error is null ? ServiceResult<TResult>.Success(transform(Data!)) : new(null, Error);

    public static ServiceResult<T> Success(T data) => new(data, null);
    public new static ServiceResult<T> NotFound(string code, string message) => new(null, new(ErrorType.NotFound, code, message));
    public new static ServiceResult<T> Conflict(string code, string message) => new(null, new(ErrorType.Conflict, code, message));
    public static ServiceResult<T> Invalid(string code, string message) => new(null, new(ErrorType.Validation, code, message));
    public static ServiceResult<T> ServiceUnavailable(string code, string message) =>
        new(null, new ServiceError(ErrorType.ServiceUnavailable, code, message));
}
