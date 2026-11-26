namespace Chargereen.Api.Common;

public enum ErrorType { ServiceUnavailable }
public sealed record ServiceError(ErrorType Type, string Code, string Message);

public sealed class ServiceResult<T> where T : class
{
    private ServiceResult(T? data, ServiceError? error) => (Data, Error) = (data, error);

    public T? Data { get; }
    public ServiceError? Error { get; }
    public bool IsSuccess => Error is null;

    public static ServiceResult<T> Success(T data) => new(data, null);
    public static ServiceResult<T> Failure(ServiceError error) => new(null, error);
}
